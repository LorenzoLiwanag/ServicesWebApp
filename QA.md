# QA.md: test policy, results and defects

Owner: Quentin. Rules shared by every agent are in `CLAUDE.md` §5. The scenario list is in `PLAN.md` B3, and this file does not repeat it.

## 1. Current verified state (2026-12-06)

| Check | Result |
|---|---|
| `node Backend/src/utils/money.js` | **Pass.** "money.js: all checks passed" (run during the workspace setup) |
| Backend automated suite | **None exists.** `Backend/package.json` has no test script. `qa_*.mjs` files and the PDFs are earlier ad-hoc QA artifacts, not a suite |
| Frontend tests (3 CRA tests) | Not run during the setup |
| CI | None |

## 2. Policy

- **Done means:** the owner's evidence holds up, Quentin has rerun the checks independently, and Quentin wrote PASS in the assignment file. Code that exists is not proof that it works.
- **Database:**
  - Use a real MySQL database named `swa_<ID>_test`, one per worktree.
  - The harness must refuse any database name that does not end in `_test`.
  - Migrate the database fresh on each run.
- **Server:** import `Backend/app.js` and run it on an ephemeral port. Never use port 3000 and never run against a running dev server.
- **Time:** the rules use `NOW()` in `+08:00`, so backdate rows with SQL instead of mocking the clock.
- **Money:**
  - Assert literal amounts taken from PRD V2 §3 and §6. Examples:
    - ₱2,000 → deposit 1000.00, fee 200.00, payout 800.00.
    - Early client cancel → refund 950.00 and platform 50.00.
    - Late client cancel → provider 800.00 and platform 200.00.
    - Late provider cancel → refund 1000.00 and penalty 200.00.
    - ₱1,505.05 → 752.53, 150.51 and 602.02.
  - Never compute the expected amount with the same `money.js` call the code under test uses.
- **Concurrency:** fire two conflicting actions with `Promise.all`. Expect exactly one 2xx and one 409, and verify the final database state.
- **Authorization:** a third user gets 403 or 404 on another user's booking, proof, conversation and admin routes. A role change in the database takes effect even when the token is stale (A5).
- **Reconciliation (B10):** after the full run, the query returns no rows.
- **Integrity of the bar:** never skip, delete or weaken a test to get to green. If a test is wrong, say why in the verdict.

## 3. Verdict format (in `docs/assignments/<ID>.md`)

```
## QA verdict: PASS | FAIL
- Reviewer: Quentin, <date>, branch @ <commit>
- Commands run, with results (paste the summary lines)
- Acceptance criteria: each one met or not met, with evidence
- Defects: QA-<n> severity, steps to reproduce, expected, actual
- Regressions checked: money self-check, existing suites, build
```

## 4. Phase A exit checklist (from PLAN §5 A Verify)

- [ ] CI is green on `main`.
- [ ] A test proves that a booking cannot be created against a provider who does not own the service (A1).
- [ ] An admin can clear a penalised provider, who can then accept bookings again (A2).
- [ ] No controller file contains SQL. Grep `Backend/src/controllers` for `execute(` and `query(`; expect 0 matches (A7).
- [ ] A fresh clone has no committed `node_modules`, so `git ls-files | grep node_modules` is empty (A8). The count was 1,449 on 2026-12-06.
- [ ] The money self-check passes.

## 5. Open defects

The known defects are PLAN §1 items 1–9, which map to Phase A and B items. Quentin adds defects found in validation here as `QA-<n>`.

| ID | Severity | Summary | Found in | Status |
|---|---|---|---|---|
| QA-1 | Medium | Payment proof returned 404 because `res.sendFile` ignores paths under a dot-folder; the site was running from `.claude/worktrees/LIVE1` | LIVE1 | **Closed** 2026-12-06. The site runs from the main checkout. Rechecked again on that site, 2026-12-06 (smoke 43/43; the admin and the paying client open the proof with 200, the provider gets 404, anonymous gets 401). Lasting fix in HOST3 (`sendFile` root option, merged; its dot-folder test passes) |
| QA-2 | Low | `deploy/local-tunnel/README.md` Backups section has backspace characters and lost backslashes, so the commands cannot be pasted | LIVE1 | **Closed** 2026-12-06. Fixed by HOST5 (merged as `6be8fd2`). Rechecked on `main`: no backspace characters in `deploy/local-tunnel/README.md`, and the Backups commands keep their backslashes |
