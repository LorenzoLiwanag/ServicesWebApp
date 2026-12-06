# DECISIONS.md: decision log

Adrian records the decisions here. Anyone can propose one through Adrian. Each decision has a status: **Approved**, **Proposed** (awaiting the user), **Rejected** or **Superseded**.

Business and payment decisions already live elsewhere and are not repeated here:

- Payment policy D1–D20: `PRD_PAYMENT_SYSTEM_V2.md` §2. These are Approved.
- Settled questions: `PLAN.md` §2, "Settled by existing code and PRD V2".
- **Open business questions #1–13:** `PLAN.md` §2, "Still open". These remain Open until the user answers. Record each answer below as a new DEC entry when it arrives.
- Strategy changes from v1 to v2: `PLAN.md` §0.

## Log

### DEC-001: Adopt PLAN.md v2 (pilot-first, tenancy later)
- Date and source: 2026-12-06, the user (commit `f29148d`)
- Status: **Approved**
- `PLAN.md` v2 is the authoritative roadmap. Changes need user approval.

### DEC-002: Multi-agent workspace using persistent Orca chats and `orca agent send`
- Date and source: 2026-12-06, the workspace setup assignment from the user
- Status: **Approved** (setup). The mechanism was **verified** on 2026-12-06:
  - Round trip Adrian → Victor → Adrian. Victor's reply carried the timestamp `date -u` = `Sun Dec 6 21:02:52 UTC 2026`.
  - Each session's model and effort, checked in Orca's `agent_session_records`.
- Known limitation: a running session does not reload `CLAUDE.md`. That is why message headers carry the sender's session ID, and why roster changes need a "re-read CLAUDE.md" message.
- There are seven persistent Claude chats in Orca's ServicesWebApp workspace. Their roles are defined in `.claude/agents/*.md`.
- Sessions message each other with `orca agent send <session-id> "<text>"`. The receiving chat runs a new turn, and the sender ends its turn without polling.
- Native Claude Code subagents are used only for the temporary Haiku `scout`.

### DEC-003: One branch and one worktree per assignment, merged only by Adrian after a QA PASS
- Date and source: 2026-12-06, the workspace setup
- Status: **Approved** (follows the user's §7 requirements)
- Each worktree lives at `.claude/worktrees/<ID>` (ignored by git) on branch `s<stream>/<ID>-<slug>`, and branches from local `main`.
- Pushing needs user approval. Force-push and hard reset are denied in `.claude/settings.json`.

### DEC-004: An isolated test database per worktree
- Date and source: 2026-12-06, the workspace setup
- Status: **Approved** (follows the user's §7 and §8 requirements)
- Each worktree's test database is named `swa_<ID>_test`.
- The harness refuses any database whose name does not end in `_test`.
- Tests never run against the dev or production database.

### DEC-005: Raising effort for medium-effort agents (Sofia, Miles)
- Date and source: 2026-12-06, the workspace setup
- Status: **Approved** (mechanism)
- When a brief says `Effort: high`, Adrian sends the message `/effort high` to that chat before the brief, using `orca agent send` from PowerShell. After the handoff, Adrian sends `/effort medium`.
- **Verified on 2026-12-06 on Sofia's session.** Claude Code answered "Set effort level to high (this session only)" and then reverted to medium.
- The change applies only to the running session. Orca's stored launch option stays at the default, so a relaunched chat comes back at its default effort.
- The user can do the same thing by typing `/effort high` in the chat.

### DEC-006: Workspace configuration committed to `main` (was P-002)
- Date and source: 2026-12-06, the user, relayed by the workspace setup
- Status: **Approved**. Committed as `77720d7` (not pushed)
- Files: `CLAUDE.md`, `ARCHITECTURE.md`, `TASKS.md`, `DECISIONS.md`, `QA.md`, `docs/assignments/`, `.claude/agents/`, `.claude/settings.json`, `.gitignore`. New worktrees branched from `main` now include them

### DEC-007: ARCH-001 (Arthur's review of PLAN v2) may start
- Date and source: 2026-12-06, the user, relayed by the workspace setup
- Status: **Approved**. This does not approve P-001 or the start of Phase A

## Pending approval

### P-001: A minimal backend test harness in Phase A
- Proposed by: the workspace setup (finding C3 in `TASKS.md`), on 2026-12-06
- Status: **Proposed**
- Problem: Phase A Verify requires a backend test for A1 and CI that runs backend tests against MySQL. The harness, however, is scheduled as B3 (Stream 4, after Stream 1).
- Proposal: Quentin builds only the harness skeleton during Phase A: `node:test`, test-database bootstrap and migration, the `_test` guard, and the app on an ephemeral port. The B3 scenarios stay in Phase B. Victor writes the A1 test on the skeleton.
- Effect on PLAN: none to the scope. The harness work moves forward in time. Arthur should confirm this in ARCH-001.
