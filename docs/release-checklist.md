# Development and releases

Before packaging and publication, require both `npm run release-check` and `git diff --check`. Stop on either failure. The release receipt retains `command` for installed readers. It attests only to the named npm check.

This guide is for contributors building or releasing Workflow. To use the plugin, start with [installation](installation.md) and the [working guide](manual-workflow.md).

## Develop and check changes

The repository's `AGENTS.md` is the contributor north star. Shared instructions live in `skills/` and `references/`; the target builder adds only necessary differences for each coding environment. Node.js 22 and npm are required for development tooling, not for using the skills.

From the repository root, run:

```sh
npm ci
npm run build:targets
npm run release-check
```

The build generates packages for Grok Build (formerly Cursor; host key `cursor`), Codex, OpenCode, and Agent Plugins. Every package includes `implement-work`. Grok Build invokes the skill directly with `/implement-work`. OpenCode also ships a command for that invocation. `release-check` validates metadata, package contents, tests, context limits, and Markdown links. Its `check:targets` step builds and validates every format in temporary directories. Packaging tests also cover reproducible archives and isolated deployment behavior.

Context limits remain hard gates. Follow the [context budget guidance](behavior-validation.md#context-budgets) when a commissioned extension or necessary clarification warrants a documented adjustment; ordinary checks never raise limits.

These checks establish package correctness. Use appropriate [behavior exercises](behavior-validation.md) to assess changed skill decisions. Passing repository checks does not establish installation or activation in a live host.

## Edit installation documentation

The [installation guide](installation.md) documents the Marketplace and the direct release installer. During editorial changes, preserve its release selection, verification, safe replacement, activation, and recovery instructions. Check the links and the complete reading flow.

The repository test `tests/installation-guide.test.mjs` executes the guide's `sh` checksum example, including checksum failure cases. If you move or edit that example, confirm that the test still exercises the intended snippet. Clearer wording must preserve the installation behavior it describes.

## Release checklist

1. Finish the repository changes and run `npm run release-check`, including the behavioral exercises appropriate to changed skills.
2. When explicitly commissioning a release, choose an unused version and cut its changelog entry from Unreleased. Keep source manifests and the development package version aligned.
3. The release tool validates the immutable candidate, builds separate Grok Build (`cursor`), Codex, and OpenCode archives, preserves checksums and schema 2 provenance, and performs only its explicitly commissioned publication actions.
4. Publishing a stable GitHub Release automatically starts `.github/workflows/notify-marketplace.yml` in GitHub Actions to dispatch `sync-marketplace.yml` on `geldmacher/marketplace` `main` using `MARKETPLACE_APP_CLIENT_ID` and `MARKETPLACE_APP_PRIVATE_KEY`. Report any sync failure as a blocker with its run URL and conclusion without bumping the version. Agents and `npm run release:plugin` must not dispatch the marketplace workflow or poll Actions runs with `cursor[bot]`; a human with `actions:write` retries `sync-marketplace.yml` on `geldmacher/marketplace` `main`.
5. Installation and host activation remain separate. Use the installation guide and a fresh native task; a built package or matching cache proves neither live use nor behavior.

`npm run deploy:local` is a separately authorized local operation. Its preview and tests use isolated directories. Do not merge old package contents into a new installation.

The OpenCode local deployment and status tools support `~/.config/opencode` below the selected home. If `OPENCODE_CONFIG_DIR` or `XDG_CONFIG_HOME` selects a different OpenCode configuration directory, they stop with a diagnostic before deployment. Overrides resolving to the supported directory are accepted.

The OpenCode config is shared, so deployment must merge only, touch only this plugin's own entries, and never write backups. `opencode.json` keeps every other key and every other plugin's `skills` entry; a command file that does not load a Workflow skill is left unchanged. A failed write in the same run rewrites `opencode.json` and this plugin's command files from the bytes still held in memory and copies nothing to disk. `npm run deploy:uninstall` removes only this plugin's skills entry, its own command files, and its OpenCode package. It does not rewrite `opencode.jsonc` or delete another plugin's commands. A replaced plugin directory is left in place. The failure report names what changed. Rollback means installing an older GitHub release.

Uninstall does not copy the installed package. If removal stops partway, shared files already changed in that run are rewritten from memory, the package is left as it is, and the report says to install an older release. Shared files keep their existing permissions during updates and that in-memory rewrite. A requested rollback must not invoke uninstall.
