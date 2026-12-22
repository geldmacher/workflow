# Changelog

## Unreleased

## 9.0.0

### Installation changes

Existing Marketplace installations use their usual native update after the new catalog version appears. For a direct installation made with a previous installer, perform a **one-time clean reinstall**. Older installers, earlier receipts, and downgrades are unsupported. Stop if ownership is unclear, the host still lists a competing source, or only part of an installation remains. Inspect both paths in any diagnostic before proceeding.

1. Identify the active version and source. Save your changes outside the plugin load path. Keep unrelated entries, settings and hook trust.
2. Remove only this plugin's registration for the relevant host.
   - **Codex** — Inspect `codex plugin list --json`. Use `codex plugin remove <exact-id>` with the listed ID. Remove just the matching local source from `~/.agents/plugins/marketplace.json`. Leave host caches alone. The local folder is `~/.codex/plugins/geldmacher-workflow`.
   - **Grok Build** — Disable the local import in Customize. The local folder is `~/.cursor/plugins/local/geldmacher-workflow`.
   - **OpenCode** — Unregister only `~/.config/opencode/geldmacher-workflow/skills` in `opencode.json` and remove only commands you verified belong to this plugin. Include the old `/install-release` command if it belongs to Workflow. Keep JSONC and other commands intact. The local folder is `~/.config/opencode/geldmacher-workflow`.
3. Move that plugin folder and its sibling `.geldmacher-workflow.release` outside the load path. Inspect any missing or unexpected files before continuing. Confirm the old source is inactive.
4. Install once from the Marketplace or use a trusted checkout of this release with Node.js 22 or newer. Start a fresh session and confirm a single active source, version and skill.

When switching from the Marketplace to direct releases, first remove this plugin's registration in Codex or OpenCode, or disable its Marketplace copy in Grok Build Customize. Merely disabling a Codex entry leaves it registered.

For direct installation, use a new directory. Replace `codex` with `cursor` for Grok Build or `opencode` for OpenCode. Review the destination, version and `archive_sha256` from the preview and set `archive_sha256` to that exact value. Add `--confirm-local-source` on apply only after checking Customize on Grok Build or Plugins Directory when the Codex CLI is unavailable.

```sh
npm run install:release -- --host codex --download-dir ./release
npm run install:release -- --host codex --release-dir ./release --dry-run
npm run install:release -- --host codex --release-dir ./release --archive-sha256 "$archive_sha256"
```

Use `workflow-install-release` for subsequent direct updates. This release requires schema 3 provenance and both release checks. Workflow now exposes only this new skill name.

## 8.2.5

- Link from the packaged installation guide to the matching release tag so older installations keep their own instructions.
- Limit the OpenCode delegation note exclusion to Auto-Work. Validate the bytes of unchanged package files, including shared references and installer scripts.

## 8.2.4

- Ship smaller plugin packages by omitting non-runtime documentation, README files, and unreferenced logos. Runtime skills, references, commands, legal notices, and the packaged installation guide stay in place; links in that guide to the omitted human guides now open the matching files on GitHub.
- Record in contributor guidance that package contents are decided by following links from what the host loads, not only by searching for direct mentions.

## 8.2.3

- Update the evaluation playbook to check the exact material sent to a judge for clues to candidate identity, preserve technical details during anonymization, and distinguish candidates' own checks from later independent tests.
- Add a development benchmark and offline regression tests for comparing manual Workflow phases on Codex and Grok Build. The benchmark stays outside the plugin packages. The existing manual phase instructions remain in place.

## 8.2.2

- Check GitHub release readiness from repository metadata. A token with push, maintain, or admin access is accepted directly. An App installation token whose permission flags are all false is accepted only when a dry-run receive-pack probe is allowed. Credentials without write access stop before publication.
- Document the automatic GitHub Actions Marketplace catalog synchronization boundary in the release skill and checklist, and add a contract test for `.github/workflows/notify-marketplace.yml`.

## 8.2.1

### Upgrading from older installs

The Marketplace is the default source for Grok Build, Codex, and OpenCode. Older local copies and release installs are not removed automatically. Remove only this plugin's folders.

- Grok Build: Check Customize and keep only the Marketplace copy active. Remove `~/.cursor/plugins/local/geldmacher-workflow` when that older copy is still present. If only `.geldmacher-workflow.release` is left in `~/.cursor/plugins/local`, delete that folder before you use the release installer, because otherwise the installer stops with "interrupted state".
- Codex: Run `codex plugin list`. If `geldmacher-workflow` also shows up as a personal entry, remove that entry. Optionally delete the old `~/.codex/plugins/geldmacher-workflow` folder.
- OpenCode: Run `opencode plugin update 'github:geldmacher/marketplace#main::path:opencode/geldmacher-workflow'`, then `opencode plugin list`. In `opencode.json`, `skills` should not list `~/.config/opencode/geldmacher-workflow/skills` or the absolute path of that directory. Remove the old `~/.config/opencode/commands/install-release.md`.
- Start a fresh session and check the source and version.

The same evidence folder can remain beside the Codex and OpenCode packages: `~/.codex/plugins/.geldmacher-workflow.release` and `~/.config/opencode/.geldmacher-workflow.release`. Delete it in that case before you retry the release installer.

## 8.2.0

- Bind GitHub release installs to the previewed archive and require a Grok Build source check before applying. Preview rejects unsupported provenance without running the downloaded installer.
- Restore the verified GitHub release install, update, and rollback skill alongside the preferred Geldmacher Marketplace.

## 8.1.0

- When project guidance is set up or maintained, establish a test, lint, type, or other runnable check first when it can enforce a requirement. Keep concise guidance for what an agent still needs in order to act, and do not copy the check's details into guidance.

## 8.0.1

### Fixed

- Show short Workflow skill names in Codex and list each skill once in the Grok Build slash menu.

