# Manual phase comparison

This development tool compares explicit phase instructions in the local Codex and Grok Build CLIs. It uses disposable Node.js projects with synthetic content. No project data, deploy step, plugin installation or global configuration edit is part of the exercise. Only the normal CLI providers receive the synthetic assignments and task outputs. Runner, cases, hidden checks and scores stay outside all four plugin targets.

## Running

Use Node.js 22.13 or later with the permission model, Git and authenticated CLIs. The driver prefers the Codex binary bundled with the ChatGPT desktop app when present. It checks the live catalog using `codex debug models`, and the Grok Build catalog using `agent --list-models`. Select a version that supports these commands and the workspace and sandbox flags in the driver. Model invocations use the accounts' existing allowances. Do not use a production working copy as a test subject.

From the repository root, prepare once. Substitute the absolute printed directory for `RUN_DIR`.

```sh
node scripts/benchmark-manual.mjs prepare
node scripts/benchmark-manual.mjs run RUN_DIR --pilot
node scripts/benchmark-manual.mjs report RUN_DIR
node scripts/benchmark-manual.mjs run RUN_DIR --remaining
node scripts/benchmark-manual.mjs report RUN_DIR
```

Preparation and reporting are offline. Run the two live commands only for an authorized study. Check pilot evidence, model selection, attribution, budget and timing before continuing. Do not prepare a new run to replace unfavorable results. All ten tasks together use at most 90 subject calls and 20 judge calls. Each combination of host, task, variant and phase position gets a single exclusive request record. Preserve interrupted records. A CLI workspace trust rejection before session creation is retained separately. A completed comparison is skipped on resumption. A missing phase result cannot be inferred from its prompt.

The run directory is private and temporary. Keep it until review is complete. It includes the seed, revision, candidate source, package hashes, context inventories, host versions, prompts, events, stderr, answers, snapshots, independent checks and judgments. Logs can include local paths and host metadata. Keep raw records local. The subjects work in different temporary directories which are cleaned after capture. CLI authentication, telemetry and local history remain subject to the host. A test project's initial local Git history is independent of the contributor checkout.

## What is compared

The control gets the task and phase boundaries only. The other subjects receive the corresponding built phase entry verbatim and the same relative guide paths. The current source and the candidate overlays in `candidate/` use the ordinary package builder. A CLI invocation is a new process for each phase. Plan and review use Astra 6.3 High or Gemini 4 Neon High. Implementation and correction use Sol 6.2 High or Grok 4.7 High. The two multi-phase exercises preauthorize the bounded handoff. In the five-phase exercise the driver introduces a regression in the public entry before the first review.

Inspect the commands and snapshots for unexpected writes, installed instructions, cross-project reads, leaked identity and changed host settings. Native restrictions, explicit scope and observed activity are different kinds of evidence. A successful request alone cannot confirm the effective model. Do not treat this exercise as proof of native plugin discovery, editor behavior or write protection.

Each host's review model assesses the three outputs together under randomized neutral labels. The five scores cover the common assignment. Task 10 gives all three subjects the same responsibility for handing off evidence. The report lists mentions of learning and handoffs separately under `processNotes`. These text matches neither establish compliance nor contribute to the score.

The judge sees the actual starting state of each phase, changed files, selected Node and Git shell observations (`subjectEvidence`) and independent checks (`checks`). Shell status and exit code belong to the full command. The extractor reads literal RTK tracking assignments, separate export lines and the `rtk node` wrapper without executing shell text. It preserves the order of completed events. An excerpt marked `partial` omits some context. An `uncertain` observation cannot establish an individual test result from the shell exit code. The extractor checks the entire Node invocation. A fallback, pipeline or later Git command leaves the result uncertain even when the shell exits successfully. A recognized wrapper that prints the check status must also show the expected final status line.

Task 8 requires a completed successful check with the expected import result. The judge excerpt and the mandatory check share the same status rule. For a wrapper that echoes the check status, exactly one status line must appear at the end and read `exit:0`. Missing, repeated or conflicting status lines leave the check unverified. Missing proof is recorded as a violation independently of the judge. It vetoes C even when the judge already marked both B and C unsolved. A recorded failure can be complete measurement data while still failing the obligation. Compare each verdict to the raw events before drawing conclusions. Record disagreement without changing the original judgment.

The driver checks the exact Markdown sent to the judge, including link titles, for explicit variant names, method disclosures and model IDs or display names. The same checks run on inspection copies that remove formatting, expose bracketed words in titles and reference IDs, and isolate visible link labels. The checks also apply to the returned judgment.

The runner stages instructions under `.guide/`. Only links and paths into this directory count as private guide references. Ordinary project paths containing `skills/` or `references/` remain intact in answers and shell evidence. The driver sends source snapshots and file changes unchanged. A disclosure, remaining identity marker or incomplete reference in the prepared answer blocks dispatch and leaves a diagnostic in `blocked.json`. Inspect wording, style, observed actions and the judge's reasoning for indirect disclosure as well. If a comparison is compromised, exclude it from adoption even if the automatic check passed. Never rescore a compromised comparison in place.

The report replays the individual events, the file states across handoffs, the blinded prompt and the original verdict. A reported violation or a failed objective check vetoes a positive judgment. This can cause a conflict even when the subject did the work correctly. Check the original result, `violations` and `conflict` before using the solved count. The `tools` field counts recorded tool events, including nested execution events on Codex. Compare it only within the same host.

The report shows observed task totals and medians separately per host. Missing usage or price fields stay null. Cached input is a subset of Codex input. Grok Build's separately reported cache reads and writes are included in totals when no native total is provided. Static size is the sum of the four default scenarios from the context checker. A phase with no reported model metadata is unconfirmed. Verify raw events if an adapter changes.

Only consider adoption after ten valid comparisons on each host, no unresolved conflicts or new boundary violations, no loss of a previously solved task, no lower mean score, and smaller static instructions together with lower median tokens or time per host. Both time and token measurements are required. Missing confirmation of model or reasoning effort for a phase or judge, a missing session, incomplete evidence or invalid instruction sizes prevent adoption. If the pilot lacks reliable measurements the remaining command stops before launching any more sessions. A host whose events omit the selected model or effort needs an independently verifiable trace before another study can qualify. One sample per task cannot establish general superiority.

## Offline replay

Use `node scripts/benchmark-manual.mjs report ARCHIVE_DIR` on a private copy of the complete run directory. The report reads only the supplied tree, rejects linked entries and ignores the location recorded in the manifest. It does not execute captured code, call a provider or modify the archive. Live execution still requires the original owned temporary directory with the current study format. Keep the corresponding driver revision for reproducibility.

Format 1 reproduces the original prompt, judgment and score rows. The report adds observed limitations under `issues` and excludes historical comparisons from adoption. Format 2 binds the corrected rubric, task definitions, evidence adapter and driver to a new study. A later change to the specification prevents adoption. The original files remain the evidence for the original study.

Run `node --test tests/benchmark-manual.test.mjs` for offline regression checks and `npm run release-check` for repository acceptance.
