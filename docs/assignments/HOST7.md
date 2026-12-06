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
- Summary (interim, steps 1 and 2 done; step 4 not started):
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
- Outstanding issues: Steps 3 (`prepare-tidb.mjs`, then `copy-staging-to-tidb.mjs --proofs <main uploads/payment-proofs>`) and 4 (Render smoke test, `TRUST_PROXY`, UptimeRobot) are waiting for Adrian's go and the user's Render deploy. Note for step 3: the copy only fills `proof_data` for proofs found in that folder; proofs 3 and 4 were created by QA on the old disk path and are in the same folder in main.

---

## QA verdict: PENDING
