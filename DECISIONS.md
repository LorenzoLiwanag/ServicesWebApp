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

### P-003: Phase A changes from ARCH-001 (harness guard, penalty record, Verify)
- Proposed by: Arthur (ARCH-001 findings F1, F2, F3), on 2026-12-06
- Status: **Proposed**
- Confirms P-001 as needed. Adds three things:
  - The harness guard checks `SELECT DATABASE()` on the real connection, because a worktree with no `.env` falls back to the dev database name.
  - A2 records each penalty on its booking in a new nullable column, `booking_request.penalty_amount`. Without it, A2 has no booking to reference and the penalty balance cannot be reconciled.
  - The Phase A Verify gains one test each for A2 to A6.
- Effect on PLAN: §5 Phase A (A2 reworded, A10 added, Verify extended). Diff in `docs/assignments/ARCH-001.md` §5.2.
- Needed before: Phase A starts.

### P-004: Phase B changes from ARCH-001 (settings safety, reconciliation, wrapper scope, sequencing)
- Proposed by: Arthur (ARCH-001 findings F4, F6, F8, F9, F11, F12, F13), on 2026-12-06
- Status: **Proposed**
- B1 keeps the rate bounds, leaves the rates out of the pilot UI, and protects changes to GCash destinations with password re-entry, a notification and an audit record.
- B10 becomes four checks plus a cash-position report, because the single planned check compares columns that are always written together.
- B9 covers all 60 `fetch(` call sites, not only the 46 in `src/api/`, and its wrapper part runs alone before the other frontend streams.
- B7 lets an admin place a hold, and hold resolutions record the admin.
- Stream 5's backend work starts after Stream 4's core money scenarios. Streams 6 and 8 do not run together.
- Effect on PLAN: §5 Phase B and §8. Diffs in `docs/assignments/ARCH-001.md` §5.3 and §5.5.
- Needed before: Phase B starts.

### P-005: Launch and risk changes from ARCH-001 (legal timing, hardening, deferrals)
- Proposed by: Arthur (ARCH-001 findings F5, F10, F12, F14, F16), on 2026-12-06
- Status: **Proposed**
- Question 9 (legal) is asked at the start of Phase A, with the GCash account type and limits. C8 stays the gate.
- Phase C adds a least-privilege database user, a `JWT_SECRET` strength check, a health check that can fail, a second UAT booking through the refund path, a runbook and two C8 gates.
- §7 gains four deferred rows. §9 gains three risks and replaces the off-platform row.
- Effect on PLAN: §2, §5 Phase C, §7, §9. Diffs in `docs/assignments/ARCH-001.md` §5.1, §5.4 and §5.6.
- Needed before: the legal question, now. The rest, before Phase C.

### P-006: New open questions for PLAN §2 from ARCH-001
- Proposed by: Arthur (ARCH-001 §6), on 2026-12-06
- Status: **Proposed** (the questions themselves are **Open**)
- Q-A: how money from a wrong-amount transfer is returned after a rejected proof.
- Q-B: what happens to the deposit when a provider never marks a confirmed job done.
- Q-C: build the admin date edit that decision D20 assumes, or use cancel and rebook in the pilot.
- Q-D: whether the fee and cancel-fee rates are editable in the pilot admin UI.
- Q-E: whether a provider may mark a job done before its start time on the service date.
- Q-F: whether the GitHub repository is private.
- Effect on PLAN: adds questions 14 to 18 to §2 "Still open". Q-F is a fact to confirm, not a PLAN question. Recommended defaults are in `docs/assignments/ARCH-001.md` §6.
- Needed before: Q-C and Q-D before Phase B. Q-A, Q-B and Q-E before launch.
