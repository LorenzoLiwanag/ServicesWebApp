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

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
