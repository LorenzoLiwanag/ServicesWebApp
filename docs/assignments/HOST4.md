# HOST4: Split the ALTERs in migrations 004, 005 and 006 for TiDB

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-013, item 2 (a one-time user exception to "never edit a merged migration") / HOST-1 T1 |
| Accountable owner | Derek |
| Supporting agents (and their role) | Quentin does QA |
| Effort | high |
| Branch / worktree | `s3/HOST4-split-alters` / `.claude/worktrees/HOST4` |
| Test database | `swa_host4_test` (MySQL), plus a throwaway local TiDB in Docker, as Arthur used in HOST-1 |
| Migration numbers reserved | none (this edits 004, 005 and 006) |
| Depends on (must be merged first) | nothing |

**Objective.** Migrations 001–013, plus A6A4's 014 once it merges, must apply on TiDB. The schema they produce on MySQL must stay byte-for-byte the same.

**Scope.**
- In:
  1. In 004, 005 and 006, wherever one `ALTER` adds a column and also uses it (`AFTER`, a foreign key or an index), split it into one change per statement. Change nothing else.
  2. Prove that the schema is identical: run `mysqldump --no-data` (or `SHOW CREATE TABLE` for every table) on a database migrated from `main` and on one migrated from your branch, then diff them. The diff must be empty, ignoring `AUTO_INCREMENT` counters.
  3. Prove the migrations work on TiDB: on a local `pingcap/tidb` container, 001–013 apply with 0 failures. Also apply the A6A4 branch's 014 on top. Remove the container afterwards.
  4. Add one line to `ARCHITECTURE.md`: "Migrations: one change per ALTER statement; no subquery inside a JOIN ... ON clause (TiDB compatibility)."
- Out (do not touch): any other migration, and all application code.

**Files you may edit.** These are locked in TASKS.md §5: `Backend/Database/migrations/004_*.sql`, `005_*.sql` and `006_*.sql`, and `ARCHITECTURE.md` (one line).

**Acceptance criteria.**
1. The MySQL schema diff is empty.
2. TiDB applies 001–013 with 0 failures.
3. `npm test` passes on MySQL.
4. Databases that already ran 004–006, such as the dev database and `swa_staging`, are unaffected, because `migrate.js` tracks migrations by file name. Confirm this by reading `migrate.js`.

**Required tests.** The diff, the TiDB run and `npm test`, with their output in the handoff.

**Business or policy constraints.** DEC-013 authorizes this one-time edit to merged migrations, and only for these three files.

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

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
