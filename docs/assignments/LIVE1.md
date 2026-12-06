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
