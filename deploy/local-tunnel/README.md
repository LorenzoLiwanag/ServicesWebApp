# Works For You: free public test site (this PC + Cloudflare quick tunnel)

A test site, not production. No real money (the payee reads "TEST SITE - DO NOT PAY"), no real emails
(`EMAIL_DEV_MODE=true`), and the data is disposable. Free: no account, card or domain.

## Use it

| | |
|---|---|
| Start (or restart) | `powershell -File deploy\local-tunnel\start-live.ps1` |
| Stop | `powershell -File deploy\local-tunnel\stop-live.ps1` |
| Public URL | `%USERPROFILE%\.swa\live-url.txt` |
| Admin login | `%USERPROFILE%\.swa\staging-admin.txt` (open `<URL>/admin`) |
| Logs | `%USERPROFILE%\.swa\logs\backend.log`, `tunnel.log` |

Start builds the frontend, then starts the backend (port 3100) and the tunnel in the background. They keep
running after you close the terminal or the agent session.

## Limits (accepted)

- The PC must be on and awake. Sleep or shutdown takes the site offline; run `start-live.ps1` again.
- **The URL changes every time the tunnel restarts.** Always read the current one from `live-url.txt`.
- Quick tunnels have no uptime guarantee. Fine for testing; a stable free host comes later.

## One-time setup

1. `winget install --id Cloudflare.cloudflared`
2. MySQL 8 running locally. Create database `swa_staging` and a MySQL user `swa_staging`@`localhost` with
   privileges on `swa_staging` only, then run `npm run migrate` in `Backend\` with the staging env loaded.
   Never use the dev database `Services_Web_App` or its credentials.
3. Create `%USERPROFILE%\.swa\staging.env` (outside the repo, never commit it):
   ```
   DB_HOST=localhost
   DB_PORT=3306
   DB_USER=swa_staging
   DB_PASSWORD=...
   DB_NAME=swa_staging
   JWT_SECRET=<48+ random characters, not the dev secret>
   NODE_ENV=production
   EMAIL_DEV_MODE=true
   SITE_BANNER=TEST SITE: data may be wiped, use a throwaway password
   ```
   `start-live.ps1` refuses to run unless `DB_NAME` and `DB_USER` are both `swa_staging`.
4. Create the admin with `Backend\scripts\create-admin.js` (A3), with the staging env loaded.
   Never run `npm run seed`: its passwords are in git history. The start script refuses to open the
   tunnel if any seeded account exists.

## Safety

- The backend listens on 127.0.0.1 only, on its own port (3100), never 3000 (the dev backend).
- The tunnel opens only after that backend answers its health check and the seeded-account check passes.

## How it works

Express serves the built frontend and the API from one origin, so the customer site, `/admin` and `/api` share
the tunnel URL. The frontend is built with an empty `REACT_APP_API_BASE_URL` (same origin).
