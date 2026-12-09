# SWA2-DB: Least-privilege TiDB logins (app, backup, test)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | SWA-2 security fixes, step 2a and step 3 (ORCA, 2026-12-09) / Stream 3 |
| Accountable owner | Derek |
| Supporting agents (and their role) | Quentin (independent verification, SWA-2 step 6); Miles uses the files in SWA2-OPS and SWA2-BK |
| Effort | high |
| Branch / worktree | `s3/SWA2-DB-tidb-logins` / `.claude/worktrees/SWA2-DB` |
| Test database | none of your own. You prove the `test` login by creating and dropping `swa_swa2_db_test` on TiDB |
| Migration numbers reserved | none |
| Depends on (must be merged first) | SWA2-BK's backup exists (done, `swa_live-20261209-093433.sql`) |

**Objective.** Replace the site's use of the exposed TiDB root login with three new least-privilege logins. Make each password long and random, and write it straight into an owner-only file on this PC. Never show a password anywhere.

Context: `docs/assignments/SWA-2.md`. The user's decision is Option A, "most secure one": ORCA brief `C:\Users\liwan\GRAND-ORCHESTRATOR\briefs\SWA-2-decisions-2026-12-09.md` §1.

**Scope.**
- In:
  - Write a one-off script `deploy/render/create-tidb-logins.mjs` (Node, `mysql2` already in `Backend/`). It connects with root from `%USERPROFILE%\.swa\tidb.env` over verified TLS and creates:
    - **`<prefix>.swa_app`**, for the site. It runs `ensure-database.mjs`, the migrations and the server. Grant the minimum on `swa_live.*` only: SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES. No DROP (no migration uses it), no other database, no user or global privileges.
    - **`<prefix>.swa_backup`**, read-only on `swa_live.*`. Grant SELECT plus whatever `mysqldump` against TiDB really needs (for example SHOW VIEW), and nothing more.
    - **`<prefix>.swa_test`**: may create, use and drop only databases whose names end in `_test`, using a wildcard database grant if TiDB supports one. It has no access to `swa_live`. If TiDB can't scope it this way, stop and report; don't widen it.
    - The cluster's user-name prefix comes from root's user name in `tidb.env`. Don't write it into the repo.
  - Choose the hardest setup that still works: for example `REQUIRE SSL` if TiDB honors it, and no extra privileges. Record what you chose and why in the handoff.
  - Passwords: cryptographically random, at least 32 characters, from a character set TiDB and the env-file parsers accept (base64url is fine).
  - Output files in `%USERPROFILE%\.swa\`:
    - `tidb-app.env` and `tidb-backup.env`, with keys `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`, matching `tidb.env`.
    - `tidb-test.env`, with keys `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`, `TEST_DB_SSL=true`, matching the harness's `--login-file` format from HOST6.
    - Lock each file to the user `liwan` only: inheritance removed, no other principals. Show the `icacls` result with only the names, never the content.
    - Refuse to overwrite an existing file or an existing login. A rerun must not silently rotate anything.
  - Run the script once. Then prove each login:
    - **app:** connects, `SHOW GRANTS`, runs `ensure-database.mjs` and `Database/migrate.js` against `swa_live` (both are no-ops now: the database exists and every migration is applied), and runs one `SELECT COUNT(*) FROM users`. Also prove it is refused `DROP` and access to any other database. Use a statement that would fail harmlessly even if allowed, for example `DROP TABLE swa_live.__no_such_table` (a no-op), or read `SHOW GRANTS`. Never run a real DROP on live.
    - **backup:** `SHOW GRANTS`; SELECT works; INSERT on live is refused (test it inside a transaction that you roll back, or on a table name that doesn't exist).
    - **test:** creates and drops `swa_swa2_db_test`; any read of `swa_live` is refused.
- Out:
  - Changing or dropping root.
  - Any write to live data.
  - Render or the TiDB dashboard (that's SWA2-OPS).
  - Deleting or editing the existing `.swa` files.
  - Pushing.

**Files you may edit.** `deploy/render/create-tidb-logins.mjs` (new), `deploy/render/NOTES.md` (a short Logins section, after SWA2-BK's Backups section; take care with that merge).

**Acceptance criteria.**
1. The three logins exist, each with only the grants listed. The handoff shows `SHOW GRANTS` with the prefix masked, for example `<prefix>.swa_app`.
2. The three files exist, owner-only, and contain the keys listed.
3. The app login runs the start-command steps against `swa_live` without error.
4. The refusals work: app can't drop or touch other databases, backup can't write, test can't read `swa_live`.
5. No password appears on screen, in logs, commits or the handoff.

**Required tests.** The commands above, with their output (passwords never shown).

**Business or policy constraints.** CLAUDE.md §5.6. The user approved these files on the PC (ORCA decisions brief §1). Nothing else may hold a secret.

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
