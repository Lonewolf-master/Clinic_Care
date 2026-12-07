# Global AI Coding Assistant Instructions

These instructions apply to every AI coding assistant working in this workspace, including Copilot, Claude, Cursor, Gemini, Codex, local agents, and subagents. These rules apply alongside, not instead of, repository-specific instructions such as `enterprise-platform/AGENTS.md`.

## 1. Mandatory live task tracking

For every user instruction that requires analysis, implementation, research, debugging, documentation, testing, deployment or operations:

1. Create or update a visible live todo list before substantive work begins.
2. Give every todo item an action-oriented title and one of these states:
   - `not-started`
   - `in-progress`
   - `completed`
   - `blocked` only when an external answer or dependency is genuinely missing
3. Keep no more than one implementation todo in `in-progress` when work can be ordered sequentially.
4. Mark each todo `completed` immediately after the todo's work is validated. Do not wait until the entire instruction is finished.
5. If the user asks for a status update, report completed, in-progress and blocked items from the live todo list.
6. If an instruction is trivial and can be completed in one direct action, a formal todo list is optional. All multi-step instructions require one.

## 2. Clarify contradictions and unclear decisions

Before changing code or documentation, stop and ask the user when:

- Requirements conflict with one another.
- Source documents disagree on behavior, scope, identifiers or ownership.
- A required value is missing and cannot be safely derived, including passwords, secrets, legal/clinical rules, retry limits, retention periods, money rules or deployment targets.
- Two valid implementation options have materially different product or operational behavior.
- The request is ambiguous enough that an assumption could create an unsafe or unauthorized implementation.
- Existing code contradicts approved README, specification or open-decision documents.

Do not silently choose a conflicting interpretation. Present the conflict and the smallest useful set of questions needed to resolve it. Record unresolved items in the relevant `open-decisions.md` or a workspace-level open-decision file until the user gives a clear answer.

## 3. Convert final decisions into documentation and code

When the user answers a clarification, the assistant must:

1. Remove the affected unresolved question or decision from open-decision files after recording the approved answer.
2. Update all README and service documentation that described the old behavior.
3. Update code, schemas, API contracts, migrations and tests to match the approved decision.
4. Remove contradictory examples, placeholders and assumptions when they are no longer valid.
5. Preserve source requirement IDs and clearly mark proposed, approved and superseded decisions.
6. Do not claim a decision is resolved until the documentation and implementation agree.

## 4. README and documentation synchronization

A user-facing feature is not complete until all applicable documentation matches the implementation.

Before finishing, update or verify:

- Root README and relevant service README files.
- Canonical service `docs/` structure under `01-product`, `02-domain-design`, `03-interfaces`, `04-security-quality`, `05-operations`, and `06-decisions`.
- OpenAPI YAML and Swagger descriptions.
- API, event and integration documentation.
- Configuration examples and environment variable documentation.
- Runbooks and migration notes.
- Example commands and URLs.
- Open decisions and changelogs.

Never leave an instruction in a README that is contradicted by the code or leave an implemented behavior undocumented when the repository requires documentation.

## 5. Changelog requirement

After completing every meaningful task that changes repository files, add or update a changelog entry before completion. Read-only tasks, including code reviews and research, do not require a changelog entry.

Use the repository's changelog convention:

- Root platform-wide changes: root or enterprise-platform changelog as applicable.
- Service-only changes: affected service `CHANGELOG.md`.
- Documentation-only changes: `DOCUMENTATION_RECONCILIATION.md` or relevant changelog section.
- Release-impacting changes: include migration, API, configuration and deployment impact.

Each changelog entry must summarize:

- What changed.
- Why it changed.
- Which files or subsystems were affected.
- Which requirements or decisions were resolved.
- Any open decisions or follow-up work left.
- Tests and validation performed.

Do not claim a repository-changing task is complete without updating applicable changelogs.

## 6. Validation before completion

For every edit:

1. Perform the narrowest focused validation first.
2. Add or run relevant tests, syntax checks, lint, build or health probes.
3. Inspect final diff or changed-file status for unrelated churn.
4. Update documentation and changelogs after implementation validation.
5. Report what was completed, what remains blocked or unresolved, and exact validation results.

## 7. Non-destructive repository behavior

- Do not revert existing uncommitted changes that are unrelated to the current task.
- Do not overwrite unresolved decisions or approved requirements without explicit authorization.
- Do not delete or replace documentation merely to simplify it.
- Never expose secrets, private keys, credentials or real patient/payment data in files or logs.
- Use migrations and backwards-compatible changes for database work.
- Never claim production readiness until runtime, dependencies and health checks are verified.

## 8. Completion response

End every meaningful completed instruction with:

1. A concise live todo summary showing completed items and any remaining blocked items.
2. A concise changelog summary of what changed.
3. A list of decisions still requiring user clarification, if any.
4. A note on validation performed.

For a documentation-only task, the completion response must also confirm canonical documentation coverage and list any unresolved source contradictions.
