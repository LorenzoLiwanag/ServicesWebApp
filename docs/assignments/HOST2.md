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
- Files modified:
- Tests performed, with the exact commands and results:
- Outstanding issues:
- Decisions requiring approval (architecture or business):
- New dependencies:
- Commits and branch:
- Recommended next steps:

### Supporting review: Derek

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
