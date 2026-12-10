# TASKS.md: execution status

Adrian is the only editor. The phase scope comes from `PLAN.md` §5 and the streams from §8. This file only tracks status, so it does not repeat them.

Last updated: 2026-12-10 (Adrian). SWA-6: A2, A7, A9 merged (10a676d, 22b1931, 3ed35de). On main: backend 59/59, lint 0 errors, frontend 9/9, build OK, money.js OK, 0 SQL in controllers. Next: the user's push OK → first CI run green → post-deploy checks (site, migration 015, untraceable-balance query) → Quentin exit checklist → Arthur exit review → the user signs off.

## 0. Objectives

Objectives come from the user or ORCA (PROTOCOL §4). Lifecycle: received · requirements gathering · awaiting business clarification · requirements refinement · ready for approval · approved for execution · in progress · independent evaluation · corrective iteration · strategic escalation · blocked · paused · completed and verified. Assignments in §6 keep their own statuses.

| ID | From | Objective | Lifecycle | Record | Next action |
|---|---|---|---|---|---|
| SWA-1 | ORCA (user, 2026-12-07) | Adopt PROTOCOL.md in this project (DEC-016) | completed and verified (ORCA PASS on `ed142ec`) | `C:\Users\liwan\GRAND-ORCHESTRATOR\briefs\SWA-1.md` | None |
| SWA-2 | ORCA (user, 2026-12-09, unparked) | Security fixes: back up live data, rotate the exposed database and admin logins, restricted test user, npm audit review, old backup task | completed and verified | `docs/assignments/SWA-2.md` | None. Follow-ups in §9 |
| SWA-5 (QF) | User, directly (2026-12-10) | Quick fixes: "too many attempts" message, admin My Profile link, "Mark as done" from the start time on the server | completed and verified (pushed 7945861, post-deploy PASS a4fcbcb) | `docs/assignments/QF1.md`, `QF2.md`. Standing authorization: routine, inside Phase A, Q-E already approved (DEC-008) | None |
| SWA-6 | ORCA (user, 2026-12-10: "go ahead with phase a") | Finish Phase A: A2, A7, A9, then the exit checklist for the user's sign-off | in progress | `docs/assignments/A2.md`, `A7.md`, `A9.md`; ORCA brief in MASTER.md | Handoffs, then Quentin. Sign-off is the user's |

## 1. Phase gates

| Phase | Status | Gate to start | Exit (Verify) |
|---|---|---|---|
| A Stabilize | **In progress** (user go 2026-12-06, DEC-008). Scope includes the approved ARCH-001 §5.2 amendments (A2 penalty column, A10 harness, extended Verify) | User approval | PLAN §5 A Verify. Quentin checks it, then Arthur reviews the exit |
| B Pilot-ready | Not started | A's streams finished, as §8 dependencies allow. B may overlap A only where §8 allows | PLAN §5 B Verify |
| C Launch | Not started | B Verify passes | The C Verify plus the **user-owned** gates C8 and C9 |
| D Pilot operation | Not started | Launch | 4 weeks or more with clean reconciliation, and tenant 2 identified or speculative tenancy explicitly approved |
| E–G | Not started | D exit plus user approval | PLAN §5 |

## 2. Workstream ownership

| # | Stream | PLAN items | Lead (accountable) | Support | Starts after |
|---|---|---|---|---|---|
| 1 | Booking and payment defects | A1, A2, A4, A5, A6 | Victor | Derek | (first) |
| 2 | Repository hygiene and CI | A3, A8, A9 | Miles | Quentin, plus Derek reviewing A3's security | (parallel with 1) |
| 3 | SQL into models | A7 | Derek | Victor | (parallel with 1, but see conflict C2) |
| 4 | Integration tests | B3, B10 | Quentin | Victor, Derek | 1 |
| 5 | Settings seam | B1, B9 | Victor | Sofia (B9 and the Settings tab), Derek | 1 |
| 6 | Event emails | B2 | Miles | Victor | 5 |
| 7 | Reviews | B4 | Sofia | Victor, Derek | (parallel; starting needs Phase B approval) |
| 8 | Lifecycle rules | B5, B6, B8 | Victor | Derek | 1 and 4 |
| 9 | Admin user management | B7 | Sofia | Victor, Derek | 3 and 5 |
| 10 | Deployment | C1–C7 (staging first, DEC-010) | Miles | Derek, Quentin | 2. Staging deploy runs in parallel with Phase B; production keeps its gates |

