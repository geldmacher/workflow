import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { test } from "node:test";
import * as builder from "../scripts/build-plugin-targets.mjs";
import { inspectReleaseTarget } from "../scripts/plugin-github-release.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const plugin = json(join(root, ".cursor-plugin", "plugin.json")).name;
const slug = plugin.slice("geldmacher-".length);
const skill = `${slug}-install-release`;
const modulePath = (name) => pathToFileURL(join(root, "skills", skill, "scripts", name + ".mjs")).href;
const { assetName, contentSummary, validateProvenance, canonicalJson, receiptForProvenance, RELEASE_HOSTS, sha256 } =
  await import(modulePath("release-format"));
const { releaseManifestPath } = await import(modulePath("release-archive"));

function git(...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function fixtureRelease(rootDir, built, version, { extraSkill = false, commandVersion = version } = {}) {
  const directory = join(rootDir, version);
  mkdirSync(directory);
  const targets = {};
  const note = `Release ${version}\n`;
  for (const host of RELEASE_HOSTS) {
    const source = join(directory, host, plugin);
    cpSync(built[host].path, source, { recursive: true });
    const manifest = join(source, releaseManifestPath(host));
    writeFileSync(manifest, canonicalJson({ ...json(manifest), version }));
    if (host === "opencode") {
      const command = join(source, "commands", skill + ".md");
      writeFileSync(command, readFileSync(command, "utf8") + `\nRelease ${commandVersion}.\n`);
      if (extraSkill) {
        const folder = join(source, "skills", "optional");
        mkdirSync(folder);
        writeFileSync(join(folder, "SKILL.md"), "---\nname: optional\ndescription: Optional skill\n---\n");
        writeFileSync(join(source, "commands", "optional.md"), `Load optional for ${version}.\n`);
      }
    }
    const gitDir = join(directory, `${host}.git`);
    git("init", "--bare", "--quiet", gitDir);
    git(`--git-dir=${gitDir}`, `--work-tree=${source}`, "-c", "core.autocrlf=false", "add", "--all", "--force");
    const tree = git(`--git-dir=${gitDir}`, "write-tree");
    const archive = assetName(host, version);
    git(`--git-dir=${gitDir}`, "archive", "--format=zip", `--prefix=${plugin}/`, `--output=${join(directory, archive)}`, tree);
    targets[host] = {
      archive, root_directory: plugin, archive_sha256: sha256(readFileSync(join(directory, archive))),
      ...inspectReleaseTarget(source, host, version),
    };
    rmSync(gitDir, { recursive: true, force: true });
  }
  const names = [...RELEASE_HOSTS.map((host) => targets[host].archive), "RELEASE_NOTES.md", "provenance.json", "SHA256SUMS"];
  const provenance = {
    schema: 3, kind: "github-release-provenance", plugin, repository: `geldmacher/${slug}`, version, tag: `v${version}`,
    source: { clean: true, commit_sha: "a".repeat(40), tree_sha: "b".repeat(40) }, targets,
    release_gate: { commands: ["npm run release-check", "git diff --check"], result: "passed" },
    release_notes_sha256: sha256(note), published_assets: names,
  };
  const checksummed = names.filter((name) => name !== "SHA256SUMS");
  provenance.receipt_sha256 = receiptForProvenance(provenance);
  writeFileSync(join(directory, "RELEASE_NOTES.md"), note);
  writeFileSync(join(directory, "provenance.json"), canonicalJson(provenance));
  writeFileSync(join(directory, "SHA256SUMS"), checksummed.map((name) =>
    `${sha256(readFileSync(join(directory, name)))}  ${name}\n`).join(""));
  return directory;
}

function codexDriver(home) {
  const file = join(home, "codex-fixture.mjs");
  writeFileSync(file, `
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const home = dirname(fileURLToPath(import.meta.url));
assert.equal(process.env.CODEX_HOME, join(home, ".codex"));
const plugin = ${JSON.stringify(plugin)};
const state = join(home, "installed.json");
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
if (process.argv[3] === "list") {
  console.log(JSON.stringify({ installed: existsSync(state) ? read(state) : [] }));
} else {
  const catalog = read(join(home, ".agents", "plugins", "marketplace.json"));
  if (process.argv[3] === "marketplace") {
    console.log(JSON.stringify({ marketplaces: [{ name: catalog.name, root: home }] }));
  } else {
    assert.equal(process.argv[3], "add");
    assert.equal(process.argv[4], plugin + "@" + catalog.name);
    const source = join(home, ".codex", "plugins", plugin);
    const version = read(join(source, ".codex-plugin", "plugin.json")).version;
    const cache = join(home, ".codex", "plugins", "cache", catalog.name, plugin, version);
    mkdirSync(dirname(cache), { recursive: true });
    rmSync(cache, { force: true, recursive: true });
    cpSync(source, cache, { recursive: true });
    writeFileSync(state, JSON.stringify([{ name: plugin, pluginId: plugin + "@" + catalog.name,
      version, enabled: true, source: { source: "local", path: source } }]));
    console.log("{}");
  }
}
`);
  return file;
}

function cli(script, cwd, args) {
  const env = { ...process.env };
  delete env.XDG_CONFIG_HOME;
  delete env.OPENCODE_CONFIG_DIR;
  const result = spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: "utf8", timeout: 60000 });
  assert.ifError(result.error);
  return result;
}