## 8.0.0

### Changed

- Use the central Geldmacher Marketplace for installation and updates. Standardize the verified release ZIP instructions and keep developer deployments separate.

### Removed

- Remove the standalone marketplace and the previous release installer entry points.

## 7.16.0

- Explain the whole Workflow iteration by default with `explain-work`, from the applicable plan through implementation, review, corrections, and the documented outcome. An explicitly requested decision, finding, step, or handoff focuses the explanation. Flag missing or conflicting records.

## 7.15.1

- Describe the desktop host as Grok Build (formerly Cursor) in the guides, skill instructions, and Grok Build plugin manifest. When Plan mode produced the plan, use the built-in plan implementation: in Grok Build, click to build the plan; a Cursor window may still show Implement Plan. Codex still uses Implement Plan. `implement-work` remains the path when Plan mode is not used, and approving a plan still does not select it.
- Keep the `cursor` host key and desktop plugin layout. Document desktop app locations and reload steps in the installation guide.

## 7.15.0

- Name proportionate checks and expected results in plans. Implementation reports actual results or evidence gaps. Review requires the necessary evidence and accepts earlier plan formats.
- Test sequences when correctness depends on ordered state transitions. Plans can add concrete specialist review checks when they would change the review.

## 7.14.1

- Review simplicity against project standards and the affected code. Use relevant specialist guidance when available.

## 7.14.0 - 2026-11-02

- Install, deploy, and uninstall write no backups. A failed write in the same run rewrites the shared OpenCode config and this plugin's command files from memory and copies nothing to disk. A replaced plugin directory or Marketplace file is left in place and reported. Rollback means installing an older GitHub release.

## 7.13.0 - 2026-10-25

- When designing a side-effecting operation, such as a migration, sync or import job, or deploy, install, or backup script, make it safe to repeat, including after it stops partway, so every run leaves one finished state.
- When a cheap bug-fix regression test exists, require the failure before the fix to be for the expected reason, not an import error, wrong fixture, or typo.

## 7.12.1 - 2026-10-21

- Separate OpenCode rollback guidance from uninstall, retain the complete package for failed-uninstall recovery, and preserve shared config, command file, and package directory permissions during updates and restoration.
- Keep local deployment and release helpers inert when imported from a stdin module; continue to recognize physical and aliased CLI entrypoints.

- Keep OpenCode deployment safe for the shared `opencode.json` and command directory. Merge this plugin's skills path without duplicating it or dropping other plugins' keys, skills, or commands; write a timestamped backup before every changing update; and uninstall only this plugin's own entries. A failed deploy or uninstall reports every rollback error together, and an interrupted atomic write removes its temporary file. The next write also removes stale temporary files left by a dead process. A credentialed GitHub remote still identifies the repository, and the credential is not included in the error. Patch-level fix. This change does not publish a release.

## 7.12.0 - 2026-10-21

- Check OpenCode JSONC registration through exact active `skills` entries, preserving comments and rejecting malformed JSONC. Local deployment and status reject configuration-directory overrides outside the supported location instead of reporting an unused installation as current.
- Add an OpenCode 2.1.2 package beside the Cursor and Codex packages. Skills stay available for model selection and can also be started with `@skill-id` or `/skill-id`. Provenance schema 2 records the OpenCode archive; schema 1 releases remain valid.
- Ship `implement-work` as a skill and command on Cursor, Codex, OpenCode, and Agent Plugins. Implement Plan stays the default on Cursor and Codex when Plan mode is used. `implement-work` applies a supplied plan artefact when that mode is not used, including `/implement-work` in the OpenCode build agent. Approving a plan does not select the skill.
- Raise the discovery limit from 600 to 700 and the implementation limit from 1600 to 1800. Those scenarios were above 97% of their limits after implement-work shipped. The instructions were not shortened.
- During implementation, reassess casts, repeated workarounds, and unanticipated parameters or state, resolving ordinary internal details within the plan. Stop affected work for a human decision when a sound solution needs a material plan change or permissions or dependencies outside scope. Review investigates the warning signs in context and reports an evidenced band-aid with a cleaner in-scope alternative.
- When a plan adds or changes an API, CLI, or config format, include a short caller-side usage example and the key signatures. When a short throwaway experiment can settle an open technical question, propose that experiment instead of a longer risk list.
- For a verification flow that will be driven again, prefer a small project-specific control script over another prose recipe. Keep the script optional and proportional.
- Keep implementation guidance in one shared reference. Document contrasting implementation and review decisions; existing package and context checks cover instruction delivery instead of freezing prose in literal-text tests.

## 7.11.0 - 2026-10-18

- During review, report an in-scope band-aid (a symptom patch, special case, duplicated logic, or stacked workaround) as an actionable finding with the cleaner alternative, so correction replaces the patch. Leave a redesign outside the approved plan as a recommendation for the human.

## 7.10.2

- Name concrete planning triggers for playbook offers, such as unexplained defects, traces, performance targets, refactoring, design questions, and resumed work, so useful methods are offered without loading the catalog for routine changes.
- Name concrete planning triggers for setup gaps and verifier work, and read the working agreement whenever it is not already in the task's context instead of only when uncertain.
- Restore context budget headroom with a one-time revision to the largest measurement plus 20%, warn above 90% of a limit without failing, and prefer readable instructions over compression to meet a limit.
- Rewrite the shared working agreement in complete sentences without changing its rules, including the `BEGIN PLAN AND BOUNDARIES` validation for phase children. Rewrite the Auto-Work handoff procedure the same way; the boundary block and dispatch template stay verbatim.

## 7.10.1

- Make the manual phase sequence the recommended starting point, with copyable feature and bug-fix examples and guidance on efficient use. Present Auto-Work separately as experimental in user guides and skill discovery; remove it from default plugin start prompts.

## 7.10.0

