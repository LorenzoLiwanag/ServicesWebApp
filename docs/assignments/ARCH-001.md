# ARCH-001: Independent review of PLAN.md v2

## Brief (written by Adrian, prepared during the workspace setup)

| Field | Value |
|---|---|
| PLAN phase / item / stream | Before Phase A / none / cross-cutting |
| Accountable owner | Arthur |
| Supporting agents | None. Arthur may use `scout` helpers for searches |
| Effort | high |
| Branch / worktree | None. This is read-only analysis of `main` |
| Depends on | The user's go |

**Objective.** Independently assess whether the adopted PLAN.md v2 is the right plan, and whether it is complete and correctly sequenced to deliver a secure, production-ready Works For You pilot. The plan must also leave the later tenancy retrofit mechanical.

**Scope.**

In:
1. The strategy (PLAN §0): pilot first, three seams, then retrofit tenancy. Is the choice of seams (A7, B1, B9) enough, and is anything cheap missing that would be expensive after launch?
2. The current-state audit (PLAN §1) against the actual code. Are there defects or debt the audit missed, especially in security, money and concurrency?
3. Phases A–C. Is the scope complete for a production pilot that holds client funds? Can each Verify criterion be tested, and is each one sufficient?
4. The workstream graph (PLAN §8) against the real file overlaps. Check the findings C1–C6 in `TASKS.md` §3 and look for others.
5. Proposal P-001 in `DECISIONS.md` (a minimal test harness in Phase A). Is it needed, and what is the smallest version?
6. The tenancy design (PLAN §6) and the deferral triggers (PLAN §7). Will the design hold, and are the triggers right?
7. The risks (PLAN §9) and the estimates. What is missing or optimistic?

Out: writing code, running migrations, editing PLAN.md, PRD V2 or other docs (you only propose), and re-deciding the agreed payment policy. Policy concerns may be raised, but only as questions for the user.

**Files you may edit.** Only the "Handoff" section of this file, plus new entries under "Pending approval" in `DECISIONS.md` marked **Proposed**.

**Acceptance criteria.**
1. Every finding has evidence (`file:line`, a command you ran, or a PLAN section) and is labelled Verified, Inferred or Unknown.
2. Findings are ranked. Each one carries its impact, a recommendation, and a timing: before A, before B, before launch, before E, or no change.
3. Every proposed change to PLAN.md is written as an explicit diff marked "Proposed: requires user approval".
4. The review names a verdict on the sequence for the start of Phase A: proceed as planned, proceed with changes, or stop.
5. It lists anything in PLAN v2 that should *not* change, so the user sees what was confirmed and not only what was criticised.

**Deliverables.** Write the review in the Handoff section below. Then message Adrian with `[From Arthur] ARCH-001: review complete`.

**Constraints.** PLAN §2 "Still open" questions stay open. Recommend how to settle them; do not answer them.

---

## Handoff (written by Arthur)

Reviewed 2026-12-06 against `main` at `ca9a61a`.

### 1. Verdict

**Proceed with changes.** PLAN v2 is the right plan. The strategy, the three seams and the order of the phases are sound, and nothing I found needs a redesign. The changes are additions: four things to settle before Phase A starts, and a set of money-audit and launch-hardening gaps to close before real money moves.

Before Phase A starts:

1. Approve P-001 (the minimal test harness), built with the database guard in F2.
2. Decide how a penalty is recorded on its booking (F3), because it shapes A2 and the Phase A migration.
3. Extend the Phase A Verify so A3–A6 are proven and not only built (F1).
4. Put the legal question (PLAN §2 question 9) to counsel now, in parallel (F10). This does not block engineering.

Six policy questions for the user are in §6. I recommend how to settle each one and do not answer them.

### 2. What I did and did not do

- Read in full: `PLAN.md`, `PRD_PAYMENT_SYSTEM_V2.md`, `ARCHITECTURE.md`, `TASKS.md`, `DECISIONS.md`, `QA.md`, every file under `Backend/src/`, `Backend/app.js`, `Backend/server.js`, all 13 migrations, `migrate.js`, `.env.example`.
- Ran `node Backend/src/utils/money.js` (passed: "money.js: all checks passed", Node v24.11.0) and read-only greps and counts.
- Frontend: reviewed by grep plus `App.js`, `utils/auth.js`, `utils/payments.js` and `api/bookings.js`. I did not read every component.
- Not done, because the brief excludes it: running the app, migrations or any test against a database. Findings about runtime behaviour are therefore labelled Inferred.
- Not read: `Backend/.env`. The GitHub repository's visibility is Unknown to me.

Labels: **Verified** means I read the code or ran the command cited. **Inferred** means it follows from the code or from documented MySQL behaviour but was not executed. **Unknown** means it needs a fact I do not have.

### 3. Findings, ranked

#### Settle before Phase A

