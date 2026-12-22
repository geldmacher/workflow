import { randomUUID } from "node:crypto";
import { accessSync, chmodSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { assertPath } from "./codex-install.mjs";
import { PLUGIN_NAME } from "./release-format.mjs";

export const OPENCODE_COMPATIBILITY = "2.1.2";

function slash(path) {
  return path.split(sep).join("/");
}

function isInside(base, candidate) {
  const item = relative(resolve(base), resolve(candidate));
  return item === "" || (item !== ".." && !item.startsWith(`..${sep}`) && !item.startsWith(sep));
}

function lstatExists(path) {
  try {
    lstatSync(path);
    return true;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

function assertRegular(path, label) {
  if (!lstatExists(path)) return;
  const stat = lstatSync(path);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error(`${label} is not a regular file: ${path}`);
}

export function readSharedFile(home, path) {
  assertPath(home, path);
  assertRegular(path, "Shared configuration file");
  if (!lstatExists(path)) return { bytes: null, mode: null };
  return { bytes: readFileSync(path), mode: lstatSync(path).mode & 0o777 };
}

function sameBytes(current, expected) {
  return current === null ? expected === null : expected !== null && current.equals(expected);
}

export function assertUnchanged(home, path, expected) {
  const current = readSharedFile(home, path);
  if (!sameBytes(current.bytes, expected.bytes) || (process.platform !== "win32" && current.mode !== expected.mode)) {
    throw new Error(`Shared configuration file changed concurrently; current file preserved: ${path}`);
  }
}

function assertSharedPaths(home, paths) {
  for (const path of [paths.config, paths.configComments, paths.commands]) assertPath(home, path);
}

function copyJsonString(text, index) {
  const start = index;
  index += 1;
  while (index < text.length) {
    if (text[index] === "\\") {
      index += 2;
      continue;
    }
    if (text[index] === "\"") return { end: index + 1, value: text.slice(start, index + 1) };
    index += 1;
  }
  return { end: text.length, value: text.slice(start) };
}

function stripJsonc(text) {
  const source = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  let out = "";
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "\"") {
      const copied = copyJsonString(source, index);
      out += copied.value;
      index = copied.end - 1;
      continue;
    }
    if (source[index] === "/" && source[index + 1] === "/") {
      index += 2;
      while (index < source.length && source[index] !== "\n" && source[index] !== "\r") index += 1;
      index -= 1;
      continue;
    }
    if (source[index] === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2);
      if (end < 0) throw new Error("unclosed comment");
      index = end + 1;
      continue;
    }
    out += source[index];
  }
  return stripTrailingCommas(out);
}

function stripTrailingCommas(text) {
  let out = "";
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "\"") {
      const copied = copyJsonString(text, index);
      out += copied.value;
      index = copied.end - 1;
      continue;
    }
    if (text[index] === ",") {
      let next = index + 1;
      while (next < text.length && " \t\n\r".includes(text[next])) next += 1;
      if (text[next] === "}" || text[next] === "]") continue;
    }
    out += text[index];
  }
  return out;
}

export function parseOpenCodeJsonc(text, label = "OpenCode config") {
  try {
    return JSON.parse(stripJsonc(String(text)));
  } catch {
    throw new Error(`invalid OpenCode JSONC: ${label}`);
  }
}

const commandOwner = `<!-- ${PLUGIN_NAME}:opencode-command -->`;

export function openCodeCommand(name, description) {
  return `---\ndescription: ${JSON.stringify(description)}\n---\n\n${commandOwner}\n\nLoad the \`${name}\` skill and apply it to the current request.\n\n$ARGUMENTS\n`;
}

function isOwnOpenCodeCommand(name, bytes, home, packageRoot, installedNames) {
  // A generated header survives user edits. Only the installed bytes prove ownership.
  if (!installedNames.includes(name)) return false;
  const installed = readSharedFile(home, join(packageRoot, "commands", name)).bytes;
  return installed !== null && installed.equals(bytes);
}

export function openCodePaths(home, plugin) {
  const configDir = join(resolve(home), ".config", "opencode");
  return {
    configDir,
    packageDir: join(configDir, plugin),
    config: join(configDir, "opencode.json"),
    configComments: join(configDir, "opencode.jsonc"),
    commands: join(configDir, "commands"),
    pending: join(configDir, `.${plugin}.pending-commands.json`),
  };
}