- Require Auto-Work phase children to validate the original plan/boundaries block before work, through the shared working agreement. Collect genuine pre-edit evidence for new/resumed preservation periods without confusing them with missing earlier history or requesting human attestation.
- Resolve task-local Auto-Work agents, models and supported settings before phases in Codex and Cursor. Delegate Plan, Implement, Review and Correct through the active native schema, preserve selections across handoffs, and distinguish accepted invocation from host-confirmed execution. Add host guidance and targeted native-verification recipes without a model registry or agent configuration changes.
- Reconcile model evidence in the first Auto-Work outcome report, keep unproven historical settings unknown, and verify complete Review handoffs and necessary preservation evidence before accepting a positive judgment.
- Present future Auto-Work role choices separately from historical selections, submissions and identities. Carry read/write boundaries in every phase handoff; check native trial boundaries from the first call, including working directories and recursive search roots.
- Validate every phase handoff against the original criteria and existing package paths, including verification-only correction and final review. Incomplete review-rule reads invalidate the verdict; current snapshots, timestamps and assertions cannot close missing historical proof. Apply diagnostic exclusions and compare reports with actual actions.
- Paste one unchanged original-plan/criteria/boundaries block into every native phase prompt without shortening later boundaries. Require full first reads of phase rules and the working agreement, plus reviewer and applicable conditional references; verify read outputs before accepting work, including opaque handoffs. Default execution metadata to unconfirmed; require referenced effective-execution evidence for confirmation and keep phase verdicts separate.
- Native Codex Light/Dark correction and fresh Review trials passed. Native Cursor close-out verification remains pending.

## 7.9.0

- Warn at plan start when another plan or implementation is already active on the same repository, and offer continue, wait, or an optional git worktree. A clean idle worktree is not overlap, and commits that only exist on its branch do not count. Wait wins when the same files are mid-edit. Isolate only when this host can start a reviewer outside the current checkout. The plan records whether the other owner and overlapping files are clear, and implementation creates the worktree only then. Review, correction, learning, and verification follow that checkout; merge and worktree removal stay explicitly requested.

## 7.8.0

- Learn from the session or its log about navigation, wasteful tool use, and steering instructions that do not change behavior. Mechanical lessons become checks; judgment lessons become standards the reviewer applies, so implementation context stays lean. Review keeps plan or spec deviation separate from repository standards or simplicity.

## 7.7.0

- When a planning assignment is vague or underspecified, allow an optional short decision round with a recommendation. Clear assignments still need no interview. Raise the plan-and-readiness context limit to hold that instruction.

## 7.6.0

- Establish and maintain project north stars through setup and explicit user decisions, carrying pending updates across read-only phases without duplicate approval. Add isolated project-direction verification scenarios.

## 7.5.0

- Add nine shared setup playbooks with reasoned package offers, partial selection, concrete quality practices and optional project-local subagent roles.

- Add project feedback setup and maintenance skills with task-relevant readiness offers and shared verifier handoffs.
- Add a repository-only project-setup verifier for isolated native behavior trials.
- Preserve correction review and approved-plan discovery hints, and restore headroom in 30 hard context budgets with documented baselines and adjustment guidance.

## 7.4.8

- Prefer sufficiently effective prevention proportionate to effort and commissioned scope when corrections recur; allow in-scope prevention for a first finding. Keep learning limited to explicitly commissioned, supported guidance updates.

## 7.4.7

- Load the working agreement, playbook catalog, and Marketplace identity only when the task needs them, and narrow review and verifier skill selection.
- Keep one learning collection in the task. Later reports carry changes and a reference, and an unchanged learning offer returns on a final positive review.
- Authorize a direct edit of this repository by that request. Workflow phases, a failed release, and full native Auto-Work acceptance keep their existing boundaries.
- Run the full Light and Dark close, including a seeded defect and fresh re-review, when Auto-Work semantics change; otherwise name the close-out behaviors that were not exercised.

## 7.4.6

- Note optional second-order effects on material plans for architecture, breaking changes, several surfaces, or schema and deploy. Omit the note for routine fixes and small plans.

## 7.4.5

- Focus installation and updates on stable GitHub Releases, with explicit manual steps and copyable agent prompts using install-release.
- Simplify the entry documentation and add packaged walkthroughs for Auto-Work, learning, verification, and engineering playbooks.
- Clarify installation prerequisites, host activation, recovery, and contributor checks while preserving the existing release verification procedure.

## 7.4.4

- Clarify skill descriptions and task boundaries so Codex and Cursor can select Workflow skills from natural-language requests without starting unrequested phases.
- Keep existing repository reports and check logs unchanged unless their modification is commissioned.
- Document matching requests, likely misroutes, and native selection trials; verify discovery accounting without increasing context budgets.
- Improve repository-only trial guidance for CLI/model compatibility and nested macOS sandbox diagnosis.

## 7.4.3

- Describe current skill, reporting, and host behavior directly; remove obsolete exclusions and keep documentation aligned when capabilities are removed.

- Execute development CLIs through physical path aliases, remove unused compatibility remnants, and share package safety and remote-tag checks.
- Run the full deployment check suite once before building deployment packages; exclude ignored scratch evidence from source link checks while checking complete packages.
- Consolidate deployment and verifier entry instructions and remove nine unused image variants from the repository.

- Simplify distribution around the host packages: remove the separate npm archive and obsolete release-surface machinery, validate complete target inventories, and ship only the referenced logo.
- Preserve valid personal Marketplace identities throughout local deployment, status, installation IDs, and cache verification; new catalogs use `geldmacher-personal`.
- Keep public skill and command names while deriving packaged Cursor descriptions from skills and sharing read-only verifier inspection with `workflow-doctor`.
- Replace historical context totals with fixed limits for complete phase, playbook, learning, verifier, and Auto-Work scenarios; show a compact report by default and detailed inventories with `--json`.

