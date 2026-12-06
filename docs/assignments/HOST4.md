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

- Summary: Each multi-change `ALTER` in 004, 005 and 006 is now one change per statement, with the same clauses, the same order and the same comments. Nothing else changed.
  - 004 (`users`) and 005 (`provider_service`): `ADD COLUMN approval_status`, `ADD COLUMN approved_at`, `ADD COLUMN approved_by`, then `ADD CONSTRAINT …_approved_by FOREIGN KEY`, each in its own `ALTER`.
  - 006 (`notification`): `MODIFY COLUMN type`, `ADD COLUMN related_entity_type`, then `ADD COLUMN related_entity_id`, each in its own `ALTER`.
  - The schema on MySQL is identical, and TiDB now applies 001–013, plus A6A4's (already split) 014, with 0 failures. I added the one line to `ARCHITECTURE.md` §1.
- Files modified: `Backend/Database/migrations/004_add_approval_status.sql`, `005_provider_service_approval.sql`, `006_messaging_tables.sql`, and `ARCHITECTURE.md` (one line, after the §1 table). The line endings are kept (LF in the index).
- Tests performed, with the exact commands and results:
  - **Method.** A scratch script recreates a `*_test` database (the name guard is reused from `test/lib/testEnv.js`). It runs the tree's real `Database/migrate.js` with the harness env, then writes `SHOW CREATE TABLE` for every table with `AUTO_INCREMENT=n` removed. The trees are `git archive main` and `git archive HEAD` (plus, separately, HEAD with 014 from `s1/A6A4-reset-and-reference` @ `eae66c3`), and each shares the worktree's `node_modules`. The script is in my scratchpad, not the repository.
  - **AC1, the MySQL schema diff:**
    - `main` → `swa_host4_main_test`: migrate exit 0, applied 13, 12 tables.
    - Branch → `swa_host4_branch_test`: migrate exit 0, applied 13, 12 tables.
    - `diff main.sql branch.sql` → **empty** (242 lines, 12 tables). Control: the same diff for branch vs. branch+014 shows exactly the two expected lines (the `live_deposit_reference` column and its `UNIQUE KEY`), so the method detects real changes.
  - **AC2, TiDB** (`docker run --rm pingcap/tidb:v8.5.0` on `127.0.0.1:4000`, the same version as HOST-1):
    - Control, `main` 001–013: migrate exit 1, applied 3, `Unknown column 'approval_status' in 'users'` at 004. This is the defect, reproduced.
    - Branch 001–013: migrate exit 0, **applied 13, 0 failures**, 12 tables.
    - Branch 001–013 plus A6A4's 014: migrate exit 0, **applied 14, 0 failures**.
    - The column order of `users`, `provider_service` and `notification` on TiDB matches MySQL, so `AFTER` placement is honoured.
    - Container removed: `docker rm -f swa-host4-tidb`, and `docker ps -a --filter name=swa-host4` shows 0. Docker Desktop itself is still running, as I found it.
  - **AC3:** `cd Backend && npm test` → `swa_host4_test: recreated, 13 migrations applied`, `ℹ tests 12 / pass 12 / fail 0`. `node src/utils/money.js` → `money.js: all checks passed`.
  - **AC4, databases that already ran 004–006:**
    - By reading `migrate.js:20-32`: it loads `SELECT filename FROM _migrations` and skips any file whose name is in that set. It never compares file contents and stores no checksum, so editing an applied file has no effect.
    - By running it: the branch's `migrate.js` on `swa_host4_main_test` (already migrated from `main`) gave exit 0, `skip` 13, `apply` 0. The dev database and `swa_staging` behave the same way.
- Outstanding issues:
  - A database that failed part-way through 004, 005 or 006 under the old files (possible only on TiDB) is not repaired by this change, because `migrate.js` is not transactional per file. That only matters for a TiDB database that someone already tried to migrate. Start any TiDB Cloud database empty.
  - The scratch databases `swa_host4_main_test`, `swa_host4_branch_test` and `swa_host4_branch014_test` remain on local MySQL. They are test-only and the next run recreates them.
- Decisions requiring approval (architecture or business): none. This is the edit DEC-013 item 2 approved, limited to these three files.
- New dependencies: none.
- Commits and branch: `s3/HOST4-split-alters` @ `ba6d305` (migrations and `ARCHITECTURE.md`), plus this handoff commit. Not pushed.
- Recommended next steps: Quentin QA. After the merge, the rule in `ARCHITECTURE.md` applies to 015 and 016 (one change per `ALTER`, no subquery inside `ON`). Reviewers of A2 and HOST migrations should check it.

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
