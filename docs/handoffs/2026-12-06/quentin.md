# Handoff 2026-12-06: Quentin (QA & Reliability)

No work in flight. Every assignment I touched today is finished, merged and has its verdict in its assignment file. All my worktrees are clean (checked after the last commits). Nothing is uncommitted, so no `WIP:` commit was needed.

## Done today

All verdicts are in `docs/assignments/<ID>.md` under "QA verdict". All are merged into `main`.

| ID | What | Verdict commit |
|---|---|---|
| A10 | Backend test harness (I built it): `npm test`, `Backend/test/` | merged `4cbf48e` |
| A8, A1A5, LIVE1, A3, A6A4 | QA | PASS (`8feb92f`, `a8f944a`, `88cff45`, `b87e9c7`, `ff70f2c`) |
| HOST4 | Split ALTERs for TiDB: schema identical on MySQL, 13/13 and 14/14 on a local TiDB | PASS `069f514` |
| HOST2 | TiDB-safe booking and conversation queries | PASS `4215b31` |
| HOST3 | Proofs stored in the database (016) | PASS `dee7edd` |
| HOST5 | Render Blueprint, `DB_SSL`, copy script, owner guide | PASS `db02840` |
| HOST6 | **I owned it** (HOST-1 item 7): suite on the real TiDB Cloud cluster | `s4/HOST6-tidb-run`, 37/37 twice; Derek's review and verdict `79c9bc7` |
| HOST7 | Interim build-fix checks (twice), then the full post-deploy QA of the live site | PASS, last commit `2e174c0` |
| UI1 | Frontend quick fixes; I confirmed the "UI only stricter" flag | PASS `7ec9d8d`; merged `e92895c` |

I also edited `QA.md` §5 on `main` (`b72b73d`, `f4f99df`): QA-1 and QA-2 are both Closed.

## Where I left off

Nothing open. The live site is `https://worksforyou.onrender.com`. I did a read-only check of it and made one admin login. I created no data there.

## Blockers and open items

- **Not proven (HOST7):** that `TRUST_PROXY=3` is *not too low*, meaning two visitors do not share one login bucket. It needs a phone on mobile data and a second login. Only the header count (3) supports it.
- **Backend item for Victor (from UI1):** the UI enables "Mark as done" at the booking's start time, the server from the start of the service day. A direct API call can mark done earlier. Needs the user to confirm PLAN Q-E, which is still an approved default.
- **Restricted TiDB test user:** the cluster user in `tidb.env` can drop any database, so only the `_test` name guard protects `swa_live`. I recommended a user limited to `swa\_%\_test` before more cluster runs. Not done.
- **Live site, low observations (HOST7.md):** no HSTS or `nosniff` on pages; a foreign `Origin` gets a 500 rather than a 403; the login limiter is in memory and per instance, so it resets on redeploy.
- **Small items:** UI1 left dead rating code (delete when reviews B4 are designed) and the browser-side "you get" payout maths in `ProviderUpcomingJobsWidget` (should use the API's `payoutDue`). `QA.md` §1 and §4 ("Current verified state", Phase A exit checklist) were **not refreshed** today; the counts there are stale.

## Know before you start

- **Adrian's messages arrive late and repeated.** Several told me to start items I had already finished. Check the assignment file and `git log` first, then answer once.
- **Test harness:** `cd Backend && npm test` recreates `swa_<worktree folder>_test` using the restricted `swa_test` login in `%USERPROFILE%\.swa\test-db.env`. Latest counts: 37 backend tests on the HOST6 branch, 8 frontend tests.
  - **TLS cluster run:** `TEST_DB_NAME=swa_<x>_test npm test -- --login-file=<path>`. The file holds `TEST_DB_*` plus `TEST_DB_SSL=true`; mine is `%USERPROFILE%\.swa\test-db-tidb.env`, built from `tidb.env`. Use the **argument, never an environment variable**: `guard.test.js` starts a nested harness that inherits the environment, and my first attempt ran the whole suite on the cluster a second time.
  - A cluster run takes about 25 s and spends the monthly request-unit quota. I used about four full runs. Never touch `swa_live` there; drop your own `_test` database afterwards.
- **Where the files are** (never print them): `%USERPROFILE%\.swa\` holds `test-db.env`, `tidb.env`, `staging.env`, `staging-admin.txt`, `live-url.txt`. `live-url.txt` is the old local tunnel address, not the Render site.
- **The live site's login limiter is 5 attempts per 15 minutes per address, and this PC is the user's PC too.** Spend it carefully, use `SKIP_PROBE=1` in the smoke script, and read `Retry-After` before retrying. A 429 means wait; do not retry blindly.
- **Environment quirks:**
  - In a worktree session the harness refuses `git` mixed with `cd`, `.` or `source`, and compound commands. Use one plain command at a time, or `:/path` pathspecs (`git add :/docs/...`).
  - `sleep` is blocked in the foreground. Use `run_in_background`.
  - CRA tests find nothing under `.claude\`. Run `CI=true npx react-scripts test --watchAll=false --testMatch "$(pwd -W)/src/**/*.test.{js,jsx}"` from `services-web-app`.
  - `res.sendFile` ignores absolute paths under a dot-folder; use the `root` option (fixed by HOST3).
  - Stop a running site before `npm ci` in its own checkout, or `bcrypt.node` is locked (EPERM).
  - Express/mysql2: use `execute`, not `query`, around proof bytes (values stay out of error text).
- **Scratch tools** live in my session scratchpad (`...\scratchpad\host4qa`, `host5qa`, `host6`, `host7qa`, `ui1qa`, `live1-smoke`) and may be gone: a migration runner for scratch databases (`runmig.mjs`), a Render-schema validator, a cluster housekeeping script that can drop only `swa_host6_test` and `swa_guard_test`, the live read-only check `live.mjs`, and Sofia's journey with my sandbox launcher. Rebuild them if needed; do not trust old copies.
- **TiDB facts proven:** 001–014 and 016 apply (no 015 exists); TLS with host-name verification works; a 5 MB proof fits the row limit; the generated column from 014 is recomputed by the copy script.
- **Merge-check habit that worked:** `git merge-tree --write-tree main <branch>` for a conflict dry-run, and `git merge --no-commit` then `git merge --abort` in the branch's worktree to run the suite on the merged result.