Hard rules:

- Streams 1, 5 and 8 are never active at the same time.
- Streams 5 and 9 share `AdminPage.jsx`.
- At most 3 coding agents work at once.
- Each assignment has exactly one accountable agent.

## 3. File-conflict findings (from code inspection on 2026-12-06)

These go beyond PLAN §8. Check them again before each assignment.

| ID | Finding | Impact | Handling |
|---|---|---|---|
| C1 | A2 ("record penalty paid") belongs with the admin payment handlers, which live in `paymentController.js` and are imported by `adminRoutes.js:20`, not `adminController.js`. It also needs a UI action, most likely in `components/admin/AdminPaymentsTab.jsx`. | Stream 1 also touches `adminRoutes.js` and one frontend file | Lock those files for Stream 1 while A2 is active. Sofia may support the UI part |
| C2 | A5 changes `userModel.findAuthStateById`, which `middleware/auth.js:2` uses. A7 moves the users-table SQL from `adminController.js:35,74` into `userModel.js` as well. | Streams 1 and 3 both edit `userModel.js` | A5 edits only `findAuthStateById`. A7 adds new functions only. Merge Stream 1 first and rebase Stream 3 onto it, or run 3 after 1 |
| C3 | Phase A Verify requires a backend test for A1 and CI running backend tests against MySQL (A9). The backend harness itself is B3 (Stream 4, after 1). | Phase A cannot pass its own Verify without a minimal harness | Resolved: P-001 approved (DEC-008), built as A10 |
| C7–C11 | Further conflicts from ARCH-001 F11 (B9 scope, Streams 6 and 8, ESLint during edits, `npm ci` after A8, admin tabs in their own files) | See `docs/assignments/ARCH-001.md` F11 | Apply in each brief. C10: after A8 merges, run `npm ci` in `Backend/` on `main` and in every worktree |
| C4 | A8 rewrites `.gitignore`, which the workspace setup also edited (`.claude/*` rules). | Small merge overlap | Miles keeps the `.claude/*` rules |
| C5 | A7's targets are 9 SQL calls in `adminController.js` (on the `users`, `provider_service` and `message` tables) and 3 in `messageController.js` (`provider_service` and `users`). They land in `userModel.js`, `providerModel.js` or `serviceModel.js`, and `messageModel.js`. | `providerModel.js` is used by the service approval flow | Lock it for Stream 3 |
| C6 | The backend port is hardcoded to 3000 (`server.js`). | Parallel worktrees cannot all run `npm start` at once | Tests use an ephemeral port by importing `app.js`. C1 later makes the port come from the environment |

## 4. Migration number registry

The migrations on `main` are `001`–`013` (latest: `013_payment_system.sql`). **Next free number: 014.**

| No. | Reserved for | Assignment | Status |
|---|---|---|---|
| 014 | A4: generated live-reference column and unique index | A6A4 | **On main** |
| 016 | Proofs in the DB: `booking_payment.proof_data MEDIUMBLOB` | HOST3 | **On main** |
| 015 | A2: nullable `booking_request.penalty_amount` (ARCH-001 F3) | A2 | **On main** (10a676d); applies after 016 (proven). Not yet applied on live: applies at the next deploy |

Likely needs, which are not reserved yet: B1 (the `settings` table), B4 (the `review` table), and the B migration for hold-resolution columns and the RESTRICT conversion (ARCH-001 F13, F15).

## 5. File locks (active assignments only)

| File or path | Locked by | Since |
|---|---|---|
| (none) | | |

## 6. Assignments

