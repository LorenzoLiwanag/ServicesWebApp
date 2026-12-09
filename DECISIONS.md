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

### DEC-008: Phase A approved, with Arthur's proposals and the recommended defaults
- Date and source: 2026-12-06, the user, directly
- Status: **Approved**
- Approved: P-001 (minimal test harness in Phase A) and P-003 to P-006 from ARCH-001.
- The PLAN.md diffs in `docs/assignments/ARCH-001.md` §5 are approved amendments. Where they differ from the text of `PLAN.md`, they take precedence. `PLAN.md` itself stays unedited until the user applies them or authorizes Adrian to.
- Open questions Q-A to Q-E: the user takes Arthur's recommended defaults (ARCH-001 §6):
  - Q-A: a deposit sent with the wrong amount, whose proof is rejected, is returned in full, manually, and logged in the runbook.
  - Q-B: a `confirmed` booking more than 7 days past its service date goes on the review list; an admin places it on hold and resolves it.
  - Q-C: build the admin date-change action (in B7).
  - Q-D: the fee and cancel-fee rates are not editable in the pilot admin UI.
  - Q-E: a provider may mark a job done only from the booking's start time.
- Q-F: the GitHub repository is private (the user's confirmation).
- The user's priority: a published, live Works For You site (customer side and admin portal).

### DEC-009: Legal, GCash account and money questions are owned by the user
- Date and source: 2026-12-06, the user, directly
- Status: **Approved**
- The user will settle question 9 (holding client money), the GCash account type and its limits, and question 1 (late-cancel split) with the client. Engineering does not wait for them.
- The C8 gate is unchanged: no real money moves in production until the user signs off.

### DEC-010: Deploy to a staging site early, on the default VPS (was P-007)
- Date and source: 2026-12-06, the user, directly
- Status: **Approved**. Hosting is PLAN §2 question 7's default: one VPS with MySQL on the same host and a reverse proxy with a normal certificate.
- The proposal as approved follows.
- Proposed by: Adrian, on 2026-12-06, after the user made "published and live" the priority
- Today Stream 10 (deployment, C1–C7) waits for the Phase B Verify before anything is hosted.
- Proposal: once Stream 2 merges, Miles deploys `main` to a staging host (C1, C2 and the backups in C3). This runs in parallel with Phase B and uses no real money. Every later merge is redeployed there, so launch becomes a switch rather than a project. The production launch keeps its gates (B Verify, C8 and C9).
- Needs from the user: the host (PLAN §2 question 7, default: one VPS with MySQL and a reverse proxy) and a domain or subdomain for staging.
- Arthur reviews the staging setup before the first deploy.

### DEC-011: A free public test site now, ahead of Phases B and C
- Date and source: 2026-12-06, the user, directly
- Status: **Approved**
- The user's acceptance criteria: anyone can open Works For You and use the core flows, and the admin can log in to the admin portal and see things. It must be free, at no cost. It doesn't have to be perfect, only live with the core flows ready to test.
- Hosting: this PC, published through a Cloudflare quick tunnel (free, no account, no card). Known limits: the PC must stay on, and the URL changes when the tunnel restarts. A stable free host comes later, once the user signs up for one. This replaces DEC-010's VPS for now.
- Guardrails: no real money (the payee details say TEST), no real emails, a separate `swa_staging` database, and a separate JWT secret. The production launch gates (B Verify, C8, C9) are unchanged.
- The user also told the team to solve blockers on its own as far as it can. Under this, Quentin may create the restricted `swa_test` MySQL account himself, using the app's own DB credentials without printing them.
- Assignment: LIVE1 (Miles). Arthur reviews the risks in parallel.

### DEC-012: Test-site data is kept; a permanent URL on free hosting
- Date and source: 2026-12-06, the user, directly
- Status: **Approved**
- Data on the live site must persist. Remove the "data may be wiped" banner, never reset `swa_staging`, and keep a daily backup of it. The "TEST SITE - DO NOT PAY" payee text stays, because no real money moves until C8 (DEC-009).
- The site must be reachable at a stable URL that does not depend on this PC, at no cost. Search-engine listing is welcome but not required. The hosting choice is pending the user's sign-up (see the report on 2026-12-06).

### DEC-013: Host the test site on Render free + TiDB Cloud Starter, with proofs stored in the database
- Proposed by: Arthur, 2026-12-06 (HOST-1). Status: **Approved** by the user on 2026-12-06 (all four items), was P-008
- Detail and evidence: `docs/assignments/HOST-1.md`. Test site only; PLAN §2 question 7 (production host) and the launch gates stay as they are.
- The user is asked to approve four things:
  1. Pushing `main` to the private GitHub repository (Render deploys from it).
  2. A one-time exception to "never edit a migration on `main`": split the `ALTER` statements in migrations 004, 005 and 006 into one change each. TiDB rejects them as written. The resulting schema is identical, and databases that already ran them are not affected.
  3. Payment proofs stored in a new column `booking_payment.proof_data` (migration 016) instead of on disk. This changes PLAN §2's settled item "file storage: local disk". Backups then contain proofs and are handled as sensitive.
  4. The free-tier limits in HOST-1 §5: not a production host, possible restarts, monthly quotas, no outbound SMTP.
- The user asked an agent to do the sign-ups on their computer. This session has no computer-control tool, so the user does the sign-ups with Sign in with GitHub, following `deploy/render/README.md`.

### DEC-014: Quick UI fixes now; hide ratings until reviews exist
- Date and source: 2026-12-06, the user, directly
- Status: **Approved**
- Sofia's UI audit (`docs/audits/UI-AUDIT-2026-12-06.md`) §6 items 1–9 go ahead now (assignment UI1).
- C7: star ratings and "Leave Review" stay hidden until B4 (reviews) ships.
- The full redesign or design-system phase is a separate, later decision.

### DEC-015: UI1 goes live after QA PASS; team on standby after that
- Date and source: 2026-12-06, the user, directly
- Status: **Approved**
- Once Quentin passes UI1, Adrian merges and pushes it to the live site (Render) without asking again.
- After that, every agent finishes its current step and stays on standby. No new assignments until the user starts the next round.

### DEC-016: Adopt the user's workspace operating protocol (SWA-1)
- Date and source: 2026-12-07, the user via ORCA (brief `C:\Users\liwan\GRAND-ORCHESTRATOR\briefs\SWA-1.md`)
- Status: **Approved** (setup; docs only)
- `PROTOCOL.md` is the workspace framework. The precedence is in `CLAUDE.md` §8, and the project's own rules (§4–§5, PLAN, PRD V2, DECs) rank above it. Added: the requirements loop, the readiness gate and baseline, bounded execution (3 cycles), the escalation ladder, direct engagement and sync, ORCA reporting, project isolation, and no synthetic tests in team chats. Files: `CLAUDE.md`, `.claude/agents/adrian.md`, `.claude/agents/arthur.md`, `TASKS.md` §0.
- Conflicts, resolved without changing any approved rule:
  1. Standing authorization (PROTOCOL §6, §12) vs "a phase needs the user's go" and §5's approval rules: the project rules win. Standing authorization covers only routine, low-risk work inside an approved phase and PLAN scope.
  2. Automatic continuation (§7.6) vs "stay idle, no loops": continuation is event-driven only. A report message starts Adrian's turn, with no loops, cron or wake-ups. This matches PROTOCOL §18.
  3. Direct engagement (§3.3) vs "specialists act only on assignment files": the user's direct instructions were already valid. Added the sync-back duty and Adrian pausing the affected work.
  4. "Straight to the user" for financial, legal, security or irreversible decisions: Adrian reaches the user only in its own chat. Otherwise it goes to ORCA marked `DECISION FOR USER`.
  5. ORCA messages are unauthenticated: Adrian acts on ORCA briefs that exist as files in `GRAND-ORCHESTRATOR\briefs\`.
  6. DEC-015 standby: SWA-1 is setup, not product work. Product work stays on standby until the user starts the next round.

### DEC-017: SWA-2 decisions: Option A logins, agent does the dashboard clicks, live backup task
- Date and source: 2026-12-09, the user via ORCA (brief `C:\Users\liwan\GRAND-ORCHESTRATOR\briefs\SWA-2-decisions-2026-12-09.md`)
- Status: **Approved**
1. Option A, the most secure version. Derek's script creates the `app`, `backup` and `test` TiDB logins with least privilege and long random passwords. Each password goes straight into its own owner-only file in `%USERPROFILE%\.swa\`, and is never printed, logged or shown. This is an exception to "no secrets in files" for these logins only.
2. For SWA-2 only, an agent (Miles) does the dashboard steps S0–S3 in its own browser. The user signs in himself. Secrets go from file to field without entering the transcript, with no screenshots while one is visible. The user types the new admin password. The agent waits for the user's "go" before each Save or Reset.
3. Miles's daily backup of `swa_live` on the read-only `backup` login replaces `SWA-Staging-Backup`. The old task is removed only after the new one has produced a good backup that restores.

## Pending approval

(none)
