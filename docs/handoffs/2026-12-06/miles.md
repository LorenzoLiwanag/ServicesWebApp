# Miles handoff, 2026-12-06

## Done today

All merged to `main`; details in each `docs/assignments/<ID>.md`.

| ID | What | Commits / status |
|---|---|---|
| A8 | Repo/CI hygiene task | merged `1c3f66f` |
| A3 | `Backend` create-admin script (`npm run admin:create`); login test ran after A10 | merged (see TASKS.md) |
| LIVE1 | Free public test site via Cloudflare quick tunnel on this PC, plus DEC-012 persistence and daily backups, the QA-1 move to the main checkout, the QA-2 README fix | merged `9d0e44d`, QA PASS |
| HOST5 | Render Blueprint (`render.yaml`), TiDB prepare + copy scripts, owner guide, `LOG_XFF_COUNT`, `DB_SSL` with `verifyIdentity` | merged `6be8fd2` |
| HOST7 | Go-live on Render: guide fix, `swa_staging` migrated to 016, data copied to TiDB, build fixes, `TRUST_PROXY`, lockout check, local site stopped | merged `fe20346`, QA PASS. My commits: `d7a1019`, `38a3188`, `9d08fe6`, `c43c775` (one-line buildCommand), `4e479ba` (NODE_VERSION 24), `99aa075` (TRUST_PROXY 3, drop LOG_XFF_COUNT), `bd9bf6d` (lockout result) |

**Live now:** https://worksforyou.onrender.com (Render free plan, Singapore, TiDB Cloud database `swa_live`, UptimeRobot on `/api/health` every 5 min, set up by the user).

## Where I left off

No work in flight. Branch `s10/HOST7-go-live` (worktree `.claude/worktrees/HOST7`) is fully committed and merged; nothing uncommitted except this file. The local tunnel site is **stopped** (`deploy/local-tunnel/stop-live.ps1`, on Adrian's word after QA PASS).

## Blockers and open items

- Adrian has not answered whether to remove the daily **`SWA-Staging-Backup`** Windows scheduled task (it still backs up `swa_staging`; harmless). Left as is.
- "TRUST_PROXY not too low" is not proven: it needs one login from a phone on mobile data while the PC is blocked. The evidence for 3 is the logged `X-Forwarded-For` count (0 on Render's internal `HEAD /`, 3 on a real `GET /`).
- There is no backup of the TiDB `swa_live` data yet. `backup-staging.ps1` covers only the local `swa_staging`, which is now an old copy. TiDB Starter's own backup/restore limits were not checked. If the live data starts to matter, that is the next DevOps item (Adrian/the user decide).
- Render's free plan has no persistent disk: new payment proofs are stored in the database (`proof_data`, migration 016). Old disk proofs were copied into it.

## Know before you start

- **Secrets live outside the repo:** `%USERPROFILE%\.swa\` holds `staging.env` (local DB creds), `tidb.env` (`TIDB_HOST/PORT/USER/PASSWORD`; never regenerate the TiDB password in the console, it would break the site), `staging-admin.txt` (admin login for the test data, also valid on Render), `live-url.txt`, `backups\`, `logs\`. Render's dashboard holds the four `TIDB_*` values and `JWT_SECRET`. Never print any of it.
- **Render dashboard overrides:** the user set `NODE_VERSION=24`, `TRUST_PROXY=3` and deleted `LOG_XFF_COUNT` by hand; `render.yaml` on `main` says the same. A Blueprint sync may not overwrite env vars that already exist, so a future env var change in `render.yaml` needs the same change in the dashboard.
- **Render facts learned:** build and start commands must be single lines (`>-` folded scalar in `render.yaml`); Node 22's npm 10 rejects lockfiles written by npm 11, hence Node 24. The start command maps `TIDB_*` to `DB_*`, runs `deploy/render/ensure-database.mjs` and `Backend/Database/migrate.js`, then `server.js`, so new migrations run on every deploy.
- **TiDB:** database `swa_live`; TLS with `verifyIdentity: true` (`dbSslOption` in `Backend/src/config/Database.js`); the app connects as the cluster user from `tidb.env`, which Arthur accepted for the test site. The default `test` DB is unused.
- **Login limiter:** 5 attempts per 15 min per IP, in memory, reset on every redeploy. My lockout check blocked this PC's address for up to 15 min; it only matters if someone tests from here again. A wrong login returns 400, not 401.
- **No real money or email:** payee text is "TEST SITE - DO NOT PAY", `EMAIL_DEV_MODE=true` prints links in the log. The C8/C9 launch gates belong to the user.
- **Tooling quirks in this harness:** in an isolated worktree, git must be one simple command run from that worktree (no `cd` to the main checkout, no `&&` chains, no `git clone`; use `git archive main -o <file>` for a clean copy), and the Write/Edit tools refuse paths in the main checkout; heredocs can lose backslashes, so use Edit/Write for files containing `\`; use `MSYS_NO_PATHCONV=1` for curl paths in Git Bash; stop the local site before `npm ci` in its checkout (bcrypt lock, EPERM); run `orca` from PowerShell when the text starts with `/`.
- **Scratch scripts** (not committed; recreate if the scratchpad is gone): a read-only live smoke test (pages, health, admin login, counts, proofs 1-4) and a lockout check (6 wrong logins with a made-up email, then forged `X-Forwarded-For`). Never run the registering smoke test against Render: it would add accounts to the user's data.
- Local-tunnel files stay on `main` in `deploy/local-tunnel/` (start/stop/backup scripts, README) in case the PC-hosted site is ever needed again.