## 7.4.2

- Display the Workflow logo at the top of the README.

## 7.4.1

- Replace the Workflow plugin icon with a simplified blue W that matches the Design and Efficiency branding family.
- Add light and monochrome logo variants and a matching social preview with the Geldmacher signature, supplied as SVG and PNG assets.

## 7.4.0

- Clarify the product promise, working modes, and practical entry points across the README and host plugin descriptions.
- Explain how reviewed learning improves future project work, how engineering playbooks are offered, and how accepted verifier maintenance stays part of implementation.
- Add Light and Dark Auto-Work with explicit mode switches, fresh native reviewers, bounded corrections, and optional commissioned delivery.
- Preserve standalone phases while sharing implementation requirements and distinguishing Light acceptance from technically gated Dark delivery.
- Add an isolated project verifier and package/context coverage for the new flows without shipping a runtime.

## 7.3.0

- Add the public `install-release` skill and Cursor command for first installation and updates from the latest stable Workflow GitHub Release, with a checkout-free bootstrap prompt.
- Guide verified host-specific downloads, safe full-directory replacement and recovery, preservation of local changes and unrelated Marketplace entries, and separate installed-copy and activation checks.

## 7.2.0

- Offer confirmed reusable lessons after every Review and carry the complete open collection through native phase reports and handoffs, including multiple correction rounds.
- Reconcile new, conflicting, superseded, and previously integrated lessons before bounded learning updates; preserve unresolved and partially saved work, and reuse applicable saved guidance in later planning.
- Add host-specific learning handoffs, multi-round behavioral scenarios, and separately measured conditional learning instructions without increasing existing context limits.
- Offer useful playbook and verifier-change alternatives independently, with one recommendation and an explicit refusal option; include only active selections in the plan while reusing suitable existing verifiers directly.

## 7.1.0

- Make phase results easier to understand with clear next actions, host-specific handoffs, and English examples while preserving flexible documents and separately commissioned phases.
- Bound planning research and reuse current, supported check results instead of automatically repeating every check; report conditional instruction costs without claiming a measured runtime improvement.
- Expand the fourteen optional engineering playbooks into focused references loaded only for the selected method, with complete license notices and behavioral validation scenarios.
- Add detailed project-verifier creation and maintenance guidance, explicit acceptance of concrete proposals, native implementation handoffs, and a closing end-to-end trial with retained evidence.
- Extend package and context validation for nested references, valid host transitions, and separate base and conditional instruction inventories.

## 7.0.0

### Breaking

- Replace the formal Workflow runtime with shared skills and human-readable plans, reports, reviews, corrections, and explicit handoffs.
- Remove artifact readers/builders, hooks, MCP, automation profiles, protected sealing, and their dependencies without compatibility paths.
- Keep separately commissioned phases and adapt Cursor, Codex, and portable packages to native host execution; no Node runtime is needed for skill use.
- Simplify optional engineering and project verification guidance; retain development packaging, release checksums, and isolated installation tests.

- Let the repository release skill select the appropriate semantic version and prepare the release automatically before validated publication.

## 6.2.0

- Added adaptive project-local verification through read-only `workflow-doctor`, authority-bound `verification-work`, targeted or explicit full maintenance, Review-safe harness usage, and explicit Learning handoff across Cursor, Codex, and Agent Plugins.
- Simplified Manual Review output to one decision-first human summary, one compact Details disclosure, and one clearly labelled technical artifact disclosure without changing Schema-6 evidence or authority.

## 6.1.0

- Replaced rigid native Plan presentation authority with comprehensive free-form Markdown plus one deterministic generated Schema-6 Authority Core, exact content hashing, active-Plan transport repair, and useful read-only Shadow Review for invalid formal bindings.
- Simplified Review to the three human outcomes Achieved, Correction needed, and Open points; separated supported proof from repository success and removed provisional acceptance, clarify, replan, and retry gates from public contracts and targets.
- Made implementation and every bounded correction stop at Fresh Review pending, kept repository-read-only Review as a separate human action, reused original Root checks, and confined safe technical retries to the currently authorized phase.
- Added concise German and English result-first presentation, concrete open-point questions, defensive six-state projection, profile-consistent lifecycle behavior, and synchronized Cursor, Codex, Agent Plugins, documentation, generated bundles, and regression coverage.

## 6.0.0

- Normalize only current-contract native Plan containers to their single embedded Schema-6 Root before Manual validation, Review, status, and acceptance; preflight Review before repository inspection and align the Plan `Next step` projection with the CreatePlan guard.
- Fixed release-test fixtures to initialize on local `main` so complete-release coverage stays valid when `init.defaultBranch` is `master`.
- Consolidated the repository-local GitHub Release workflow into one explicit no-argument invocation that validates all non-ignored changes, creates a release commit when required, atomically pushes `main` and its lightweight tag, publishes both host packages, and verifies downloaded assets.

