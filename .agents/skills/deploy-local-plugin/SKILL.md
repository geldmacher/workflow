---
name: deploy-local-plugin
description: Build, inspect, dry-run, or deploy the current repository's host-specific local plugin copies for Grok Build (formerly Cursor), Codex, and OpenCode. Use only when the user explicitly invokes $deploy-local-plugin in a plugin development repository.
---

# Deploy Local Plugin

Operate only on the current repository using the documented commands and host options below.

1. Confirm the current repository contains `package.json`, `.cursor-plugin/plugin.json`, and `scripts/local-plugin-deploy.mjs`.
2. Treat an invocation without a requested action as a standard deployment. Map the user's request exactly:
   - status or inspect: `npm run deploy:status`
   - dry run or preview: `npm run deploy:local -- --dry-run`
   - deploy or update: `npm run deploy:local`
   - full deploy or full validation: `npm run deploy:local -- --full`
   - OpenCode uninstall: `npm run deploy:uninstall`
   A rollback request must not run uninstall. Rollback means installing an older GitHub release. The local deploy CLI has no rollback command.
   Resolve host scope independently: no host request means Grok Build (formerly Cursor), Codex, and OpenCode; append `--cursor-only`, `--codex-only`, or `--opencode-only` for one host. `--cursor-only` is the Grok Build desktop package. The host key stays `cursor`. The host flags are mutually exclusive and work with status, dry-run, standard, and full paths.
3. Run from the repository root. Do not manually copy plugin files, edit the personal Marketplace, remove Codex caches, restart Grok Build, or restart Codex.
4. The OpenCode config is shared. Merge only, touch only this plugin's own entries, and never write backups. Deploy adds this plugin's skills path when it is absent, keeps every other key and skills entry, and refuses to replace a command that does not load a Workflow skill. A failed write in the same run rewrites `opencode.json` and this plugin's command files from memory and copies nothing to disk. Uninstall removes only this plugin's skills entry, its own command files, and its OpenCode package. It does not rewrite `opencode.jsonc` or delete another plugin's commands. A replaced plugin directory is left in place. Rollback means installing an older GitHub release.
5. Report the selected hosts, product and local versions, content hashes, destination paths, dirty provenance, applicable Codex cache verification, and remaining host activation steps. After a failure, also report the paths that changed and that recovery is installing an older GitHub release.
6. After a real deployment, tell the user to reload Grok Build with Developer: Reload Window or restart the desktop app, start a new Codex task, and/or start a new OpenCode session for the hosts that changed. A new install is `/Applications/Grok Build.app` or `~/Applications/Grok Build.app`. An install updated from Cursor keeps `/Applications/Cursor.app`. Plugin files remain in `~/.cursor/plugins/local/`. Do not claim live activation until those host-specific checks happen.

Stop on any manifest identity, path-boundary, symlink, validation, swap, rollback, Marketplace, or Codex cache error. Distinguish matching installed bytes from live host activation.