| ID | Phase / item / stream | Owner | Support | Branch / worktree | Status |
|---|---|---|---|---|---|
| ARCH-001 | Review of PLAN v2 | Arthur | none | none (read-only) | **Done** (advisory). Proposals approved (DEC-008) |
| A10 | Phase A / A10 test harness / Stream 4 | Quentin | Derek (QA) | `s4/A10-test-harness` (worktree removed) | **Merged** `4cbf48e` (QA PASS `facbefd`, Derek). `npm test` on main: 7/7 |
| A1A5 | Phase A / A1 + A5 / Stream 1 | Victor | Derek (A5 review) | `s1/A1A5-provider-and-role` (worktree deregistered) | **Merged** `c8beeac` (QA PASS `a8f944a`). `npm test` on main: 12/12 |
| A6A4 | Phase A / A6 + A4 / Stream 1 | Victor | Derek | `s1/A6A4-reset-and-reference` | **Merged** (QA PASS). Migration 014 is not yet applied to `swa_staging`: back up, run Derek's duplicate query, then migrate before the next local restart |
| HOST-1 | Free-hosting design | Arthur | none | none (read-only) | **Done** (advisory). Render free + TiDB Starter; P-008 awaits the user |
| HOST2 | TiDB query fixes T3–T5 / Stream 1 | Victor | Derek | `s1/HOST2-tidb-queries` | **Merged** (QA PASS `4215b31`). The real-TiDB run is HOST-1 item 7 |
| HOST3 | Proofs in DB, migration 016 | Victor | Derek | `s1/HOST3-proofs-in-db` | **Merged** (QA PASS `dee7edd`). The 5 MB row on TiDB is checked in HOST6 |
| HOST4 | Split ALTERs in 004–006 (DEC-013) | Derek | Quentin | `s3/HOST4-split-alters` | **Merged** (QA PASS `069f514`). Start TiDB Cloud from an empty database |
| HOST5 | Render config, data copy, user guide | Miles | Arthur, Quentin | `s10/HOST5-render-config` | **Merged** `6be8fd2` (QA PASS `db02840`). Not yet proven on real TiDB or Render |
| HOST7 | Go live on Render | Miles | Quentin | `s10/HOST7-go-live` / `.claude/worktrees/HOST7` | **Done**: live at https://worksforyou.onrender.com, QA PASS 235e945 (data identical to staging, proofs OK, lockout per visitor). UptimeRobot every 5 min |
| UI1 | Quick UI fixes (audit §6 items 1–9), DEC-014 | Sofia | Quentin | `s7/UI1-quick-fixes` / `.claude/worktrees/UI1` | **Done**: merged e92895c, QA PASS 7ec9d8d. A2 (pending-user role and phone) skipped, needs backend |
| SWA2-BK | SWA-2 step 1: live backup and restore check | Miles | Quentin | `s10/SWA2-BK-live-backup` / `.claude/worktrees/SWA2-BK` | **Merged** 60d079f (QA PASS 6661191). Worktree kept for the follow-up: daily task on the backup login (DEC-017 item 3), after SWA2-DB |
| SWA2-DB | SWA-2 steps 2a and 3: app, backup and test TiDB logins (DEC-017) | Derek | Quentin | `s3/SWA2-DB-tidb-logins` / `.claude/worktrees/SWA2-DB` | **Merged** (QA PASS 3874307) |
| SWA2-OPS | SWA-2 steps S0–S3 in the agent's browser (DEC-017) | Miles | Quentin | none | **Done** S0–S3 (S2 slip: the new root password was printed in Miles's transcript, then a blind second reset; see the file). Verified by Quentin step 6 |
| SWA2-BT | SWA-2 step 5: daily live backup task, then remove the old task (DEC-017 item 3) | Miles | Quentin | `s10/SWA2-BK-live-backup` / `.claude/worktrees/SWA2-BK` | **Done**: merged a39bd98 (QA PASS 54d735a); re-registered from main, path rechecked by Quentin |
| SWA2-AUD | SWA-2 step 4: npm audit review, safe fixes only | Miles | Quentin | `s2/SWA2-AUD-npm-audit` / `.claude/worktrees/SWA2-AUD` | **Done**: merged, pushed 12508b8 (QA PASS 3af8868) |
| HOST6 | Suite on real TiDB Cloud | Quentin | Derek | `s4/HOST6-tidb-run` | **Merged** (QA PASS `79c9bc7`) |
| A8 | Phase A / A8 / Stream 2 | Miles | none | `s2/A8-untrack-generated` (worktree removed) | **Merged** `1c3f66f` (QA PASS `8feb92f`). Note for A9: the frontend build has warnings, so it fails under `CI=true` |
| A3 | Phase A / A3 / Stream 2 | Miles | Derek (security) | `s2/A3-admin-script` | **Merged** `edc40e1` (QA PASS). `npm test` on main: 16/16. C8 note: run `create-admin` with `NODE_ENV=production` |
| QF1 | QF / 429 message + Q-E server rule / Stream 1 | Victor | Quentin | `s1/QF1-limits-and-done-time` (worktree removed) | **Merged** 0b41ffa (QA PASS 8ebb6a2). `npm test` on main: 40/40 |
| QF2 | QF / admin My Profile link / Stream 7 | Sofia | Quentin | `s7/QF2-admin-profile-link` (worktree deregistered; empty folder held by a chat) | **Merged** 1186657 (QA PASS 1da1e18). Frontend tests on main: 9/9 |
| A2 | Phase A / A2 (amended) / Stream 1 | Victor | Derek (migration review), Quentin | `s1/A2-penalty-paid` (worktree removed or deregistered) | **Merged** 10a676d (QA PASS 0f7502f). Backend 51/51 on main. Post-deploy: run the untraceable-balance query read-only |
| A7 | Phase A / A7 / Stream 3 | Derek | Victor (review), Quentin | `s3/A7-sql-into-models` (worktree removed or deregistered) | **Merged** 22b1931 (QA PASS 4c83a28; huge-page 500 deviation accepted by Adrian, §9) |
| A9 | Phase A / A9 / Stream 2 | Miles | Quentin | `s2/A9-ci` (worktree removed or deregistered) | **Merged** 3ed35de (QA PASS de526c4). Post-push: first GitHub run must be green. Dev dependency `eslint` ^10.16.0 approved by Adrian (§5.10) |
| LIVE1 | DEC-011 / C1 subset / Stream 10 | Miles | Arthur, Quentin | `s10/LIVE1-free-test-site` / (the site now runs from the main checkout) | **Merged** `9d0e44d` (QA PASS `88cff45`). QA-1 fixed (restart from main, confirmed by Miles; lasting fix in HOST3), QA-2 (README backslashes: fixed in HOST5). Phone check: **passed** (the user, 2026-12-06, mobile data) |