**F1. Phase A cannot pass its own Verify, and half of its fixes have no proof. (Verified)**
- Evidence: the Verify at `PLAN.md:139` needs a backend test and CI running backend tests, but the harness is Stream 4, after Stream 1 (`PLAN.md:282`). `Backend/package.json:11` has no test script. The Verify names A1, A2, A7, A8 and A9 only. A3, A4, A5 and A6 are security and money fixes with no stated proof.
- Impact: Phase A either stalls on its gate or closes with four fixes that exist but are not verified.
- Recommendation: approve P-001 as scoped (skeleton only, scenarios stay in B3), and add one short test per fix for A2–A6. Each is about 15 lines on the skeleton. See the diff in §5.2.
- Timing: before Phase A.

**F2. The `_test` database guard can pass while the tests run against the dev database. (Verified in code; the dev database name is Inferred)**
- Evidence: `Database.js:7-11` builds the pool at import time and falls back to `root`, an empty password and the database `Services_Web_App`, which is also the name in `.env.example:5`. A worktree has no `Backend/.env`, because it is ignored, so those fallbacks apply there. ES module imports are evaluated before the importing file's own code, so a test file that sets `process.env.DB_NAME` and statically imports `app.js` sets it too late. A guard that checks the environment variable would then read `..._test` while the pool points at the dev database.
- Impact: a destructive test run against the dev database, which is exactly what CLAUDE.md §5 rule 5 forbids.
- Recommendation, as part of P-001:
  - Set the environment before any app module loads, through the npm script or a `--import` preload file.
  - Have the guard query `SELECT DATABASE()` on the real connection and refuse unless the result ends in `_test`, before any DROP or migrate.
  - Pin `PLATFORM_FEE_RATE=0.10` and `CANCEL_FEE_RATE=0.05` in the test environment, because `money.js:20-21` reads them at import and the tests assert literal amounts.
  - Sign test tokens directly with the test `JWT_SECRET`, and skip the rate limiters when `NODE_ENV=test`. Otherwise `authRoutes.js:27` (5 logins per 15 minutes) and `bookingRoutes.js:19-27` (20 bookings per hour) will throttle the suite.
  - Run migrations by spawning `node Database/migrate.js`; it is a script that exits the process (`migrate.js:56-62`), not a function. This also proves on every run that 001–013 apply to an empty database, which C4 depends on.
  - No new dependencies are needed: `node:test`, built-in `fetch` and the installed `mysql2` cover it.
- Timing: before Phase A.

**F3. A2 cannot "reference the booking that incurred the penalty", because nothing records it. (Verified)**
- Evidence: a penalty only increments `provider_profile.penalty_balance` (`bookingModel.js:380-385`, `paymentModel.js:278-283`). The amount is not stored on the booking. A deduction from a payout is recorded only as free text in a note (`paymentModel.js:181`).
- Impact: A2 as written (`PLAN.md:130`) has no row to point at when a balance comes from several bookings. The penalty balance can also never be reconciled, and penalties incurred after launch cannot be reconstructed exactly later.
- Recommendation: add one nullable column, `booking_request.penalty_amount`, written in the same UPDATE that settles the cancellation or the no-show (two call sites). A2's audit row then references a booking whose `penalty_amount` is set. This is a column, not a new table, and it records what the approved policy already does. It gives the identity: balance = penalties incurred − amounts deducted from payouts (`payout_due` minus the payout row's amount) − penalties paid directly.
- Timing: before Phase A, since it changes A2 and the Phase A migration. Diff in §5.2.

**F10. The legal question is scheduled for Phase C, but a "no" invalidates most of Phase B. (Judgment)**
- Evidence: `PLAN.md:88` marks question 9 as needed by C. The fallback at `PLAN.md:263` is the direct-to-provider model, which would replace the deposit, payout, refund and reconciliation work in B1, B3, B6 and B10.
- Impact: three weeks of payment work could be built before learning the model is not allowed. Asking costs no engineering time, and counsel usually takes weeks.
- Recommendation: ask now and keep C8 as the gate. Ask the client at the same time which kind of GCash account will receive deposits and what its wallet and monthly incoming limits are (Unknown; consumer wallets have such limits, and the figures must come from the client or GCash). A deposit that bounces off a limit has no handling in the app.
- Timing: before Phase A, in parallel with engineering.

#### Settle before Phase B

**F4. The reconciliation query (B10) as specified is close to a tautology. (Verified)**
- Evidence: B10 (`PLAN.md:159`) compares `refund_due + payout_due + platform_earned` with the deposit. Those three columns are written together from one `money.js` result (`bookingModel.js:335`, `bookingModel.js:377-379`, `paymentModel.js:273-277`), and the custom outcome is already checked by `sumsToDeposit` (`money.js:87-89`). The query never looks at `booking_payment`, which records what was actually sent.
- Impact: "reconciliation returns no rows" would stay true through a payout recorded with the wrong amount, a sent flag with no payment row, a drifting penalty balance, or cash held with no booking to explain it. It is the exit criterion for Phases B, C and D, and the reason the ledger is deferred.
- Recommendation: keep it as queries with no new tables, and make it four checks:
  1. The planned check on settlement columns.
  2. Columns against the payment rows: every `refund_sent_at` or `payout_sent_at` has exactly one `sent` row; the refund row equals `refund_due`; the payout row equals `payout_due` minus the penalty deducted.
  3. The penalty identity from F3, per provider.
  4. A cash position: verified deposits − refunds sent − payouts sent, split into held for open bookings, due but unsent, and earned. The admin compares this number with the real GCash balance each week. This is the check that would catch a real loss.
