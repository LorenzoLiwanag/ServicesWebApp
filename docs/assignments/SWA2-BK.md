# SWA2-BK: Back up the live database and check the restore

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | SWA-2 security fixes (ORCA, 2026-12-09); relates to C3 / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Quentin (independent verification, later in SWA-2 step 6) |
| Effort | high (production data) |
| Branch / worktree | `s10/SWA2-BK-live-backup` / `.claude/worktrees/SWA2-BK` |
| Test database | `swa_swa2_bk_test` (local MySQL, restore target only) |
| Migration numbers reserved | none |
| Depends on (must be merged first) | none |

**Objective.** Take a full backup of the live database `swa_live` (TiDB) before any credential changes, and prove it can be restored. Plan and context: `docs/assignments/SWA-2.md`.

**Scope.**
- In:
  - A script `deploy/render/backup-live.ps1`, modeled on `deploy/local-tunnel/backup-staging.ps1`:
    - It reads the login from `%USERPROFILE%\.swa\tidb.env` today. A later SWA-2 step will switch it to a `tidb-backup.env`, so make the file name a parameter.
    - It connects over verified TLS (as `DB_SSL=true` does in the app; see `deploy/render/NOTES.md`).
    - It writes `%USERPROFILE%\.swa\backups\swa_live-<stamp>.sql` and keeps the newest 14.
  - One backup run now.
  - A restore of that file into the local `swa_swa2_bk_test` database, then a table-by-table row count compared with live.
  - A recommendation in the handoff on the old `SWA-Staging-Backup` task: keep, repoint to `backup-live.ps1`, or drop. Its last run (2026-12-08) ended with `0xC000013A`, and it only runs while the user is logged in.
- Out:
  - Any write to `swa_live`.
  - Any change to Render, TiDB or the scheduled task. The task itself changes only after the user's OK.
  - Deleting any file.
  - Pushing.

**Files you may edit.** `deploy/render/backup-live.ps1` (new), `deploy/render/NOTES.md` (a short Backups section).

**Acceptance criteria.**
1. The backup file exists. It was produced over verified TLS, and it holds every table in `swa_live`.
2. Restored into `swa_swa2_bk_test`, every table's row count equals live's, taken at the time of the backup.
3. No password, token, proof content or GCash number appears on screen, in a log, a commit or the handoff. Only counts and file names appear.
4. The script refuses any target database other than `swa_live` for the dump, and any restore target whose name does not end in `_test`.

**Required tests.** Run the script once and paste its output (counts only). Restore, then paste the table of counts, live against restored. Drop `swa_swa2_bk_test` afterwards.

