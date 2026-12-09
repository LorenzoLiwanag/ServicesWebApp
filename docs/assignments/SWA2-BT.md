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

---

## QA verdict: PENDING
