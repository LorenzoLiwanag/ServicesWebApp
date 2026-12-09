# SWA2-BT: Daily backup of swa_live on the read-only login (replaces SWA-Staging-Backup)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | SWA-2 step 5 (DEC-017 item 3) / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Quentin (verification) |
| Effort | high |
| Branch / worktree | `s10/SWA2-BK-live-backup` / `.claude/worktrees/SWA2-BK` (the same branch, continued after its merge) |
| Test database | `swa_swa2_bt_test` (local restore check only) |
| Depends on | SWA2-BK and SWA2-DB merged (done) |

**Objective.** Run a daily backup of `swa_live` with `backup-live.ps1 -EnvFile tidb-backup.env`. Remove the old `SWA-Staging-Backup` task only after the new task has produced a backup that restores cleanly.

**Scope.**
- In:
  - Add a `-Register` switch to `backup-live.ps1`, as in `backup-staging.ps1`, that registers the task `SWA-Live-Backup` on the read-only login.
  - Pick the most reliable trigger available without new infrastructure, for example daily plus at logon, with StartWhenAvailable. State plainly whether the task needs the user to be logged in.
  - Guard `-Keep` to at least 1, so a run can never delete the dump it just wrote (Quentin's SWA2-BK note).
  - Register the task. Start it once with `Start-ScheduledTask`; don't wait for 03:00. Confirm a new dump appeared, then restore it into `swa_swa2_bt_test`, compare counts with live, and drop the test database.
  - **Only then**, unregister `SWA-Staging-Backup`. The user's OK for this is given in DEC-017 item 3, on that condition. Leave the old `swa_staging-*.sql` files and `backup-staging.ps1` as they are.
- Out:
  - Deleting any backup file.
  - Pushing.
  - Anything else on Render or TiDB.

**Acceptance criteria.**
1. `SWA-Live-Backup` exists, runs as the user, and uses `tidb-backup.env`.
2. Its first run produced a dump that restores, with counts equal to live.
3. `SWA-Staging-Backup` is gone. The old files remain.
4. No secret is printed anywhere.

**Required tests.** The registration output, `Get-ScheduledTaskInfo` after the run (last result 0), and the restore count table.

---

## Handoff (written by the owner)

- **Summary:** `SWA-Live-Backup` is registered and works on the read-only `backup` login (`tidb-backup.env`). Its first run (started with `Start-ScheduledTask`) wrote `swa_live-20261209-102437.sql` (40,198 bytes), last result **0**. The dump restored into `swa_swa2_bt_test` with every table's count equal to the counts file taken from live (before and after the dump identical). The test DB is dropped. Then `SWA-Staging-Backup` was unregistered. The old `swa_staging-*.sql` files (4) and `backup-staging.ps1` are untouched. No backup file was deleted.
- **Does it need the user logged in? Yes.** The task is `Interactive` as `RENZOG\liwan`, so it runs only while that user is logged in (no Windows password is stored). Triggers: daily 03:00 and at logon, plus `StartWhenAvailable` (a missed 03:00 runs when the PC is back on and the user is logged in), network required, 30 min limit, runs hidden. A day with the PC off or nobody logged in has no dump. Running whether or not logged in needs the Windows password at registration: not done. For a copy that doesn't depend on this PC, see the follow-up below.
- **Files modified:** `deploy/render/backup-live.ps1` (`-Register`, `-IfOlderThanHours`, `-Keep` guard), `deploy/render/NOTES.md` (daily-task paragraph), this file.
- **Tests, with results:**
  - `backup-live.ps1 -Keep 0` -> refused: "-Keep must be at least 1 ...".
  - `backup-live.ps1 -Register -EnvFile tidb-backup.env` -> "Scheduled task SWA-Live-Backup registered (daily 03:00 and at logon, login file tidb-backup.env, as RENZOG\liwan while logged in)."
  - First run: because a dump younger than 20 h already existed (mine and Quentin's), the task's `-IfOlderThanHours 20` would have skipped. For this one run I temporarily set the task action without that flag (`Set-ScheduledTask`), ran `Start-ScheduledTask`, waited, then re-registered with `-Register` to restore the real action. After: `LastTaskResult` 0, state Ready.
  - Restore: `-RestoreFile swa_live-20261209-102437.sql -RestoreTo swa_swa2_bt_test` -> counts diff against the counts file: **IDENTICAL**.

    | table | live (counts file) | restored |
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
  - Skip check: `backup-live.ps1 -EnvFile tidb-backup.env -IfOlderThanHours 20` -> "Skipped: newest dump ... is younger than 20 h." (no connection made).
  - The `backup` login read all 12 tables, so SELECT is enough for the dump; no tablespace, process or routine rights were needed.
  - No secret printed. The new commands only print counts, names and sizes.
- **Outstanding issues:**
  - The task runs the script from the path it was registered from: `.claude/worktrees/SWA2-BK`. **After Adrian merges this branch, run `powershell -File deploy\render\backup-live.ps1 -Register -EnvFile tidb-backup.env` once from the main checkout** (`-Force` replaces the task), so the task doesn't depend on a worktree that may be removed. I can do it when told.
  - Retention is by count (14), and with 03:00 plus a logon run guarded to 20 h, it holds about two weeks when the PC is used daily.
  - The `_migrations`/`-Keep` notes from Quentin's SWA2-BK verdict: `-Keep` now guarded. The `\z` regex tweak is not done (harmless).
- **Decisions requiring approval:** none. The user's OK for removing the old task came from DEC-017 item 3, on the condition that the new backup restores, which it did.
- **New dependencies:** none.
- **Commits and branch:** `s10/SWA2-BK-live-backup`, `6d9830c` (plus a fast-forward merge of `main`). Not pushed.
- **Recommended next steps:** (1) Quentin verifies. (2) After the merge, re-register from the main checkout. (3) Consider an off-PC copy (for example the user keeping a periodic copy of `.swa\backups` on another drive or cloud folder): all live data sits only on this PC plus TiDB's 24-hour built-in backup. (4) The dumps contain password hashes and proofs, so that copy needs the same care.

---

## QA verdict: PENDING
