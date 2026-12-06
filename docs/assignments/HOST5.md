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

- **Update after Adrian's naming decision (supersedes the `DB_NAME=test` / `DB_*` details below):** the TiDB file is `%USERPROFILE%\.swa\tidb.env` with `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`, and the database is `swa_live`. `render.yaml` now asks for the four `TIDB_*` values (`sync: false`) and sets `DB_NAME=swa_live`; the start command is `export DB_HOST="$TIDB_HOST" ... FRONTEND_URL="$RENDER_EXTERNAL_URL" && cd Backend && node ../deploy/render/ensure-database.mjs && node Database/migrate.js && node server.js`. New `deploy/render/ensure-database.mjs` creates `swa_live` if missing (TLS when `DB_SSL=true`); `copy-staging-to-tidb.mjs` reads `TIDB_*`, creates `swa_live` if missing and copies into it; README and NOTES use the new names. Re-verified: `render.yaml` still valid against Render's schema; **the actual start command run in `bash` against a scratch database** created the database, ran all migrations (12 tables) and served `/api/health` 200; the copy script re-tested twice (second run adds nothing, proof copied once). The `DB_NAME=test` assumption is gone.
- Summary: Everything for the Render + TiDB move is written and tested locally; nothing was signed up for, deployed or pushed, and the LIVE1 tunnel site was left running (health 200 after my work). The first real deploy is the only thing still unproven.
- Files modified:
  - New `render.yaml`: one free web service, Singapore; build installs backend (`--omit=dev`) and frontend, writes `.env.production.local` with an empty `REACT_APP_API_BASE_URL` (a file, because an empty dashboard variable may be dropped, which would make the build fall back to `localhost:3000`), the `TEST SITE - DO NOT PAY` / `NOT A REAL NUMBER` payee values and `GENERATE_SOURCEMAP=false`, then `CI=false npm run build`. Start: `cd Backend && node Database/migrate.js && FRONTEND_URL="$RENDER_EXTERNAL_URL" node server.js`. Env: `NODE_ENV=production`, `EMAIL_DEV_MODE=true`, `DB_SSL=true`, `DB_NAME=test`, `TRUST_PROXY=1`, `NODE_VERSION=22`, generated `JWT_SECRET`, `HOST` unset, and `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` as `sync: false`. Health check `/api/health`.
  - `Backend/src/config/Database.js`: exported `dbSslOption()`; the pool gets `ssl` only when `DB_SSL=true` (TLS 1.2+, certificate verified).
  - `Backend/app.js` (trust proxy only): hops now come from `TRUST_PROXY` (integer, default 1, invalid values fall back to 1), instead of the fixed 1.
  - New `deploy/render/copy-staging-to-tidb.mjs`, `deploy/render/README.md` (owner guide), `deploy/render/NOTES.md` (engineer notes).
  - New `Backend/test/host5-config.test.js`.
  - I merged `main` into this branch (no history rewrite) because the branch predates A10 and had no test harness.
- Tests performed, with the exact commands and results:
  - `cd Backend && npm test` (database `swa_host5_test`): 16 tests, 16 pass, 0 fail. Four are new: `DB_SSL` is off by default (helper returns nothing and the live pool has no TLS); `DB_SSL=true` gives `rejectUnauthorized: true` and TLS 1.2; Express with `trust proxy` N takes the Nth address from the right of `X-Forwarded-For` and ignores forged leading entries; the real app answers with the default of one hop.
  - `node src/utils/money.js` → `money.js: all checks passed`.
  - `cd services-web-app && npm run build` → compiled (with the existing warnings), "ready to be deployed".
  - `render.yaml` validated against Render's own JSON Schema (`https://render.com/schema/render.yaml.json`, downloaded) with Ajv 2020: valid. A copy with a bogus region is rejected, so the check can fail. This is a schema check, not a deploy.
  - Copy script, tested end to end against a scratch local database `swa_host5copy_test` (created, migrated, dropped afterwards) with the real `swa_staging` as the source. The only differences in the test copy: the "target is this PC" guard and TLS were removed, since the real script refuses a local target. Run 1: 11 tables copied (e.g. 11 users, 2 bookings, 23 notifications); run 2: 0 added, every row skipped, exit 0. With a `proof_data` column added to the scratch table and `--proofs` pointing at LIVE1's proof folder: run 1 copied the 1 proof (bytes present), run 2 reported it already there. Output is table names and counts only; no credentials, data or file names.
  - `git grep` for email addresses in `render.yaml` and `deploy/render`: none. `git grep -i -E "password=[^ ]|jwt_secret=[^ ]"`: only placeholders and variable references in LIVE1's files, no secret.
- Outstanding issues:
  - **`TRUST_PROXY=1` is a safe default, not a confirmed one.** I could not find a Render document stating the proxy chain (the community thread did not load). Behind Render and Cloudflare the real client may be one entry further left. `deploy/render/NOTES.md` has a two-device check to run after the first deploy (login limit is 5 per 15 minutes per client) and says to set `TRUST_PROXY=2` if buckets turn out to be shared. It is an environment variable, so no code change is needed.
  - The Render build and start commands, TiDB compatibility of the migrations, and CRA build memory on the free instance are untested until a real deploy (HOST2/HOST4 cover the migration and query fixes).
  - The owner guide describes the Render, TiDB and UptimeRobot pages from general knowledge, not from looking at the live sites. Button names may differ slightly; the guide tells the owner to screenshot and send anything unexpected. It also tells them to stop if any page asks for a card.
  - `DB_NAME=test` (TiDB Cloud's default database) is my assumption; the brief did not name the database. Change it in `render.yaml` and in `tidb.env` together if you prefer another name.
  - Proof copy only runs once migration 016 (HOST3) exists in TiDB, and needs `--proofs <folder>`; until then it says so and skips them.
  - `copy-staging-to-tidb.mjs` keeps one table in memory at a time; fine at test volumes (noted with a `ponytail:` comment).
- Decisions requiring approval (architecture or business): none. Defaults I chose, to confirm: `DB_NAME=test`; fallback name `worksforyou-test` (the guide tells the owner to ask you, rather than edit `render.yaml` themselves).
- New dependencies: none.
- Commits and branch: `s10/HOST5-render-config` (includes a merge of `main`), commit message "HOST5: Render Blueprint, DB_SSL, TRUST_PROXY, TiDB copy script, owner guide", plus this handoff commit. Not pushed.
- Recommended next steps: Arthur reviews `render.yaml` and the guide; Quentin runs `npm test` and re-reads the guide as a non-technical user would. After HOST2/3/4 are on `main` and the code is on GitHub, the owner follows `deploy/render/README.md`; then you run the copy script (back up `swa_staging` first) and I run the trust-proxy check and a smoke test on the Render URL.

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
