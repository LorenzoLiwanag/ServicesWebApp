# Derek handoff, 2026-12-06

No work in flight. I have no uncommitted files and no open assignment branch.

## Done today

| ID | My role | My commit | Status |
|---|---|---|---|
| A10 (test harness, Quentin) | QA verdict PASS | `facbefd` | Merged `4cbf48e` |
| A1A5 (A5 role from DB, Victor) | Supporting review | `62f8ad7` | Merged `c8beeac` |
| A3 (create-admin script, Miles) | Security review | `f764321` | Merged `edc40e1` |
| A6A4 (migration 014 + reset token, Victor) | Supporting review | `f4f07d5` | Merged `f73f689` |
| HOST4 (split ALTERs in 004–006, **owner**) | Owner | `ba6d305`, handoff `87dec11` | Merged `ec7b2b2` (QA PASS `069f514`) |
| HOST2 (TiDB query rewrites, Victor) | Supporting review | `aa83bbc` | Merged `a3deca6` |
| HOST3 (proofs in DB, migration 016, Victor) | Supporting review | `37baf92` | Merged `1b06b54` |
| HOST6 (suite on TiDB Cloud, Quentin) | QA verdict PASS | `79c9bc7` | Merged `9b972c8` |

## Where I left off

Nothing is in flight. My next planned work is **A7 (Stream 3: move SQL out of the controllers into the models)**, which is Wave 2 in `TASKS.md` §6. It is not assigned yet: wait for Adrian's brief. Conflicts C2 and C5 in `TASKS.md` describe its file overlaps.

## Blockers and open items

- **Restricted TiDB test user (my recommendation, not logged in `TASKS.md`).** The cluster login used for test runs can drop any database, so on TiDB Cloud the `_test` name regex is the only thing protecting `swa_live`. Proposal: a TiDB user with `GRANT ALL ON \`swa\_%\_test\`.*` only, using the cluster's user prefix, created by the user with the root login. See my HOST6 review in `docs/assignments/HOST6.md`. I offered to draft the SQL.
- **Reset-token follow-up:** other unused reset tokens stay valid after a reset. This is logged in `TASKS.md` line ~131 as a Phase B candidate.
- **Migration 014 on `swa_staging`:** run the duplicate check before applying it. Use **my version with `AND gcash_reference IS NOT NULL`** (in `docs/assignments/A6A4.md`, Supporting review), not the original. `TASKS.md` notes the staging step.
- The HOST3 hardening I recommended (access check inside `getDepositProof`'s `WHERE`) **has landed** on `main`. Nothing is left there.

## Know before you start

- **Run tests on your own database.** When reviewing while the owner or Quentin is testing in parallel, run `TEST_DB_NAME=swa_<id>_derek_test npm test`. Two runs on the same `swa_<id>_test` drop each other's database. The `swa_test` MySQL account allows any `swa_*_test` name.
- **TiDB locally:** Docker Desktop is installed. `docker run -d --rm --name <x> -p 127.0.0.1:4000:4000 pingcap/tidb:v8.5.0`, then root with no password on port 4000. Run `docker rm -f <x>` afterwards. Never run the suite on the **TiDB Cloud** cluster without Adrian's OK, because of the monthly request-unit quota.
- **Old-vs-new comparison method** (used for HOST4 and HOST2): `git archive <ref> Backend/...` into the scratchpad, plus a junction (`mklink /J`) to a worktree's `node_modules`, then run the real `migrate.js` or import both model versions against one `_test` database. The scratch scripts were session-only and may be gone; the method is in the HOST4 and HOST2 handoffs and reviews.
- **Migration files are CRLF in the working tree and LF in the index.** Edit them with something that keeps the line endings.
- **The `migrate.js` traps:**
  - It tracks applied migrations by file name only, with no checksum.
  - It is not transactional per file, so a failed migration can leave half-applied state.
  - It has no `_test` name guard of its own.
- **Rule from HOST4 (in `ARCHITECTURE.md` §1):** one change per `ALTER`, and no subquery inside `JOIN … ON`. Check every new migration and query against it.
- **`sendError` logs the full error object.** Keep `execute()` (prepared statements) for anything binding sensitive values: `query()` with parameters inlines the values into `err.sql`, which would get logged.
- **Admins created by the old `seed_admin.js` have `approval_status='pending'`.** Demoting one to client locks them out of every route until they are approved.
- **Leftover local `_test` databases** from today's reviews (`swa_*_derek_test`, `swa_host4_*_test`) are harmless and can be dropped.
