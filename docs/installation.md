# Install and update Workflow

## Marketplace installation

Use the [Geldmacher Marketplace](https://github.com/geldmacher/marketplace) by default. Check for an existing `geldmacher-workflow` installation before enabling a new source. If a host cannot confirm which copy is active, pause and check with the user. A failed refresh never authorizes a second installation.

- **Codex** — Register the catalog once with `codex plugin marketplace add geldmacher/marketplace --sparse .agents/plugins --sparse codex`. Install with `codex plugin add geldmacher-workflow@geldmacher-marketplace`. Update an existing source with `codex plugin marketplace upgrade geldmacher-marketplace`. Inspect `codex plugin list --json`.
- **Grok Build** — With GitHub connected, open **Customize → Marketplace → Add Marketplace → Import from GitHub**, enter `https://github.com/geldmacher/marketplace` and select `geldmacher-workflow`. Refresh the source for updates and check Customize.
- **OpenCode** — Run `opencode plugin add 'github:geldmacher/marketplace#main::path:opencode/geldmacher-workflow'`. Use `opencode plugin update 'github:geldmacher/marketplace#main::path:opencode/geldmacher-workflow'` for updates. Check `opencode plugin list`.

Start a fresh session and confirm the selected source, version and `plan-work` skill. Keep using native updates for this source. For recovery, verify the earlier catalog revision and use the host's supported source controls if available. A catalog restore is not a native per-plugin rollback.

## Upgrading from older installs

Keep one active copy. Verify the source change in the host before continuing. Preserve unrelated plugins, shared configuration, hook trust and local edits.

- **Codex** — Use `codex plugin list --json` to identify the installed ID. Remove just that registration with `codex plugin remove geldmacher-workflow@<marketplace>` using the actual marketplace name. Disabling it leaves the registration in place. Confirm the old ID is absent before switching in either direction.
- **Grok Build** — Disable the competing local import or Marketplace copy in Customize.
- **OpenCode** — Before switching to the Marketplace, unregister only this plugin's local skills path and owned commands. Before a direct installation, remove its Marketplace registration. Stop if ownership is unclear.

If `.geldmacher-workflow.release` exists beside a missing direct installation, stop and inspect the interrupted state. Keep the evidence for recovery. Never merge versions or edit a host cache by hand.

## Before you start

Use the package key `cursor` for Grok Build (formerly Cursor) desktop, `codex` for Codex, and `opencode` for OpenCode 2.1.2.

## Install or update with the release skill

Choose `install-release` in your host and ask it to install, update, or preview the stable Workflow release. The skill uses this plugin's verified GitHub release ZIP for one host. It works from an installed package or its source checkout, and it can run without a Marketplace installation.

From a trusted current source checkout, use Node.js 22 or later and run these steps with the intended host (`cursor`, `codex`, or `opencode`). Set `release_dir` to a new directory before downloading. No plugin or development dependencies need to be installed first. Preview and apply use the same verified files.

```sh
npm run install:release -- --host cursor --download-dir "$release_dir"
npm run install:release -- --host cursor --release-dir "$release_dir" --dry-run
# After checking Customize, set archive_sha256 to the hash shown by the preview.
npm run install:release -- --host cursor --release-dir "$release_dir" --archive-sha256 "$archive_sha256" --confirm-local-source
```

Add `--confirm-local-source` only when the preview requires it. Disable competing copies in Grok Build Customize. If the Codex CLI is unavailable, confirm in Plugins Directory that the competing registration has been removed. For OpenCode and Codex with the CLI, omit that flag. If the files change, preview them again.

## Roll back a direct installation

Choose a single older tag from [GitHub Releases](https://github.com/geldmacher/workflow/releases). Put `geldmacher-workflow-<host>-v<version>.zip`, `SHA256SUMS`, `provenance.json`, `RELEASE_NOTES.md` and any additional provenance file listed in the checksums in one new directory. Leave the ZIP intact. Use the same preview and apply commands with that directory. Confirm the exact version, path and hash before adding `--replace-existing` to the apply command. A failed verification means stop and keep the existing installation.

## Finish installation

The following paths describe the direct installer. Confirm the manifest version and source, then verify `plan-work` and `install-release` in a fresh session. A successful write alone cannot confirm activation.

## Activate in Grok Build (formerly Cursor)

The release installer uses `~/.cursor/plugins/local/geldmacher-workflow` and `.cursor-plugin/plugin.json`. Allow local imports and check Customize. Reload Grok Build with **Developer: Reload Window** and verify `/plan-work` in a new task. Check hook trust after updates.

The manifest inside the package is `.cursor-plugin/plugin.json`. Host rules and skills stay under `.cursor/rules/` and `.cursor/skills/`. `${CURSOR_PLUGIN_ROOT}` and the existing hook events are unchanged. Do not rename these paths to `.grok`.

On macOS, reload the desktop app you use. Common locations are `/Applications/Grok Build.app` and `~/Applications/Grok Build.app`. An installation updated from Cursor may still use `/Applications/Cursor.app`. All use the plugin path above.

## Codex

The installer registers `~/.codex/plugins/geldmacher-workflow` in the personal catalog. Check the installed source and version with `codex plugin list --json`. If a refresh is pending, fully restart the desktop app and install or refresh the personal entry in Plugins Directory. Check that the cached copy matches the selected release and start a new task to verify `$plan-work`. Leave unrelated settings and the cache intact.

## OpenCode

The installer registers `~/.config/opencode/geldmacher-workflow/skills` and this plugin's commands under `~/.config/opencode/commands/`. Inspect `opencode.json` and `opencode.jsonc` for conflicting registrations. Leave `opencode.jsonc` and unrelated entries untouched. Check command ownership before any removal. Start a new session and verify `/plan-work` and `@plan-work`.

## Verify the download

For an optional independent check before preview, use the matching host and tag. The installer still verifies the release.

```sh
archive="geldmacher-workflow-cursor-v8.2.5.zip"

verify_release_file() {
  file="$1"
  checksum_line="$(awk -v file="$file" '$2 == file { print; count++ } END { exit count == 1 ? 0 : 1 }' SHA256SUMS)" || {
    echo "SHA256SUMS must contain exactly one entry for $file" >&2
    exit 1
  }
  if command -v sha256sum >/dev/null 2>&1; then
    printf '%s\n' "$checksum_line" | sha256sum -c -
  else
    printf '%s\n' "$checksum_line" | shasum -a 256 -c -
  fi
}

verify_release_file "$archive" || exit 1
verify_release_file "provenance.json" || exit 1
```