- Unified literal and wildcard Root path matching across validation, Manual Review, status, correction, automation, and sealing; ordinary repository-internal Manual scope drift now remains visible and provisional instead of causing false clarification, while protected and approval-required boundaries stay hard.
- Made Manual Review output action-consistent and evidence-specific: status preserves exact Review actions, supported observations require an unambiguous current-snapshot outcome, and canonical Skills forbid independent post-review summaries.
- Added a repository-local explicit GitHub Release workflow with deterministic separate Cursor and Codex archives, receipt-bound fail-closed publication, stubbed safety coverage, and a prominent verified installation, update, and rollback guide.
- Added exact `seal_artifacts` receipt binding and linear Schema-6 `seal` Evidence so protected verification can append a new achieved pair without rewriting local provisional bytes; incomplete sealing remains atomic and state-neutral.
- Aligned Manual request length limits with runtime validation, preserved exact Review actions on denied provisional acceptance, removed false attestation wording for unprotected failures, and synchronized the portable nine-Skill description.
- Reoriented Manual Plan, Review, status, correction, explanation, provisional acceptance, and learning to Skills plus a bundled stateless local builder with closed Schema-1 inputs, deterministic Schema-6 artifacts, and no MCP, adapter, Root-transport, Hook, cache, or persistent-state dependency.
- Capped unprotected Manual observations below verified, rejected caller-authored hashes and attestations, kept failed Checks blocking, and derived complete human findings plus the exact next action from the same atomic Evidence/Review result.
- Isolated the registered MCP server to `/auto-work`, automation status, and optional protected sealing; removed global Manual closeout prompt/Stop hooks while retaining explicit fail-open automation and sealing guards.
- Added non-authoritative Shadow Review for unavailable formal Root/workspace bindings while retaining hard receipt, workspace, snapshot, replay, mismatch, and drift enforcement; Codex and portable Review now stop at Shadow before harness or artifact construction until they expose protected host bindings.
- Preserve sanitized repository findings in Shadow output and distinguish committed native Review-invocation persistence from non-authoritative handoff cache state.
- Consolidated Cursor Plan binding precedence and idempotent Review invocation state, including exact result replay after recoverable transport loss and fail-quiet replacement of stale ephemeral state.
- Added the human-confirmed `$engineering-work` Gateway with fourteen Workflow-adapted pstack-inspired engineering playbooks across Cursor, Codex, and Agent Plugins targets.
- Fixed release-check regressions: Host Adapter redirect rejection is exercised through a parent-directory symlink (Linux-stable), and Cursor plugin validator tests build the generated target instead of assuming `.build/plugins`.
- Removed direct project-Harness trust: only an external canonical Host Adapter outside the workspace may protect deployment-bound Capability and PhaseResult provenance.
- Added exact Cursor `/auto-work` human-decision prompts with task-, generation-, workspace-, Run-, revision-, and artifact-tip-bound host receipt injection plus narrow transport retry.
- Made automated Runs transactional through persisted Prepare, execution claim, host Stage/Recover, Result Ready, protected Commit, and atomic finalization with workspace-wide idempotency conflict detection.

- Replaced Workflow-owned execution policy with one generic project-harness boundary shared by Manual, Supervised, and Autonomous phases.
- Introduced closed Schema-6 Intent Roots with intent-only verification and protected Root/workspace/snapshot-bound Check attestations; removed all readers, records, migrations, fixtures, and state transitions for earlier Workflow schemas.
- Removed command parsing and classification, program allowlists, host Check execution, model routing, Verification Profiles, controller workers, sandboxes, worktrees, retry recipes, and their public commands.
- Made Review repository-read-only through harness before/after snapshot attestation rather than command-text inference; missing attestations stay provisional and attested failures stay failed.
- Preserved the exact active Cursor Root, canonical workspace, and Review selection across recoverable transport failure, revoked only the concrete receipt, and separated missing selection from missing Root.
- Added generic Harness Capability Receipt, PhaseRequest, PhaseResult, and Check Attestation contracts plus Shadow Mode that never blocks ordinary Cursor or Codex use.
- Established root `AGENTS.md` as the single central contributor Northstar and added architecture regression coverage for the Core-to-Harness boundary.
- Removed `/work-models`, `/work-verification`, `/work-watch`, and `/work-control`; kept repository build, test, and deployment scripts as development-harness concerns outside shipped Workflow policy.

## 5.5.1

- Restrict active Review Shell to one exact structurally safe machine-verifiable Root Check and reject command chaining, mutation flags, output options, changed test targets, and unknown npm scripts before execution.
- Split availability-first prompt observation from fail-closed active mutation enforcement; allow only exact conversation-bound transcript recovery for Review activation and force `review-observer-unavailable` delivery to remain supported/provisional.
- Canonicalize every Review workspace through the real Git toplevel and serialize conversation and turn state with owner-token/PID locks that never steal from a live process or release another owner's lock.
- Make provisional, stopped, blocked-controller, and Details output concrete: named evidence limits, ended-without-delivery completion, `resolve-blocker`, and complete human-first native Plan Next-step footers.

- Bind Cursor Manual Review to one validated CreatePlan Root, one canonical workspace, and an opaque single-use native receipt without claiming to observe the host-owned Implement Plan action.
- Attribute delivery only to repository changes after the recorded Plan or correction baseline, downgrade missing or drifting boundaries honestly, and serialize native state updates against concurrent loss or replay.
- Enforce active Review read-only behavior across mutating built-ins, shell, tasks, and MCP surfaces with a small fail-closed guard while keeping passive lifecycle observation separate.
- Present Plan, Manual MCP, and controller outcomes through one deterministic human-first projection with exact host actions, explicit limitations, and non-persistent provisional acknowledgement.
- Preserve Workflow 5 public schemas and tool contracts with frozen compatibility snapshots, critical authority coverage, sanitized Cursor payload replay, and synchronized patch-release validation.

- Block Manual work-review closeout from inheriting an Evidence tip as verified when its `changed_paths` no longer match the complete current dirty inventory.
- Require planners to inspect complete command wrapper and lifecycle-hook chains, keep required Review Checks repository-read-only, and reject ready Roots without sufficient read-only proof.
- Expand Cursor-provided `~/` workspace roots against the current home before canonical validation, reject other relative host roots explicitly, and clarify that MCP workspace/status availability never gates an already authorized native Plan implementation.
- Fix Cursor lifecycle workspace-root resolution, make globally installed Cursor and Codex hooks passive unless an explicit Workflow action is active, retain deliberate active Review/Plan denials, and report subjectless `workflow_status` as inactive instead of an operational error.
- Stop treating Codex hook `permission_mode` as native Plan-mode evidence; admit plugin-qualified `$plan-work` when collaboration-mode evidence is unavailable, retain explicit non-Plan rejection, and preserve exact Schema-5 Stop validation.