test("content digest uses UTF-8 path order and Git file modes", () => {
  const entries = [
    ["a/file", 0o700, [0, 255]], ["a.md", 0o600, ""], ["I.md", 0o644, "I"],
    ["Z.md", 0o644, "Z"], ["İ.md", 0o644, "i"], ["ico.md", 0o644, "icon"],
  ].map(([relativePath, mode, bytes]) => ({ relativePath, mode, bytes: Buffer.from(bytes) }));
  const expected = "5e0b65d01f6aa02690eb26bf493d78dc4051d87deecc5506d692c8adc5e5c452";
  assert.equal(contentSummary(entries).content_sha256, expected);
  assert.equal(contentSummary([...entries].reverse()).content_sha256, expected);
  entries[0].mode = 0o644;
  assert.notEqual(contentSummary(entries).content_sha256, expected);
});

test("installer imports silently from stdin and rejects invalid flags at both CLI paths", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "installer-entry-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const url = modulePath("install-release");
  const imported = spawnSync(process.execPath, ["--input-type=module", "-"], {
    cwd: directory, encoding: "utf8", input: `import ${JSON.stringify(url)};`,
  });
  assert.equal(imported.status, 0, imported.stderr);
  assert.equal(imported.stdout + imported.stderr, "");
  const physical = fileURLToPath(url);
  const scripts = [physical];
  if (process.platform !== "win32") {
    const link = join(directory, "linked.mjs");
    symlinkSync(physical, link);
    scripts.push(link);
  }
  for (const script of scripts) {
    const result = cli(script, directory, ["--invalid"]);
    assert.equal(result.status, 1);
    assert.deepEqual(JSON.parse(result.stderr), { status: "failed", error: "Unsupported argument: --invalid" });
  }
});