- Timing: before Phase B. Diff in §5.3.

**F9. B1 moves the rates into settings but not their safety rules. (Verified)**
- Evidence: the rule that the fee rate is at most 0.5, which keeps payouts from going negative, lives only in the environment reader (`money.js:11-21`). The cancel-fee rate is not snapshotted on the booking: `bookingModel.js:362` settles with whatever rate is current (`money.js:52`). PRD V2 §13 lists a fee-rate admin UI as out of scope.
- Impact: an editable fee rate without the bound can produce a negative payout. An edited cancel-fee rate changes the terms of bookings that clients have already paid for.
- Recommendation, the lighter option: B1 stores both rates in `settings` (that is the seam) and validates them in the model (0 to 0.5 for the fee, 0 to 1 for the cancel fee, whole thousandths), but the pilot Settings tab edits only brand, contact, payee details and the QR. If the user wants the rates editable in the pilot, add a `cancel_fee_rate` snapshot at acceptance in B1, as F6 in PLAN §5 already plans for Phase F. See question Q-D.
- Timing: before Phase B. Diff in §5.3.

**F11. The workstream graph has four more conflicts, and one sequencing risk. (Verified by grep)**

These continue the numbering in `TASKS.md` §3. I confirm C1–C6 as written.

| ID | Finding | Handling |
|---|---|---|
| C7 | B9 says the wrapper is used by "all `src/api/*` modules" (`PLAN.md:158`), but 14 of the 60 `fetch(` calls are outside `src/api/`: `ProviderServicesWidget.jsx` (5), `ProfilePage.jsx` (4), and one each in `LoginForm.jsx`, `RegistrationForm.jsx`, `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx` and `utils/auth.js`. B9 therefore touches 13 files, and it overlaps Stream 7 (`DashboardMyBookings.jsx`, `ServiceDetailPage.jsx`), Stream 9 (`api/admin.js`) and A2's UI. PLAN §8 marks Stream 7 as parallel | Split B9. The wrapper part is a mechanical, frontend-only refactor with no backend dependency: land it first and alone, before Streams 7 and 9 touch the frontend. The brand-from-config part follows B1. Verify by grep: `fetch(` appears only in the wrapper |
| C8 | B2 sends "from the existing `notify()` helper", which lives in `bookingController.js:23` and is imported by `paymentController.js:22`. The "new request" event does not use it (`bookingController.js:65-80` calls `createNotification` directly). Stream 8 adds events in the same two controllers (the B5 expiry job in `runPaymentJobs`, the B6 rejection path) | Do not run Streams 6 and 8 at the same time. Lock `bookingController.js` and `paymentController.js` for whichever is active |
| C9 | A9 adds ESLint to `Backend/` while Streams 1 and 3 are editing it | The ESLint config must pass on the current code with no mass `--fix`. Any formatting sweep goes last, alone |
| C10 | A8 removes 1,449 tracked `node_modules` files. Any checkout that moves onto that commit loses its installed modules | After A8 merges, run `npm ci` in `Backend/` on `main` and in every worktree. A8 should also remove the stray root `package.json` and `package-lock.json` and `Backend/services-web-app/` |
| C11 | Streams 5 and 9 both add a tab to the 861-line `AdminPage.jsx` | Put each new tab in its own file under `components/admin/`, as `AdminPaymentsTab.jsx` already does. The shared edit becomes one line each |

Sequencing: B1 changes how the rates reach every money calculation, which makes it the riskiest refactor in Phase B. PLAN §8 lets Stream 5 start after Stream 1, in parallel with the tests. I recommend that the backend half of Stream 5 starts only after Stream 4 has merged the core money scenarios (completion, the four cancellations, payout with a penalty). The tests assert literal amounts over HTTP, so they are the regression net for that refactor. Diff in §5.5.
- Timing: before Phase B.

**F12. The Phase B and C Verify criteria leave items unproven. (Verified against the PLAN text)**
- Evidence: the B Verify (`PLAN.md:161`) covers B1, B2, B3 and B10. It has no criterion for B4 (reviews), B5 (expiry), B6 (grace period), B7 (deactivation), B8 (limits) or B9 (wrapper).
- Recommendation: one rule instead of six criteria: every Phase B item has at least one automated test in the suite, and money or deadline tests assert literal values. For the B2 check, nodemailer's built-in `jsonTransport` in the test environment replaces the "local mail catcher" with no new dependency or process in CI.
- Timing: before Phase B. Diff in §5.3.

