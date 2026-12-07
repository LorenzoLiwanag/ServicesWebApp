# Sofia handoff, 2026-12-06

No work in flight.

## Done today

- **UI/UX audit** (audit only, no code): report at `docs/audits/UI-AUDIT-2026-12-06.md` (committed by Adrian in d5282a9). The screenshots stay local and untracked in `docs/audits/ui-audit-2026-12-06/`.
- **UI1 quick UI fixes (DEC-014):** Quentin gave a QA PASS (7ec9d8d), and Adrian **merged it into main** (e92895c, then b5d40cc in TASKS).
  - Commits: 1379904 (the fixes) and 46083c5 (the urgent-card CSS fix plus the handoff), on branch `s7/UI1-quick-fixes`.
  - Details, test evidence and the 18-step journey results are in `docs/assignments/UI1.md`.
  - AFTER screenshots plus `journey.mjs` and `journey-result.txt` are local only, in `docs/audits/ui-audit-2026-12-06/after-UI1/`.

## Where I left off

- Nothing in progress. The UI1 worktree `.claude/worktrees/UI1` is clean and fully merged. Adrian can remove it if he wants.
- The sandbox servers on :3210 and :3211 are stopped.

## Blockers and open items

All of these are recorded in UI1.md and TASKS (b5d40cc). None is mine to start without an assignment.

- **A2 (backend):** `findPendingUsers` (`Backend/src/models/userModel.js:94`) doesn't return role or phone, so the admin's pending list can't show them.
- **Q-E server gap:** the UI gates "Mark as done" on the start time, but the server allows it from the start of the service day. Q-E is still an approved default, not a confirmed decision, so the user must confirm it before Victor aligns the server.
- **Existing frontend issues for a later pass:**
  - `ProviderUpcomingJobsWidget` computes the payout as `depositAmount - platformFee` in the browser. It should use the API's `payoutDue`.
  - Unused rating code remains: `avgRating` in `api/services.js`, a sort in `DashboardServiceSection`, the `rating` state in `DashboardSearch`, and `data/mockServices.js`.
  - Lint warning at `ProviderServicesWidget.jsx:187`, so a `CI=true` build fails on main too.
  - The privacy policy still says "Subic Bay Home Services", and the footer hardcodes "Works For You" until B9.
- The rest of the audit list (design phase) has not been started.

## Know before you start

- **Jest in a worktree:** CRA finds no tests under `.claude\` (the backslash escapes the dot). Run this from `services-web-app`: `CI=true npx react-scripts test --watchAll=false --testMatch "$(pwd -W)/src/**/*.test.{js,jsx}"`.
- **Sandbox for screenshots and journeys:** the scripts are in `docs/audits/ui-audit-2026-12-06/after-UI1/journey.mjs`. `setup.mjs` was in my session scratchpad, which may be gone.
  - The pattern: drop and recreate a `_test` database using the credentials from `Backend/test/lib/testEnv.js` (`readCredentials`, `assertTestDbName`).
  - Run `Database/migrate.js` and `Database/seed.js`, then start `server.js` with NODE_ENV=test on 127.0.0.1:3210. NODE_ENV=test switches off the login rate limit.
  - Set every env key explicitly. Use a dummy GCash display ("TEST SITE - DO NOT PAY").
  - Start the CRA dev server on :3211 with `REACT_APP_API_BASE_URL=http://127.0.0.1:3210`.
  - Drive it with playwright-core, installed only in a scratch folder (not a repo dependency), and the local Chromium at `%LOCALAPPDATA%/ms-playwright/chromium-1243`.
  - Seed logins are in `Backend/Database/seed.js`, and the dev users use example.com addresses.
- **Journey gotchas:**
  - GCash references must be unique per deposit, so reusing one gives a 400.
  - Text selectors such as "Verify" also match the stat card text, so use `exact: true`.
  - Providers land on `/client-dashboard` after login (by design, `getDashboardPath`).
- **CSS gotcha:** `adminPanel.css` defines modifier classes above the base `.ap-stat-card`, so a modifier needs higher specificity to win.
- **Worktree isolation guard:** it refuses complex Bash heredocs or `cd` to the main checkout followed by git. Use the Edit tool and plain commands.