test("packaged release installer supports preview, clean installation and forward updates on all release hosts", async (t) => {
  const temporary = mkdtempSync(join(tmpdir(), "geldmacher-release-install-test-"));
  const buildWorkspace = builder.createTargetBuildWorkspace?.();
  t.after(() => {
    if (buildWorkspace) builder.removeTargetBuildWorkspace(buildWorkspace);
    rmSync(temporary, { force: true, recursive: true });
  });
  const built = builder.buildPluginTargets(buildWorkspace?.targets ?? join(temporary, "targets"));
  const original = fixtureRelease(temporary, built, "90.1.0");
  const next = fixtureRelease(temporary, built, "90.2.0", { extraSkill: true });

  const doc = json(join(original, "provenance.json"));
  const releaseSums = readFileSync(join(original, "SHA256SUMS"), "utf8");
  function mismatchedSums(host, other) {
    return releaseSums.replace(doc.targets[other].archive_sha256, doc.targets[host].archive_sha256);
  }
  for (const schema of [1, 2, "3", 4]) {
    assert.throws(() => validateProvenance({ ...doc, schema }), /schema/);
  }
  const changedGate = { command: "npm run release-check" };
  for (const gate of [{ ...changedGate, result: "passed" }, { ...doc.release_gate, result: "failed" },
    { ...doc.release_gate, commands: ["npm run release-check"] }]) {
    assert.throws(() => validateProvenance({ ...doc, release_gate: gate }), /release gate/);
  }
  await t.test("all published targets verify across locales", () => {
    for (const locale of ["de_DE.UTF-8", "tr_TR.UTF-8"]) {
      const result = spawnSync(process.execPath, ["--input-type=module", "-"], {
        encoding: "utf8", cwd: temporary, env: { ...process.env, LANG: locale, LC_ALL: locale },
        input: `import { verifyRelease } from ${JSON.stringify(modulePath("install-release"))};
          for (const host of ${JSON.stringify(RELEASE_HOSTS)}) verifyRelease(${JSON.stringify(original)}, host);`,
      });
      assert.equal(result.status, 0, result.stderr);
    }
  });

  await t.test("Codex preserves personal marketplace modes and concurrent changes", { skip: process.platform === "win32" }, async () => {
    const { installRelease, verifyRelease } = await import(modulePath("install-release"));
    const release = verifyRelease(original, "codex");
    for (const scenario of ["new", "existing", "failure", "before-write", "during-registration"]) {
      const home = join(realpathSync(temporary), "permissions-" + scenario);
      const path = join(home, ".agents", "plugins", "marketplace.json");
      mkdirSync(dirname(path), { recursive: true });
      const input = JSON.stringify({ name: "test", plugins: [{ name: "unrelated" }] });
      const mode = scenario === "existing" ? 0o640 : 0o600;
      if (scenario !== "new") {
        writeFileSync(path, input);
        chmodSync(path, mode);
      }
      const runner = (_, args) => {
        if (scenario === "new" || scenario === "existing") return { error: { code: "ENOENT" } };
        if (args[1] === "list") {
          if (scenario === "before-write") chmodSync(path, 0o640);
          return { status: 0, stdout: '{"installed":[]}' };
        }
        if (args[1] === "marketplace") return { status: 0, stdout: JSON.stringify({ marketplaces: [{ name: "test", root: home }] }) };
        if (scenario === "during-registration") chmodSync(path, 0o640);
        return { status: 1, stderr: "fixture registration failed" };
      };
      const apply = () => installRelease(release, {
        home, runner, confirmLocalSource: true, archiveSha256: doc.targets.codex.archive_sha256,
      });
      const permissions = () => statSync(path).mode & 0o777;
      if (scenario === "new" || scenario === "existing") {
        assert.equal(apply().status, "prepared");
        assert.equal(permissions(), mode);
        if (scenario === "existing") assert.equal(json(path).plugins[0].name, "unrelated");
      } else if (scenario === "before-write") {
        assert.throws(apply, /changed concurrently/);
        assert.equal(readFileSync(path, "utf8"), input);
        assert.equal(permissions(), 0o640);
      } else {
        const concurrent = scenario === "during-registration";
        assert.throws(apply, (error) => {
          assert.match(error.result.error, /fixture registration failed/);
          if (concurrent) assert.match(error.result.recovery_errors[0], /changed concurrently/);
          else assert.deepEqual(error.result.recovery_errors, []);
          return true;
        });
        if (concurrent) assert.equal(json(path).plugins.at(-1).name, plugin);
        else assert.equal(readFileSync(path, "utf8"), input);
        assert.equal(permissions(), concurrent ? 0o640 : mode);
      }
    }
  });

  await t.test("download checks every archive checksum while fetching only the selected ZIP", async () => {
    const { downloadLatest } = await import(modulePath("install-release"));
    const base = `https://github.com/${doc.repository}/releases/download/${doc.tag}/`;
    const assets = doc.published_assets.map((name) => ({ name, browser_download_url: base + name }));
    for (const host of RELEASE_HOSTS) {
      const selected = doc.targets[host].archive;
      const download = (sums = releaseSums) => downloadLatest(mkdtempSync(join(temporary, "download-")), host, async (url) => {
        if (url === `https://api.github.com/repos/${doc.repository}/releases/latest`) {
          return Response.json({ tag_name: doc.tag, prerelease: false, draft: false, assets });
        }
        assert.ok(url.startsWith(base));
        const name = url.slice(base.length);
        if (name.endsWith(".zip")) assert.equal(name, selected);
        return new Response(name === "SHA256SUMS" ? sums : readFileSync(join(original, name)));
      });
      assert.deepEqual((await download()).provenance, doc);
      for (const other of RELEASE_HOSTS.filter((name) => name !== host)) {
        await assert.rejects(download(mismatchedSums(host, other)), (error) =>
          error.message.includes("SHA256SUMS") && error.message.includes(doc.targets[other].archive));
      }
    }
  });

  await t.test("verification rejects inconsistent checksum inventories and historical receipts", async () => {
    const { verifyRelease } = await import(modulePath("install-release"));
    const directory = mkdtempSync(join(temporary, "historical-"));
    for (const name of ["provenance.json", "RELEASE_NOTES.md", doc.targets.cursor.archive]) {
      cpSync(join(original, name), join(directory, name));
    }
    const checksums = join(directory, "SHA256SUMS");
    const lines = releaseSums.trimEnd().split("\n");
    writeFileSync(checksums, [...lines].reverse().join("\r\n"));
    assert.deepEqual(verifyRelease(directory, "cursor").provenance, doc);
    for (const invalid of [lines.slice(1), [...lines, lines[0]], [...lines, "malformed"],
      [...lines, `${sha256("extra")}  extra.zip`]]) {
      writeFileSync(checksums, invalid.join("\n"));
      assert.throws(() => verifyRelease(directory, "cursor"), /SHA256SUMS/);
    }
    for (const schema of [1, 2]) {
      const old = { ...doc, schema };
      old.receipt_sha256 = receiptForProvenance(old);
      const bytes = canonicalJson(old);
      writeFileSync(join(directory, "provenance.json"), bytes);
      writeFileSync(checksums, releaseSums.replace(sha256(canonicalJson(doc)), sha256(bytes)));
      assert.throws(() => verifyRelease(directory, "cursor"), /schema/);
    }
  });
  await t.test("Codex without a CLI requires confirmation of the active source", async () => {
    const { installRelease, verifyRelease } = await import(modulePath("install-release"));
    const home = join(temporary, "missing-cli");
    mkdirSync(home);
    const release = verifyRelease(original, "codex");
    const options = { home, runner: () => ({ error: { code: "ENOENT" } }) };
    const preview = installRelease(release, { ...options, dryRun: true });
    assert.equal(preview.local_source_confirmation_required, true);
    options.archiveSha256 = preview.archive_sha256;
    assert.throws(() => installRelease(release, options), /--confirm-local-source/);
    assert.equal(existsSync(preview.destination), false);
    assert.equal(installRelease(release, { ...options, confirmLocalSource: true }).status, "prepared");
  });

  for (const host of RELEASE_HOSTS) {
    await t.test(host, () => {
      const home = join(temporary, `home-${host}`);
      mkdirSync(home);
      const hostArgs = ["--host", host, "--home", home];
      let sharedConfig;
      if (host === "codex") hostArgs.push("--codex-bin", codexDriver(home));
      if (host === "opencode") {
        sharedConfig = join(home, ".config", "opencode", "opencode.json");
        mkdirSync(dirname(sharedConfig), { recursive: true });
        writeFileSync(sharedConfig, '{"skills":["/separate/skills"],"theme":"unrelated"}\n');
      }
      const firstScript = join(original, host, plugin, "skills", skill, "scripts", "install-release.mjs");
      const obsolete = cli(firstScript, temporary, ["--" + host + "-only", "--dry-run"]);
      assert.notEqual(obsolete.status, 0);
      assert.match(obsolete.stderr, /Unsupported argument/);
      const run = (script, directory, ...flags) => {
        const result = cli(script, temporary, [...hostArgs, "--release-dir", directory, ...flags]);
        assert.equal(result.status, 0, result.stderr);
        return JSON.parse(result.stdout);
      };

      if (sharedConfig) {
        const originalConfig = readFileSync(sharedConfig);
        const marketplace = `github:geldmacher/marketplace#main::path:opencode/${plugin}`;
        writeFileSync(sharedConfig, canonicalJson({ ...json(sharedConfig), plugins: [marketplace] }));
        const conflict = cli(firstScript, temporary, [...hostArgs, "--release-dir", original, "--dry-run"]);
        assert.notEqual(conflict.status, 0);
        assert.match(conflict.stderr, /registered from the Geldmacher Marketplace/);
        writeFileSync(sharedConfig, originalConfig);
      }

      if (host === "codex") {
        const state = join(home, "installed.json");
        for (const enabled of [true, false]) {
          const installed = [{ name: plugin, pluginId: plugin + "@geldmacher-marketplace", enabled }];
          writeFileSync(state, canonicalJson(installed));
          const conflict = cli(firstScript, temporary, [...hostArgs, "--release-dir", original, "--dry-run"]);
          assert.notEqual(conflict.status, 0);
          assert.match(conflict.stderr, /another marketplace.*codex plugin remove/);
          assert.deepEqual(json(state), installed);
          assert.equal(existsSync(join(home, ".agents", "plugins", "marketplace.json")), false);
        }
        rmSync(state);
      }
      const preview = run(firstScript, original, "--dry-run");
      assert.equal(preview.status, "preview");
      assert.equal(existsSync(preview.destination), false);
      if (sharedConfig) assert.equal(readFileSync(sharedConfig, "utf8"), '{"skills":["/separate/skills"],"theme":"unrelated"}\n');

      assert.match(preview.archive_sha256, /^[0-9a-f]{64}$/);
      assert.equal(preview.local_source_confirmation_required, host === "cursor");
      const sourceConfirmation = host === "cursor" ? ["--confirm-local-source"] : [];
      const withoutHash = cli(firstScript, temporary, [...hostArgs, "--release-dir", original, ...sourceConfirmation]);
      assert.notEqual(withoutHash.status, 0);
      assert.match(withoutHash.stderr, /requires --archive-sha256/);
      assert.equal(existsSync(preview.destination), false);
      if (host === "cursor") {
        const withoutSource = cli(firstScript, temporary, [
          ...hostArgs, "--release-dir", original, "--archive-sha256", preview.archive_sha256,
        ]);
        assert.notEqual(withoutSource.status, 0);
        assert.match(withoutSource.stderr, /Disable any active Marketplace copy/);
        assert.equal(existsSync(preview.destination), false);
        assert.equal(existsSync(dirname(preview.destination)), false);
      }
      const applyFlags = (archiveHash) => ["--archive-sha256", archiveHash, ...sourceConfirmation];
      const installed = run(firstScript, original, ...applyFlags(preview.archive_sha256));
      assert.equal(installed.status, "installed");
      assert.equal(json(join(installed.destination, releaseManifestPath(host))).version, "90.1.0");
      if (host === "codex") assert.equal(installed.native_installation, "verified");
      if (sharedConfig) {
        assert.equal(json(sharedConfig).theme, "unrelated");
        assert.ok(json(sharedConfig).skills.includes("/separate/skills"));
      }

      const installedScript = join(installed.destination, "skills", skill, "scripts", "install-release.mjs");
      const nextPreview = run(installedScript, next, "--dry-run");
      const state = join(dirname(installed.destination), `.${plugin}.release`);
      const checksums = join(state, "SHA256SUMS");
      const originalSums = readFileSync(checksums);
      const other = RELEASE_HOSTS.find((name) => name !== host);
      const inconsistent = mismatchedSums(host, other);
      writeFileSync(checksums, inconsistent);
      try {
        for (const [directory, flags] of [
          [original, applyFlags(preview.archive_sha256)],
          [next, ["--dry-run"]],
          [next, applyFlags(nextPreview.archive_sha256)],
        ]) {
          const result = cli(installedScript, temporary, [...hostArgs, "--release-dir", directory, ...flags]);
          assert.equal(result.status, 1);
          const failure = JSON.parse(result.stderr);
          assert.ok(failure.error.includes(doc.targets[other].archive));
          assert.equal(failure.previous_install_retained, true);
          assert.equal(readFileSync(checksums, "utf8"), inconsistent);
          assert.equal(json(join(installed.destination, releaseManifestPath(host))).version, "90.1.0");
        }
      } finally {
        writeFileSync(checksums, originalSums);
      }
      assert.equal(run(installedScript, original, ...applyFlags(preview.archive_sha256)).no_op, true);
      if (sharedConfig) {
        const command = join(dirname(sharedConfig), "commands", skill + ".md");
        const saved = readFileSync(command, "utf8");
        const edited = saved + "Local instructions.\n";
        const receipt = join(dirname(installed.destination), `.${plugin}.release`, "provenance.json");
        const before = [sharedConfig, receipt].map((path) => readFileSync(path));
        writeFileSync(command, edited);
        for (const flags of [["--dry-run"], applyFlags(nextPreview.archive_sha256)]) {
          const result = cli(installedScript, temporary, [...hostArgs, "--release-dir", next, ...flags]);
          assert.equal(result.status, 1);
          assert.match(result.stderr, /OpenCode command .* already exists/);
          assert.equal(readFileSync(command, "utf8"), edited);
          assert.deepEqual([sharedConfig, receipt].map((path) => readFileSync(path)), before);
          assert.equal(json(join(installed.destination, releaseManifestPath(host))).version, "90.1.0");
        }
        writeFileSync(command, saved);
      }
      const nextZip = join(next, assetName(host, "90.2.0"));
      const valid = readFileSync(nextZip);
      const invalid = Buffer.from(valid);
      invalid[0] ^= 1;
      writeFileSync(nextZip, invalid);
      try {
        const rejected = cli(installedScript, temporary, [
          ...hostArgs, "--release-dir", next, ...applyFlags(nextPreview.archive_sha256),
        ]);
        assert.notEqual(rejected.status, 0);
        assert.match(rejected.stderr, /SHA-256 mismatch/);
        assert.equal(json(join(installed.destination, releaseManifestPath(host))).version, "90.1.0");
      } finally {
        writeFileSync(nextZip, valid);
      }

      if (host === "cursor") {
        const manifestPath = join(installed.destination, releaseManifestPath(host));
        const installedManifest = readFileSync(manifestPath);
        try {
          writeFileSync(manifestPath, canonicalJson({ ...json(manifestPath), version: "90.1.0+local.cursor.fixture" }));
          assert.match(cli(installedScript, temporary, [...hostArgs, "--release-dir", next, "--dry-run"]).stderr, /local build/);
          const rejected = cli(installedScript, temporary, [
          ...hostArgs, "--release-dir", next, ...applyFlags(nextPreview.archive_sha256),
        ]);
          assert.notEqual(rejected.status, 0);
          assert.equal(json(manifestPath).version, "90.1.0+local.cursor.fixture");
        } finally {
          writeFileSync(manifestPath, installedManifest);
        }
      }

      if (host === "cursor") {
        const retained = join(temporary, "retained-preview");
        renameSync(next, retained);
        renameSync(original, next);
        try {
          const rejected = cli(installedScript, temporary, [
            ...hostArgs, "--release-dir", next, ...applyFlags(nextPreview.archive_sha256),
          ]);
          assert.notEqual(rejected.status, 0);
          assert.match(rejected.stderr, /Selected archive differs from the preview/);
          assert.equal(json(join(installed.destination, releaseManifestPath(host))).version, "90.1.0");
        } finally {
          renameSync(next, original);
          renameSync(retained, next);
        }
      }

      const updated = run(installedScript, next, ...applyFlags(nextPreview.archive_sha256));
      assert.equal(updated.version, "90.2.0");
      if (sharedConfig) {
        const command = join(dirname(sharedConfig), "commands", skill + ".md");
        assert.match(readFileSync(command, "utf8"), /Release 90\.2\.0\./);
      }
      assert.equal(updated.previous_version, "90.1.0");
      assert.equal(json(join(installed.destination, releaseManifestPath(host))).version, "90.2.0");
      assert.equal(run(installedScript, next, ...applyFlags(nextPreview.archive_sha256)).no_op, true);
      function blocked(directory, flags, reason) {
        const result = cli(firstScript, temporary, [...hostArgs, "--release-dir", directory, ...flags]);
        assert.notEqual(result.status, 0);
        assert.match(result.stderr, reason);
        if (existsSync(installed.destination)) assert.equal(json(join(installed.destination, releaseManifestPath(host))).version, "90.2.0");
      }
      blocked(original, ["--dry-run"], /Downgrades/);
      blocked(original, applyFlags(preview.archive_sha256), /Downgrades/);
      blocked(original, [...applyFlags(preview.archive_sha256), "--replace-existing"], /Unsupported argument/);
      const notes = join(state, "RELEASE_NOTES.md");
      const parked = join(temporary, `parked-${host}`);
      for (const path of [notes, state, installed.destination]) {
        renameSync(path, parked);
        blocked(next, ["--dry-run"], /one-time clean reinstall/);
        blocked(next, applyFlags(nextPreview.archive_sha256), /one-time clean reinstall/);
        assert.equal(existsSync(path), false);
        renameSync(parked, path);
      }
      const receipt = join(state, "provenance.json");
      const before = readFileSync(receipt);
      const sums = readFileSync(checksums, "utf8");
      for (const schema of [1, 2]) {
        const old = { ...JSON.parse(before), schema };
        old.receipt_sha256 = receiptForProvenance(old);
        const bytes = canonicalJson(old);
        writeFileSync(receipt, bytes);
        writeFileSync(checksums, sums.replace(sha256(before), sha256(bytes)));
        blocked(next, applyFlags(nextPreview.archive_sha256), /Unsupported provenance.json schema/);
        assert.equal(readFileSync(receipt, "utf8"), bytes);
      }
      const changedSource = JSON.parse(before);
      changedSource.source.commit_sha = "d".repeat(40);
      changedSource.receipt_sha256 = receiptForProvenance(changedSource);
      const replacement = canonicalJson(changedSource);
      writeFileSync(receipt, replacement);
      writeFileSync(checksums, sums.replace(sha256(before), sha256(replacement)));
      blocked(next, applyFlags(nextPreview.archive_sha256), /changed at the same version/);
      assert.equal(readFileSync(receipt, "utf8"), replacement);
      writeFileSync(receipt, before);
      writeFileSync(checksums, sums);
      const extra = join(state, "personal.txt");
      writeFileSync(extra, "keep");
      blocked(next, applyFlags(nextPreview.archive_sha256), /Unexpected files/);
      assert.equal(readFileSync(extra, "utf8"), "keep");
      rmSync(extra);
      const changed = join(installed.destination, "personal.txt");
      writeFileSync(changed, "preserve");
      blocked(next, applyFlags(nextPreview.archive_sha256), /locally modified/);
      assert.equal(readFileSync(changed, "utf8"), "preserve");
      rmSync(changed);
      assert.equal(existsSync(join(installed.destination, "skills", "install-release")), false);
      assert.equal(existsSync(join(installed.destination, "commands", "install-release.md")), false);
      assert.equal(existsSync(join(installed.destination, "skills", "install-new-release-from-repo")), false);
      assert.equal(existsSync(join(dirname(installedScript), "upgrade-from-schema1.mjs")), false);
      assert.equal(run(installedScript, next, ...applyFlags(nextPreview.archive_sha256)).version, "90.2.0");
      if (host === "opencode") {
        const shared = join(dirname(sharedConfig), "commands", "optional.md");
        const unrelated = join(dirname(sharedConfig), "commands", "other.md");
        writeFileSync(unrelated, "user command");
        const removed = fixtureRelease(temporary, built, "90.3.0");
        const removal = run(installedScript, removed, "--dry-run");
        assert.equal(readFileSync(shared, "utf8"), "Load optional for 90.2.0.\n");
        run(installedScript, removed, ...applyFlags(removal.archive_sha256));
        assert.equal(existsSync(join(installed.destination, "skills", "optional")), false);
        assert.equal(existsSync(shared), false);
        assert.equal(run(installedScript, removed, ...applyFlags(removal.archive_sha256)).no_op, true);
        const returned = fixtureRelease(temporary, built, "90.4.0", { extraSkill: true });
        const preview = run(installedScript, returned, "--dry-run");
        run(installedScript, returned, ...applyFlags(preview.archive_sha256));
        assert.equal(readFileSync(shared, "utf8"), "Load optional for 90.4.0.\n");
        assert.equal(readFileSync(unrelated, "utf8"), "user command");

        // Keep the main command identical so each attempt changes only optional.md.
        const pending = join(dirname(sharedConfig), `.${plugin}.pending-commands.json`);
        for (const [version, operation] of [["90.5.0", "replace"], ["90.6.0", "remove"]]) {
          const interrupted = fixtureRelease(temporary, built, version, {
            extraSkill: operation === "replace", commandVersion: "90.4.0",
          });
          const before = readFileSync(shared, "utf8");
          const packaged = join(installed.destination, "commands", "optional.md");
          const digest = run(installedScript, interrupted, "--dry-run").archive_sha256;
          const args = [...hostArgs, "--release-dir", interrupted];
          if (process.platform !== "win32" && process.getuid() !== 0) {
            const mode = statSync(dirname(shared)).mode & 0o777;
            chmodSync(dirname(shared), 0o555);
            try {
              for (const flags of [["--dry-run"], applyFlags(digest)]) {
                const denied = cli(installedScript, temporary, [...args, ...flags]);
                assert.equal(denied.status, 1);
                assert.match(denied.stderr, /Restore write access/);
                assert.equal(JSON.parse(denied.stderr).previous_install_retained, true);
                assert.equal(readFileSync(shared, "utf8"), before);
                assert.equal(readFileSync(packaged, "utf8"), before);
                assert.equal(existsSync(pending), false);
              }
            } finally {
              chmodSync(dirname(shared), mode);
            }
          }
          // Force a late failure after the package and its evidence have both been replaced.
          const fault = join(temporary, `deny-${operation}.mjs`);
          writeFileSync(fault, `
            import fs from "node:fs";
            import { syncBuiltinESMExports } from "node:module";
            const target = ${JSON.stringify(realpathSync(shared))};
            const method = ${JSON.stringify(operation === "replace" ? "renameSync" : "rmSync")};
            const original = fs[method];
            fs[method] = (...args) => {
              if (args[method === "renameSync" ? 1 : 0] === target) throw new Error("test write denied");
              return original(...args);
            };
            syncBuiltinESMExports();
          `);
          const failed = cli("--import", temporary, [pathToFileURL(fault).href, installedScript, ...args, ...applyFlags(digest)]);
          assert.equal(failed.status, 1);
          assert.match(failed.stderr, /test write denied/);
          assert.equal(JSON.parse(failed.stderr).release_evidence_replaced, true);
          assert.deepEqual(json(pending), ["optional.md"]);
          if (operation === "remove") assert.equal(existsSync(packaged), false);
          else assert.equal(readFileSync(packaged, "utf8"), `Load optional for ${version}.\n`);
          for (const flags of [["--dry-run"], applyFlags(digest)]) {
            const retry = cli(installedScript, temporary, [...args, ...flags]);
            assert.equal(retry.status, 1);
            assert.match(retry.stderr, /incomplete.*optional\.md.*move/i);
          }
          assert.equal(readFileSync(shared, "utf8"), before);
          renameSync(shared, join(temporary, `verified-previous-${operation}.md`));
          const retry = run(installedScript, interrupted, "--dry-run");
          assert.equal(retry.archive_sha256, digest);
          assert.equal(run(installedScript, interrupted, ...applyFlags(digest)).no_op, false);
          assert.equal(existsSync(pending), false);
          if (operation === "remove") assert.equal(existsSync(shared), false);
          else assert.equal(readFileSync(shared, "utf8"), `Load optional for ${version}.\n`);
          assert.equal(run(installedScript, interrupted, ...applyFlags(digest)).no_op, true);
        }
        const reused = fixtureRelease(temporary, built, "90.7.0", { extraSkill: true });
        run(installedScript, reused, ...applyFlags(run(installedScript, reused, "--dry-run").archive_sha256));
        assert.equal(readFileSync(shared, "utf8"), "Load optional for 90.7.0.\n");
        assert.equal(readFileSync(unrelated, "utf8"), "user command");
      }
    });
  }
});

