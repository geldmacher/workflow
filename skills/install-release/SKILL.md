---
name: install-release
description: Install, update, inspect, or roll back Workflow from its published GitHub releases when explicitly requested.
---

# Install Workflow Release

Use this skill when the user explicitly chooses GitHub releases. The [Geldmacher Marketplace](https://github.com/geldmacher/marketplace) is the default source. Read the host section in the [installation guide](../../docs/installation.md).

1. Resolve one host from the request or session: Codex (`codex`), Grok Build desktop (`cursor`), or OpenCode 2.1.2 (`opencode`). Ask only when the host is ambiguous.
2. Run the [packaged installer](scripts/install-release.mjs) with Node.js 22 or later. Use `--host HOST --download-dir NEW_DIR` to obtain and verify one stable release. For rollback, use the verified files for the requested older tag from the installation guide.
3. Preview with `--host HOST --release-dir DIR --dry-run`. Show the version, destination and `archive_sha256`. A preview request ends here. For an authorized install, apply the same directory with `--archive-sha256` set to the preview value. Use `--replace-existing` only after approval for the specific replacement. On Grok Build, check Customize before writing. If a Marketplace copy is active, use that update path or have it disabled as part of the authorized source switch. If you cannot inspect Customize, ask the user to confirm the Marketplace copy is inactive. Add `--confirm-local-source` only after that check.
4. Report the installed version, actual checks, and any host activation still needed. Start a fresh session to confirm discovery if the user requested and authorized host verification. Preserve unrelated entries, project settings and hook trust. Rollback uses an older verified release.
