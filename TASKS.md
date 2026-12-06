# TASKS.md: execution status

Adrian is the only editor. The phase scope comes from `PLAN.md` §5 and the streams from §8. This file only tracks status, so it does not repeat them.

Last updated: 2026-12-06 (Adrian). ARCH-001 is done. No engineering work has started.

## 1. Phase gates

| Phase | Status | Gate to start | Exit (Verify) |
|---|---|---|---|
| A Stabilize | **Not started. Waiting for the user's go.** | User approval | PLAN §5 A Verify. Quentin checks it, then Arthur reviews the exit |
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
| 10 | Deployment | C1–C7 | Miles | Derek, Quentin | 2 |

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
| C3 | Phase A Verify requires a backend test for A1 and CI running backend tests against MySQL (A9). The backend harness itself is B3 (Stream 4, after 1). | Phase A cannot pass its own Verify without a minimal harness | Proposed P-001 in `DECISIONS.md` |
| C4 | A8 rewrites `.gitignore`, which the workspace setup also edited (`.claude/*` rules). | Small merge overlap | Miles keeps the `.claude/*` rules |
| C5 | A7's targets are 9 SQL calls in `adminController.js` (on the `users`, `provider_service` and `message` tables) and 3 in `messageController.js` (`provider_service` and `users`). They land in `userModel.js`, `providerModel.js` or `serviceModel.js`, and `messageModel.js`. | `providerModel.js` is used by the service approval flow | Lock it for Stream 3 |
| C6 | The backend port is hardcoded to 3000 (`server.js`). | Parallel worktrees cannot all run `npm start` at once | Tests use an ephemeral port by importing `app.js`. C1 later makes the port come from the environment |

## 4. Migration number registry

The migrations on `main` are `001`–`013` (latest: `013_payment_system.sql`). **Next free number: 014.**

| No. | Reserved for | Assignment | Status |
|---|---|---|---|
| (none) | | | |

Likely needs, which are not reserved yet:

- A4: a generated column and a unique index.
- B1: the `settings` table.
- B4: the `review` table.

A2 probably needs no migration, because `booking_payment.kind` already includes `penalty`. Confirm this in the A2 brief.

## 5. File locks (active assignments only)

| File or path | Locked by | Since |
|---|---|---|
| (none) | | |

## 6. Assignments

| ID | Phase / item / stream | Owner | Support | Branch / worktree | Status |
|---|---|---|---|---|---|
| ARCH-001 | Review of PLAN v2 | Arthur | none | none (read-only) | **Done** (advisory; handoff 2026-12-06). Verdict: proceed with changes. P-003 to P-006 await the user |

Assignment statuses move through: `brief` → `in progress` → `handoff` → `in QA` → `QA fail` or `QA pass` → `merged`. An assignment can also be `blocked`.

## 7. Proposed Phase A sequence (to run once the user approves)

1. **Wave 1, with 3 coding agents:**
   - Victor on Stream 1. A1 and A5 go first; then A6, A4 and A2. Derek reviews A4, A5 and A6.
   - Miles on Stream 2. A8 lands first and quickly, because it is a large, mechanical untracking. Then A3, with Derek's review, and the A9 CI skeleton.
   - Quentin builds the minimal backend test harness, if P-001 is approved. It goes in `Backend/test/` only, so it conflicts with nothing.
2. **Wave 2:** Derek on Stream 3 (A7), after Stream 1's change to `userModel.js` merges (C2). Victor reviews it.
3. A9 is completed by wiring the backend tests into CI once the harness and the A1 test are merged.
4. **Phase A exit:** Quentin runs the Verify checklist (QA.md §4), Arthur reviews the exit, and Adrian reports to the user.

In Phase B, Stream 7 (Reviews) and Stream 4 can start in parallel once Stream 1 merges, provided the user approves starting B.

## 8. Worktree and branch registry

| Worktree | Branch | Owner | Note |
|---|---|---|---|
| `.claude/worktrees/kind-almeida-e91d14` | `claude/kind-almeida-e91d14` | (older) | Has uncommitted work. **Do not touch** |
