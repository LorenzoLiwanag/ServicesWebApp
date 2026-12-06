# HOST5: Render deploy configuration and the user's sign-up guide

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-013 / HOST-1 §6 and §7 items 5 and 6 / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Arthur reviews `render.yaml` and the guide. Quentin does QA |
| Effort | high |
| Branch / worktree | `s10/HOST5-render-config` / `.claude/worktrees/HOST5`, **branched from `s10/LIVE1-free-test-site`** (it needs LIVE1's `server.js` and `app.js`). It merges after LIVE1 |
| Test database | `swa_host5_test` |
| Migration numbers reserved | none |
| Depends on (must be merged first) | LIVE1 (in QA). HOST2, HOST3 and HOST4 must be on `main` before the first real deploy, but not before this branch is ready |

**Objective.** Once the user has signed up, the always-on free site at `https://<name>.onrender.com` takes a few clicks, and the existing test data comes with it.

**Scope.**
- In:
  1. **`DB_SSL`** in `Backend/src/config/Database.js`. When it is `true`, connect with TLS and verify the server certificate (TiDB Cloud requires TLS). Off by default, so nothing changes locally.
  2. **`render.yaml`** (a Blueprint):
     - one free web service, region Singapore
     - the build installs the backend and frontend and builds the frontend, with `REACT_APP_API_BASE_URL=""`, `GENERATE_SOURCEMAP=false` and the `TEST SITE - DO NOT PAY` payee values
     - the start command runs migrations, then the server. Render free has no pre-deploy step, so migrations go in the start command
     - `NODE_ENV=production`, `EMAIL_DEV_MODE=true`, `DB_SSL=true`, a generated `JWT_SECRET`, and `HOST` left unset so the server binds all interfaces
     - the four `DB_*` values marked `sync: false`, so the user pastes them in Render's dashboard and they never sit in the repository
     - the health check path `/api/health`
  3. **`trust proxy`.** Confirm the correct setting behind Render's proxy, so that `req.ip` is the real client: rate limits per user, not per proxy. Document how you checked.
  4. **Data move (DEC-012).** A one-off script, `deploy/render/copy-staging-to-tidb.mjs`, copies every row from `swa_staging` into the new TiDB database, plus the proof files into the new `proof_data` column once HOST3 lands.
     - Read the source credentials from `staging.env` and the target credentials from `%USERPROFILE%\.swa\tidb.env`.
     - Print nothing secret and no proof paths. Make it safe to run twice (skip rows that already exist, or refuse to run on a non-empty target).
     - Write it now, and run it only when I say so.
  5. **`deploy/render/README.md`: the user's click-by-click guide.** Keep it short, plain language, numbered, one screen per step. The user is non-technical.
     - TiDB Cloud: Sign in with GitHub, create a free Starter cluster in Singapore, generate the password, then copy host, port, user and password into `%USERPROFILE%\.swa\tidb.env`.
     - Render: Sign in with GitHub, grant access to this repository only, then New → Blueprint, choose the name `worksforyou` (the URL becomes `worksforyou.onrender.com`; give a fallback name), and paste the four DB values.
     - UptimeRobot: Sign in, then add an HTTP monitor on `/api/health` every 5 minutes.
     - The user signs up with their own GitHub account. Do not put any email address in the repository.
  6. A test that `DB_SSL` is off by default. `npm test` and the frontend build still pass.
- Out (do not touch):
  - the query and migration fixes (HOST2, HOST4)
  - proofs in the database (HOST3)
  - pushing to GitHub (Adrian does this once everything has merged)
  - any real sign-up

**Files you may edit.** These are locked in TASKS.md §5: `Backend/src/config/Database.js` (the SSL option only), `render.yaml` (new), `deploy/render/**` (new), and `Backend/app.js` (`trust proxy` only).

**Acceptance criteria.**
1. `render.yaml` is valid. Check it against Render's Blueprint spec and say how.
2. No secret appears in the repository.
3. Local development, the LIVE1 tunnel site and `npm test` still work.
4. The README is something a non-technical CEO can follow.
5. The copy script refuses to print secrets and is safe to rerun.

**Required tests.** `npm test`, `node src/utils/money.js` and the frontend build, with their output in the handoff.

**Business or policy constraints.**
- No real money: keep the payee TEST values.
- No real email: Render blocks SMTP anyway, and `EMAIL_DEV_MODE` stays `true`.
- Test site only; the production launch gates are unchanged.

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

The verdict format is in QA.md §3.