## 5.5.0

- Make Cursor and Codex native Plan contexts the sole Manual plan authority and ignore all pre-5.5 Manual active-root, plan-transaction, chain, closeout, and handoff state.
- Let Implement Plan and authorized corrections finish normally without lifecycle closeout, Evidence creation, mutation-baseline gates, typed attestations, or synthetic Stop continuations.
- Build missing full or delta Delivery Evidence and Work Review atomically in one fresh same-task read-only Review from exact native Root bytes, server-observed repository state, and direct reviewer Check observations.
- Keep high-risk and Hard-Trigger work on the full review route, return blocked Reviews for known failed required Checks, and make repository ambiguity an explicit limitation instead of a recovery loop.
- Remove native Cursor `/close-work` and Codex `$close-work` surfaces while retaining the five-tool portable compatibility contract and delivery-evidence mode.
- Release synchronized Cursor, Codex, and Agent Plugins targets as Workflow 5.5.0; deployment and live-host smoke remain separately authorized.

## 5.4.0

- Build every new authoritative Schema-5 `work-review` through one deterministic host-owned kernel shared by Cursor, Codex, controller, and portable Manual clients.
- Add the backward-compatible `work-review` mode to `workflow_closeout` while preserving the five-tool portable Manual surface and the `delivery-evidence` default.
- Reject new full unprotected caller-authored Review envelopes through both artifact recording and closeout-chain input, retain protected historical immutable reviews read-only, and keep valid task-local Reviews usable when optional handoff persistence fails.
- Keep malformed Review recovery bounded to one plain same-task retry with explicit preservation and field-level recovery guidance; reject null, coerced, or internally contradictory reviewer semantics in the shared kernel, and require non-adverse host-observed delivery/risk review for high-risk Roots.
- Kept Manual, supervised, and autonomous user journeys in one task by default; made optional cross-task handoff failure non-blocking for exact task-local Evidence; and added plain-language blocker plus resolution guidance before technical traceability.
- Simplified Manual delivery to the visible Plan → Implement Plan → Review loop with Root-scoped state across Cursor generations, internal closeout, finite recovery, exact correction/replan tips, conservative impact-based Check refresh, and one bundled hook dispatcher per host event.
- Made the lightweight loop deterministic under Hard Triggers and concurrent host processes: known failed Checks now short-circuit directly to correction, Check reuse follows objective/path/fingerprint dependencies, replans retain exact predecessor artifacts, and revisioned chain commits serialize without lost updates.
- Bound Cursor Stop continuations across their real next-generation boundary with exact generated-prompt hashes and `loop_count`, and invalidated plus recoverably replaced Evidence when a required Check fails after closeout.
- Fixed Codex Manual phase binding for exact bare, plugin-qualified, and host-rendered Workflow skill links; made pre-execution prompt rejection transactional; added bounded German implementation imperatives; and terminalized a repeated failed Stop after one continuation without Evidence, delivery success, or stale tool restrictions.
- Bound Cursor Workflow Roots to successful generation/tool-correlated `CreatePlan` receipts, kept replan predecessors as exact inert recovery context until a fresh lineage-valid Root commits, blocked implicit predecessor resume, required exact Root–Evidence–Review bytes for correction, and made completed or terminal chains quiet for later ordinary writes.
- Added a guided Manual Plan/Do/Review/Correct journey with one primary chat action, secondary Technical traceability, deterministic update keys, automatic native closeout, explicit portable enforcement limits, and a fail-closed two-round correction stop.
- Added exact task-Root, pre-mutation baseline, and direct path-authority gates for Cursor and Codex plus a narrowly invariant Schema-5 root-boundary Review that can authorize only a separately approved lineage-preserving replan.
- Made native Codex closeout use only host-derived changed paths for Evidence and Authority, with optional caller paths retained solely as non-authoritative compatibility hints.
- Bound exact task-local Root, Evidence, and Review bytes automatically for correction delta closeout without requiring MCP Roots or a prior `workflow_artifact_record`, while preserving immutable ID/hash and lineage conflicts.
- Added classified user-visible native closeout failures plus dry-run-first, hash-bound, dependent-safe Review quarantine that preserves the original record and prior index for recovery.
- Require fresh host-attested receipts before Manual machine-verifiable Checks may remain `verified`, with exact-command matching, repository-snapshot invalidation, 24-hour expiry, and no raw output retention.
- Add current-delivery constraint coverage, human-attention, problem-cause, recovery, and consistent next-step projections while keeping the normal Manual path unchanged.
- Make planning and review consider material correctness, security, maintainability, performance, efficiency, and comprehensibility signals without mandatory scanners or mutation testing.

## 5.3.0

