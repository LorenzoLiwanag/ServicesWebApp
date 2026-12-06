# HOST2: Engine-neutral query fixes for TiDB (T3, T4, T5)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-011/DEC-012 free hosting, prerequisite (HOST-1 §2) / Stream 1 |
| Accountable owner | Victor |
| Supporting agents (and their role) | Derek reviews. Arthur's HOST-1 has the tested rewrite |
| Effort | high |
| Branch / worktree | `s1/HOST2-tidb-queries` / `.claude/worktrees/HOST2` |
| Test database | `swa_host2_test` (MySQL). The TiDB run comes later, in Quentin's HOST-1 item 7 |
| Migration numbers reserved | none |
| Depends on (must be merged first) | Start after you push the 014 split to A6A4. Branch from `main` as it is now |

**Objective.** Make the booking and conversation reads work on TiDB, and keep them identical on MySQL. No behaviour change.

**Scope.**
- In:
  1. **T3.** `BOOKING_SELECT` (`bookingModel.js:64-69`) has a subquery inside an `ON` clause, which TiDB rejects, so every booking read returns 500. Move the "latest deposit row" lookup into select-list subqueries ordered by `created_at DESC, id DESC LIMIT 1`. Arthur tested this form; see HOST-1 §2.
     - For payout and refund, either confirm from the code that a booking can have at most one payout row and one refund row (then a direct join is fine), or use the subquery form. State which in the handoff.
  2. **T4.** The same fix in `getConversationsForUser` (`messageModel.js:50-55`).
  3. **T5.** Wherever "latest payment row" is picked by `MAX(id)` or `ORDER BY id`, including `loadBooking` (`bookingModel.js:194-208`), order by `created_at DESC, id DESC`.
  4. Add a test or tests showing that a booking with a rejected deposit followed by a resubmitted one reports the **latest** deposit's status, and that the conversation list still loads.
