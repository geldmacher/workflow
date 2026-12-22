#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import { chmodSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PLUGIN_NAME, EXPECTED_REPOSITORY, RELEASE_HOSTS, SCHEMA1_PROVENANCE_NAME, assertSchema1Commitment, assetName, canonicalJson, receiptForProvenance, sha256, supportedProvenanceSchema, unsupportedProvenanceSchemaError, validateProvenance } from "./release-format.mjs";
import { releaseManifestPath, verifyArchive } from "./release-archive.mjs";
import { applyOpenCodeChanges, commandSourcesFromEntries, planOpenCodeChanges, rollbackOpenCodeChanges } from "./opencode-config.mjs";
import { assertPath, present, sameTree, marketplaceDocument, defaultRunner, codexList, cacheState, installCodex } from "./codex-install.mjs";
import { RELEASE_SKILL } from "./plugin.mjs";
export { marketplaceDocument } from "./codex-install.mjs";

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const manifestPath = releaseManifestPath;
const json = (path) => JSON.parse(readFileSync(path, "utf8"));

function destinationFor(home, host) {
  if (host === "cursor") return join(home, ".cursor", "plugins", "local", PLUGIN_NAME);
  if (host === "codex") return join(home, ".codex", "plugins", PLUGIN_NAME);
  return join(home, ".config", "opencode", PLUGIN_NAME);
}

function assertHost(host) {
  if (!RELEASE_HOSTS.includes(host)) throw new Error("Choose the invoking harness explicitly: --host cursor, --host codex, or --host opencode");
}

function regularFile(path) {
  if (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) throw new Error(`Expected regular file: ${path}`);
  return readFileSync(path);
}

function assertIdentity(provenance, expectedVersion) {
  if (provenance.repository !== EXPECTED_REPOSITORY || !stableVersion.test(provenance.version)
    || (expectedVersion && provenance.version !== expectedVersion)
    || receiptForProvenance(provenance) !== provenance.receipt_sha256) throw new Error("Release identity or receipt differs");
}

function verifySupportedRelease(directory, host, expectedVersion, provenance, checked, hasSidecar) {
  validateProvenance(provenance);
  assertIdentity(provenance, expectedVersion);
  if (existsSync(join(directory, "RELEASE_NOTES.md")) &&
      sha256(checked("RELEASE_NOTES.md")) !== provenance.release_notes_sha256) {
    throw new Error("RELEASE_NOTES.md differs from provenance");
  }
  if (provenance.schema === 2 && hasSidecar) {
    assertSchema1Commitment({
      notes: checked("RELEASE_NOTES.md"),
      schema1Bytes: checked(SCHEMA1_PROVENANCE_NAME),
      schema2: provenance,
    });
  }
  if (!Object.hasOwn(provenance.targets, host)) throw new Error("Release has no target for this host");
  const archive = assetName(host, provenance.version);
  const zip = checked(archive);
  if (sha256(zip) !== provenance.targets[host].archive_sha256) throw new Error("Archive differs from provenance");
  const entries = verifyArchive(zip, provenance, host);
  return { provenance, archive, entries, directory, host };
}

export function verifyRelease(directory, host, expectedVersion) {
  assertHost(host);
  const sums = regularFile(join(directory, "SHA256SUMS")).toString("utf8").split(/\r?\n/).filter(Boolean);
  const checked = (name) => {
    const matches = sums.map((line) => line.match(/^([0-9a-f]{64})  (.+)$/)).filter((match) => match?.[2] === name);
    if (matches.length !== 1) throw new Error(`SHA256SUMS must contain exactly one entry for ${name}`);
    const bytes = regularFile(join(directory, name));
    if (sha256(bytes) !== matches[0][1]) throw new Error(`SHA-256 mismatch for ${name}`);
    return bytes;
  };
  const provenance = JSON.parse(checked("provenance.json").toString("utf8"));
  if (!supportedProvenanceSchema(provenance?.schema)) throw new Error(unsupportedProvenanceSchemaError(provenance?.schema));
  return verifySupportedRelease(directory, host, expectedVersion, provenance, checked,
    existsSync(join(directory, SCHEMA1_PROVENANCE_NAME)) || sums.some((line) => line.endsWith("  " + SCHEMA1_PROVENANCE_NAME)));
}

