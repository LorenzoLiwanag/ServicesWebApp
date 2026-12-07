# Adrian handoff: 2026-12-06

Written by a fresh Adrian session from the closed chat `25ca7abf-…` (last 100 entries), `TASKS.md`, `DECISIONS.md` and git. `main` = `origin/main` = `b5d40cc` (pushed; Render auto-deploys `main`).

## Done today

All merged to `main` with a Quentin PASS. Details: `TASKS.md` §6 and each `docs/assignments/<ID>.md`.

| ID | Owner | Merge / QA |
|---|---|---|
| ARCH-001, HOST-1 | Arthur | Advisory, done (DEC-008, DEC-013) |
| A10 test harness | Quentin | `4cbf48e` |
| A1A5 | Victor | `c8beeac` |
| A6A4 (migration 014) | Victor | merged |
| A8, A3 | Miles | `1c3f66f`, `edc40e1` |
| LIVE1 (tunnel site, now stopped) | Miles | `9d0e44d` |
| HOST2, HOST3 (migration 016), HOST4 | Victor, Victor, Derek | merged |
| HOST5 | Miles | `6be8fd2` |
| HOST6 | Quentin | `9b972c8` |
| HOST7 go-live | Miles | `fe20346` (post-deploy QA PASS `235e945`). Live at https://worksforyou.onrender.com |
| UI1 quick UI fixes | Sofia | `e92895c` (QA PASS `7ec9d8d`), pushed and live per DEC-015 |

Decisions recorded today: DEC-001 to DEC-015. Pending approval: none.

## Where I left off

**No work in flight.** Per DEC-015 the whole team is on standby; no new assignments until the user starts the next round. Nothing is in QA. No uncommitted work of mine.

Housekeeping I did not finish (do it before the next assignment, it is not urgent):
- Worktrees `.claude/worktrees/HOST7` and `.claude/worktrees/UI1` are still registered although merged (both clean). Remove with `git worktree remove`, keep the branches.
- Leftover directories with no registered worktree: `.claude/worktrees/A10`, `A1A5`, `A8`, `HOST3`, `HOST5`. Check they hold nothing before removing.
- `TASKS.md` is stale in places: the header line still lists HOST2/HOST4/HOST5 as active and LIVE1/A3/A6A4 in QA; §5 still locks `services-web-app/**` for UI1 (release it); §8 lists a LIVE1 worktree that no longer exists.

## Blockers and open items

**Waiting on the user** (the follow-up list I gave them at sign-off): login page "too many attempts" message, automatic backup of live data, new passwords before real customers. Full list with owners is `TASKS.md` §9; the ones that need a user decision:
- **Q-E server rule:** UI gates "Mark as done" on the start time; the server still allows the whole service day. Fix is a small backend change for Victor. DEC-008 already took the Q-E default, so this may only need scheduling, not a new decision.
- **Rotate secrets** before real customers: TiDB cluster password and the live admin password were both shown in user screenshots. The user does this in the TiDB Cloud and Render dashboards.
- **Backups:** the Windows task `SWA-Staging-Backup` still backs up `swa_staging`, which no longer changes. Live data (TiDB `swa_live`) has no backup. Repoint or remove: user's call, Miles's job.
- **Restricted TiDB test user** before any more test runs on the cluster (the current user can drop `swa_live`).
- Optional, never done: user logs in to `/admin` on a phone over mobile data to prove `TRUST_PROXY=3` is not too low.

**Phase A is not finished.** Still open: A2 (penalty paid, migration 015 reserved), A7 (Stream 3, Derek), A9 (CI). Then the Phase A exit (Quentin checklist, Arthur review). Starting any of it needs the user's go for the next round.

Small backlog (Phase B candidates, `TASKS.md` §9): UI1 item A2 (role and phone in `findPendingUsers`), non-string reset token returns 500, invalidate other reset tokens on reset, HSTS/nosniff headers, foreign Origin returns 500 not 403, in-memory login limiter.

## Know before you start

- **Roster:** every chat is being relaunched today; session IDs in `CLAUDE.md` §2 are being updated by the setup session `0ebb7fe9-…`. Re-read §2 before messaging anyone.
- **Deploys:** pushing `main` auto-deploys to Render in about a minute (verified with UI1). DEC-015 authorized that push for UI1 only; any later push needs fresh user approval.
- **Render dashboard values win over `render.yaml`** for env vars that already exist. Changes to `TRUST_PROXY`, `NODE_VERSION`, `TIDB_*` had to be made by the user in the dashboard. Render needs `NODE_VERSION=24` (npm 11) or `npm ci` rejects the frontend lockfile.
- **UptimeRobot** pings `/api/health` every 5 minutes to keep the free Render service awake (set up by the user).
- **Live-site rules:** no registrations or bookings on the live site during QA; it holds the user's test data. Admin login file is `C:\Users\liwan\.swa\staging-admin.txt` (never print it). Our own wrong-login tests lock this PC's IP out for 15 minutes, and the user shares that IP.
- **Migration 014 on `swa_staging`** is noted as not applied in `TASKS.md`; the local site is stopped and live is on TiDB, so this matters only if `swa_staging` is used again.
- **User reporting style:** 3–5 plain-language lines (is it live, does it work, does it look good). The user does Render and TiDB clicks themselves; give numbered click steps and ask for a screenshot.
- `orca agent read` caps `--limit` at 100.