test("OpenCode rechecks retired commands and restores their bytes and modes on failure", async (t) => {
  const { applyOpenCodeChanges, openCodePaths, planOpenCodeChanges, rollbackOpenCodeChanges } =
    await import(modulePath("opencode-config"));
  const home = realpathSync(mkdtempSync(join(tmpdir(), "opencode-retired-")));
  t.after(() => rmSync(home, { force: true, recursive: true }));
  const paths = openCodePaths(home, plugin);
  mkdirSync(join(paths.packageDir, "commands"), { recursive: true });
  mkdirSync(join(paths.packageDir, ".opencode-plugin"));
  writeFileSync(join(paths.packageDir, ".opencode-plugin", "plugin.json"), JSON.stringify({ name: plugin }));
  mkdirSync(paths.commands);
  const retired = join(paths.commands, "retired.md");
  const current = join(paths.commands, "current.md");
  const original = "Previously installed\n";
  writeFileSync(join(paths.packageDir, "commands", "retired.md"), original);
  writeFileSync(retired, original);
  chmodSync(retired, 0o640);
  const plan = planOpenCodeChanges({
    home, plugin, env: {}, commandSources: [{ name: "current.md", text: "Current\n" }],
  });
  const applied = {};
  assert.throws(() => applyOpenCodeChanges(plan, applied, {
    afterCommands() {
      assert.equal(existsSync(retired), false);
      throw new Error("late failure");
    },
  }), /late failure/);
  rollbackOpenCodeChanges(applied, { home, plugin });
  assert.equal(readFileSync(retired, "utf8"), original);
  if (process.platform !== "win32") assert.equal(statSync(retired).mode & 0o777, 0o640);
  assert.equal(existsSync(current), false);
  assert.throws(() => applyOpenCodeChanges(plan, applied, {
    afterConfig() { writeFileSync(retired, "concurrent edit"); },
  }), /changed concurrently/);
  rollbackOpenCodeChanges(applied, { home, plugin });
  assert.equal(readFileSync(retired, "utf8"), "concurrent edit");
  assert.equal(existsSync(paths.config), false);
  assert.equal(existsSync(current), false);
});