export function openCodeSkillsPath(home, plugin) {
  return slash(resolve(openCodePaths(home, plugin).packageDir, "skills"));
}

export function assertStandardOpenCodeConfig(home, env = process.env) {
  const supported = resolve(home, ".config", "opencode");
  const configured = resolve(env.OPENCODE_CONFIG_DIR ?? join(env.XDG_CONFIG_HOME || join(resolve(home), ".config"), "opencode"));
  if (configured !== supported) {
    const variable = env.OPENCODE_CONFIG_DIR !== undefined ? "OPENCODE_CONFIG_DIR" : "XDG_CONFIG_HOME";
    throw new Error(`unsupported OpenCode configuration directory from ${variable}: ${configured}; local deployment supports ${supported}`);
  }
}

export function expandOpenCodePath(entry, home) {
  const text = String(entry).replaceAll("\\", "/");
  const expanded = text.startsWith("~/") ? slash(resolve(home, text.slice(2))) : slash(resolve(text));
  return expanded;
}

function readJsonDocument(home, path) {
  const file = readSharedFile(home, path);
  if (file.bytes === null) return { ...file, document: null };
  let document;
  try {
    document = JSON.parse(file.bytes.toString("utf8"));
  } catch {
    throw new Error(`invalid OpenCode JSON: ${path}`);
  }
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    throw new Error(`OpenCode config must be a JSON object: ${path}`);
  }
  return { ...file, document };
}

function readJsoncDocument(home, path) {
  const file = readSharedFile(home, path);
  if (file.bytes === null) return { ...file, document: null };
  const document = parseOpenCodeJsonc(file.bytes.toString("utf8"), path);
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    throw new Error(`OpenCode config must be a JSON object: ${path}`);
  }
  return { ...file, document };
}

export function openCodeSkillRegistered(document, skillsPath, home) {
  return Array.isArray(document?.skills) && document.skills.some((entry) => typeof entry === "string" && expandOpenCodePath(entry, home) === skillsPath);
}

export function updateOpenCodeDocument(document, skillsPath, home = undefined) {
  if (document !== null && (typeof document !== "object" || Array.isArray(document))) {
    throw new Error("OpenCode config must be a JSON object");
  }
  const next = document === null ? { $schema: "https://opencode.ai/config.json" } : structuredClone(document);
  if (next.skills === undefined) next.skills = [];
  if (!Array.isArray(next.skills) || next.skills.some((entry) => typeof entry !== "string")) {
    throw new Error("OpenCode skills entries must be strings");
  }
  const present = next.skills.some((entry) => entry === skillsPath || (home !== undefined && expandOpenCodePath(entry, home) === skillsPath));
  if (!present) next.skills = [...next.skills, skillsPath];
  return next;
}

function jsonBytes(document) {
  return Buffer.from(`${JSON.stringify(document, null, 2)}\n`);
}

