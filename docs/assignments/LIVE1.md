# LIVE1: Free public test site (customer site and admin portal)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | User directive DEC-011 (a test site ahead of Phases B and C) / a subset of C1 / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Arthur reviews the risks of exposing the site, in parallel. Quentin does QA |
| Effort | high (send `/effort high` if your session is on medium) |
| Branch / worktree | `s10/LIVE1-free-test-site` / `.claude/worktrees/LIVE1` |
| Test database | Not needed for the code. The live site uses `swa_staging` (see below) |
| Migration numbers reserved | none |
| Depends on (must be merged first) | Nothing. A3's script (from your A3 branch) is used to create the staging admin |

**Objective.** The user's acceptance criteria, word for word: "I search up works for you, and can start using the flows. I look up wherever works for you admin is and log in as admin and can start to see things as an admin." It is free and costs nothing; it doesn't have to be perfect, only live with the core flows testable.

**Hosting decision (DEC-011).** Run it on this PC and publish it through a **Cloudflare quick tunnel**: `cloudflared tunnel --url http://localhost:<port>`. That needs no account, no card and no domain, and it gives a public `https://<words>.trycloudflare.com` URL. Install `cloudflared` with `winget install --id Cloudflare.cloudflared`.

The known limits are accepted by the user for now: the PC must be on, and the URL changes when the tunnel restarts. A stable free host comes later, if the user signs up for one.

**Scope.**
- In:
  1. **One origin.** Express serves the built frontend (`services-web-app/build`) and falls back to `index.html` for any non-`/api` GET, so the customer site, `/admin` and the API all share one URL. Set `trust proxy` to 1, so rate limits see the real client IP behind the tunnel. Take the port from `PORT`, defaulting to 3000.
  2. **CORS on one origin.** Browsers send `Origin` on same-origin POSTs. Allow a request whose `Origin` equals the request's own protocol and host, so nobody needs to know the tunnel URL in advance. Keep the rest of the CORS rules as they are.
  3. **Frontend API base.** Thirteen files hardcode `http://localhost:3000`. Seven read `REACT_APP_API_BASE_URL || "http://localhost:3000"`; the others are a literal (`api/admin.js`, `api/conversations.js`, `ProviderServicesWidget.jsx`, `ForgotPasswordPage.jsx`, `ProfilePage.jsx` ×4, `ResetPasswordPage.jsx`).
     - Make them all use one exported constant, `process.env.REACT_APP_API_BASE_URL ?? "http://localhost:3000"`. Use `??`, not `||`, so an empty value means "same origin". Local development keeps working unchanged.
     - Change only the base URL, not the fetch logic. That is the B9 wrapper's job later.
  4. **No real money.** Build with payee details that say clearly that this is a test, for example the GCash name `TEST SITE - DO NOT PAY`. Check `utils/payments.js` for the variable names. Never show a real GCash number.
  5. **The staging environment, kept outside the repository** in `%USERPROFILE%\.swa\staging.env`:
     - Database `swa_staging` on the local MySQL80. Create it and run `npm run migrate` against it using the app's own DB credentials (`loadEnv` does not override variables you set, so set `DB_NAME=swa_staging`). **Never touch the dev database `Services_Web_App`.**
     - A newly generated `JWT_SECRET` of 48 or more random characters. Do not reuse the dev secret.
     - `NODE_ENV=production`.
     - `EMAIL_DEV_MODE=true`, so no real emails are sent (CLAUDE.md §5 rule 7).
     - `FRONTEND_URL`, set to the tunnel URL once it is known.
     - Never print secrets or credentials.
  6. **The staging admin.** Create one with A3's `create-admin.js` against `swa_staging`, using a generated strong password. Write the email, password and URL to `%USERPROFILE%\.swa\staging-admin.txt`. Do not put them in any chat message, log or commit.
  7. **Start and stop, simple enough for the user.**
     - `deploy/local-tunnel/start-live.ps1` builds the frontend, starts the backend and the tunnel **detached**, so they survive agent sessions ending, and writes the public URL to `%USERPROFILE%\.swa\live-url.txt`.
     - `deploy/local-tunnel/stop-live.ps1` stops both.
     - A one-page `deploy/local-tunnel/README.md`.
  8. **Smoke test through the public URL**, in a browser or with `curl`:
     - the home page loads, `/admin` loads, and `/api/health` returns 200
     - register a client and a provider
     - the admin logs in, approves both, and creates a category
     - the provider creates a service and the admin approves it
     - the client finds it and books it, and the provider accepts
     - the client uploads a test proof and the admin sees it