#### Settle before launch

**F5. Money can reach the platform and never appear on the ledger. (Verified)**
- Evidence: PRD §5.4 says an amount mismatch is rejected. A rejected deposit does not stop expiry (`bookingModel.js:409-415`) or an unpaid cancellation (`bookingModel.js:359-363`). The refund queue requires a verified deposit (`paymentModel.js:186-188`, `paymentModel.js:204-210`).
- Impact: a client sends ₱900 for a ₱1,000 deposit, the admin rejects the proof, and the booking expires. The platform holds ₱900 that no screen shows and no query reconciles.
- Recommendation: the lightest fix is a runbook entry plus one line in B10 that lists rejected deposits on expired or cancelled bookings for manual review. How the money goes back is a policy question (Q-A).
- Timing: before launch.

**F6. A `confirmed` booking can hold a deposit forever, and the admin has no way out. (Verified)**
- Evidence: only the provider moves a booking out of `confirmed` (`bookingModel.js:326-333`). Only a party can raise a hold (`bookingModel.js:389-398`), and the admin can resolve only a booking that is already on hold (`paymentModel.js:254`). Nothing times out a `confirmed` booking. B7 makes this more likely: a deactivated user is blocked from every route (`auth.js:50-52`), so they cannot mark done, confirm, cancel or report.
- Impact: held client money with no path in the product. The only fix would be SQL on the production database.
- Recommendation: let an admin place the hold, reusing the existing transition and the existing four outcomes. Add a "confirmed and more than N days past the service date" list to B10. The B7 brief should say what deactivation does when the user has open bookings. What should happen to the deposit, and after how long, is a policy question (Q-B).
- Timing: before launch (with B7).

**F7. Decision D20 says the admin edits the date for an agreed reschedule, but no code can do it. (Verified)**
- Evidence: `scheduled_start` is written only at creation (`bookingModel.js:173`) and acceptance (`bookingModel.js:300`). B7 gives the admin a read-only bookings list (`PLAN.md:156`).
- Impact: rescheduling is likely to be the most common request in the pilot. Today the choices are SQL on production, or cancel and rebook, which costs the client the 5% cancellation fee or the provider a penalty.
- Recommendation: either a small admin action in B7 (one conditional UPDATE of `scheduled_start` and `deposit_due_at` on a booking that is not on hold, with a note of who and why), or an explicit decision that the pilot handles it by cancel and rebook. See Q-C.
- Timing: before launch.

**F8. The two GCash destinations can be changed with only a bearer token. (Verified)**
- Evidence: a provider can change the payout number at any time, including after completion (`providerController.js:78-90`), and the payout uses the live value (`paymentModel.js:158`, `paymentModel.js:180`). B1 will make the platform's payee number and QR editable at runtime (`PLAN.md:143`); today they need a rebuild. The token sits in `localStorage` (`services-web-app/src/utils/auth.js:9`). No notification is sent on either change.
- Impact: one stolen provider session redirects that provider's payouts. One stolen admin session redirects every client deposit. These are the highest-value targets in the system.
- Recommendation, with no new dependency and no 2FA: require the current password to change either destination (the check already exists at `authController.js:143-158`), notify the account holder on a payout change and all admins on a payee change (in-app, and by email once B2 exists), and record who changed it and when.
- Timing: before launch (in B1, with the email in B2).

**F13. A dispute resolution does not record which admin decided it. (Verified)**
- Evidence: `resolveHold` receives `adminId` and never uses it (`paymentModel.js:251-285`). Deposit reviews, payouts and refunds do record the admin.
- Impact: the one admin action that decides who gets disputed money has no author. It cannot be backfilled later.
- Recommendation: store it, either in two columns (`hold_resolved_by`, `hold_resolved_at`) in a Phase B migration or as a prefix in `hold_resolution`. The columns are the better record.
- Timing: before launch.

**F14. Credentials are in git history and the remote is GitHub. (Verified for the history and the remote; visibility Unknown)**
- Evidence: `seed_admin.js:4-11` hardcodes an admin email and password and prints the password. `Database/seed.js` and `qa_harness.mjs` contain literal passwords too. `origin` is a GitHub repository. A3 and A8 remove these from the tree, not from history, and rewriting history is forbidden.
- Impact: none of those values may ever be used in production.
- Recommendation: add a C8 gate: no production account uses a password that was ever committed, and the repository is confirmed private.
- Timing: before launch.

**F12 (continued). Launch hardening missing from Phase C. (Verified)**

