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

- **Summary:** I created the three logins on TiDB Cloud on 2026-12-09 and proved each one. Every acceptance criterion is met (see the tests below). I used root only through the script and read only. Root is unchanged, no live data was written, and no password was printed.
  - **Hardening I chose:**
    - Every login is `REQUIRE SSL`. Stored as `ssl_type=1`, and locally proven to refuse a plain connection.
    - Host `'%'`, because Render's outbound addresses are not fixed (`NOTES.md`).
    - No global privileges (only `USAGE ON *.*`), and no GRANT OPTION.
    - The test grant is the harness's own pattern `swa\_%\_test`, narrower than `%_test`.
    - `swa_backup` gets SELECT only. mysqldump with `backup-live.ps1`'s flags needs nothing more, and its dump is byte-identical in size to root's.
  - **Passwords:**
    - 32 bytes from `crypto.randomBytes`, as 43 base64url characters.
    - Each file is created empty and exclusive (`wx`), and locked with `icacls /inheritance:r /grant:r liwan:F` before the password is written.
    - Errors print codes only, because mysql2's error SQL text would contain the password.
    - TiDB redacts `IDENTIFIED BY` in its own statement logs.
  - **Rerun safety:**
    - The script refuses if any of the three files or logins exists. Proven on the real `.swa` folder: "tidb-app.env already exists. Nothing was created."
    - On a failure partway through, it drops the logins and removes the files this run made. Proven locally.
- **Files modified:** `deploy/render/create-tidb-logins.mjs` (new), `deploy/render/NOTES.md` (new "Logins" section after "Backups"), and this handoff. I fast-forwarded the branch to `main` `ab8fe7a` first, so the SWA2-BK Backups section is underneath; there was no merge conflict.
- **Tests performed, with the exact commands and results:**
  1. **Local rehearsal (Docker `pingcap/tidb:v8.5.0`, a fake `pfx123.root` to exercise the prefix).** Same script, `--dir=<scratch>`:
     - create: OK.
     - `--check`: all passed. On a fresh, empty database, `swa_app` ran `ensure-database` and applied all 15 migrations, which proves the grant set is enough for every migration from scratch.
     - Rerun: refused.
     - Failure mid-run (a root without the grant on `swa\_%\_test`): login 3 failed with error 8121, and logins 1–2 and all files were removed. Only `pfx999.root` was left.
     - REQUIRE SSL: a plain connection was refused (`ER_ACCESS_DENIED_ERROR`).
     - `npm test -- --login-file=<rehearsal tidb-test.env>` on the `swa_test` login: `swa_swa2_db_test: recreated, 15 migrations applied`, **37 tests, 37 pass, 0 fail**.
     - mysqldump with `backup-live.ps1`'s flags on the `swa_backup` login: exit 0, 12 tables, `-- Dump completed`.

     The container was removed and the scratch files deleted afterwards.
  2. **TiDB Cloud, `node deploy/render/create-tidb-logins.mjs`** (output paths only):
     ```
     created <prefix>.swa_app -> C:\Users\liwan\.swa\tidb-app.env
     created <prefix>.swa_backup -> C:\Users\liwan\.swa\tidb-backup.env
     created <prefix>.swa_test -> C:\Users\liwan\.swa\tidb-test.env
     C:\Users\liwan\.swa\tidb-app.env RENZOG\liwan:(F)
     C:\Users\liwan\.swa\tidb-backup.env RENZOG\liwan:(F)
     C:\Users\liwan\.swa\tidb-test.env RENZOG\liwan:(F)
     ```
     Keys, checked by name only: app and backup have `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER` and `TIDB_PASSWORD`; test has `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD` and `TEST_DB_SSL=true`.
  3. **TiDB Cloud, `node deploy/render/create-tidb-logins.mjs --check`, exit 0:**
     ```
     <prefix>.swa_app (tidb-app.env)
       GRANT USAGE ON *.* TO '<prefix>.swa_app'@'%'
       GRANT SELECT,INSERT,UPDATE,DELETE,CREATE,REFERENCES,ALTER,INDEX ON `swa_live`.* TO '<prefix>.swa_app'@'%'
       ran      ensure-database.mjs: Database swa_live is ready. (0 skipped, 0 applied)
       ran      migrate.js: Migrations complete. (15 skipped, 0 applied)
       allowed  SELECT COUNT(*) FROM swa_live.users -> 19
       refused  DROP TABLE swa_live.__no_such_table (ER_TABLEACCESS_DENIED_ERROR)
       refused  DROP DATABASE swa_no_such_db (ER_DBACCESS_DENIED_ERROR)
       refused  USE swa_no_such_db (another database) (ER_DBACCESS_DENIED_ERROR)
       refused  SELECT from mysql.user (ER_TABLEACCESS_DENIED_ERROR)

     <prefix>.swa_backup (tidb-backup.env)
       GRANT USAGE ON *.* TO '<prefix>.swa_backup'@'%'
       GRANT SELECT ON `swa_live`.* TO '<prefix>.swa_backup'@'%'
       allowed  SELECT COUNT(*) FROM swa_live.users -> 19
       refused  INSERT into swa_live.users (0 rows) (ER_TABLEACCESS_DENIED_ERROR)
       refused  UPDATE swa_live.users (0 rows) (8121)
       refused  DELETE from swa_live.users (0 rows) (ER_TABLEACCESS_DENIED_ERROR)
       refused  DROP TABLE swa_live.__no_such_table (ER_TABLEACCESS_DENIED_ERROR)
       refused  USE swa_no_such_db (another database) (ER_DBACCESS_DENIED_ERROR)

     <prefix>.swa_test (tidb-test.env)
       GRANT USAGE ON *.* TO '<prefix>.swa_test'@'%'
       GRANT ALL PRIVILEGES ON `swa\_%\_test`.* TO '<prefix>.swa_test'@'%'
       allowed  CREATE DATABASE swa_swa2_db_test
       allowed  CREATE TABLE / INSERT / SELECT -> 1
       allowed  DROP DATABASE swa_swa2_db_test
       refused  USE swa_live (ER_DBACCESS_DENIED_ERROR)
       refused  SELECT from swa_live.users (ER_TABLEACCESS_DENIED_ERROR)
       refused  USE other_no_such_test (no swa_ prefix) (ER_DBACCESS_DENIED_ERROR)
       refused  USE swaX_no_such_test (_ is literal) (ER_DBACCESS_DENIED_ERROR)
     All checks passed.
     ```
     Why the probes are safe:
     - Every refusal probe is harmless even if it were allowed: a missing table or database, or zero rows in a rolled-back transaction. "Allowed" would show up as a different error code. Locally, the same zero-row DELETE on the app login is allowed (`affectedRows 0`), so the probe does tell the two cases apart.
     - TiDB checks whether a table exists before it checks DML privileges. So the backup INSERT, UPDATE and DELETE probes use the real `users` table with statements that touch zero rows, inside `BEGIN … ROLLBACK`.
  4. **REQUIRE SSL on the cloud** (root, read-only, `mysql.global_priv`): `ssl_type=1` for all three logins. On local TiDB, `1` is the value `REQUIRE SSL` stores, and a user created without it shows `null`.
  5. **Backup on the read-only login:** `backup-live.ps1 -EnvFile tidb-backup.env` wrote `swa_live-20261209-094703.sql`: 40,181 bytes, 12 tables, "counts stable during dump". That is the same size, the same 12 `CREATE TABLE`s and 8 `INSERT` lines as SWA2-BK's root dump `-093433`, and the counts files are identical. It is the fifth backup in the folder (the script keeps 14).