test("a failed OpenCode command write restores prior shared configuration from memory", async (t) => {
  const { applyOpenCodeChanges, openCodeCommand, planOpenCodeChanges, rollbackOpenCodeChanges } =
    await import(modulePath("opencode-config"));
  const home = mkdtempSync(join(tmpdir(), "geldmacher-release-opencode-failure-"));
  t.after(() => rmSync(home, { force: true, recursive: true }));
  const config = join(home, ".config", "opencode", "opencode.json");
  mkdirSync(dirname(config), { recursive: true });
  const unrelated = '{"skills":["/external/skills"],"theme":"unrelated"}\n';
  writeFileSync(config, unrelated);
  const plan = planOpenCodeChanges({
    home, plugin, env: {},
    commandSources: [{ name: `${skill}.md`, text: openCodeCommand(skill, "Installer fixture") }],
  });

  const concurrentFile = plan.commands.files[0].destination;
  const applied = {};
  assert.throws(() => applyOpenCodeChanges(plan, applied, {
    afterConfig() {
      mkdirSync(dirname(concurrentFile), { recursive: true });
      writeFileSync(concurrentFile, "Independent concurrent edit");
    },
  }), /changed/);
  assert.notEqual(readFileSync(config, "utf8"), unrelated);
  rollbackOpenCodeChanges(applied, { home, plugin });
  assert.equal(readFileSync(config, "utf8"), unrelated);
  assert.equal(readFileSync(concurrentFile, "utf8"), "Independent concurrent edit");
});