Assignment statuses move through: `brief` → `in progress` → `handoff` → `in QA` → `QA fail` or `QA pass` → `merged`. An assignment can also be `blocked`.

## 7. Phase A sequence (approved 2026-12-06)

1. **Wave 1, with 3 coding agents:**
   - Victor on Stream 1. A1 and A5 go first; then A6, A4 and A2. Derek reviews A4, A5 and A6.
   - Miles on Stream 2. A8 lands first and quickly, because it is a large, mechanical untracking. Then A3, with Derek's review, and the A9 CI skeleton.
   - Quentin builds the minimal backend test harness (A10), with the database guard from ARCH-001 F2.
   - Victor: A6A4 (migration 014), then A2 (migration 015 plus an admin UI action). Each fix gets one test (extended Verify).
2. **Wave 2:** Derek on Stream 3 (A7), after Stream 1's change to `userModel.js` merges (C2). Victor reviews it.
3. A9 is completed by wiring the backend tests into CI once the harness and the A1 test are merged.
4. **Phase A exit:** Quentin runs the Verify checklist (QA.md §4), Arthur reviews the exit, and Adrian reports to the user.

In Phase B, Stream 7 (Reviews) and Stream 4 can start in parallel once Stream 1 merges, provided the user approves starting B.

## 8. Worktree and branch registry

| Worktree | Branch | Owner | Note |
|---|---|---|---|
| `.claude/worktrees/kind-almeida-e91d14` | `claude/kind-almeida-e91d14` | (older) | Has uncommitted work. **Do not touch** |

All other assignment worktrees are removed and their branches kept. Empty leftover folders, not registered as worktrees: `SWA2-DB` and `SWA2-AUD`, which are held open by Derek's and Miles's chats and can be deleted once those close; and `A10`, `A1A5`, `A8`, `HOST3` and `HOST5`, which are older and still to be checked.

## 9. Follow-ups logged (not scheduled)

- From HOST6 (Quentin): the TiDB cluster user can drop any database, including `swa_live`. Create a restricted test user before any further test runs on the cluster. Also rotate the cluster password before real customers use the site (it was shared in a screenshot). **Done in SWA-2.**