- Added an additive Agent Plugins v1.0.0 target with a closed root manifest, nine portable Manual Agent Skills, and exactly five Manual MCP tools while retaining the native Cursor and Codex packages.
- Added pinned offline Agent Plugins schemas, package/skill/path/placeholder/secret validation, and a stdio smoke proving `PLUGIN_DATA` state isolation without package mutation.
- Documented portable Node.js, Agent Skills, stdio MCP, and plugin-environment requirements in the package and all nine skills, and tightened offline validation for every supported optional Agent Skills frontmatter shape while preserving YAML key/value types and counting Unicode code points correctly.
- Kept `deploy:local` native-only for Cursor and Codex, made dry-runs prepare from a disposable Git-visible system-temporary snapshot without mutating checkout or host state, and documented portable build, installation, compatible-client smoke, and publication as separate evidence boundaries.
- Made new correction closeouts refresh every inherited required Root Check not already passed, while reusing passed proof and allowing semantically equivalent Root/correction Checks to share one current probe without new schemas, commands, or phases.
- Made every emitted Manual review and reviewed controller handoff explain the result in a human-first layer before technical traceability, with final/preliminary state honesty and no extra controller phase, model call, artifact, or payload.
- Added a bundled English Manual Workflow guide plus concise state-, Evidence-, and recovery-specific `Meaning` and `Learn more` help in Manual presentation metadata and chat, without changing state derivation or command semantics.
- Made native lifecycle closeout the default Manual path on Cursor and Codex: one strict `closeout-input` supplies observations while the host independently binds exact Root bytes and lineage, captures the repository baseline, derives changed paths and snapshot, enforces authority, and persists builder-owned Schema-5 Evidence without an MCP call.
- Kept `workflow_closeout`, all five Manual MCP tools, legacy `action: workflow_closeout`, structuredContent, and delivery-report contracts compatible and optional; equal inputs use the same deterministic builder and conflicting native/MCP tips fail closed.
- Added one bounded read-only review recovery, provisional baseline-less recovery limits, known-failed Check preservation, later-mutation invalidation, local Manual preflight at every risk level, shared adversarial lifecycle coverage, and explicit repository-only verification boundaries without live-host certification claims.
- Bound Cursor closeout recovery to the current conversation Root and current Manual turn so ordinary Ask-mode Shell/Task use and stale workspace/plan tips cannot trigger or redirect Evidence attestation; explicit rootless closeout now reports no Root without starting recovery.

## 5.2.0

- Fixed Codex Manual MCP startup without `PLUGIN_ROOT` by locating and validating the packaged runtime from the bundle path, with a built-target Schema-5 preflight regression test.
- Hardened Cursor Manual closeout enforcement: `TodoWrite` cannot complete the plan-closeout todo before `workflow_closeout` records Evidence, Implement Plan prompts refresh the active Root, stop recovery without Evidence asks only for `workflow_closeout` (no invented `de-*` report), and unresolved `${workspaceFolder}` host env placeholders are treated as absent workspace config.
- Added human-invoked Learning parity across Manual, Supervised, and Autonomous delivery: controller correction reviewers may propose bounded advisory candidates through existing calls, status exposes uniform evidence-bound eligibility, and controller Learning blocks until verified delivered content matches the current workspace without enabling Codex controller automation.
- Hardened controller Learning with fresh Root/Strategy validation, explicit event-subject compatibility, retained reviewer-receipt attestation, exact Git object-kind matching, ephemeral current-task source receipts, and uniform ineligible Preparation projections.
- Clarified the three-profile human/agent contract and Manual acceptance semantics: the human-started fresh verified review completes the Root, terminal states require no actor, status shows effective Profile/actor/downgrade and readable host-approval expectations, achieved uses a compact Done notice, provisional acceptance stays explicitly ephemeral, and failed Manual tools always retain a recovery action.
- Added a recognizable Manual Next-step footer (Now/How/Why, plus Off track recovery) to MCP presentation text and Manual phase replies so humans see the exact next command, its benefit, and how to restore the happy path when blocked.
- Replaced free-form `[workflow-closeout-v1]` Manual closeout prose with one host-neutral typed attestation kernel: Cursor todos carry `workflow_attestation` metadata, Codex plans use a short final step plus a `yaml workflow-attestation` plan-closeout fence, and both hosts require a typed delivery-report plus exactly one native `workflow_closeout` `structuredContent` identity envelope (exact Evidence bytes, ID, raw digest, independently captured active Root, and full-root or correction lineage).
- Adapted host enforcement truthfully: Codex keeps a hard Stop on missing completion attestation and invalidates recorded closeout after later mutations, including `Task`/`Agent`/`spawn_agent`; Cursor records the approved Root during CreatePlan and Implement Plan prompts, denies completing the plan-closeout todo without recorded Evidence, observes closeout through `postToolUse` / `afterAgentResponse`, invalidates after mutating tools (including `Task`), and issues one bounded stop follow-up that is recovery, not an unbypassable hard block.
- Tightened attestation fail-closed rules so text transport never grants authority, expected lineage is mandatory in the shared kernel, persisted Evidence dumps are rejected, unpersisted Evidence must appear exactly once, and ordinary planning prose is not treated as unfinished-content.
- Bound Manual closeout completion to the independently captured active Root-content hash on Cursor and Codex, and made the shared adversarial lifecycle matrix executable across core, Cursor, Codex source, and generated-bundle suites.
- Kept review/status/recovery replies compact and mode-specific, with exact artifacts secondary and unpersisted Evidence attached exactly once.
- Finished Manual UX follow-up: blocked closeout routes to fresh review, status outcomes distinguish ready/partial/blocked, human changed-path text stays bounded, verified unpersisted Evidence remains ready with attach guidance, and compact Manual plans/replies keep exact artifacts in `structuredContent` without redundant chat dumps.
- Relocated the repository-only agentic delivery north star to canonical `.agents/AGENTS.md`, with relative root `AGENTS.md` and `.cursor/rules/agentic-delivery-north-star.mdc` entry points for Codex and Cursor, kept outside every shipped package surface.
- Made Codex planning risk-gated and fail-closed: low/medium Manual Roots without Hard Triggers may omit standalone preflight when the exact Root is presented, while high-risk/Hard-Trigger/controller Roots require a feasible exact-Root attestation and infeasible results never authorize presentation.
- Made Manual closeout presentation Evidence-aware so blocked/failed Evidence is never shown as ready, changed paths appear in closeout checks, and host tool-approval preferences render from `tool_approval` instead of `[object Object]`.
- Simplified the Manual happy path so CreatePlan validates Schema-5 Roots internally, standalone preflight stays optional for low/medium Manual without Hard Triggers, and handoff record/context are best-effort transport that never block exact task-local artifacts.
- Restored calm Manual MCP tool text that leads with outcome, checks, gaps, and next action while preserving backward-compatible `structuredContent` fields and exact artifacts.
- Required only the final closeout todo to carry `[workflow-model-inherit-v1]`; Codex planning Stop no longer blocks on missing handoff record.
- Preserved approved Schema-5 Verification checks from preflight through execution contract and deterministic closeout through one canonical extractor, with historical top-level synthesis compatibility.
- Kept `workflow_artifact_context` mutation-free for missing, corrupt, or stale handoff indexes while record, closeout, and explicit maintenance retain durable repair.
- Replaced global single Tips with append-only content-addressed Multi-Tips so reused visible `wp-*` IDs can coexist by exact Root hash, with unique-only ID lookup and legacy tip fallback.
- Unified host tool-approval and Manual subagent preference parsing on the standards-compliant `yaml` reader and generated a dependency-free Cursor hook helper from that source.
- Replaced repository-key Manual handoff transport with exact Root-content namespaces under `~/.geldmacher/workflow/handoff/by-root/<sha256>/`, so plan record/closeout/context persist without MCP `roots/list`.
- Bound Cursor operational workspace identity through `GELDMACHER_WORKFLOW_WORKSPACE_ROOT=${workspaceFolder}` while retaining `roots/list` as a fail-closed compatibility fallback and never trusting a tool-supplied `workspace_root` alone.
- Preserved source-preserving migration from legacy repository-key handoff stores into content-addressed namespaces and report `handoff_mode` / `workspace_binding` separately from true cache-write failures.
- Added host-aware Manual subagent policy with versioned concrete-ID presets, parent-only fail-safe default, Cursor inherit-and-attest approved alternatives, and Codex ordered candidate injection with parent fallback.
- Added shared Schema-1 host tool-approval preference (`strict`|`allowlisted`) with fail-safe default, Manual `workflow_status` advisory surfacing, and Cursor/Codex allowlist documentation that never grants host MCP approval.
- Published complete conservative MCP tool safety annotations for all twelve Cursor tools and the five Codex Manual tools, plus least-privilege host allowlist presets that keep Cursor and Codex settings under host control.
- Added a read-only, workspace-independent `workflow_plan_preflight` for Schema-5 Authority feasibility and Pareto Check selection before implementation approval.
- Added economic review routing with deterministic inline short-circuit, one-specialist targeted review, and exact full-review auditor coverage without weakening Hard-Trigger or certified assurance.
- Preserved valid closeout Evidence when only MCP roots transport is unavailable and the exact Root is supplied; foreign, redirected, drifting, conflicting, or missing Roots still fail closed.
- Added rootless Manual closeout metadata and a Schema-5-only `CreatePlan` guard so unavailable MCP Roots no longer force a redundant recovery closeout while incomplete native Plans fail before creation.
- Kept Artifact Schema 5 and Controller Protocol 5 stable while aligning planning/design auditors and required-Check language with the compact Intent Root.