**Business or policy constraints.**
- The dump contains password hashes and payment proofs (DEC-013 item 3). Keep it under `%USERPROFILE%\.swa\backups\` only, never in the repo.
- Report the dump's size.

---

## Handoff (written by the owner)

- Summary: `swa_live` is backed up and the backup restores. File `%USERPROFILE%\.swa\backups\swa_live-20261209-093433.sql`, 39 KB (40,181 bytes), 12 tables (12 `CREATE TABLE` in the file), plus `swa_live-20261209-093433.counts.txt` beside it. Dump ran over verified TLS (`ssl-mode=VERIFY_IDENTITY`, CA = Node's public roots). Row counts before and after the dump were identical, so they are the counts of the dump. Restored into local `swa_swa2_bk_test`: every table's count equals live (diff empty). Payment proofs intact: `booking_payment.proof_data` has 4 non-null rows, 190 bytes in total, on both live and restored (lengths only, no content). `swa_swa2_bk_test` is dropped (0 left). Nothing was written to `swa_live`.
- Files modified: `deploy/render/backup-live.ps1` (new), `deploy/render/NOTES.md` (new "Backups of swa_live" section), this file.
- Tests performed, with the exact commands and results:
  - `powershell -File deploy/render/backup-live.ps1` first run: failed, `mysqldump ... SAVEPOINT sp does not exist (1305)`. TiDB has no SAVEPOINT, which `--single-transaction` needs. The failed run left no file (partial is deleted). I removed that flag.
  - Second run, output: `Backup written: ...swa_live-20261209-093433.sql (39 KB), 12 tables, counts stable during dump.`
  - `backup-live.ps1 -RestoreFile <that dump> -RestoreTo swa_swa2_bk_test`, then diff of counts:

    | table | live | restored |
    |---|---|---|
    | _migrations | 15 | 15 |
    | booking_payment | 4 | 4 |
    | booking_request | 5 | 5 |
    | contact_inquiry | 0 | 0 |
    | conversation | 0 | 0 |
    | message | 0 | 0 |
    | notification | 51 | 51 |
    | password_reset_tokens | 0 | 0 |
    | provider_profile | 6 | 6 |
    | provider_service | 6 | 6 |
    | service_category | 8 | 8 |
    | users | 19 | 19 |

    Result: IDENTICAL.
  - Guards in the script (read from the code, not executed against a bad value): dump database is the constant `swa_live`; restore target must match `^[A-Za-z0-9_]+_test$`, and the host must be `localhost` or `127.0.0.1`. No secrets printed: the password is in a temp option file with an owner-only ACL, deleted in `finally`; output holds only table names and counts.
- Outstanding issues:
  - No `--single-transaction`, so tables are read one after another. The counts before and after catch changes (the script says `CHANGED during dump` if they differ). It was stable today. For a busy site this is a weaker guarantee than a snapshot.
  - The dump has password hashes and proofs (DEC-013 item 3). It sits only in `.swa\backups\`. Older `swa_staging-*.sql` files there are untouched.
  - The script contains no scheduled-task registration. Nothing was changed on the task.
  - `_migrations` has 15 rows, not 16 as my earlier handoff said ("migrated to 016"). Not investigated; I assume one migration number was skipped. Derek or Quentin may want to confirm.
- Decisions requiring approval (architecture or business): the `SWA-Staging-Backup` task (the user's OK is needed to change it). **Recommendation: drop it and replace it, not repoint.** Its last run (2026-12-08 13:18) ended `3221225786` (= `0xC000013A`, the process was interrupted), next run 2026-12-10 03:00. It is `Interactive` for the user `liwan`, so it only runs while they are logged in, and it backs up `swa_staging`, an old copy that no longer changes. The live data needs a new daily task on `backup-live.ps1`. It is still an interactive-only task, so it skips days when the PC is off; the `StartWhenAvailable` setting catches up on the next logon. For real protection against a PC that is off, take TiDB's own backups (S0) and consider an off-PC copy later. Order: wait for the `backup` login (SWA2-DB), run `-EnvFile tidb-backup.env` once by hand, then register the task. I can add a `-Register` switch as in `backup-staging.ps1` once approved. Until then, keep the old task: it is harmless.
- New dependencies: none (uses `mysql`/`mysqldump` 8.0 from the local install and `node`).
- Commits and branch: `s10/SWA2-BK-live-backup`, commit `207eebb` (script and notes). Not pushed, not merged.
- Recommended next steps: Adrian sends the review to Quentin (SWA-2 step 6) and can start SWA2-DB. After Derek's `backup` login exists, run the script with `-EnvFile tidb-backup.env` to prove a read-only login can dump (it needs SELECT and, for `mysqldump`, possibly `SHOW VIEW`; no tablespace or process rights are used).

---

## QA verdict: PASS (Quentin, 2026-12-09, commit 18c7638)

All four acceptance criteria hold. No defects. I changed no code and wrote nothing to `swa_live` (read-only dump only).

**What I ran**
1. **Dump file.** `swa_live-20261209-093433.sql` is 40,181 bytes and has 12 `CREATE TABLE` (the 12 names match the counts file), one `-- Dump completed` footer, 8 `INSERT` statements, and no `CREATE DATABASE` or `USE`. The `.counts.txt` beside it says before and after were identical.
2. **Restore into my own DB.** `backup-live.ps1 -RestoreFile <that dump> -RestoreTo swa_qa_swa2bk_test`. Restored counts: `_migrations` 15, `booking_payment` 4, `booking_request` 5, `contact_inquiry` 0, `conversation` 0, `message` 0, `notification` 51, `password_reset_tokens` 0, `provider_profile` 6, `provider_service` 6, `service_category` 8, `users` 19. These equal the counts file line for line.
3. **Match with live, independently.** I ran one extra dump (`swa_live-20261209-093729.sql`, "counts stable during dump"). Its live counts are identical to the above. The two dumps differ in 0 lines (ignoring the timestamp footer), so live data was unchanged between 09:34 and 09:37. This extra dump and its counts file are still in `.swa\backups\`; I deleted nothing.
4. **Payment proofs.** On the restored DB `booking_payment.proof_data` has 4 non-null rows, 190 bytes in total, as in the handoff (lengths only, no content read).
5. **Guards, by test (all refused before any connection):**
   - `-RestoreTo` of `swa_live`, `swa_live_test_x`, `a-b_test` and `x;drop_test`: "Restore target must be a database whose name ends in _test".
   - Only one of `-RestoreFile` / `-RestoreTo`: refused.
   - A `test-db.env` whose host is `db.example.com` (fake profile folder, dummy dump): "Restore goes only to the local MySQL".
   - A missing login file: "Login file not found".
   - The dump database is the constant `$Live = "swa_live"`. There is no parameter that changes it, so there is nothing to bypass.
6. **No secret shown.** The script printed only table names, counts and the file name. Count-only checks (values never printed): the `tidb.env` password and user appear in 0 of the tracked files under `deploy/render` and in this assignment file, and the password is not in the dump. No `swa-live-*` temp files were left in `%TEMP%`. `git status` in the worktree is clean and no dump or `.env` is tracked.
7. **NOTES.md** matches the script (fixed `swa_live`, default `tidb.env` and `-EnvFile`, verified TLS, newest 14 kept, no `--single-transaction` and why, `_test`-only local restore, the dump stays under `.swa\backups\`).
8. **Cleanup.** I dropped `swa_qa_swa2bk_test`. `SHOW DATABASES` shows no `swa_qa_swa2bk*` and no `swa_swa2_bk_test`.

**Observations (not defects, no action needed for PASS)**
- The `_migrations` count of 15 is expected (001 to 014 plus 016; 015 is reserved for A2).
- No `--single-transaction`, so the dump is not a snapshot of one instant. For a busy site the before/after count check is a weaker guarantee. It held today; my two dumps were byte-identical.
- `-Keep 0` would delete the dump just written (line 116). Harmless with the default of 14. Guard it if the script is ever scheduled with a parameter.
- The `_test` regex accepts a name ending in a trailing newline (.NET `$`). Harmless, because the name is only used inside backticks in SQL. Use `\z` if tightened.
- The `-EnvFile` host is not validated. The database name is fixed, and the login decides what the dump can see.
- A dump taken with the root login is the same data a later `backup` login should produce. Re-check with `-EnvFile tidb-backup.env` once Derek's login exists (the handoff already says so).
- Not checked: the `SWA-Staging-Backup` task recommendation. It is a decision for the user, not a code check.
