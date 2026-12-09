<img src="assets/logo.svg" alt="Workflow" width="64" height="64">

# Workflow

**Clear plans. Reviewed results. You set the direction.**

Workflow helps your coding agent plan a change, implement it, review the result, and fix the issues it finds. It works with Grok Build (formerly Cursor), Codex, OpenCode, and compatible coding agents.

- **Agree on the work first.** Clarify the goal, important decisions, and how to check the result.
- **Understand what you get.** See what changed, what was checked, and what still needs attention.
- **Control the next step.** Request planning, implementation, review, and correction separately.

## Install and update

Install and update this plugin from the [Geldmacher Marketplace](https://github.com/geldmacher/marketplace). Select `geldmacher-workflow` and follow the steps for your host. Older local copies and release installs are not removed automatically. [Upgrading from older installs](docs/installation.md#upgrading-from-older-installs) removes only the older `geldmacher-workflow` copy and its `.geldmacher-workflow.release` evidence folder. For a manual installation or rollback, follow the [verified release ZIP instructions](docs/installation.md#manual-installation). Development checkouts use the separate developer deployment workflow.

## Start with the manual workflow

The recommended starting point is **plan → implement → review → correct if needed → review again**. Open a project and request each phase separately.

**1. Plan the change.** Ask:

> Use plan-work to add CSV export to the orders page. Export only the currently filtered orders, using the visible columns. Empty exports should contain headers. Follow the existing download conventions.

Ordinary language works. To select the skill directly, use `/plan-work` in Grok Build, `$plan-work` in Codex, `@plan-work` or `/plan-work` in OpenCode, or `plan-work` in portable clients. Use the same prefix for the skills below.

**2. Approve and implement.** Check the proposed behavior, scope, and checks. When Plan mode produced the plan, use the host's built-in plan implementation. In Grok Build, click to build the plan. A Cursor window may still label that control **Implement Plan**. In Codex, select **Implement Plan**. That built-in action stays the default when Plan mode produced the plan. When Plan mode is not used, ask `/implement-work` in Grok Build or `$implement-work` in Codex and supply the plan artefact. In OpenCode, switch to the build agent and ask `/implement-work` or `@implement-work` with that plan. You receive the changes, checks, and any open issues.

**3. Request review.** After implementation, ask:

> Use review-work to review the CSV export against the approved plan and implementation report.

**4. Correct if needed.** If review finds an issue, ask:

> Use correct-work to fix the CSV export findings from this review and run the affected checks.

Then request `review-work` again. A positive review with the required proof completes the repository work. Publishing or deploying needs an explicit request.

For a small, obvious edit, a direct request to your agent may be enough. For the full sequence, a bug-fix example, and tips on reusing checks, follow the [working guide](docs/manual-workflow.md).

## Make future tasks easier

- [Set up or maintain project feedback](docs/project-improvement.md#set-up-and-maintain-project-feedback) with clear project purpose, useful checks and agent guidance.
- **Save useful lessons** in project guidance after review, when you request it. [Learning](docs/project-improvement.md#save-project-knowledge)
- **Keep checks repeatable** with documented steps for testing real behavior. [Verification](docs/project-improvement.md#keep-checks-useful)
- **Choose a fitting method** for a bug fix, feature, or performance problem. [Playbooks](docs/project-improvement.md#choose-a-working-method)

[Working guide](docs/manual-workflow.md) · [Development and releases](docs/release-checklist.md) · [Latest release](https://github.com/geldmacher/workflow/releases/latest)

**Experimental: Auto-Work.** An optional approach connects the phases through native agents. Its Light/Dark modes, requirements, and limits are explained in the [separate guide](docs/auto-work.md).