test("OpenCode restores every uncontested file after a late registration failure", async (t) => {
  const { applyOpenCodeChanges, openCodePaths, planOpenCodeChanges, rollbackOpenCodeChanges } =
    await import(modulePath("opencode-config"));
  const scenarios = [
    ["first command", ["a.md"]],
    ["middle command", ["b.md"]],
    ["last command", ["d.md"]],
    ["config and multiple commands", ["opencode.json", "a.md", "c.md"]],
  ];
  for (const [label, conflicts] of scenarios) await t.test(label, (t) => {
    const home = realpathSync(mkdtempSync(join(tmpdir(), "opencode-recovery-")));
    t.after(() => rmSync(home, { force: true, recursive: true }));
    const paths = openCodePaths(home, plugin);
    mkdirSync(paths.commands, { recursive: true });
    mkdirSync(join(paths.packageDir, "commands"), { recursive: true });
    mkdirSync(join(paths.packageDir, ".opencode-plugin"));
    writeFileSync(join(paths.packageDir, ".opencode-plugin", "plugin.json"), JSON.stringify({ name: plugin }));
    const config = '{"skills":["/external/skills"],"theme":"original"}\n';
    writeFileSync(paths.config, config);
    const previous = new Map([[paths.config, config]]);
    const commands = ["a.md", "b.md", "c.md", "d.md"];
    for (const name of ["b.md", "c.md"]) {
      const bytes = `Previous ${name}\n`;
      const path = join(paths.commands, name);
      writeFileSync(join(paths.packageDir, "commands", name), bytes);
      writeFileSync(path, bytes);
      previous.set(path, bytes);
    }
    for (const path of previous.keys()) chmodSync(path, 0o640);
    const plan = planOpenCodeChanges({
      home, plugin, env: {}, commandSources: commands.map((name) => ({ name, text: `Updated ${name}\n` })),
    });
    const applied = {};
    const edited = conflicts.map((name) => name === "opencode.json" ? paths.config : join(paths.commands, name));
    assert.throws(() => applyOpenCodeChanges(plan, applied, {
      afterCommands() {
        for (const path of edited) writeFileSync(path, path === paths.config ? '{"theme":"user"}' : "User edit");
        throw new Error("late registration failure");
      },
    }), /late registration failure/);
    assert.equal(applied.writes.length, commands.length + 1);
    let failure;
    try { rollbackOpenCodeChanges(applied, { home, plugin }); } catch (error) { failure = error; }
    for (const { path } of applied.writes) {
      if (edited.includes(path)) {
        assert.equal(readFileSync(path, "utf8"), path === paths.config ? '{"theme":"user"}' : "User edit");
      } else if (previous.has(path)) {
        assert.equal(readFileSync(path, "utf8"), previous.get(path));
        if (process.platform !== "win32") assert.equal(statSync(path).mode & 0o777, 0o640);
      } else {
        assert.equal(existsSync(path), false, path);
      }
    }
    assert.ok(failure instanceof AggregateError);
    assert.equal(failure.errors.length, edited.length);
    for (const path of edited) assert.ok(failure.errors.some((error) => error.message.includes(path)));
  });
});