- Out (do not touch):
  - migrations
  - `paymentModel.js` (A6A4 is in QA)
  - `app.js` and `server.js`
  - the frontend
  - proofs in the database (that waits on the user's approval of P-008)

**Files you may edit.** These are locked in TASKS.md §5:
- `Backend/src/models/bookingModel.js` (`BOOKING_SELECT`, `loadBooking`)
- `Backend/src/models/messageModel.js` (`getConversationsForUser`)
- new `Backend/test/host2*.test.js`

**Acceptance criteria.**
1. No subquery sits inside an `ON` clause anywhere under `Backend/src/`. Show the grep.
2. "Latest row" never depends on id order alone.
3. All existing tests pass unchanged, plus the new ones. `node src/utils/money.js` passes.

**Required tests.** `cd Backend && npm test` and `node src/utils/money.js`, with the output of both in the handoff.

**Deliverables.** Commits on the branch, plus the handoff below.

**Business or policy constraints.** None of the open questions apply. Behaviour must not change.

---

## Handoff (written by the owner)

- Summary:
  - **T3.** `BOOKING_SELECT` no longer joins `booking_payment` three times with `ON x.id = (SELECT MAX(id) ...)`. The five payment columns (`depositStatus`, `depositNote`, `payoutAmount`, `payoutReference`, `refundReference`) are now select-list subqueries built by a small helper, `latestPayment(kind, column)`. Each is `SELECT bp.<column> FROM booking_payment bp WHERE bp.booking_request_id = br.id AND bp.kind = '<kind>' ORDER BY bp.created_at DESC, bp.id DESC LIMIT 1`. Both arguments are constants in the code, never input. Result columns and names are unchanged.
  - **Payout and refund: subquery form, not a direct join.** From the code, a booking gets at most one payout row and one refund row. `sendPayout` and `sendRefund` insert only inside a transaction that first locks the booking with `payout_sent_at IS NULL` or `refund_sent_at IS NULL` (`... FOR UPDATE`), then sets that column. But nothing in the schema enforces it. A direct join would silently duplicate the booking row if a second row ever appeared, so I used the subquery form for all three kinds. On MySQL the cost is five small correlated subqueries per booking row, against the `idx_booking_payment_booking` index.
  - **T4.** `getConversationsForUser` reads `lastMessage`, `lastMessageAt` and `lastSenderId` through select-list subqueries (`lastMessage(column)`), ordered by `created_at DESC, id DESC`. The final `ORDER BY` uses the `lastMessageAt` alias. Query parameters are unchanged.
  - **T5.** `loadBooking`'s `deposit_status` used `ORDER BY bp.id DESC`. It now uses the same `latestPayment("deposit", "status")`, so it orders by `created_at DESC, id DESC`. The id is only a tiebreak, for rows created in the same second.
  - No behaviour change on MySQL: auto-increment ids there follow creation order, so the same rows are picked.
- Files modified:
  - `Backend/src/models/bookingModel.js` (`BOOKING_SELECT` and `loadBooking`, plus the `latestPayment` helper above them)
  - `Backend/src/models/messageModel.js` (`getConversationsForUser`, plus the `lastMessage` helper above it)
  - new `Backend/test/host2-latest-rows.test.js` (3 tests)
- Tests performed, with the exact commands and results:
  - Acceptance 1: no subquery sits inside an `ON` under `Backend/src/`. Multiline ripgrep, case-insensitive: `\bON\s[^\n]*(\(\s*SELECT|\(\s*\n\s*SELECT|=\s*\n\s*\(\s*SELECT)` over `Backend/src`: **No matches**. As a control, the same pattern over `main`'s two files finds 4 (3 in `bookingModel.js`, 1 in `messageModel.js`).
  - Acceptance 2: `MAX(...id)` or `ORDER BY <x>.id` over `Backend/src` finds only `providerModel.js:102` (`ORDER BY ps.id DESC`). That orders a provider's service list for display and picks no latest row, so it is outside T5 and this brief's locks.
  - `cd Backend && npm ci`, then `npm test` on `swa_host2_test`: `13 migrations applied`, then `tests 15, pass 15, fail 0` (the 12 existing tests unchanged, plus 3 new; this branch is from `main`, without A6A4):
    - A rejected deposit (1 hour ago), then a submitted one (now): `GET /api/bookings/client` shows `depositStatus "submitted"` and `depositNote null`.
    - T5, ids out of commit order: the newer submitted deposit gets the lower id. `depositStatus` is still `"submitted"`, and `loadBooking` agrees: `submitDeposit` is refused with 400 `"Your payment is already being verified."`.
    - Conversations: `GET /api/conversations` returns 200. A conversation whose newest message has the lower id shows `lastMessage "newest"`, the right `lastSenderId` and `unreadCount 1`. A conversation with no messages shows `lastMessage null`.
  - Negative control: with `main`'s `bookingModel.js` and `messageModel.js`, `pass 14, fail 1`. The failure is the T5 test. The other two new tests pass on `main` under MySQL, which is expected: MySQL accepts subqueries in `ON`, so the T3 and T4 failures only show on TiDB. They guard against regressions here, and Quentin's HOST-1 item 7 runs them on TiDB. I restored the fixes and reran: `15/15`.
  - `node src/utils/money.js`: `money.js: all checks passed`.
- Outstanding issues:
  - Not yet run on TiDB. That is Quentin's HOST-1 item 7.
  - `paymentModel.js` was outside this brief. It has no "latest row" picks: its joins filter by `status = 'submitted'` or `'verified'`.
- Decisions requiring approval (architecture or business): none. No behaviour change.
- New dependencies: none.
- Commits and branch: `s1/HOST2-tidb-queries` (base `0bfb8e9`): `ad8c9ac` (fix and tests), plus the handoff commit.
- Recommended next steps: Derek reviews, Quentin verifies on MySQL and then TiDB (HOST-1 item 7), then merge. Rebasing on A6A4 after it merges should be clean: the two branches touch different files.

### Supporting review: Derek

Reviewed at `74f7113` (2026-12-06). **Verdict: the rewrites are correct. They return identical results on MySQL wherever the old queries were correct, and pick the latest row by `created_at, id`. No defects.**

- **The same row for every column.** Each column is its own subquery, so the question is whether, for example, `depositStatus` and `depositNote` can come from different rows. They cannot. `ORDER BY created_at DESC, id DESC` is a total order (the id is unique), so every subquery picks the same row. A single statement reads one consistent snapshot on both InnoDB and TiDB. The same holds for `lastMessage`, `lastMessageAt` and `lastSenderId`.
- **Equivalence on MySQL, tested.** A scratch script loads `main`'s and the branch's `bookingModel.js` and `messageModel.js` side by side against `swa_host2_derek_test`. It seeded 60 bookings with 0–4 deposits each in mixed statuses, plus payouts and refunds: 151 payment rows, including 17 groups of rows created in the same second. It also seeded 15 conversations with 29 messages. `created_at` never decreases as the id grows, which is how a single MySQL server writes them; no code sets `created_at` explicitly.
  - Result: **124 of 124 comparisons identical**. They cover `getClientBookings`, `getProviderBookings`, `getBookingById` for every booking, `loadBooking` for every booking, and `getConversationsForUser` for both parties. On same-second ties, `id DESC` picks the same row as the old `MAX(id)`.
  - Across the whole database (20 users, including the HOST2 tests' own rows), exactly 2 lists differ: client 12 and provider 1, both for booking 2. That is the T5 test's deliberate row, where the newer deposit has the lower id. `MAX(id)` gives row 4 and the latest by time gives row 3. The new query is right there and the old one is wrong, which is the point of T5.
- **The only change on MySQL** is that the conversation list's last message now breaks same-second ties by `id DESC`. The old `ORDER BY created_at DESC LIMIT 1` had no tiebreak, so its pick between same-second messages was arbitrary. This is an improvement, not a behaviour change.
- **Payout and refund: I agree with the subquery form.** `sendPayout` and `sendRefund` lock the booking `FOR UPDATE` with `payout_sent_at IS NULL` or `refund_sent_at IS NULL`, return 404 when no row comes back, then set the column and insert, so at most one row each. The schema doesn't enforce that, and the subquery cannot duplicate booking rows the way a direct join could.
- **Injection:** none. `latestPayment(kind, column)` and `lastMessage(column)` interpolate only constants written in the code.
- **Performance (info):** five correlated subqueries per booking row, each served by `idx_booking_payment_booking` with a tiny sort. That is fine at pilot size. If booking lists grow large, an index on `(booking_request_id, kind, created_at, id)` would remove the sort, but that needs a migration and is not needed now.
- **TiDB, an early check (not a substitute for Quentin's HOST-1 item 7 on the real cluster).** On a throwaway `pingcap/tidb:v8.5.0` container, migrated with HOST4's split 001–013 (`main`'s 004 fails on TiDB), I ran this branch's `harness`, `a1`, `a5` and `host2` tests. Result: `ℹ tests 11 / pass 11 / fail 0`. That includes the T5 test and the conversation list, whose `ORDER BY COALESCE(lastMessageAt, …)` relies on a select alias inside an expression, which TiDB accepts. The container is removed.
- **My run:** `TEST_DB_NAME=swa_host2_derek_test npm test` → `13 migrations applied`, `ℹ tests 15 / pass 15 / fail 0`.

---

## QA verdict: PASS

- **Reviewer / date:** Quentin, 2026-12-06
- **Branch @ commit:** `s1/HOST2-tidb-queries` @ `aa83bbc` (base `0bfb8e9`). Proportionate review, as Adrian asked: I read the full source diff, re-ran the suite and the negative control myself, and relied on Derek's review for the MySQL equivalence data and the early TiDB check.

| Check | Command / method | Result |
|---|---|---|
| Diff scope | `git diff --stat 0bfb8e9 HEAD` | Only `bookingModel.js`, `messageModel.js`, new `test/host2-latest-rows.test.js`, and the assignment file. Nothing from the out-of-scope list (migrations, `paymentModel.js`, `app.js`, `server.js`, frontend). |
| AC1, no subquery in `ON` | My own multiline, case-insensitive search `\bON\b[^;`]{0,300}\(\s*SELECT` over `Backend/src` | **No matches.** |
| Removed aliases | Grep `dep.`, `po.`, `rf.`, `lm.` over `Backend/src` | No dangling reference. `BOOKING_SELECT` is used in 3 places and appends only `br.*` conditions. The `dep.` hits in `paymentModel.js` are that file's own join. |
| AC2, latest never by id alone | Read the diff | All five payment columns, `loadBooking`'s `deposit_status`, and the three message columns use `ORDER BY created_at DESC, id DESC LIMIT 1`. `latestPayment()` and `lastMessage()` interpolate only constants written in code (no injection path). |
| AC3, tests | `cd Backend && npm test` | `swa_host2_test: recreated, 13 migrations applied`; tests 15, pass 15, fail 0 (12 existing unchanged, plus 3 new). |
| Money | `node src/utils/money.js` | `money.js: all checks passed` |
| Negative control | `git checkout 0bfb8e9 -- <the two models>` then `npm test`, then restored (tree clean) | tests 15, pass 14, **fail 1**. The new tests catch the old code on MySQL. I did not check which test failed. Victor's handoff says it is the T5 test, which fits. The other two cannot fail on MySQL, because MySQL accepts a subquery in `ON`. |
| Test quality | Read the test file | Literal assertions (`"submitted"`, `null`, `"newest"`, `unreadCount 1`). The T5 test makes the newer row take the lower id, and also checks `loadBooking` through `submitDeposit` returning 400. |
| Merge | `git merge-tree --write-tree main HEAD` | Clean (no conflicts) against current `main`. |

**Acceptance criteria:** AC1 PASS, AC2 PASS, AC3 PASS.

**Defects:** none.

**Regressions:** none on MySQL.

**Not verified by me (please do not read this as covered):**
1. **TiDB.** This PASS covers MySQL only. The T3 and T4 fixes (the whole point of HOST2) can fail only on TiDB. Derek's early check (11/11 on a local `pingcap/tidb:v8.5.0` container, which includes T5 and the conversation list) is the only TiDB evidence so far. I did not run it. The real-cluster run is HOST-1 item 7, which Adrian says he will assign to me.
2. This branch is from `0bfb8e9`, so my 15/15 does not include A3 and A6A4. The merge is clean, but I have not run the suite on the merged result. Adrian should run `npm test` on `main` after the merge (expect the existing count plus 3).
3. The `ORDER BY COALESCE(lastMessageAt, c.created_at)` alias-in-expression works on MySQL 8 and on TiDB v8.5.0 per Derek. I have not seen it on TiDB Cloud.
