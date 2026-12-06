# HOST7: Go live on Render (data move, push support, first-deploy checks)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-011/012/013 / HOST-1 §6 and §7 / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Quentin checks the deployed site. Adrian pushes to GitHub and guides the user |
| Effort | high |
| Branch / worktree | `s10/HOST7-go-live` / `.claude/worktrees/HOST7` (for the guide fix only). The data steps run from the main checkout |
| Test database | none. **This touches `swa_staging` (source) and `swa_live` on TiDB (target)** |
| Migration numbers reserved | none |
| Depends on (must be merged first) | HOST5 (merged). HOST6 (the TiDB suite run) must pass before step 3 |

**Objective.** The site runs on Render at a permanent URL with all current test data, and the local tunnel site keeps working until then.

**Steps.**
1. **Guide fix (Quentin's note).** `deploy/render/README.md` Part 1 says `tidb.env` is created with blank lines, but the file already exists and holds working credentials (verified). Reword steps 4–7 to "already done; skip". Commit on your branch. I'll merge it.
2. **Local site on current main.** Back up `swa_staging` with your backup script. Run Derek's duplicate check (in A6A4.md, with `IS NOT NULL`). Migrate `swa_staging` to 014 and 016 as the `swa_staging` user. Then restart the local tunnel site from the main checkout and reply with the new URL. Proof uploads now go into the database; old proofs still open through the disk fallback.
3. **After my go (HOST6 pass):** run `prepare-tidb.mjs`, then `copy-staging-to-tidb.mjs --proofs <main checkout uploads/payment-proofs>`. Report counts only: rows per table, and proofs copied.
4. **After the user's Render deploy:**
   - Smoke test through the `onrender.com` URL: home, `/admin`, `/api/health`, the admin login, and an old proof opening.
   - Read the `LOG_XFF_COUNT` log and set `TRUST_PROXY`.
   - Tell me what to put in UptimeRobot.
- Out (do not touch): any real sign-up (the user does them), pushing (Adrian does it), and printing any secret, email or proof path.

**Acceptance criteria.**
1. The Render URL serves the site with the same users, services and bookings as `swa_staging`.
2. The admin login from `staging-admin.txt` works there.
3. An old proof opens.
4. `TRUST_PROXY` is set from evidence.

---

## Handoff (written by the owner)

- **Step 3 done (data moved to TiDB, counts only):**
  - `prepare-tidb.mjs`: `swa_live` created, migrations 001–014 and 016 applied (no 015 exists).
  - `copy-staging-to-tidb.mjs --proofs <main uploads/payment-proofs>`: all rows added, none skipped, none failed. Rows now in TiDB (source = target): users 19, service_category 8, provider_profile 6, provider_service 6, booking_request 5, booking_payment 4, notification 47; contact_inquiry, conversation, message, password_reset_tokens 0.
  - Proofs: 4 copied into `proof_data`, 0 already there, 0 not found.
  - No secret, email or proof path printed. `swa_staging` was only read.
- **Step 4 (live site `https://worksforyou.onrender.com`, deploy d85cab6), read-only, nothing created:**
  - Pages: `/` 200 (447 ms), `/admin` 200 (SPA fallback), `/api/health` 200, unknown `/api/*` path 404.
  - Admin login with the `staging-admin.txt` account: 200, role admin.
  - Same data as `swa_staging` (counts only): 8 categories, 6 services in browse, 4 deposits in the admin list, matching staging (8, 6, 4). Users (19), bookings (5) and notifications (47) were checked at the copy step; there is no admin endpoint that lists them, so I did not re-count them through the site.
  - Old proofs: payments 1 to 4 all open for admin (HTTP 200, `image/png`), now served from the database.
  - Did NOT register accounts or book on the live site: it holds the user's real test data, and sign-ups are the user's.
  - **`TRUST_PROXY` = 3**, from evidence: the log showed 0 addresses on Render's internal `HEAD /` (no header, so not a visitor) and 3 on a real `GET /`. The right value equals the number of `X-Forwarded-For` addresses on a visitor request (client, Cloudflare, Render's proxy; headers agree: `Server: cloudflare`, `x-render-origin-server: Render`). Set in `render.yaml` and `NOTES.md`; `LOG_XFF_COUNT` removed from `render.yaml`. The user must set the same two things in the dashboard (the Blueprint may not overwrite existing values): `TRUST_PROXY=3`, delete `LOG_XFF_COUNT`.
  - **Lockout check after the user set `TRUST_PROXY=3` (redeploy succeeded 23:55 UTC), made-up email only, status codes only:** 6 wrong logins from this PC gave `400 400 400 400 400 429` (the app answers a wrong login with 400, not 401, so my script's first expectation was wrong; the limit is 5 per 15 min, so the 6th is blocked, as designed). Three more attempts, each with a different forged `X-Forwarded-For` (9.9.9.9, 1.2.3.4, 8.8.4.4): `429 429 429`. So forged leading entries do not escape the limit and the value is not too high. **Not proven:** that the value is not too low, which needs a second device on another network (a phone on mobile data should still log in). The count (3) is the evidence for that. Side effect: this PC's address is blocked from login on the live site for up to 15 minutes from the check (the memory store also resets on every redeploy); the real admin login was not used.
  - UptimeRobot: set up by the user on `/api/health`, 5 min (reported by Adrian; I did not see the dashboard).
- Summary (earlier, steps 1 and 2):
  - **Step 1, guide:** `deploy/render/README.md` Part 1 now says the TiDB database and `tidb.env` are already done and to skip it (never regenerate the TiDB password; keep `tidb.env`); the intro now says two sign-ups. Commit `d7a1019` on `s10/HOST7-go-live`. No control characters in `deploy/`, `render.yaml` or `docs/assignments/`.
  - **Step 2, local site on current main:**
    - Backup of `swa_staging` first (`backup-staging.ps1`, 37 KB, last of the 14 kept).
    - Derek's duplicate check (with `IS NOT NULL`), read-only as the `swa_staging` user: **0 duplicate live references** among 4 payments; last applied migration was 013.
    - `node Database/migrate.js` as the `swa_staging` user from the main checkout: **014 and 016 applied** (no 015 exists on main), everything else skipped.
    - Restarted the local tunnel site from the main checkout. New URL: `https://economies-various-jail-revised.trycloudflare.com` (admin at `/admin`; the current URL is always in `%USERPROFILE%\.swa\live-url.txt`).
    - Checked through the public URL: `/`, `/admin`, `/api/health` all 200; admin login 200; admin opens all 4 existing proofs (HTTP 200, `image/png`) through the disk fallback. `swa_staging` now holds 19 users (QA's test accounts included; nothing was removed).
    - Did not run the new-proof-upload path (proofs into the database) myself: the smoke script reuses a fixed GCash reference that is now a duplicate. Quentin's checks cover it.
  - One thing that went wrong and why: my first `npm ci` in the main `Backend` failed with EPERM because the running site had `bcrypt.node` locked, and it left `node_modules` incomplete until I stopped the site and ran it again. Rule for next time: stop the site before `npm ci` in the checkout it runs from. No data was affected.
- Tests performed: see Summary.
- Outstanding issues: the user sets `TRUST_PROXY=3` and removes `LOG_XFF_COUNT` in Render, then adds the UptimeRobot monitor; after that I run the behaviour check above. Local tunnel site still running; stop it only when Adrian says.

---

## QA verdict: PASS (interim: build fix; full HOST7 verdict after deploy)

- **Reviewer / date:** Quentin, 2026-12-06. Fast check, as Adrian asked: no probes, no deploy.
- **Branch @ commit:** `s10/HOST7-go-live` @ `c43c775`, compared with `main` (merge base `4433e33`).

| Check | Result |
|---|---|
| Nothing else changed | `git diff main...s10/HOST7-go-live --name-only`: exactly `render.yaml`, `deploy/render/README.md` and `docs/assignments/HOST7.md`. No code, no migrations, no tests. The README change is wording only: Part 1 (TiDB) is replaced by "already done, skip", and the intro says two sign-ups, about 20 minutes. |
| `buildCommand` is a single line | Parsed the YAML (js-yaml): the folded `>-` scalar gives **0 newline characters**, 282 characters, six parts joined by ` && `: `cd Backend && npm ci --omit=dev && cd ../services-web-app && npm ci --include=dev && printf '…' > .env.production.local && CI=false npm run build`. The `\n` inside the `printf` string stay literal, as intended. Dropping `set -e` is safe, because `&&` stops at the first failure. |
| Valid against Render's schema | Render's own JSON Schema (2020-12), Ajv 8: **valid**. Control with `region: mars`: rejected, so the check can fail. |
| Runs on a clean `git archive` | `git archive s10/HOST7-go-live` extracted to an empty folder, then the parsed command run in `bash` from its root: **exit 0** in 34 s. Backend `npm ci --omit=dev` added 106 packages, frontend `npm ci --include=dev` added 1,321, and the build says "Compiled with warnings. The build folder is ready to be deployed." `build/index.html` exists, 0 source maps, the bundle contains `TEST SITE - DO NOT PAY`, and `.env.production.local` has the four expected lines. |

**Defects:** none.

**Not covered (that is the full verdict after the deploy):** Render's own build and start commands and its Node version; the start command, `TRUST_PROXY`, the Render URL smoke test and UptimeRobot (HOST7 steps 3 and 4); the data copy to TiDB. My local run used Node 24, and the Blueprint pinned `NODE_VERSION=22` (Arthur: either is fine). **That mismatch was the real build failure**: see the second interim check below.

### Interim check 2: `NODE_VERSION` 22 to 24 (`4e479ba`)

**Verdict: PASS (interim).** Reviewer: Quentin, 2026-12-06.

| Check | Result |
|---|---|
| 1. The diff is only that line | `git show --stat 4e479ba`: `render.yaml | 2 +-`, nothing else. The line is `value: "24"` plus a comment saying why. |
| 2. The YAML is still valid | Parsed: `NODE_VERSION = "24"` (a string, as Render expects), `buildCommand` still 0 newlines and six `&&` parts. Valid against Render's schema (the bad-region control is still rejected). |
| 3. A fresh clone builds on Node 24 / npm 11 | `git clone` of the branch into an empty folder (HEAD `4e479ba`), `node v24.11.0`, `npm 11.6.4`, then the parsed `buildCommand` run in `bash`: **exit 0** in 49 s, no `npm error` and no `Missing: yaml` message. Backend `npm ci --omit=dev` added 106 packages, frontend `npm ci --include=dev` added 1,321, and the build ended "Compiled with warnings. The build folder is ready to be deployed." |

**Defects:** none.

**Not covered:** I did not run the failing case. I have no Node 22 here, so I did not reproduce Adrian's `Missing: yaml@2.9.1` error from npm 10. The fix rests on his diagnosis, and on my clean run under npm 11. Also not checked: that Render's `NODE_VERSION` accepts `"24"` (it should resolve to the newest 24.x, and the first deploy shows it), Render's own start command, `TRUST_PROXY`, the live smoke test and the data copy. Those stay in the full HOST7 verdict after deploy.