| Gap | Evidence | Recommendation |
|---|---|---|
| The app's default database user is `root` with an empty password | `Database.js:9-10` | C1: a dedicated MySQL user with data privileges on the app schema only. Migrations run as a separate user |
| `JWT_SECRET` is checked only for presence | `server.js:15`, placeholder at `.env.example:8` | C1: in production, refuse to start on the placeholder or on fewer than 32 characters. A forged admin token is the consequence otherwise |
| The health check cannot fail | `app.js:41-43` returns 200 without touching the database. Job errors are only logged (`server.js:9-10`) | C7: `/api/health` runs `SELECT 1` and reports the seconds since the last successful job run, returning 503 when stale. The uptime monitor then covers "alert on job failure" with no alerting stack |
| UAT exercises only the payout | `PLAN.md:173` | C9: a second small booking that is cancelled early, so the refund path runs with real money too |
| Same-origin build | `REACT_APP_API_BASE_URL \|\| "http://localhost:3000"` appears in 7 files; an empty value falls back to localhost | The B9 wrapper must accept an empty base URL. With helmet's default policy, CRA also needs `INLINE_RUNTIME_CHUNK=false` |
| No operator runbook | none exists | One page in Phase C: wrong-amount deposits, reschedules, stuck bookings, how to run reconciliation |

- Timing: before launch. Diff in §5.4.

#### Settle before Phase E

**F15. The tenancy design holds, with four gaps to close in the Phase E design. (Schema facts Verified; MySQL behaviour Inferred)**
- The model (shared schema, `tenant_id`, composite foreign keys, host-based resolution, tokens bound to the tenant) is standard and right for this size. I would not move any of it earlier.
- Gap 1: E6 and isolation check 6 require "only composite foreign keys", but eight existing foreign keys use `ON DELETE SET NULL` (`001:43-45`, `001:65-67`, `001:116-118`, `004:7-8`, `005:7-8`, `006:15-16` and two at `013:49-52`). MySQL cannot set a composite key to NULL when one of its columns is `tenant_id NOT NULL`. Phase E must convert these to RESTRICT, which is safe today because the app never deletes users and already blocks deleting a category in use.
- Gap 2: `booking_request` cascades on user deletion (`001:84-89`). No code path deletes a user, but one manual DELETE would remove booking history. Convert to RESTRICT in any Phase B migration. New tables (`review`, `settings`) should use RESTRICT from the start so they do not add to gap 1.
- Gap 3: enforcement layer 2 assumes a query helper. Today the models call the pool directly at 102 call sites, and 12 more sit in controllers until A7. Phase E therefore introduces the helper and touches every call site. That is still mechanical, and A7 is what makes it so.
- Gap 4: `findAllAdminIds` (`userModel.js:87-92`) and the message-log count are global by design. The isolation suite's item 7 covers them; the Phase E brief should name them.
- Also for the Phase E plan: subdomains need a wildcard certificate, and the tenancy migration must be rehearsed on a restored production backup before it runs, because `migrate.js` is not transactional and by then the database holds real money records.
- Timing: before Phase E. Only the RESTRICT rule for new tables applies earlier (Phase B).

#### Smaller findings

**F16. Corrections to the PLAN's statements of fact. (Verified)**
- Question 6 says browsing "requires an approved account" (`PLAN.md:85`). That is true only in the UI (`App.js` wraps `/services` in `RequireAuth`). The API is public: `serviceRoutes.js:10-12` has no `requireAuth`. It returns display names and bios, not emails, so the exposure is low, but the default "keep as is" should say which layer it means.
- The off-platform risk row (`PLAN.md:305`) defers a decision about returning the client's email. The frontend never uses that field (0 references to `clientEmail` in `services-web-app/src`). Removing it from `BOOKING_SELECT` (`bookingModel.js:54`) is a one-line deletion that needs no decision.
- The legacy completion path (`bookingModel.js:318-324`, `bookingController.js:156-162`) cannot be reached on a clean production database, because every accepted booking has a deposit. Delete it before launch.
- Two brand strings sit outside `emailService.js`, in notification text at `adminController.js:51` and `adminController.js:91`. The counts of 23 (email) and 9 (frontend) in the PLAN are correct.

**F17. Concurrency is well built; two races should be tested and not assumed. (Inferred)**
- Every status change I read is a conditional UPDATE that checks `affectedRows`, and payouts and refunds lock the row with the unsent condition. This matches CLAUDE.md §5 rule 3.
- Cancel against a simultaneous deposit submission depends on when InnoDB opens the read view for the scalar subquery in `loadBooking` (`bookingModel.js:194-208`). I believe it is safe, because the subquery runs after the row lock is granted. If it is not, a booking could be cancelled as unpaid while a deposit is under review. The expiry job avoids the question by putting the check in the UPDATE's WHERE clause (`bookingModel.js:409-415`); the same guard on cancel is the fix if the test fails.
- B3's "two simultaneous actions" should name the money races: double payout, double refund, verify against reject, cancel against verify, cancel against submit, submit against expiry at the deadline, confirm against report, and two deposits with one reference.
- Lower value, no action needed for the pilot: the duplicate-booking check (`bookingModel.js:157-167`) and `findOrCreateConversation` (`messageModel.js:3-19`) are read-then-insert and can produce a duplicate under a double click.