// Some installed readers retained only the archive, checksums and primary receipt.
// Complete those records only from a fully verified, identical reinstallation.
function missingEvidence(state, release, version, matches) {
  const sums = regularFile(join(state, "SHA256SUMS"));
  if (!sums.toString("utf8").split(/\r?\n/).some((line) => line.endsWith("  " + SCHEMA1_PROVENANCE_NAME))) return [];
  const extras = ["RELEASE_NOTES.md", SCHEMA1_PROVENANCE_NAME];
  const missing = extras.filter((name) => !present(join(state, name)));
  if (!missing.length) return [];
  if (!matches || version !== release.provenance.version) {
    throw new Error(`Incomplete retained evidence for v${version}. Preview and reapply the complete v${version} release for this host to restore ${missing.join(", ")} before updating.`);
  }
  for (const name of [release.archive, "SHA256SUMS", "provenance.json", ...extras]) {
    const verified = regularFile(join(release.directory, name));
    if (!missing.includes(name) && !regularFile(join(state, name)).equals(verified)) {
      throw new Error(`Retained ${name} differs from the verified release. Inspect the installation before continuing.`);
    }
  }
  return missing;
}

async function downloadBytes(url, limit, fetcher) {
  const response = await fetcher(url, {
    headers: { "User-Agent": "geldmacher-release-installer", Accept: "application/vnd.github+json" },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`GitHub download failed (${response.status}) for ${url}`);
  if (Number(response.headers.get("content-length")) > limit) throw new Error("Download exceeds size limit");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error("Download exceeds size limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function downloadLatest(directory, host, fetcher = fetch) {
  assertHost(host);
  const release = JSON.parse((await downloadBytes(`https://api.github.com/repos/${EXPECTED_REPOSITORY}/releases/latest`, 2 * 1024 * 1024, fetcher)).toString("utf8"));
  const version = release.tag_name?.slice(1);
  if (release.draft !== false || release.prerelease !== false || !stableVersion.test(version ?? "")
    || release.tag_name !== `v${version}` || !Array.isArray(release.assets)) throw new Error("GitHub latest must identify a published stable release");
  const names = [assetName(host, version), "SHA256SUMS", "provenance.json"];
  const listed = (name) => release.assets.filter((asset) => asset.name === name);
  const downloadAsset = async (name) => {
    const matches = listed(name);
    const url = `https://github.com/${EXPECTED_REPOSITORY}/releases/download/v${version}/${name}`;
    if (matches.length !== 1 || matches[0].browser_download_url !== url) throw new Error(`Missing or conflicting GitHub asset: ${name}`);
    const bytes = await downloadBytes(url, name.endsWith(".zip") ? 64 * 1024 * 1024 : 2 * 1024 * 1024, fetcher);
    writeFileSync(join(directory, name), bytes, { flag: "wx" });
  };
  for (const name of names) await downloadAsset(name);
  if (listed(SCHEMA1_PROVENANCE_NAME).length) await downloadAsset(SCHEMA1_PROVENANCE_NAME);
  if (listed("RELEASE_NOTES.md").length || listed(SCHEMA1_PROVENANCE_NAME).length) await downloadAsset("RELEASE_NOTES.md");
  return verifyRelease(directory, host, version);
}

function atomicWrite(path, bytes) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try { writeFileSync(temporary, bytes, { flag: "wx" }); renameSync(temporary, path); }
  finally { rmSync(temporary, { force: true }); }
}

function sameFile(path, bytes) {
  return bytes === null ? !present(path) : present(path) && regularFile(path).equals(bytes);
}

function newer(installed, selected) {
  const a = installed.split(/[.+-]/).slice(0, 3).map(BigInt);
  const b = selected.split(".").map(BigInt);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

export function installRelease(release, {
  home = homedir(), codexHome, codexBinary = "codex", dryRun = false, replaceExisting = false,
  archiveSha256, confirmLocalSource = false, runner = defaultRunner, env = process.env,
} = {}) {
  const { host, provenance, entries } = release;
  assertHost(host);
  const archiveHash = provenance.targets[host].archive_sha256;
  if (!dryRun) {
    if (!/^[0-9a-f]{64}$/.test(archiveSha256 ?? "")) {
      throw new Error("Installation requires --archive-sha256 from a successful preview");
    }
    if (archiveSha256 !== archiveHash) {
      throw new Error("Selected archive differs from the preview; preview it again before installing");
    }
    if (host === "cursor" && !confirmLocalSource) {
      throw new Error(`Check Grok Build Customize for ${PLUGIN_NAME}. Disable any active Marketplace copy before confirming with --confirm-local-source`);
    }
  }
  home = realpathSync(home);
  const isolated = home !== realpathSync(homedir());
  codexHome = resolve(codexHome || (isolated ? join(home, ".codex") : env.CODEX_HOME || join(home, ".codex")));
  if (isolated && host === "codex" && runner === defaultRunner) {
    if (!isAbsolute(codexBinary)) throw new Error("An isolated Codex drive requires --codex-bin inside --home");
    codexBinary = realpathSync(codexBinary);
    assertPath(home, codexBinary);
    if (!regularFile(codexBinary)) throw new Error("Missing isolated Codex driver");
  }
  const codexEnv = isolated ? { ...env, HOME: home, USERPROFILE: home, CODEX_HOME: codexHome }
    : { ...env, CODEX_HOME: codexHome };
  const destination = destinationFor(home, host);
  const parent = dirname(destination);
  const state = join(parent, `.${PLUGIN_NAME}.release`);
  const lock = join(parent, `.${PLUGIN_NAME}.install-lock`);
  const marketplacePath = join(home, ".agents", "plugins", "marketplace.json");
  for (const path of [destination, state, lock, ...(host === "codex" ? [marketplacePath] : [])]) assertPath(home, path);
  if (present(lock)) throw new Error(`Another installation or interrupted run owns ${lock}; inspect it before retrying`);
  let locked = false;
  let stage;
  let sourceReplaced = false;
  let previousPluginRemoved = false;
  let evidenceReplaced = false;
  let marketplaceWritten = false;
  let nativeAttempted = false;
  let original = null;
  let marketplace;
  let opencodePlan = null;
  const opencodeApplied = {};
  try {
    if (!dryRun) {
      mkdirSync(parent, { recursive: true });
      mkdirSync(lock);
      locked = true;
      writeFileSync(join(lock, "owner.json"), canonicalJson({ pid: process.pid, version: provenance.version, host }));
    }
    const exists = present(destination);
    const matches = exists && sameTree(destination, entries);
    let replacementReason = null;
    let previousVersion = null;
    let restore = [];
    if (exists) {
      const old = json(join(destination, manifestPath(host)));
      previousVersion = old.version;
      if (old.name !== PLUGIN_NAME || !/^\d+\.\d+\.\d+(?:[-+].+)?$/.test(old.version ?? "")) throw new Error(`Existing directory is not a recognized ${PLUGIN_NAME} installation`);
      if (present(state) && !old.version.includes("+local.")) {
        restore = missingEvidence(state, release, old.version, matches);
      }
      if (!matches && !replaceExisting) {
        if (old.version.includes("+local.")) replacementReason = "Existing installation is a local build";
        else if (newer(old.version, provenance.version)) replacementReason = "Installed version is newer";
        else if (!present(state)) replacementReason = "Existing installation has no retained release evidence";
        else {
          const prior = verifyRelease(state, host, old.version);
          if (!sameTree(destination, prior.entries)) replacementReason = "Installed files were locally modified";
        }
        if (replacementReason && !dryRun) throw new Error(`${replacementReason}; preview and explicitly approve --replace-existing`);
      }
    } else if (present(state)) throw new Error("Release evidence exists without its installation; inspect interrupted state before retrying");
    let installed;
    let cache = null;
    if (host === "codex") {
      original = present(marketplacePath) ? regularFile(marketplacePath) : null;
      marketplace = marketplaceDocument(original, `./.codex/plugins/${PLUGIN_NAME}`);
      installed = codexList(codexBinary, runner, codexEnv);
      if (!installed && !dryRun && !confirmLocalSource) {
        throw new Error("Codex CLI is unavailable. Confirm removal of competing registrations in Plugins Directory before adding --confirm-local-source");
      }
      if (installed) cache = cacheState(installed, marketplace.name, destination, codexHome, { version: provenance.version, entries });
    }
    const marketplaceChange = marketplace && !sameFile(marketplacePath, marketplace.bytes);
    if (host === "opencode") {
      opencodePlan = planOpenCodeChanges({ home, plugin: PLUGIN_NAME, commandSources: commandSourcesFromEntries(entries), env });
    }
    const opencodeChange = Boolean(opencodePlan && (opencodePlan.config.change || opencodePlan.commands.change));
    const report = {
      plugin: PLUGIN_NAME, host, version: provenance.version, previous_version: previousVersion, tag: provenance.tag,
      repository: EXPECTED_REPOSITORY, destination, dry_run: dryRun,
      archive_sha256: archiveHash, local_source_confirmation_required: dryRun && (host === "cursor" || (host === "codex" && !installed)),
      evidence_to_restore: restore, source_changed: !matches, marketplace_changed: Boolean(marketplaceChange),
      opencode_config_changed: Boolean(opencodePlan?.config.change),
      opencode_commands_changed: Boolean(opencodePlan?.commands.change),
      native_installation: host === "codex" ? cache?.current ? "verified" : "pending" : "not_applicable",
      activation: "unverified", replacement_requires_approval: replacementReason,
    };
    if (dryRun) {
      const instructions = ["Apply from this release directory with --archive-sha256 set to the preview's archive_sha256."];
      if (host === "cursor") {
        instructions.push("Check Customize and disable any active Marketplace copy before adding --confirm-local-source.");
      }
      if (host === "codex" && !installed) {
        instructions.push("Codex CLI is unavailable. Confirm removal of competing registrations in Plugins Directory before adding --confirm-local-source.");
      }
      if (restore.length) instructions.push(`Restore only the missing release evidence: ${restore.join(", ")}.`);
      if (replacementReason) {
        instructions.push("Ask the user to approve replacing this installation before adding --replace-existing.");
      }
      return { ...report, status: "preview", next_step: instructions.join(" ") };
    }
    if (!matches || restore.length || marketplaceChange || opencodeChange) {
      stage = mkdtempSync(join(parent, `.${PLUGIN_NAME}.stage-`));
      const payload = join(stage, "plugin");
      mkdirSync(payload);
      for (const entry of entries) {
        const path = join(payload, entry.relativePath);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, entry.bytes, { flag: "wx", mode: entry.mode });
        chmodSync(path, entry.mode);
      }
      if (!sameTree(payload, entries)) throw new Error("Staged installation differs from release");
      const evidence = join(stage, "release");
      mkdirSync(evidence);
      for (const name of [release.archive, "SHA256SUMS", "provenance.json", "RELEASE_NOTES.md", SCHEMA1_PROVENANCE_NAME]) {
        const source = join(release.directory, name);
        if (existsSync(source)) cpSync(source, join(evidence, name), { errorOnExist: true, force: false });
      }
      const stagedRelease = verifyRelease(evidence, host, provenance.version);
      if (stagedRelease.provenance.receipt_sha256 !== provenance.receipt_sha256) {
        throw new Error("Release files changed during staging; preview the release again");
      }
      if (restore.length) {
        if (!sameTree(destination, entries) ||
            canonicalJson(missingEvidence(state, stagedRelease, previousVersion, true)) !== canonicalJson(restore)) {
          throw new Error("Installation changed during evidence recovery. Preview it again.");
        }
        // Linking verified staged files is exclusive and never replaces an existing record.
        for (const name of restore) linkSync(join(evidence, name), join(state, name));
        verifyRelease(state, host, previousVersion);
      }
      if (!matches) {
        if (exists) { rmSync(destination, { recursive: true, force: true }); previousPluginRemoved = true; }
        renameSync(payload, destination); sourceReplaced = true;
        if (present(state)) rmSync(state, { recursive: true, force: true });
        renameSync(evidence, state); evidenceReplaced = true;
      }
      if (marketplaceChange) {
        if (!sameFile(marketplacePath, original)) throw new Error("Marketplace changed concurrently");
        mkdirSync(dirname(marketplacePath), { recursive: true });
        atomicWrite(marketplacePath, marketplace.bytes); marketplaceWritten = true;
      }
    }
    if (opencodeChange) applyOpenCodeChanges(opencodePlan, opencodeApplied);
    if (host === "codex" && installed && (!cache.current || marketplaceChange)) {
      cache = installCodex({ binary: codexBinary, runner, marketplace: marketplace.name, home, source: destination, codexHome, version: provenance.version, entries, env: codexEnv });
      nativeAttempted = true;
    }
    if (!sameTree(destination, entries)) throw new Error("Installed files differ from release");
    if (marketplace && !sameFile(marketplacePath, marketplace.bytes)) throw new Error("Marketplace changed during installation");
    if (host === "opencode") {
      const verified = planOpenCodeChanges({ home, plugin: PLUGIN_NAME, commandSources: commandSourcesFromEntries(entries), env });
      if (verified.config.change || verified.commands.change) throw new Error("OpenCode registration failed post-install verification");
    }
    const status = host === "codex" && !cache?.current ? "prepared" : "installed";
    const noOp = matches && !restore.length && !marketplaceChange && !opencodeChange && (host !== "codex" || Boolean(cache?.current && !nativeAttempted));
    return {
      ...report, status, no_op: noOp,
      native_installation: host === "codex" ? cache?.current ? "verified" : "manual_action_required" : "not_applicable",
      cache: cache?.cache ?? null,
      next_step: noOp ? "No installation files changed. No additional reload is needed for this run; live activation remains unverified until observed."
        : host === "cursor"
        ? "Local imports must be allowed. Grok Build loads both local and Marketplace copies with the same name. Keep only the intended copy active. Reload Grok Build or run Developer: Reload Window, then confirm the skill in Customize."
        : host === "opencode"
          ? `Start a new OpenCode session and confirm @${RELEASE_SKILL} and /${RELEASE_SKILL} load the skill.`
          : cache?.current
          ? "Restart the desktop app if needed, confirm the plugin is enabled, and start a new Codex task to verify skill discovery."
          : "Codex CLI is unavailable. Fully restart the desktop app, open Plugins Directory, select your marketplace, install or refresh the plugin, verify the installed cache version, then start a new task.",
    };
  } catch (error) {
    nativeAttempted ||= error.nativeAttempted === true;
    const recovery = [];
    const attempt = (label, fn) => { try { fn(); } catch (failure) { recovery.push(`${label}: ${failure.message}`); } };
    if (marketplaceWritten) attempt("restore marketplace from memory", () => {
      if (!sameFile(marketplacePath, marketplace.bytes)) throw new Error("Concurrent marketplace change preserved; restore manually");
      if (original) atomicWrite(marketplacePath, original); else rmSync(marketplacePath);
    });
    if (opencodeApplied.writes?.length) attempt("restore opencode registration from memory", () => {
      rollbackOpenCodeChanges(opencodeApplied, { home, plugin: PLUGIN_NAME });
    });
    const directoryChanged = previousPluginRemoved || sourceReplaced || evidenceReplaced;
    const result = {
      status: "failed", error: error.message,
      plugin_directory_replaced: sourceReplaced,
      previous_plugin_removed: previousPluginRemoved,
      release_evidence_replaced: evidenceReplaced,
      previous_install_retained: !directoryChanged,
      recovery_errors: recovery,
      native_installation: nativeAttempted ? "unverified_after_failure" : "not_changed",
      next_step: directoryChanged
        ? `The plugin directory was replaced and the previous copy was not retained. Reinstall an older GitHub release to recover it.${nativeAttempted ? " Native installation is unverified; reinstall through the native host and verify its cache. Do not delete caches manually." : ""}`
        : nativeAttempted
          ? "The previous installation was left in place. Native installation is unverified. Reinstall an older GitHub release if that cache must change, and do not delete caches manually."
          : "The previous installation was left in place. Resolve the reported conflict or prerequisite before retrying.",
    };
    throw Object.assign(new Error(error.message), { result });
  } finally {
    if (stage) rmSync(stage, { recursive: true, force: true });
    if (locked) rmSync(lock, { recursive: true });
  }
}

export async function main(args) {
  const options = {};
  let releaseDirectory;
  let downloadDirectory;
  const values = {
    "--host": "host", "--home": "home", "--codex-bin": "codexBinary", "--archive-sha256": "archiveSha256",
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help") {
      process.stdout.write(`Usage: node install-release.mjs --host cursor|codex|opencode --release-dir DIR --dry-run\nApply: --host HOST --release-dir DIR --archive-sha256 SHA256 [--replace-existing]\nIf preview requires --confirm-local-source, disable competing copies in Grok Build Customize or confirm removal in Codex Plugins Directory.\nDownload and verify only: --host HOST --download-dir NEW_DIR\nIsolation: --home DIR [--codex-bin /absolute/path/inside/home/driver.mjs]\nRequires Node.js >=22. Releases: ${EXPECTED_REPOSITORY}.\n`);
      return;
    }
    if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--replace-existing") options.replaceExisting = true;
    else if (arg === "--confirm-local-source") options.confirmLocalSource = true;
    else if (arg === "--release-dir" || arg === "--download-dir" || values[arg]) {
      const value = args[++i];
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${arg}`);
      if (values[arg] && options[values[arg]] !== undefined) throw new Error(`Provide ${arg} only once`);
      if ((arg === "--release-dir" && releaseDirectory) || (arg === "--download-dir" && downloadDirectory)) {
        throw new Error(`Provide ${arg} only once`);
      }
      if (arg === "--release-dir") releaseDirectory = resolve(value);
      else if (arg === "--download-dir") downloadDirectory = resolve(value);
      else options[values[arg]] = value;
    } else throw new Error(`Unsupported argument: ${arg}`);
  }
  assertHost(options.host);
  if (options.replaceExisting && (!releaseDirectory || options.dryRun)) {
    throw new Error("--replace-existing requires the retained --release-dir after preview and approval");
  }
  if (options.confirmLocalSource && options.host === "opencode") throw new Error("--confirm-local-source cannot override OpenCode registration checks");
  if (Boolean(downloadDirectory) && Boolean(releaseDirectory)) throw new Error("Choose a single release directory");
  if (!downloadDirectory && !options.dryRun && !releaseDirectory) throw new Error("Use --release-dir with the archive hash from a preview");
  if (Number(process.versions.node.split(".")[0]) < 22) throw new Error("Node.js 22 or newer is required");
  if (downloadDirectory) {
    if (releaseDirectory || options.dryRun || options.replaceExisting || options.archiveSha256 || options.confirmLocalSource) throw new Error("--download-dir cannot be combined with preview or apply options");
    mkdirSync(downloadDirectory);
    try {
      const release = await downloadLatest(downloadDirectory, options.host);
      const result = {
        status: "downloaded_and_verified", version: release.provenance.version,
        archive_sha256: release.provenance.targets[options.host].archive_sha256,
        host: options.host, directory: downloadDirectory,
      };
      process.stdout.write(canonicalJson(result));
    } catch (error) { rmSync(downloadDirectory, { recursive: true }); throw error; }
    return;
  }
  const temporary = releaseDirectory ? null : mkdtempSync(join(tmpdir(), "geldmacher-release-download-"));
  try {
    const release = releaseDirectory ? verifyRelease(releaseDirectory, options.host) : await downloadLatest(temporary, options.host);
    const report = installRelease(release, options);
    process.stdout.write(canonicalJson(report));
  } finally { if (temporary) rmSync(temporary, { recursive: true, force: true }); }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(canonicalJson(error.result ?? { status: "failed", error: error.message }));
    process.exitCode = 1;
  });
}
