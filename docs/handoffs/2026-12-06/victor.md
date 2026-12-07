# Victor handoff, 2026-12-06

No work in flight. Every assignment I worked on today is merged into `main`.

## Done today

| ID | What | Status |
|---|---|---|
| A1A5 | The booking's provider comes from the service owner (A1). The role comes from the database, not the token (A5) | **Merged** `c8beeac` (QA PASS `a8f944a`, Derek review `62f8ad7`) |
| A6A4 | Single-use password reset in one transaction, and an escaped reset email (A6). Migration 014: unique live GCash reference, a generated column plus a UNIQUE index (A4). I later split 014 into two statements for TiDB (HOST-1 T2) | **Merged** `f73f689` |
| HOST2 | TiDB query fixes: no subqueries inside `ON`, and "latest row" picked by `created_at DESC, id DESC` (T3, T4, T5) | **Merged** to `main` (see TASKS.md) |
| HOST3 | Migration 016: proofs stored in `booking_payment.proof_data`. No disk writes. A disk fallback for old rows uses `sendFile` with `root` (QA-1). `PAYMENT_PROOF_DIR` overrides the folder. The access check is in `getDepositProof`'s WHERE (Derek's hardening) | **Merged** (QA PASS `dee7edd`). The 5 MB row on TiDB is checked in HOST6 |

Details, test evidence and negative controls are in each `docs/assignments/<ID>.md`.

## Where I left off

- No assignment is active. I have no uncommitted work in any worktree. The A6A4 and HOST2 worktrees are already removed. My A1A5 and HOST3 worktrees hold nothing uncommitted.
- **Likely next (TASKS.md §8):** A2, "record penalty paid". It uses migration **015** (reserved: nullable `booking_request.penalty_amount`, ARCH-001 F3) and needs an admin UI action. TASKS conflict C1 says the handler belongs in `paymentController.js` (imported by `adminRoutes.js:20`) and the UI in `components/admin/AdminPaymentsTab.jsx`, which may involve Sofia. Wait for Adrian's brief.

## Blockers and open items (all in TASKS.md §9, listed here because they are mine)

- **Mark as done too early (UI1 QA):** the server allows "Mark as done" from the start of the service day (`DATE(scheduled_start) <= CURDATE()`). The UI allows it only from the booking start time. This waits on the user's answer to Q-E.
- **Pending-users list (UI1 item A2):** the admin list needs role and phone from `findPendingUsers` (`userModel.js`). Backend work, not yet assigned.
- **Reset tokens (from A6A4, Derek):** after a successful reset, invalidate the user's other unused reset tokens in the same transaction. A Phase B candidate.
- **Non-string reset token (A6A4 QA):** it returns 500 instead of 400. This predates A6A4 and is small.
- **Old proofs on disk:** the disk fallback in `streamDepositProof` (marked `ponytail:`) can be removed once HOST5's copy script has filled `proof_data` everywhere.

## Know before you start

- **Worktree git guard:** while in a worktree, the harness refuses compound commands that mix `cd` and `git`, or chain several `git` calls with `&&`/`;` plus redirects. Run git commands one at a time, from inside the worktree.
- **Test harness:** `cd Backend && npm ci && npm test`. The database is `swa_<worktree>_test`, and the login is in `%USERPROFILE%\.swa\test-db.env`. Each test file runs in its own process. `helpers.js` gives `startApp`, `createUser`, `seedBasics` and `db`. For a booking that needs a deposit, insert an `accepted` `booking_request` row directly. See `Backend/test/host3-proofs.test.js` and `a4-live-reference.test.js`.
- **Negative control method I used each time:** commit first. Then `git show main:<file> > <file>` for the changed sources, run `npm test` and record which new tests fail, then `git checkout HEAD -- <files>` to restore.
- **MySQL 8:** `rows` is a reserved word, so don't use it as an alias.
- **TiDB (the live database):** use one change per `ALTER` (an `ALTER` that adds a column and indexes it fails). No subqueries inside `ON`. Ids are not handed out in commit order, so order by `created_at, id`. Each row is limited to 6 MB (proofs are at most 5 MB).
- **mysql2:** an `undefined` bind value throws, so give optional model parameters a `null` default (as `submitDeposit`'s `proofData = null` does).
- **Re-running migration 014:** if two live deposits already share a reference, `ADD UNIQUE INDEX` fails and leaves the generated column behind. Recovery is in the A6A4 handoff. Run its duplicate-check query before applying 014 to a new database.
- `Backend/test/a4-migration-check.mjs` is a manual check, not part of `npm test`. Run it after `npm test` in the same worktree.
- **Old header in the role file:** step 8 of `.claude/agents/victor.md` still shows `[From Victor]` without the session id. CLAUDE.md §3 (`[From Victor <session-id>]`) wins.