**F18. The estimates are optimistic. (Judgment)**
- Phase A: 9 items plus the harness and CI, each with a brief, a handoff, a QA pass and a merge, and CI needs a push that the user approves. I expect 1.5 to 2 weeks, not 1.
- Phase B: the file locks serialize the critical path as Stream 1, then 4, then 5, then 8, with 6 and 9 behind 5. B3 will also find defects in the existing payment code, and the fixes need the locked files. I expect 3 to 4 weeks, not 2.
- Phase E: 114 SQL call sites, 73 routes that each need an isolation fixture, composite keys on every table and the eight conversions in F15. I expect 4 to 6 weeks, not 3 to 4.
- These do not change the plan. They change what to tell the client.

### 4. Answers to the seven scope questions

1. **Strategy and seams.** Sound. A7, B1 and B9 are the right three, and I would not pull any tenancy work forward. What is cheap now and expensive after launch is not tenancy but audit trail, because it cannot be backfilled once real bookings exist: the penalty per booking (F3), who resolved a hold (F13), who changed a GCash destination (F8), and RESTRICT on new foreign keys (F15).
2. **Audit against the code.** PLAN §1's nine defects are all real; I confirmed each in the code. What the audit missed is in F3–F9, F13, F14 and the table in F12. None is a remote exploit. Authorization is otherwise in good shape: apart from A1 and A5, every route I read scopes by the caller or requires admin.
3. **Phases A–C.** The scope is nearly complete for a pilot that holds client funds. The gaps are F5–F8 and the hardening table. The Verify criteria are testable but not sufficient: see F1 and F12.
4. **Workstreams.** C1–C6 confirmed. C7–C11 and one sequencing change are in F11.
5. **P-001.** Needed. The smallest version is in F2: one helper file, one npm script and the A1 test, with no new dependencies.
6. **Tenancy design and triggers.** The design holds, with the gaps in F15. The §7 triggers are right. I would add four rows so that known omissions are deferred on purpose and not forgotten (diff in §5.6).
7. **Risks and estimates.** Missing risks: GCash account limits (F10), runtime-editable payee details (F8), off-ledger money (F5), credentials in history (F14). Estimates in F18.

### 5. Proposed PLAN.md changes

**Every diff below is Proposed: requires user approval.** They are also listed in `DECISIONS.md` as P-003 to P-006.

#### 5.1 Section 2 (open questions)

