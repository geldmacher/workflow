# Workflow north star

Workflow is a host-neutral working method delivered through skills. People and executors share understandable plans, implementation reports, reviews, correction instructions, and explicit handoffs.

The recommended entry point is the manually commissioned phase sequence. Auto-Work is experimental: keep its explanation separate and mention it only as an optional experimental approach in introductory documentation.

## Responsibilities

- Define meaningful content requirements; adapt detail and presentation to the task.
- When a Workflow phase or Auto-Work sequence is in use, the human commissions phases separately or expressly commissions one Light or Dark sequence. A direct request to edit this repository authorizes that edit and its affected checks. Preserve approvals already given for the current scope; do not ask again merely to satisfy a format. Consequential decisions, delivery, and learning remain separately commissioned.
- The applicable plan is the reference: human-approved in standalone work and Light, or prepared within an expressly commissioned Dark goal. Material changes to goals, success criteria, authority, or consequential decisions need an explicit human decision. Editorial changes do not create a new gate.
- Setup assesses the project's purpose and direction; existing suitable definitions remain authoritative. Explicit human direction changes include their north-star documentation in the related implementation or correction. Planning and Review carry pending updates read-only; inferred improvements do not redefine the project.
- Execution choices belong to the active executor and project environment. Ground useful technical instructions in the repository. The host owns permissions, sandboxing, and enforcement.
- Auto-Work stays in its invoking host. Resolve task-local native agents, models and supported settings with the human before phases; delegate Plan, Implement, Review and Correct with those choices through the actual host schema. Preserve selections across handoffs and re-reviews; unknown execution metadata is explicit, and known mismatches stop dependent work.
- Review is repository-read-only. Failed necessary checks prevent a positive completion claim; missing proof stays visible. Describe the actual observations and their limits.
- Keep unrelated changes intact. Implementation and correction end with an honest report. A fresh Review is separately commissioned in manual work; Auto-Work delegates every Review to a fresh separate native reviewer without concurrent changes to the reviewed state.
- Capture reusable learning candidates and keep one complete open collection in the native task. Later reports carry changes and an accessible reference, or the full collection when that reference is unreachable. Each Review reconciles earlier and new lessons and offers newly confirmed or materially changed lessons without changing its judgment. A final positive Review surfaces an unchanged eligible offer once if it was neither accepted nor rejected. Learning remains separately commissioned; recheck evidence, conflicts, and previously saved lessons before integration.
- The default finish line is repository work. Auto-Work may include expressly commissioned delivery steps and destinations: Light requires result acceptance; Dark delivery requires existing technically enforced project gates covering the delivered candidate. Commit, push, PR, merge, deployment, installation, production access, publication, and learning are never implied by a phase or mode.

## Sources and handoff

Keep the plan and reports in the native task. A receiving executor needs the applicable plan, current assignment, relevant reports, repository state, unresolved decisions, and next action. Use available task references or complete supplied text. Never invent missing approvals, versions, or test results. Reassess affected claims when the repository changes.

Workflow supplies skills and reference documents. The host executes the work and owns permissions and technical enforcement. Plans and reports live in the native task.

## Development

Keep this file as the single contributor north star. Maintain shared skills under `skills/`; `scripts/build-plugin-targets.mjs` produces host packages with only necessary host-specific instructions. Keep references short and load conditional details only when needed. Project setup and maintenance reuse existing feedback routes; Workflow offers additions only for concrete task-relevant gaps, carrying decisions across phases. Verifier instructions remain owned by verification-work.

Development scripts may build packages, validate plugin metadata, and test release and installation mechanics in isolated directories. They are not shipped execution policy. Preserve reproducibility, package closure, path safety, checksums, and explicit release/deployment boundaries.

- For CLI entrypoint changes, test real subprocesses through physical and aliased paths with invalid input. Assert diagnostics and exit status; imported-function tests cannot detect a silently skipped CLI. Keep module imports free of CLI side effects. For importable Node helpers, also test imports from a stdin module (`node --input-type=module -`), asserting clean exit and no CLI output or side effects.
- When working on Marketplace integration, installation, deployment, or cache and status handling, read existing Marketplace identity once and carry it through plugin IDs, installation, cache lookup, and status. Preserve valid names, display metadata, and unrelated entries; reject invalid identity or duplicate plugin entries before changes.
- The OpenCode config is shared (`~/.config/opencode/opencode.json` and `~/.config/opencode/commands`). Merge only, touch only this plugin's own entries, and never write backups. Keep other plugins' keys, skills, JSONC, and commands. A failed write in the same run rewrites this plugin's shared config and command files from the bytes still held in memory; nothing is copied to disk. Uninstall removes only this plugin's skills entry, its own command files, and its package. Rollback means installing an older GitHub release.
- When changing deployment, uninstall, or rollback behavior, test partial failure. Shared OpenCode config and command bytes stay in memory for the same run and are rewritten from that memory if a later step fails; no backup file or directory is created. A replaced plugin directory is left in place and reported. Recovery is installing an older GitHub release. Compare rewritten shared config and command bytes and modes with their pre-operation state.
- Validate source files and transformations for every host before replacing existing packages. Rejected symlinks or malformed metadata must leave all previous packages intact.
- Source link checks use existing tracked and non-ignored new files. Package link checks cover the complete package independently of Git; ignored local evidence must not affect source checks.
- Decide package contents by following links from what the host loads, not only by searching for direct mentions. A packaged document can keep further files reachable even when no skill, command, or manifest names them.

Test meaningful packaging behavior and realistic skill decisions. Formatting checks establish discoverability and valid host metadata, not sound plans or truthful reviews. Historical changelog entries remain historical; maintained guidance describes the current capabilities. When removing a capability, remove its usage instructions and specific prohibitions together. Restrictions must address actions that remain available.