- **Outstanding issues:**
  - The full test suite was **not** run on TiDB Cloud with `swa_test`, because of the request-unit quota (my standing rule: only with Adrian's OK). It passed 37/37 on local TiDB with the same grant, and `--check` proves create and drop on the cloud.
  - `%USERPROFILE%\.swa\test-db-tidb.env` (HOST6) holds the root login. Under the brief I did not touch it. It is superseded by `tidb-test.env` and becomes dead after S2, so it belongs in S4 cleanup with the user's OK.
- **Decisions requiring approval (architecture or business):** none. Note that a future migration needing DROP or TRUNCATE has no login that can run it once root is reset. The owner would reset root in the TiDB console for that one run. This is written in `NOTES.md`.
- **New dependencies:** none (`mysql2` is already in `Backend/`).
- **Commits and branch:** `s3/SWA2-DB-tidb-logins` (see `git log`). Not pushed.
- **Recommended next steps:**
  - Miles (SWA2-OPS), S1: copy `TIDB_USER` and `TIDB_PASSWORD` from `tidb-app.env` into Render.
  - The daily backup task: use `-EnvFile tidb-backup.env`.
  - Quentin (step 6): rerun `node deploy/render/create-tidb-logins.mjs --check`. Optionally run the suite with `--login-file=%USERPROFILE%\.swa\tidb-test.env` against the cloud, with Adrian's OK on the quota.
  - After 2c PASS: S2 (reset root).

---

## QA verdict: PASS (Quentin, 2026-12-09, handoff commit 94808d3)

The three logins are least privilege and the script keeps secrets off the screen. I found no defects. I changed no code. I did not use or touch root, and I wrote nothing to live data. The only writes were the script's own probes: creating and dropping `swa_swa2_db_test` as `swa_test`, and `ensure-database.mjs` plus `migrate.js` as `swa_app` (both no-ops).

**What I ran and saw**
1. **`node deploy/render/create-tidb-logins.mjs --check` on the cloud: exit 0, "All checks passed."** The output matches the handoff line for line:
   - `swa_app`: `USAGE ON *.*` plus `SELECT,INSERT,UPDATE,DELETE,CREATE,REFERENCES,ALTER,INDEX` on `swa_live`.* and nothing else. `ensure-database.mjs` ran and `migrate.js` reported 15 skipped, 0 applied. `swa_live.users` count is 19. `DROP TABLE`, `DROP DATABASE`, `USE` another database and `SELECT` from `mysql.user` are all refused.
   - `swa_backup`: `USAGE` plus `SELECT` on `swa_live`.*. SELECT works (19). INSERT, UPDATE and DELETE are refused (the zero-row probes in a rolled-back transaction), as are DROP and another database.
   - `swa_test`: `USAGE` plus `ALL PRIVILEGES` on `` `swa\_%\_test`.* ``. Create, insert, select and drop of `swa_swa2_db_test` work. `USE swa_live`, `SELECT` from `swa_live.users`, `other_no_such_test` and `swaX_no_such_test` (so `_` is literal) are refused.
2. **Grants checked in code.** For each login, `SHOW GRANTS` has exactly 2 lines. None has `WITH GRANT OPTION`. The app and backup grants contain no DROP, ALL, SUPER, PROCESS, FILE or CREATE USER. No roles are assigned.
3. **REQUIRE SSL.** `SHOW CREATE USER` run as each login contains `REQUIRE SSL` for all three (hash removed before printing). A plain, non-TLS connection is refused for all three, with `ER_UNKNOWN_ERROR` from the cloud gateway. I can't tell that refusal from the cloud's own TLS enforcement, so the `REQUIRE SSL` evidence is the `SHOW CREATE USER` line.
4. **Files.** Each of `tidb-app.env`, `tidb-backup.env` and `tidb-test.env` has the single ACL entry `RENZOG\liwan:(F)`, with no inherited entries. Key names are exactly as briefed: `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD` for app and backup. For test, `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD` and `TEST_DB_SSL=true`. Each password is 43 base64url characters, and the three differ. I printed names, lengths and booleans only, never a value.
5. **Rerun refusal.** `node deploy/render/create-tidb-logins.mjs` printed "tidb-app.env already exists. Nothing was created." and exited 1 before connecting. The three files and logins are unchanged.
6. **No leftovers.** The `swa_test` login sees no database except `information_schema`, so `swa_swa2_db_test` is gone and it can't see `swa_live`. The `swa_backup` login sees only `INFORMATION_SCHEMA` and `swa_live`.
7. **Secrets in the code (read in full, `create-tidb-logins.mjs`).**
   - Every `catch` prints only `e.code` or `errno`. mysql2's SQL text, which would hold the new password in `CREATE USER ... IDENTIFIED BY`, is never printed.
   - The user prefix is replaced by `<prefix>` in all output.
   - Each file is created empty with `wx` (never overwrites), locked with `icacls /inheritance:r`, and only then does the password go in.
   - On a failure partway through, the logins and files this run made are dropped.
   - The child processes `ensure-database.mjs` and `migrate.js` get the app login in their environment, not root's. Only their last output line and lines starting `ensure-database` or `Migration failed` are shown.
   - The existing-login and existing-file checks run before anything is created.
8. **NOTES.md "Logins" section** matches the script and the live state: grants table, `--check`, the refusal to rerun, no DROP for the app (and what to do when a migration needs one), SELECT-only backup, the zero-row probe method.

**Observations (not defects)**
- `SHOW CREATE USER CURRENT_USER()` on TiDB Cloud shows the client's address instead of `%`. The `GRANT ... TO '<prefix>.swa_*'@'%'` lines show the real account host, `%`. I did not put the address in this file.
- Host `%` with `REQUIRE SSL` means anyone who has the password can connect from anywhere. That is accepted in the handoff because Render's outbound addresses change. The 43-character passwords make guessing impractical.
- Not run, and not required by Adrian's brief for this QA: the full suite on the cloud with `swa_test` (request-unit quota). `--check` proves create and drop there, and Derek's local TiDB run with the same grant passed 37/37.
- The old `test-db-tidb.env` still holds the root login. It is dead after S2 and belongs in S4 cleanup with the user's OK.
- Step 2c (the site on the new login) and step 2d are still ahead. This PASS only covers step 2a and the `test` login (step 3).