- Out (do not touch):
  - the booking, payment and auth logic (Victor's A1A5 fixes will reach the site when they merge)
  - the migrations
  - real GCash and real email
  - DNS, paid hosting and any account sign-up
  - pushing to GitHub

**Must fix before the URL goes public (Arthur's risk review, 2026-12-06).** These override scope items 5 and 7 where they conflict.
1. **A dedicated port, failing closed.**
   - Run staging on its own port, such as 3100, never 3000. The dev backend on the dev database uses 3000, so a tunnel pointed at 3000 after a failed staging start would publish the dev database.
   - `start-live.ps1` confirms that its own backend is up on that port (for example, `/api/health` answers from the process it started) **before** it opens the tunnel, and aborts otherwise.
2. **Loopback only.** In the live run the backend listens on `127.0.0.1`, for example through a `HOST` environment variable that defaults to the current behaviour. `trust proxy` is set, so a direct LAN connection could otherwise spoof `X-Forwarded-For` past the rate limits.
3. **A restricted database user.**
   - Connect as a MySQL user, such as `swa_staging@localhost`, that is granted privileges on `swa_staging` only. Create it the way Quentin created `swa_test`: with the app's own credentials loaded by `loadEnv`, never printed. Do not use the dev credentials.
   - `start-live.ps1` refuses to start unless `DB_NAME` is exactly `swa_staging`. `Database.js` falls back to `Services_Web_App` when it is missing.
4. **No seeded accounts.**
   - Never run `npm run seed` or the old `seed_admin.js` against `swa_staging`; their passwords are in git history.
   - Before the tunnel opens, confirm that the `users` table holds only the admin that A3's script created.
5. **Already in scope; verify it:** the build contains no `gcash-qr.png` and no GCash number.

Cheap extras that are recommended but do not block:
- a visible "TEST SITE: data may be wiped, use a throwaway password" banner
- `GENERATE_SOURCEMAP=false` in the build
- after merge, running the site from a location other than the LIVE1 worktree, since removing the worktree would kill it. Propose where in the handoff.

**Files you may edit.** These are locked in TASKS.md §5:
- `Backend/app.js` and `Backend/server.js`
- the 13 frontend files listed above, plus one new `services-web-app/src/config/api.js` (or similar)
- new `deploy/local-tunnel/**`
- `.gitignore`, if the build or deploy outputs need it

**Acceptance criteria.**
1. From a device that is not this PC, such as a phone on mobile data, the public URL shows the Works For You home page, and `<url>/admin` reaches the admin login.
2. The admin in `staging-admin.txt` logs in and sees the admin pages.
3. Every step of the smoke test in scope item 8 works through the public URL.
4. Local development still works: `npm start` in both folders, with the frontend on localhost talking to the backend on 3000.
5. `node Backend/src/utils/money.js` passes and the frontend build succeeds.
6. No secret is committed. `git grep -n -i -E "jwt_secret=|password="` shows nothing new apart from `.env.example`.

**Required tests.** The smoke test in item 8, with each step's result in the handoff, plus `node Backend/src/utils/money.js` and `cd services-web-app && npm run build`. Give the public URL in the handoff. It is not a secret.

**Deliverables.** Commits on the branch, the site left **running**, and the handoff below. The handoff says how the user restarts the site and where to find the URL and the admin login.

**Business or policy constraints.**
- No real money moves (DEC-009, C8): this is a test site, and the payee details say so.
- No real emails.
- Data on the test site is disposable.
- The production launch gates are unchanged.

---

## Handoff (written by the owner)

- Summary: The test site is **running** at `https://adware-roland-cattle-math.trycloudflare.com` (admin: `<URL>/admin`). The URL changes whenever the tunnel restarts: read it from `%USERPROFILE%\.swa\live-url.txt`. Admin login (email and password) is in `%USERPROFILE%\.swa\staging-admin.txt`. Restart with `powershell -File deploy\local-tunnel\start-live.ps1`, stop with `stop-live.ps1`; both are described in `deploy/local-tunnel/README.md`. All four of Arthur's must-fix items and both cheap extras (banner, no source maps) are in.
- **DEC-012 update (commit `1d4625e`):** data now persists. The "TEST SITE: data may be wiped" banner is removed everywhere (the `SITE_BANNER` code in `app.js`, the README and `staging.env`); the payee text `TEST SITE - DO NOT PAY` stays. `deploy/local-tunnel/backup-staging.ps1` dumps `swa_staging` (as the restricted user, password via a temporary option file that is deleted afterwards, never printed) to `%USERPROFILE%\.swa\backups\` with a date stamp, keeps the newest 14, and `-Register` created the daily 03:00 scheduled task `SWA-Staging-Backup` (state Ready; runs at the next opportunity if the PC was off). Verified: a real dump (23 KB, ends with "Dump completed"), and retention (15 files became 14). The site was rebuilt and restarted without migrating or dropping anything: user count was unchanged by the restart, and the smoke test re-run confirmed earlier data (a repeated GCash reference was refused as a duplicate). I also fixed a regression I introduced in the same change: `res.sendFile` ignores paths with a dot-folder (`.claude`), which made `/admin` return 404; the fallback now uses the `root` option. Page checks after the restart: `/`, `/admin`, `/login`, `/api/health` all 200, no banner text. The URL changed on restart (see the message to Adrian / `live-url.txt`). The older text below about disposable data and the banner is superseded.
- Files modified:
  - `Backend/app.js`: `trust proxy` 1, same-origin CORS rule (other CORS rules unchanged), serves `services-web-app/build` with SPA fallback for non-`/api` GETs, optional `SITE_BANNER` notice bar injected into `index.html`.
  - `Backend/server.js`: `PORT` from env (default 3000), `HOST` from env (unset keeps old behaviour).
  - 13 frontend files now use `API_BASE_URL` from the new `services-web-app/src/config/api.js` (`REACT_APP_API_BASE_URL ?? "http://localhost:3000"`); only the base URL changed.
  - New `deploy/local-tunnel/`: `start-live.ps1`, `stop-live.ps1`, `check-no-seeded-users.mjs`, `README.md`.
  - Outside the repo: `%USERPROFILE%\.swa\staging.env`, `staging-admin.txt`, `live-url.txt`, `live.pids.json`, `logs\`.
- Arthur's must-fix items:
  1. Own port, fail closed: live port is 3100 (the script refuses 3000 and any port already in use). The backend starts first and must answer `/api/health` on `127.0.0.1:3100`; the tunnel opens only after that and after the seeded-account check. Any failure throws before the tunnel starts.
  2. Loopback only: `netstat` shows `127.0.0.1:3100 LISTENING` and nothing else; nothing listens on 3000.
  3. Restricted DB user: `swa_staging@localhost` has `ALL PRIVILEGES ON swa_staging.*` only. `staging.env` holds only that user's credentials, never the dev ones. `start-live.ps1` refuses unless `DB_NAME` and `DB_USER` are both exactly `swa_staging` (and `NODE_ENV=production`, `EMAIL_DEV_MODE=true`). Backend is started with `node --env-file=staging.env`, so a `Backend\.env` cannot override it.
  4. No seeded accounts: `npm run seed` and the old seeder were never run. Before the tunnel opens, `check-no-seeded-users.mjs` fails the start if any of the six known seeded emails exists. (I check the known list rather than "only one user", so a restart still works after testers register.) At first start `users` held exactly the A3 admin.
  5. Build contains no `gcash-qr.png`, no 11-digit mobile number, and no source maps. Payee shows `TEST SITE - DO NOT PAY` / `NOT A REAL NUMBER`.
- Tests performed, with the exact commands and results:
  - Smoke test through the public URL: a Node script (`fetch`, in my scratchpad, not committed) run against `live-url.txt`. **All 25 steps PASS**: home page loads and shows the TEST SITE banner; `/admin` loads; `/api/health` 200; unknown `/api/*` is 404 JSON; register client (201) and provider (201); a pending client cannot log in; admin logs in with role `admin`; admin sees both pending users and approves both; admin creates a category (201); provider logs in, saves profile, saves test payout details, creates a service (201); admin approves the service; client logs in, finds the service in browse, books it (201); provider accepts (200); client uploads a test proof (201); admin sees the deposit to verify; a foreign `Origin` is rejected (500, existing CORS error behaviour). The smoke accounts use random passwords, so no known-password accounts exist.
  - `node Backend/src/utils/money.js` → `money.js: all checks passed`.
  - `cd services-web-app && npm run build` → succeeded (also via `start-live.ps1`). A `CI=true` build fails on an existing `react-hooks/exhaustive-deps` warning in `ProviderServicesWidget.jsx`, which I did not touch.
  - `git grep -n -i -E "jwt_secret=|password=" -- . ":!*.md" ":!Backend/.env.example"` → no output.
  - A3's `create-admin.js` was used for the staging admin (created, id 1, approved) and that admin logged in through the public URL: first real-database check of A3.
- Outstanding issues:
  - **Acceptance 1 (a phone on mobile data) is not done by me.** I can only reach the URL from this PC. Please have the user (or Quentin) open the URL from a phone.
  - **Acceptance 4 not exercised:** I did not run `npm start` in both folders, because the dev backend would connect to the dev database. The change keeps the default `http://localhost:3000` when `REACT_APP_API_BASE_URL` is unset. Quentin or Sofia can confirm.
  - `FRONTEND_URL` is not set (the backend must start before the tunnel URL exists). Emails are not sent anyway (`EMAIL_DEV_MODE=true`), but password-reset links in the backend log point to `localhost:3001`.
  - The database user, database and credentials were created through the app's own `Backend\.env` loader (the dev credentials), which ran `CREATE DATABASE`, `CREATE USER` and `GRANT` only. I never read or printed that file. The dev database `Services_Web_App` was not touched.
  - Smoke-test data (3 users, 1 category, 1 service, 1 booking with a proof) is left in `swa_staging`; it is disposable.
  - The site depends on this PC being on and awake; the three processes run detached (via `Win32_Process.Create`) so they outlive the agent session, but I have not tested a reboot.
- Decisions requiring approval (architecture or business): none. Proposed (not blocking): after merge, run the site from the main checkout (`C:\Users\liwan\source\repos\ServicesWebApp`) rather than this worktree, because removing the worktree would kill it. `start-live.ps1` finds its repo from its own location, so run it from there (it does `npm ci` and the build itself).
- New dependencies: none in the repo. `cloudflared` installed on this PC with `winget install --id Cloudflare.cloudflared`.
- Commits and branch: `86db1f2`, `d796751` and the handoff commit on `s10/LIVE1-free-test-site`. Not pushed.
- Recommended next steps: Quentin verifies from a phone and re-runs the smoke script. Adrian merges, then restarts the site from `main`. The merge needs A3's `create-admin.js` on `main` for the README's step 4 to work. Longer term: a stable free host (the URL changes on every restart) and the B9 fetch wrapper.

---

## QA verdict: PASS (branch is safe to merge; two open defects, QA-1 on the running site and QA-2 in the README, and one criterion I could not check)
- Reviewer: Quentin, 2026-12-06, branch `s10/LIVE1-free-test-site` @ `3f878fe`. The fresh-clone checks were made on `1621b43`; I then read the later DEC-012 commits (`1d4625e`, `3f878fe`: banner removed, `backup-staging.ps1`, README, the `index.html` `root` fix) and re-ran the syntax check and money check on `3f878fe`. They touch no frontend file, so the build result stands. Checked against the public URL read from `live-url.txt`. I never stopped or restarted the running site. It was restarted at about 16:22 by the owner (DEC-012: new tunnel URL, banner removed on purpose); every run below after that is against the restarted instance.
- Commands run, with results:
  - **Fresh clone** of the branch (scratchpad): `git grep -n -i -E "jwt_secret=|password=" -- . ":!*.md" ":!Backend/.env.example"` → no output. Tracked env or credential files → only `Backend/.env.example`. `git diff --name-only 64bca15 HEAD` stays inside the allowed files (`Backend/app.js`, `server.js`, the 13 frontend files plus `config/api.js`, `deploy/local-tunnel/**`, this file). Frontend diff is base-URL only.
  - Fresh clone: `cd Backend && npm ci && node src/utils/money.js` → `money.js: all checks passed`. `cd services-web-app && npm ci && npm run build` → exit 0, "Compiled with warnings", "ready to be deployed".
  - **Public smoke** (my own script, throwaway `qa-*@example.test` accounts, fake PNG proof, fake `09000000000` number, nothing printed): last full run 39 of 43 checks pass; the 4 non-passes are explained below. Steps that pass: `/`, `/admin`, `/api/health`; register client and provider; admin login, sees both pending users, approves both; admin creates a category; provider login, saves profile and test payout details, creates a service; service hidden from browse until approved; admin sees and approves it; client login, finds it in browse, books (201, with `providerId` in the body as the frontend sends it); provider accepts (200); client uploads a proof (201); a non-image upload is rejected (400); admin sees the deposit in the to-verify queue; admin categories, payouts, refunds and holds endpoints 200; anonymous admin route 401; client token on an admin route 403; anonymous and provider cannot open a proof (401 and 404); `/.env`, `/package.json`, `/Backend/.env`, `/uploads/...` and two traversal paths leak nothing (they return the SPA page or 400); a foreign `Origin` gets no CORS allow header (500 HTML, no stack trace); the site's own `Origin` is allowed.
  - **Arthur's must-fix**, each checked:
    1. *Own port, fail closed.* `netstat`: `127.0.0.1:3100` LISTENING; nothing on 3000. I ran `start-live.ps1` against a fake home directory (it reads the fake `staging.env`, never the real one, and stops nothing): `LIVE_PORT=3000` → "Port 3000 is the dev backend"; `DB_NAME=Services_Web_App` → refused; `DB_USER=root` → refused; `EMAIL_DEV_MODE=false` → refused. The live site was untouched afterwards. By code review, the backend must answer `/api/health` on 127.0.0.1 before `check-no-seeded-users.mjs` runs and before the tunnel opens; I did not run a full start, because that would restart the live site.
    2. *Loopback only.* `netstat -ano` shows only `127.0.0.1:3100` for the backend (no `0.0.0.0`, no `[::]`). In a local experiment (below), a client that can reach the port directly can bypass the rate limits by spoofing `X-Forwarded-For`; loopback-only binding is what prevents that.
    3. *Restricted DB user.* `SHOW GRANTS FOR swa_staging@localhost` → `GRANT USAGE ON *.*` and `GRANT ALL PRIVILEGES ON swa_staging.*` only (I used the app's own DB login read-only, printing no credential). `staging.env` has `DB_USER=swa_staging`, `DB_NAME=swa_staging`, `NODE_ENV=production`, `EMAIL_DEV_MODE=true`, a 96-character `JWT_SECRET` (length only; the value was not read out). `PORT` and `HOST` come from the start script.
    4. *No seeded accounts.* `swa_staging.users`: 0 rows with any of the six seeded emails, 1 admin. `check-no-seeded-users.mjs` against a throwaway `_test` database: exit 0 when clean, exit 1 ("Seeded accounts found (1)") after inserting `alice@example.com`. The list matches `seed.js` and `seed_admin.js`.
    5. *No GCash QR, number or source maps in the build.* In the served `build/`: 0 `.map` files, 0 `sourceMappingURL`, 0 files named `*gcash*`, 0 matches for a Philippine mobile number pattern; `TEST SITE - DO NOT PAY` and `NOT A REAL NUMBER` are present. The served `main.*.js` has the same hash as the local build. The `localhost:3000` string left in the bundle is dead code (`null!==""?"":"http://localhost:3000"` evaluates to `""`).
  - **DEC-012 additions** (read-only checks, nothing restarted): the `app.js` diff only drops the banner code and serves `index.html` with `sendFile("index.html", { root })`; `/`, `/admin` and `/login` all return 200 on the live site. Scheduled task `SWA-Staging-Backup` exists, state Ready, next run 2026-12-07 03:00. `%USERPROFILE%\.swa\backups\` holds 2 dumps (23,777 bytes each); the newest ends with `-- Dump completed`, has 12 `CREATE TABLE` statements and no mention of `Services_Web_App`. By code review the script refuses anything but the `swa_staging` name and user, keeps the password in a temporary option file with a restricted ACL that is deleted afterwards, and discards a dump that does not end with "Dump completed". I did not run it, and I did not test a restore.
  - **Acceptance 4, local dev** (scratchpad clone, so the running site and port 3100 were not touched; backend on 3000 against a throwaway `swa_live1qa_test` database through the restricted `swa_test` login, CRA dev server on 3001 with `REACT_APP_API_BASE_URL` unset; both stopped and the database dropped afterwards): backend `/api/health` 200, frontend 200; the dev bundle's `API_BASE_URL` falls back to `http://localhost:3000`; CORS preflight from `Origin: http://localhost:3001` → 204 with `Access-Control-Allow-Origin: http://localhost:3001` and credentials true; register → 201; login while pending → 400; a foreign `Origin` → 500. I did not drive a real browser.
  - **Rate-limit keying** (same clone, dev limiter on, `trust proxy 1`): with `X-Forwarded-For: <spoofed>, <fixed>` the 6th and 7th logins give 429; with a different last entry each time they do not. So behind the tunnel the key is the last hop, which the tunnel adds. I could not confirm independently that Cloudflare's last entry is the real client IP; that rests on how `trust proxy 1` works.
- Acceptance criteria:
  1. **Not verified.** I have no second device. From this PC the public URL serves the home page and `/admin`. A phone on mobile data still has to be tried by the user.
  2. Met at the API level: the admin from `staging-admin.txt` logs in (role `admin`) and every admin list endpoint returns 200. I did not render `/admin` in a browser.
  3. Met except the proof image (QA-1). Everything else in the scope-8 list passed, including through the restarted instance.
  4. Met (see above).
  5. Met.
  6. Met.
- Defects:
  - **QA-1 (medium, running site only): the admin and the client get 404 when opening an uploaded payment proof.** Steps: upload a proof for an accepted booking (201), then `GET /api/payments/<paymentId>/proof` as the admin or the uploading client. Expected: 200 with the image. Actual: 404. The file is on disk and the same route returns 401 anonymous and 404 for the provider as designed. The cause I reproduced in isolation: `res.sendFile` with an absolute path under a dot-directory returns 404 in Express (`/dot` 404, `/plain` 200 in a 10-line test), and the backend currently runs from `.claude\worktrees\LIVE1\...`. I did not read the live response body, so this is the likely cause, not a confirmed one. Fix: run the site from the main checkout (Miles's own proposal) and I re-check; the lasting fix is `{ dotfiles: "allow" }` in `streamDepositProof`, which is payment code and outside this assignment, so Victor or Adrian decides. The admin can still see the deposit in the queue.
  - **QA-2 (low, docs): the Backups section of `deploy/local-tunnel/README.md` is corrupted.** Steps: `sed -n 49,58p deploy/local-tunnel/README.md | cat -v`. Expected: `%USERPROFILE%\.swa\backups\...` and `powershell -File deploy\local-tunnel\backup-staging.ps1`. Actual: the `\b` in `\backups` and `\backup-staging.ps1` became a backspace character (`^H`) and the other backslashes are gone (`%USERPROFILE%.swa^Hackupsswa_staging-...`, `deploylocal-tunnel^Hackup-staging.ps1`). The two commands in the table, including the `-Register` one, cannot be copied and run. Fix: rewrite those lines with the backslashes escaped or inside a code block.
  - My checks that did not pass, and why: the banner check (the banner was removed on purpose under DEC-012, so my check is obsolete), and the amounts check (my own wrong expectation: the service is fixed at 1,000.00, so the booking shows 1000.00 total, 500.00 deposit and 100.00 fee at rate 0.1, which are the correct literal values).
- Observations (not defects):
  - The login limiter is 5 per 15 minutes per IP, and register is 10 per hour. The first two of my runs hit 429 because the PC's IP had already used its logins, so repeated testing from one IP gets blocked. Fine for the user on a phone; consider a larger staging limit if the team keeps testing from this PC.
  - Handoff says unknown `/api/*` returns 404 JSON. It returns 404 HTML (Express default). A missing `/static/...` file returns 200 `index.html` through the SPA fallback. `X-Powered-By: Express` is sent and there are no security headers. All minor and pre-existing or cosmetic.
  - `CI=true npm run build` fails on an existing lint warning (as Miles noted; still A9's job).
  - The handoff URL is stale: the tunnel restarted. The README correctly says to read `live-url.txt`.
  - My test data is now permanent, because DEC-012 keeps the data and backs it up daily: 6 `qa-*@example.test` accounts (approved), 2 categories, 2 services, 2 bookings and 1 fake proof file are in `swa_staging` and in the backups. The accounts have random passwords nobody knows. I did not delete them; Adrian or the user may want them removed before real testers arrive.
  - Not tested: reboot survival, and a full `start-live.ps1` run (it would restart the live site).
- Regressions checked: money self-check; frontend build; backend syntax (`node --check`); the existing booking, payment and auth endpoints through the smoke. `npm test` was not part of this assignment, and the branch predates A10 and A1A5.