```diff
-| 6 | Should browsing services require login? Today it requires an approved account | Keep as is for the pilot | B |
+| 6 | Should browsing services require login? Today the UI requires an approved account, but the API (`/api/services/*`) is public | Keep as is for the pilot | B |
-| 9 | Holding client money: BSP rules, AML, tax receipts, Data Privacy Act | Counsel review before any real money moves | C |
+| 9 | Holding client money: BSP rules, AML, tax receipts, Data Privacy Act. Also the type and limits of the GCash account that receives deposits | Counsel review before any real money moves. Ask at the start of Phase A | A (ask), C (answer) |
```

Plus the new questions Q-A to Q-E from §6, numbered 14 to 18.

#### 5.2 Phase A

```diff
-- A2. Admin action "record penalty paid": one transaction that reduces `penalty_balance` and writes an audit row. `booking_payment.booking_request_id` is NOT NULL, so reference the booking that incurred the penalty.
+- A2. Record each penalty on its booking: a nullable `booking_request.penalty_amount`, set in the same UPDATE that settles a late provider cancellation or a provider no-show. Admin action "record penalty paid": one transaction that reduces `penalty_balance` and writes a `booking_payment` row of kind `penalty` against a booking whose `penalty_amount` is set.
+- A10. Minimal backend test harness (P-001): `node:test`, a fresh `swa_<ID>_test` database per run, a guard that checks `SELECT DATABASE()` before any destructive statement, and the app on an ephemeral port. Scenario coverage stays in B3.

-Verify: CI is green. A test proves a booking cannot be created against a provider who does not own the service. A penalised provider can be cleared by an admin and can accept again. No controller file contains SQL. A fresh clone has no committed `node_modules`.
+Verify: CI is green. Tests prove: a booking is always created against the provider who owns the service (A1); a penalised provider can be cleared by an admin and can accept again (A2); the admin script creates an admin who can log in (A3); two simultaneous deposits with one reference produce one success, and a rejected reference can be reused (A4); a role change in the database takes effect on an existing token (A5); a reset token works once under two simultaneous uses (A6). Under `Backend/src/`, only `models/` and `config/` import the pool. A fresh clone has no committed `node_modules`.
```

#### 5.3 Phase B

```diff
-- B1. Settings seam. One-row `settings` table: brand name, contact email, GCash name, number and QR file, fee rate, cancel-fee rate. `GET /api/public/config` returns brand and contact. Payee details and the QR are returned only to authenticated users. `money.js` takes rates as arguments (it already accepts them) instead of reading env at import. Admin "Settings" tab edits values and uploads the QR, reusing the magic-byte check in `paymentController.js`.
+- B1. Settings seam. One-row `settings` table: brand name, contact email, GCash name, number and QR file, fee rate, cancel-fee rate. `GET /api/public/config` returns brand and contact. Payee details and the QR are returned only to authenticated users. `money.js` takes rates as arguments (it already accepts them) instead of reading env at import. The settings model enforces the rate bounds that `money.js` enforces today (fee 0 to 0.5, cancel fee 0 to 1, whole thousandths). Admin "Settings" tab edits brand, contact and payee details and uploads the QR, reusing the magic-byte check in `paymentController.js`; the rates are not editable in the pilot UI. Changing payee details requires the admin's current password, notifies all admins, and records who changed them and when. The same three rules apply to a provider changing payout details.
-- B7. Admin: user list with deactivate and reactivate (the `is_active` checks already exist); read-only bookings list.
+- B7. Admin: user list with deactivate and reactivate (the `is_active` checks already exist); read-only bookings list; an admin can place a booking on hold, so a stuck `confirmed` booking can be resolved with the existing outcomes. Hold resolutions record the admin and the time.
-- B9. Frontend: one fetch wrapper used by all `src/api/*` modules that sets the base URL and clears the session on 401; brand name read from `/api/public/config` instead of the nine hardcoded places.
+- B9. Frontend: one fetch wrapper used by every call site (46 in `src/api/*`, 14 in pages, components and `utils/auth.js`) that sets the base URL, accepts an empty base URL for same-origin hosting, and clears the session on 401; brand name read from `/api/public/config` instead of the nine hardcoded places.
-- B10. Reconciliation query for admins: any terminal booking with a verified deposit where refund + payout + platform earned does not equal the deposit. Must return no rows.
+- B10. Reconciliation queries for admins. Each must return no rows: (1) a terminal booking with a verified deposit where refund + payout + platform earned does not equal the deposit; (2) a sent refund or payout without exactly one matching `booking_payment` row of the right amount; (3) a provider whose `penalty_balance` differs from penalties incurred minus deducted minus paid; (4) a rejected deposit on an expired or cancelled booking, or a `confirmed` booking more than 7 days past its service date (both for manual review). Plus a cash-position report: verified deposits minus refunds and payouts sent, split into held, due and earned, for the admin to compare with the GCash balance.

-Verify: all B3 scenarios pass in CI. A client can pay using payee details and QR served by the API, and an admin can change them without a deploy. Each event in B2 produces one email in a local mail catcher. Reconciliation returns no rows after the full test run.
+Verify: all B3 scenarios pass in CI, and every other Phase B item has at least one automated test. A client can pay using payee details and QR served by the API, and an admin can change them without a deploy. Each event in B2 produces one email in the test transport. `fetch(` appears only in the wrapper. Reconciliation returns no rows after the full test run.
```

In B3, replace the generic concurrency line with the named races in F17.

#### 5.4 Phase C

```diff
-- C1. Same-origin deployment: the API and the built frontend on one host. Port from env, `trust proxy` set, helmet, a global error handler, `NODE_ENV=production`.
+- C1. Same-origin deployment: the API and the built frontend on one host. Port from env, `trust proxy` set, helmet, a global error handler, `NODE_ENV=production`. The app connects as a MySQL user with data privileges on its own schema only. In production the server refuses to start if `JWT_SECRET` is the example placeholder or shorter than 32 characters.
-- C7. Uptime check on `/api/health`; alert on job failure and failed emails.
+- C7. `/api/health` checks the database and reports the time since the last successful job run, returning 503 when either fails. Uptime check on it; alert on failed emails. One-page operator runbook.
-- C8. Non-engineering gates: legal sign-off (question 9), client confirmation of the late-cancel split (question 1), production admin created with A3.
+- C8. Non-engineering gates: legal sign-off (question 9), client confirmation of the late-cancel split (question 1), production admin created with A3, no production account uses a password that was ever committed, and the repository is private.
-- C9. UAT: one small real GCash booking from request through payout.
+- C9. UAT: two small real GCash bookings, one from request through payout and one cancelled early through refund.
```

#### 5.5 Section 8 (workstreams)

```diff
-| 5 | Settings seam | B1, B9 | new settings model, `money.js` callers, `payments.js`, `BookingPayment.jsx`, `AdminPage.jsx` | After 1 |
+| 5 | Settings seam | B1, B9 (brand from config) | new settings model, `money.js` callers, `payments.js`, `BookingPayment.jsx`, a new `components/admin/` tab | After 1 and the core money scenarios of 4 |
+| 5a | Fetch wrapper | B9 (wrapper) | all `src/api/*`, 7 other frontend files | Alone on the frontend, before 7 and 9 |
-| 7 | Reviews | B4 | new migration and model, `DashboardMyBookings.jsx`, `ServiceDetailPage.jsx` | Parallel |
+| 7 | Reviews | B4 | new migration and model, `DashboardMyBookings.jsx`, `ServiceDetailPage.jsx` | After 5a |

-Streams 1, 5 and 8 touch the payment and booking files and must not run at the same time. Streams 5 and 9 both edit `AdminPage.jsx`.
+Streams 1, 5 and 8 touch the payment and booking files and must not run at the same time. Streams 6 and 8 both edit the notification call sites in `bookingController.js` and `paymentController.js` and must not run at the same time. New admin tabs go in their own files under `components/admin/`.
```

#### 5.6 Sections 7 and 9

```diff
+| Rescheduling flow for clients and providers | Admin date edits exceed a few per week |
+| Partial deposits and overpayments | Wrong-amount transfers appear in the weekly reconciliation review |
+| Automatic deletion of payment proofs | Counsel sets a retention period (question 10) |
+| Two-factor login for admins | A second admin account exists, or any account takeover is reported |
```

```diff
-| Off-platform deals to avoid the fee | Lost revenue | The booking API does not expose phone numbers, but it does return the client's email to the provider from the request stage; decide in Phase B whether to withhold it until the deposit is verified |
+| Off-platform deals to avoid the fee | Lost revenue | The booking API does not expose phone numbers. Remove the unused `clientEmail` field from booking responses in Phase B |
+| A stolen admin or provider session changes a GCash destination | Deposits or payouts redirected | Password re-entry, notification and an audit record on every change (B1) |
+| Deposits exceed the receiving GCash account's limits | Client payments fail outside the app | Confirm account type and limits with the client (question 9) |
+| Money received without a verified deposit (wrong amount, rejected proof) | Funds held with no record | Reconciliation review list (B10) and the runbook (C7) |
```

### 6. Questions for the user

These are policy, so they stay Open. Each has my recommended way to settle it.

| # | Question | How I would settle it |
|---|---|---|
| Q-A | A client transfers the wrong amount, the proof is rejected and the booking expires or is cancelled. How is that money returned, and is anything kept? | Ask the client (Eric). Until answered, default to a full manual return outside the app, logged in the runbook |
| Q-B | A provider never marks a `confirmed` job as done and nobody reports a problem. What happens to the deposit, and after how many days? | Ask the client. Default: after 7 days it appears on the review list and an admin places it on hold and resolves it |
| Q-C | D20 says the admin edits the date for an agreed reschedule. Build the small admin action, or handle reschedules by cancel and rebook during the pilot? | I recommend the admin action. Cancel and rebook charges the client 5% for something both sides agreed to |
| Q-D | Should the fee and cancel-fee rates be editable in the pilot admin UI? PRD V2 §13 says no | I recommend no for the pilot. If yes, B1 must also snapshot the cancel-fee rate on each booking |
| Q-E | A provider can mark a job done from 00:00 on the service date, before the start time (`bookingModel.js:201`). That starts the client's 48-hour window early. Intended? | Ask the client. The lightest change is to allow it only from the start time |
| Q-F | Is the GitHub repository private? | A fact for the user to confirm (F14) |

### 7. What should not change

I checked these against the code and they are right as they stand.

- **Pilot first, tenancy in Phase E.** One tenant cannot show what must vary, and nothing in the code makes the retrofit harder if it waits, provided A7 lands.
- **The three seams.** All SQL in models, one settings row, one fetch wrapper. No `tenant_id`, `ctx` or query helper before Phase E.
- **`DECIMAL(10,2)` with integer-centavo math.** `money.js` is exact for the full column range and its self-check passes. Converting to BIGINT would gain nothing.
- **Conditional transitions and the transaction boundaries.** Every status change and every money movement I read follows CLAUDE.md §5 rule 3.
- **No double-entry ledger for the pilot,** provided B10 is strengthened as in F4. With that, the per-booking columns and `booking_payment` are enough at pilot volume.
- **Enumerating routes from the router stack** in place of a `defineRoute` registry.
- **The §7 deferrals and their triggers.** I would add rows, not move any.
- **The Phase A item list and its order,** with A1 and A5 first.
- **Proof handling.** Files outside any static directory, a magic-byte check, random names, and a stream route limited to the admin and the paying client.
- **Per-request revalidation in `requireAuth`** (deactivation, rejection and password change all take effect immediately). A5 completes it.
- **Time handled in SQL at `+08:00`,** tests that backdate rows instead of mocking the clock, and a clean production database (C4).
- **The stream rules:** 1, 5 and 8 never together, at most three coding agents, and migration numbers reserved centrally.

### 8. Files changed by this assignment

- `docs/assignments/ARCH-001.md`: this Handoff section.
- `DECISIONS.md`: new entries P-003 to P-006 under "Pending approval", all **Proposed**.

Both are uncommitted in the working tree on `main`, for Adrian to commit. No application code, migration, `PLAN.md` or PRD file was touched.

---

## QA verdict: not applicable

This assignment is advisory. The user decides which recommendations to adopt.