export function atomicWrite(home, path, bytes, expected, mode = expected.mode ?? 0o600) {
  assertPath(home, path);
  mkdirSync(dirname(path), { recursive: true });
  const temporary = join(dirname(path), `.${basename(path)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, bytes, { mode: 0o600, flag: "wx" });
    chmodSync(temporary, mode);
    assertUnchanged(home, path, expected);
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function rememberOriginal(file) {
  return { path: file.path, existed: file.existed, bytes: file.bytes, mode: file.mode ?? null };
}

export function commandSourcesFromPackage(packageRoot) {
  const directory = join(packageRoot, "commands");
  if (!existsSync(directory)) throw new Error("OpenCode package is missing commands");
  const names = readdirSync(directory).filter((name) => name.endsWith(".md")).sort();
  if (names.length === 0) throw new Error("OpenCode package is missing commands");
  return names.map((name) => ({ name, text: readFileSync(join(directory, name), "utf8") }));
}

export function commandSourcesFromEntries(entries) {
  return entries
    .filter((entry) => /^commands\/[^/]+\.md$/.test(entry.relativePath))
    .map((entry) => ({ name: entry.relativePath.slice("commands/".length), text: entry.bytes.toString("utf8") }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

// A replaced package no longer proves ownership of retired commands. Keep only
// their names until registration succeeds. A pending name never authorizes deletion.
export function checkPendingOpenCodeCommands(home, plugin) {
  const paths = openCodePaths(home, plugin);
  const pending = readSharedFile(home, paths.pending);
  if (pending.bytes === null) return null;
  const invalid = () => new Error(`Invalid pending OpenCode commands. Inspect ${paths.pending} before retrying.`);
  let names;
  try { names = JSON.parse(pending.bytes.toString("utf8")); } catch { throw invalid(); }
  if (!Array.isArray(names) || !names.length || !names.every((name) =>
    typeof name === "string" && name.endsWith(".md") && basename(name) === name && !name.includes(".."))) throw invalid();
  const unresolved = [];
  for (const name of names) {
    const destination = join(paths.commands, name);
    const current = readSharedFile(home, destination);
    if (current.bytes === null) continue;
    const installed = readSharedFile(home, join(paths.packageDir, "commands", name));
    if (!sameBytes(current.bytes, installed.bytes)) unresolved.push(destination);
  }
  if (unresolved.length) {
    throw new Error(`Incomplete OpenCode registration for ${plugin}. Inspect ${unresolved.join(", ")}. Verify ownership, save edits and move only confirmed previous plugin commands outside the commands directory. Stop if unsure. Preview and retry the current version.`);
  }
  return pending;
}

export function beginOpenCodeSwap(plan) {
  if (!plan.commands.retiring) return;
  const changed = plan.commands.files.filter((file) => file.change && file.currentBytes !== null);
  const bytes = jsonBytes(changed.map((file) => file.name));
  atomicWrite(plan.home, plan.paths.pending, bytes, plan.pending ?? { bytes: null, mode: null }, 0o600);
  plan.pending = { bytes, mode: 0o600 };
}

export function finishOpenCodeRegistration(plan) {
  if (!plan.pending) return;
  if (!openCodeCommandsCurrent(plan)) throw new Error("OpenCode commands changed during registration");
  assertUnchanged(plan.home, plan.paths.pending, plan.pending);
  rmSync(plan.paths.pending);
}

export function planOpenCodeChanges({ home, plugin, commandSources, env = process.env, createdAt } = {}) {
  assertStandardOpenCodeConfig(home, env);
  if (!Array.isArray(commandSources) || commandSources.length === 0) throw new Error("OpenCode package is missing commands");
  const paths = openCodePaths(home, plugin);
  assertSharedPaths(home, paths);
  const skillsPath = openCodeSkillsPath(home, plugin);
  const json = readJsonDocument(home, paths.config);
  const jsonc = readJsoncDocument(home, paths.configComments);
  const marketplaceSuffix = `::path:opencode/${plugin}`;
  if ([json.document, jsonc.document].some((document) => {
    const plugins = document?.plugins;
    return Array.isArray(plugins) && plugins.some((entry) => {
      const source = Array.isArray(entry) ? entry[0] : entry;
      return typeof source === "string" && source.startsWith("github:geldmacher/marketplace")
        && source.endsWith(marketplaceSuffix);
    });
  })) {
    throw new Error(`${plugin} is registered from the Geldmacher Marketplace; disable that copy before using a GitHub release`);
  }
  const registered = openCodeSkillRegistered(json.document, skillsPath, home) || openCodeSkillRegistered(jsonc.document, skillsPath, home);
  const bytes = registered ? null : jsonBytes(updateOpenCodeDocument(json.document, skillsPath, home));
  // Capture removals while the previous package still proves command ownership.
  assertPath(home, paths.packageDir);
  const installedNames = ownedOpenCodeCommands(paths.packageDir, plugin).names;
  const pending = checkPendingOpenCodeCommands(home, plugin);
  const desired = new Map(commandSources.map(({ name, text }) => [name, Buffer.from(text)]));
  const names = new Set([...desired.keys(), ...installedNames]);
  const files = Array.from(names, (name) => {
    const destination = join(paths.commands, name);
    const { bytes: currentBytes, mode } = readSharedFile(home, destination);
    const nextBytes = desired.get(name) ?? null;
    const change = !sameBytes(currentBytes, nextBytes);
    if (change && currentBytes !== null && !isOwnOpenCodeCommand(name, currentBytes, home, paths.packageDir, installedNames)) {
      throw new Error(`OpenCode command ${name} already exists and does not belong to ${PLUGIN_NAME}`);
    }
    return { name, destination, nextBytes, currentBytes, mode, change };
  });
  const retiring = files.some((file) => file.change && file.nextBytes === null);
  if (retiring) {
    // Fail before replacing the package when the command directory is already read-only.
    try { accessSync(paths.commands, constants.W_OK); } catch (error) {
      throw new Error(`Cannot retire OpenCode commands. Restore write access to ${paths.commands} and retry. ${error.message}`, { cause: error });
    }
  }
  return {
    home,
    plugin,
    pending,
    createdAt: createdAt || new Date().toISOString(),
    skillsPath,
    paths,
    config: { change: bytes !== null, registered, originalBytes: json.bytes, mode: json.mode, bytes },
    commands: { change: files.some((file) => file.change), files, retiring },
  };
}

export function openCodeCommandsCurrent(plan) {
  return plan.commands.files.every(({ destination, nextBytes }) => {
    const { bytes } = readSharedFile(plan.home, destination);
    return sameBytes(bytes, nextBytes);
  });
}

export function applyOpenCodeChanges(plan, applied, hooks = {}) {
  const files = [];
  if (plan.config.change) {
    files.push({
      kind: "opencode-config",
      path: plan.paths.config,
      existed: plan.config.originalBytes !== null,
      bytes: plan.config.originalBytes,
      mode: plan.config.mode,
      nextBytes: plan.config.bytes,
    });
  }
  for (const file of plan.commands.files.filter((item) => item.change)) {
    files.push({
      kind: "opencode-command",
      path: file.destination,
      existed: file.currentBytes !== null,
      bytes: file.currentBytes,
      mode: file.mode,
      nextBytes: file.nextBytes,
    });
  }
  for (const file of files) assertUnchanged(plan.home, file.path, file);
  applied.originals = files.map(rememberOriginal);
  applied.writes = [];
  const write = (file) => {
    const mode = file.nextBytes === null ? null : file.mode ?? 0o600;
    if (file.nextBytes === null) {
      assertUnchanged(plan.home, file.path, file);
      rmSync(file.path);
    } else {
      atomicWrite(plan.home, file.path, file.nextBytes, file, mode);
    }
    applied.writes.push({ path: file.path, bytes: file.nextBytes, mode });
  };
  if (plan.config.change) write(files[0]);
  if (hooks.afterConfig) hooks.afterConfig();
  for (const file of files.filter((item) => item.kind === "opencode-command")) write(file);
  if (hooks.afterCommands) hooks.afterCommands();
  if (!openCodeCommandsCurrent(plan)) throw new Error("OpenCode commands changed during registration");
}

export function rollbackOpenCodeChanges(applied, { home, plugin }) {
  const writes = applied?.writes ?? [];
  if (!writes.length) return;
  const originals = new Map((applied.originals ?? []).map((file) => [file.path, file]));
  const paths = openCodePaths(home, plugin);
  const failures = [];
  for (const written of writes) {
    try {
      const original = originals.get(written.path);
      if (!original) throw new Error(`OpenCode in-memory restore is missing original bytes: ${written.path}`);
      const target = resolve(written.path);
      if (target !== paths.config && !isInside(paths.commands, target)) {
        throw new Error(`OpenCode restore target is outside the shared config: ${written.path}`);
      }
      if (!isInside(home, target)) throw new Error(`OpenCode restore target is outside the selected home: ${target}`);
      assertUnchanged(home, target, written);
      if (original.existed) {
        if (original.bytes === null || original.bytes === undefined) throw new Error(`OpenCode in-memory restore is missing original bytes: ${target}`);
        atomicWrite(home, target, original.bytes, written, original.mode ?? 0o600);
      } else if (lstatExists(target)) rmSync(target, { force: true });
    } catch (error) {
      // A conflict belongs to this file only. Finish the other restores before reporting it.
      failures.push(error);
    }
  }
  if (failures.length) {
    throw new AggregateError(failures, failures.map((error) => error.message).join("\n"));
  }
}

function ownedOpenCodeCommands(packageRoot, plugin) {
  if (!lstatExists(packageRoot)) return { present: false, names: [] };
  const stat = lstatSync(packageRoot);
  if (stat.isSymbolicLink()) throw new Error(`OpenCode package is a symlink: ${packageRoot}`);
  if (!stat.isDirectory()) throw new Error(`OpenCode package is not a directory: ${packageRoot}`);
  const manifestPath = join(packageRoot, ".opencode-plugin", "plugin.json");
  assertPath(packageRoot, manifestPath);
  if (!existsSync(manifestPath)) throw new Error(`OpenCode package has no plugin manifest: ${packageRoot}`);
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (manifest.name !== plugin) throw new Error(`OpenCode package belongs to ${manifest.name || "<unknown>"}`);
  const sourceDir = join(packageRoot, "commands");
  if (!lstatExists(sourceDir)) return { present: true, names: [] };
  const commandStat = lstatSync(sourceDir);
  if (commandStat.isSymbolicLink() || !commandStat.isDirectory()) throw new Error(`OpenCode package commands are not a directory: ${sourceDir}`);
  const names = readdirSync(sourceDir).filter((name) => name.endsWith(".md")).sort();
  for (const name of names) {
    if (basename(name) !== name || name.includes("..")) throw new Error(`OpenCode command name is not safe: ${name}`);
  }
  return { present: true, names };
}

export function uninstallOpenCodeDeployment({ plugin, home, env = process.env } = {}) {
  if (!plugin || typeof plugin !== "string") throw new Error("OpenCode uninstall requires a plugin name");
  assertStandardOpenCodeConfig(home, env);
  const paths = openCodePaths(home, plugin);
  assertSharedPaths(home, paths);
  assertPath(home, paths.packageDir);
  const skillsPath = openCodeSkillsPath(home, plugin);
  const owned = ownedOpenCodeCommands(paths.packageDir, plugin);
  checkPendingOpenCodeCommands(home, plugin);
  const json = readJsonDocument(home, paths.config);
  const jsonc = readJsoncDocument(home, paths.configComments);
  const removed = [];
  let nextBytes = null;
  if (json.document !== null && Array.isArray(json.document.skills)) {
    if (json.document.skills.some((entry) => typeof entry !== "string")) throw new Error("OpenCode skills entries must be strings");
    const skills = json.document.skills.filter((entry) => {
      const match = entry === skillsPath || expandOpenCodePath(entry, home) === skillsPath;
      if (match) removed.push(entry);
      return !match;
    });
    if (removed.length) {
      const next = structuredClone(json.document);
      next.skills = skills;
      nextBytes = jsonBytes(next);
    }
  }
  const commands = [];
  for (const name of owned.names) {
    const destination = join(paths.commands, name);
    const { bytes, mode } = readSharedFile(home, destination);
    if (bytes === null) continue;
    if (!isOwnOpenCodeCommand(name, bytes, home, paths.packageDir, owned.names)) continue;
    commands.push({ name, destination, bytes, mode });
  }
  const files = [];
  if (nextBytes !== null) files.push({ path: paths.config, existed: true, bytes: json.bytes, mode: json.mode, nextBytes });
  for (const file of commands) files.push({ path: file.destination, existed: true, bytes: file.bytes, mode: file.mode, remove: true });
  const result = {
    plugin,
    no_op: false,
    opencode: {
      config: paths.config,
      skills: skillsPath,
      skills_removed: removed,
      commands_removed: commands.map((file) => file.name),
      package_removed: owned.present,
      jsonc_registered: openCodeSkillRegistered(jsonc.document, skillsPath, home),
    },
  };
  if (!files.length && !owned.present) return { ...result, no_op: true };
  for (const file of files) assertUnchanged(home, file.path, file);
  const applied = { originals: files.map(rememberOriginal), writes: [] };
  try {
    if (nextBytes !== null) {
      atomicWrite(home, paths.config, nextBytes, json, json.mode ?? 0o600);
      applied.writes.push({ path: paths.config, bytes: nextBytes, mode: json.mode ?? 0o600 });
    }
    for (const file of commands) {
      assertUnchanged(home, file.destination, file);
      rmSync(file.destination, { force: true });
      applied.writes.push({ path: file.destination, bytes: null, mode: null });
    }
    if (owned.present) rmSync(paths.packageDir, { recursive: true, force: true });
    return result;
  } catch (error) {
    try {
      rollbackOpenCodeChanges(applied, { plugin, home });
    } catch (restoreError) {
      throw new Error(`OpenCode uninstall stopped; in-memory restore failed: ${restoreError.message}`, { cause: error });
    }
    throw new Error(`OpenCode uninstall stopped after a failed write; shared files were restored from memory: ${error.message}`, { cause: error });
  }
}