- From A6A4 QA (Quentin): a non-string reset token returns 500 instead of 400. This predates A6A4.

- From HOST7 (user, 2026-12-06): the login page shows no message on 429 (too many attempts). It should say "Too many attempts, try again in 15 minutes". Small, for Sofia (frontend). **Fixed in QF1** (0b41ffa): the root cause is on the server (limiters send `error`; the site reads `message`).

- From HOST7: the live admin password (staging-admin) was shown in a user screenshot. Rotate it before real customers, together with the TiDB password. **Done in SWA-2.**

- From HOST7 QA (Quentin, low): no HSTS or nosniff headers on pages; a foreign Origin returns 500 instead of 403; the login limiter is in memory (it resets on redeploy and counts per instance); TRUST_PROXY=3 not yet proven not too low (needs a phone test on mobile data).

- From HOST7 (Miles): the local tunnel site is stopped. The daily Windows task SWA-Staging-Backup still backs up swa_staging, which no longer changes. Live data is on TiDB `swa_live` and has no backup of its own yet. Repoint the task at TiDB, or remove it. **Done in SWA-2** (SWA2-BT).

- From UI1 QA (Quentin): the UI allows "Mark as done" only from the booking start time. The server still allows it from the start of the service day (`DATE(scheduled_start) <= CURDATE()`), so a direct API call can mark it done earlier. Backend item for Victor once the user confirms Q-E. **Fixed in QF1** (0b41ffa). Also UI1 item A2: the admin pending-users list needs role and phone from `findPendingUsers` (backend).

- From A6A4 (Derek): after a successful reset, the user's other unused reset tokens stay valid until they expire. Invalidate them in the same transaction. Candidate for Phase B.
- From A1A5 (Derek): an admin demoted with SQL needs both `role` and `approval_status` set. Add this to the runbook (C7) and to Stream 9.
- From SWA-2 S3 (user, 2026-12-09): the admin portal has no link to `/profile`, so an admin can only reach "change password" by typing the URL. Small, for Sofia. **Fixed in QF2** (1186657).
- From SWA2-DB (Derek): once root is reset, no login can run a migration that needs DROP or TRUNCATE. The user resets root in the TiDB console for that one run (`deploy/render/NOTES.md`).
- From SWA2-AUD (Miles): upgrade `nodemailer` to 10.x before real emails (B2); upgrade `react-router-dom` to 7.x in its own small assignment (Sofia); the remaining 60 frontend warnings are build tooling, deferred to F1.
- From SWA2-BT (Miles): the daily backup runs only while the user is logged in on this PC, and TiDB keeps its own backups about 24 h. Consider a periodic off-PC copy of `.swa\backups` (sensitive: it holds password hashes and proofs).
- S4 cleanup **done** 2026-12-09 (the user's OK): `tidb.env`, `test-db-tidb.env`, `staging-admin.txt`, `brave-profile` and `browser-profile` deleted; worktrees SWA2-BK, SWA2-AUD, HOST7 and UI1 removed (branches kept).
- From A7 (Derek, 2026-12-10), found while moving SQL, not fixed (refactor only):
  1. Admin approve and reject for users and services are unconditional `UPDATE ... WHERE id = ?` after a separate SELECT, so a double click or two admins can race (last write wins, both notify). Fix: `AND approval_status = ?` plus an `affectedRows` check. **Priority**, small, Derek or Victor.
  2. `approveProviderService` awaits `createNotification`, so a failed notification gives a 500 after the service is already approved.
  3. `startConversation` reads the sender's name and never uses it (wasted query; also lint warning `senderName`).
  4. Message logs: COUNT and page are separate reads, so `total` can drift (cosmetic).
- From A2 QA (Quentin, nits): amount parsing is lenient (accepts strings like `0x10`); the pointer to the "oldest" penalised booking is approximate when `cancelled_at` ties. Low.
- From A7 QA (Quentin): `GET /api/admin/messages?page=<absurdly large>` now gives 500 (model refuses before SQL) where main gave 200 with an empty page. Admin-only, no data effect; accepted by Adrian. Fix with a page cap in the controller when bug 1 above is scheduled.
