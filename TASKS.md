# TASKS.md: execution status

Adrian is the only editor. The phase scope comes from `PLAN.md` §5 and the streams from §8. This file only tracks status, so it does not repeat them.

Last updated: 2026-12-06 (Adrian). Moving the test site to always-on free hosting (DEC-013). Active: HOST2 (Victor), HOST4 (Derek), HOST5 (Miles); QA queue: LIVE1, A3, A6A4.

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
| 014 | A4: generated live-reference column and unique index | A6A4 | Reserved |
| 016 | Proofs in the DB: `booking_payment.proof_data MEDIUMBLOB` (HOST-1 §3), if P-008 is approved | HOST3 | Reserved |
| 015 | A2: nullable `booking_request.penalty_amount` (ARCH-001 F3) | Stream 1, the A2 assignment | Reserved |

Likely needs, which are not reserved yet: B1 (the `settings` table), B4 (the `review` table), and the B migration for hold-resolution columns and the RESTRICT conversion (ARCH-001 F13, F15).

## 5. File locks (active assignments only)

| File or path | Locked by | Since |
|---|---|---|
| `Backend/seed_admin.js`, new `Backend/scripts/create-admin.js`, `Backend/Database/seed.js` (production guard only), `.gitignore`, `Backend/qa_*.mjs`, QA PDFs, `generate_qa_pdf.py`, `Backend/test/a3*.test.js` | A3 | 2026-12-06 |
| `Backend/package.json` (`scripts`) | A3 (keep A10's `test` script when rebasing) | 2026-12-06 |
| `emailService.js` (`sendPasswordResetEmail`), `authController.js` (reset handler) and its token model or service, `paymentModel.js` (`submitDeposit`), migration `014_*.sql`, `Backend/test/a6*` and `a4*` | A6A4 | 2026-12-06 |
| `bookingModel.js` (`BOOKING_SELECT`, `loadBooking`), `messageModel.js` (`getConversationsForUser`), `Backend/test/host2*` | HOST2 | 2026-12-06 |
| `migrations/004_*`, `005_*`, `006_*`, `ARCHITECTURE.md` (one line) | HOST4 | 2026-12-06 |
| `Database.js` (SSL option), `render.yaml`, `deploy/render/**`, `app.js` (`trust proxy` only, on top of LIVE1) | HOST5 | 2026-12-06 |
| `Backend/app.js`, `Backend/server.js`, the 13 frontend files with a hardcoded API URL (see LIVE1 brief), new `services-web-app/src/config/api.js`, `deploy/local-tunnel/**` | LIVE1 | 2026-12-06 |

## 6. Assignments

| ID | Phase / item / stream | Owner | Support | Branch / worktree | Status |
|---|---|---|---|---|---|
| ARCH-001 | Review of PLAN v2 | Arthur | none | none (read-only) | **Done** (advisory). Proposals approved (DEC-008) |
| A10 | Phase A / A10 test harness / Stream 4 | Quentin | Derek (QA) | `s4/A10-test-harness` (worktree removed) | **Merged** `4cbf48e` (QA PASS `facbefd`, Derek). `npm test` on main: 7/7 |
| A1A5 | Phase A / A1 + A5 / Stream 1 | Victor | Derek (A5 review) | `s1/A1A5-provider-and-role` (worktree deregistered) | **Merged** `c8beeac` (QA PASS `a8f944a`). `npm test` on main: 12/12 |
| A6A4 | Phase A / A6 + A4 / Stream 1 | Victor | Derek (review) | `s1/A6A4-reset-and-reference` / `.claude/worktrees/A6A4` | **In QA** (handoff `d1aa9df`; Derek PASS `f4f07d5`, Quentin next). Run the duplicate-check query on dev and staging before 014 is applied there |
| HOST-1 | Free-hosting design | Arthur | none | none (read-only) | **Done** (advisory). Render free + TiDB Starter; P-008 awaits the user |
| HOST2 | TiDB query fixes T3–T5 / Stream 1 | Victor | Derek | `s1/HOST2-tidb-queries` / `.claude/worktrees/HOST2` | **In QA** (handoff `74f7113`; Derek, then Quentin) |
| HOST3 | Proofs in DB, migration 016 | Victor | Derek | `s1/HOST3-proofs-in-db` / `.claude/worktrees/HOST3` | **In progress** (started early; rebase onto A6A4 and HOST2 when they merge) |
| HOST4 | Split ALTERs in 004–006 (DEC-013) | Derek | Quentin | `s3/HOST4-split-alters` / `.claude/worktrees/HOST4` | **In QA** (handoff `87dec11`) |
| HOST5 | Render config, data copy, user guide | Miles | Arthur, Quentin | `s10/HOST5-render-config` (from LIVE1) / `.claude/worktrees/HOST5` | **Ready for QA** (`8bafe00`; Arthur's must-fixes done) |
| A8 | Phase A / A8 / Stream 2 | Miles | none | `s2/A8-untrack-generated` (worktree removed) | **Merged** `1c3f66f` (QA PASS `8feb92f`). Note for A9: the frontend build has warnings, so it fails under `CI=true` |
| A3 | Phase A / A3 / Stream 2 | Miles | Derek (security review) | `s2/A3-admin-script` / `.claude/worktrees/A3` | **In QA** (Derek security review, then Quentin) |
| LIVE1 | DEC-011 / C1 subset / Stream 10 | Miles | Arthur (risk review), Quentin (QA) | `s10/LIVE1-free-test-site` / `.claude/worktrees/LIVE1` | **LIVE** at the tunnel URL (handoff `1621b43`); **In QA** (Quentin). Runs from the LIVE1 worktree without A1A5; redeploy from main after merge |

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
| `.claude/worktrees/A6A4` | `s1/A6A4-reset-and-reference` | Victor | |
| `.claude/worktrees/HOST2` | `s1/HOST2-tidb-queries` | Victor | |
| `.claude/worktrees/HOST4` | `s3/HOST4-split-alters` | Derek | |
| `.claude/worktrees/HOST5` | `s10/HOST5-render-config` | Miles | branched from LIVE1 |
| `.claude/worktrees/A3` | `s2/A3-admin-script` | Miles | |
| `.claude/worktrees/LIVE1` | `s10/LIVE1-free-test-site` | Miles | |

## 9. Follow-ups logged (not scheduled)

- From A6A4 (Derek): after a successful reset, the user's other unused reset tokens stay valid until they expire. Invalidate them in the same transaction. Candidate for Phase B.
- From A1A5 (Derek): an admin demoted with SQL needs both `role` and `approval_status` set. Add this to the runbook (C7) and to Stream 9.