## 5.1.0

- Hardened Marketplace identity, Capability Receipt Schema 4, canonical release hashing, MCP workspace boundaries, proof limits, and state access.
- Kept Artifact Schema 5 and Controller Protocol 5 compatible across Plugin 5 minor releases while preserving exact capability recertification.
- Added atomic rebuildable state/handoff indexes, checkpointed event tails, dry-run terminal archives, and focused coverage gates.
- Split Artifact validation and MCP contracts/handlers into maintainable modules, and shared controller build chunks where they materially reduce size.
- Reduced release and context overhead without changing the human-approved Manual delivery path.
- Expanded the plugin-local model guard across parent capture, Task preflight, Child attestation, and completion observation; added privacy-minimized incidents plus non-authoritative status/context diagnostics without changing Schema 5, Evidence, or Review authority.

## 5.0.0

- Added deterministic `workflow_closeout`, shared Manual/controller Evidence construction, and `/close-work [wp-id]` as a read-only recovery path.
- Added a repository-specific append-only external handoff cache plus MCP record/context APIs for exact, revalidated Root and Review transport across contexts.
- Added `delivery_evidence_id` and `delivery_evidence_hash` to controller Run status without changing acceptance, downgrade, lifecycle, or qualification semantics.
- Added risk-calibrated `evidence_mode: lean|full`; compact Lean Evidence is limited to low/medium-risk Manual roots without Hard Triggers.
- Added shared fail-closed active-Root resolution for Manual review, status, explanation, correction, learning, and acceptance commands while preserving explicit selectors.
- Added selectorless `/accept-work provisional` snapshots bound to the resolved Root and current artifact-set hash; the explicit-ID form remains supported.
- Added `/plan-work replan [wp-id]` and linear Schema-5 lineage binding through paired predecessor and source-review fields.
- Added a plugin-local parent-model inheritance guard: Workflow subagents are allowed without model overrides, while explicit child models and unverified parents fail closed; post-implementation agents remain named and read-only.
- Kept verified Manual review directly `achieved`; failed Checks remain unconditionally blocked.
- Moved new artifacts and controller records to Artifact Schema 5 and Controller Protocol 5.
- Preserved Workflow-3 and Workflow-4 artifacts, Preparations, and Runs as non-qualifying read-only history.

## 4.0.0

- Replaced uniform strictness with an immutable safety kernel and adaptive Strategy corridor.
- Added `manual`, `supervised`, and qualification-key-bound `autonomous` profiles with visible automatic downgrade.
- Added Artifact Schema 4 Intent Roots, Evidence Schema 4 grades, verified/provisional/blocked delivery, and `accepted-provisional`.
- Added ordered approved model Pools, phase affinity, granular Capability Receipt Schema 3, and exact model receipts.
- Added Dirty Baseline snapshots, task recipes, read-only Verifier/Reviewer fan-out, Verification Profiles, and hash-chained Decision Ledger.
- Preserved Workflow-3 status/watch compatibility as immutable read-only history.

## 3.0.0

- Introduced the first fail-closed external controller and capability certification release candidate.
