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
