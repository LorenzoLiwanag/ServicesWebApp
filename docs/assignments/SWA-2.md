# SWA-2: Security fixes (plan and owner click steps)

- Source: ORCA brief `C:\Users\liwan\GRAND-ORCHESTRATOR\briefs\SWA-2-security-fixes-2026-12-09.md`. The user unparked the project on 2026-12-09.
- Objective owner: Adrian. Independent verification: Quentin.
- Rules from the brief:
  - The user does every dashboard click.
  - No secrets in chat, the repo, commits or logs.
  - The user OKs each push or redeploy just before it happens.
  - Nothing is deleted without the user's OK.

## Facts this plan rests on (checked 2026-12-09)

- The site reads its database login from the four `TIDB_*` values in Render. Today these are the cluster's **root** user, the one shown in a screenshot. That user can drop `swa_live`.
- The PC holds the same root login in `%USERPROFILE%\.swa\tidb.env` and the old admin password in `staging-admin.txt`. Both are outside the repo.
- What the app's start command runs:
  - `CREATE DATABASE IF NOT EXISTS` on `swa_live`,
  - the migrations, which use CREATE, ALTER and INDEX and contain no DROP,
  - then the server.

  So the app user needs DML plus CREATE, ALTER, INDEX and REFERENCES on `swa_live.*` only. It needs no DROP, no other databases and no user management.
- Any signed-in user, admins included, can change their own password at `/profile` (`PATCH /api/auth/password`, which asks for the current password). Not yet tried on the live site with the admin account.
- Changing a password does not end existing sessions. Only a new `JWT_SECRET` in Render does that, and it signs everyone out.
- The old Windows task `SWA-Staging-Backup` backs up `swa_staging`, which no longer changes. It runs only while the user is logged in. Its last run, on 2026-12-08, ended abnormally (result `0xC000013A`). The newest staging backup is from 2026-12-06.

## Decision needed from the user before step 2 (`DECISION FOR USER`)

The new database logins have passwords, and the PC needs two of them: one to take daily backups and one to run tests. Where should they live?

- **A (recommended):** a one-off script by Derek, run on this PC with today's root login, creates three restricted logins:
  - `app`: used by the site,
  - `backup`: read-only, for backups,
  - `test`: can touch only `*_test` databases.

  It makes long random passwords and writes each one straight into its own file in `%USERPROFILE%\.swa\` (readable only by your Windows account). This is the same place `tidb.env` lives today. Nothing is shown on screen, in chat or in the repo. You then copy the `app` values from one of those files into Render. Afterwards you reset the root password, and nobody stores the new one.
- **B:** you type every new password yourself, both in TiDB's SQL editor and in Render, and nothing is stored on the PC. Then the PC can't run daily backups or tests against TiDB. You could still type the backup and test passwords into the `.swa` files yourself, but that ends up the same as A with more typing.

The brief says no secrets in files. Option A keeps secrets in files on your PC, outside the repo, as is already done for `tidb.env`. That is why this needs your call.

## Steps

| # | Step | Who | Needs |
|---|---|---|---|
| 1 | Back up `swa_live` to `%USERPROFILE%\.swa\backups\` using today's root login (read only). Restore it into a local `_test` database and compare row counts with live, table by table | Miles (assignment SWA2-BK) | Nothing. **Starts now** |
| 1b | Look at TiDB's own backups (read only) | User: click steps S0 | 2 minutes |
| 2a | Create the `app`, `backup` and `test` logins with least privilege. Check each with `SHOW GRANTS` and one connection | Derek | Decision A or B. Under A it runs before 2d, because only root can create logins |
| 2b | Switch the site to the `app` login and sign out every session | User: S1. **This redeploys the site** | 2a done |
| 2c | Site check on the new login | Quentin | 2b Live |
| 2d | Reset the root password; don't store it | User: S2 | 2c PASS |
| 2e | Change the admin password | User: S3 | 2b Live |
| 3 | Restricted test login: `*_test` databases only | Derek (made in 2a); checked in 6 | 2a |
| 4 | npm audit: list every warning; apply only the non-breaking fixes (`npm audit fix`, never `--force`) on a branch; propose the rest | Miles (SWA2-AUD) | After 1. Pushing the fixes redeploys the site, so it needs the user's OK |
| 5 | Old backup task: recommend keep, repoint or drop | Miles, in SWA2-BK | After 1 |
| 6 | Independent verification: the old root and admin passwords fail; the site works; the `app` login has only the expected grants; the `test` login is limited to `_test`; the backup is restored and its counts match | Quentin | 2–4 |

## Owner click steps (the user)

Before each step, the team says "ready for S<n>". If a screen looks different, send a screenshot with any password covered.

**S0. TiDB: look at the built-in backups (read only)**
1. Sign in at **tidbcloud.com** and open your cluster.
2. In the left menu, click **Backup**, if it's there.
3. Send a screenshot of that page. It shows whether TiDB keeps automatic backups and for how long. Change nothing.

**S1. Render: switch the site to the new database login** (this redeploys the site, about 5 minutes; saving is your OK)
1. On your PC, open `%USERPROFILE%\.swa\tidb-app.env` in **Notepad**: press Win+R, paste `notepad %USERPROFILE%\.swa\tidb-app.env`, press Enter.
2. On **render.com**, open **worksforyou**, then **Environment**.
3. **TIDB_USER**: click **Edit**, replace the value with the `TIDB_USER` value from Notepad (the part after `=`).
4. **TIDB_PASSWORD**: replace it the same way with the `TIDB_PASSWORD` value.
5. **JWT_SECRET**: click **Edit**, then **Generate**, if Render shows that button. If it doesn't, leave it and tell us. This signs everyone out, including you.
6. Leave `TIDB_HOST` and `TIDB_PORT` unchanged. Click **Save, rebuild and deploy** (or **Save changes**).
7. Close Notepad without saving. When the deploy says **Live**, tell us.

**S2. TiDB: retire the exposed root password** (only after the team says the site works on the new login)
1. At **tidbcloud.com**, open your cluster, then click **Connect** (top right).
2. Click **Reset password** (it may say **Generate password**). Confirm.
3. **Don't copy or save the new password anywhere** unless you use a password manager. Nothing needs it now. Close the dialog and tell us.

**S3. Change the admin password on the site**
1. Open **worksforyou.onrender.com/admin** and sign in with the current admin login from `staging-admin.txt`.
2. Go to **worksforyou.onrender.com/profile** and find **Change password**.
3. Enter the current password, then a new one you choose (12 characters or more). Keep it in your head or a password manager. Don't put it in `staging-admin.txt` or in any chat.
4. Sign out, sign back in with the new password, and tell us it worked. If `/profile` sends you to a login page or shows no password section, stop and tell us.

**S4. Cleanup (only after Quentin's PASS; each one needs your OK)**
- `tidb.env` and `staging-admin.txt` then hold dead passwords. With your OK, the team deletes them.
- The old backup task: keep, repoint or drop, per Miles's recommendation.

## Records
- Assignments: `SWA2-BK.md` (Miles, backup and backup task), later `SWA2-DB` (Derek) and `SWA2-AUD` (Miles).
- Evidence and Quentin's verdict go in each assignment file. Adrian reports to ORCA at each milestone.

## Step 2c site check (Quentin, 2026-12-09, after S1)

**PASS.** The live site works on the `swa_app` login with the new `JWT_SECRET`. Read-only: one admin login, no registrations, bookings or other writes. Nothing secret was printed; only statuses, counts and byte lengths appear here.

| Check on https://worksforyou.onrender.com | Result |
|---|---|
| `GET /`, `GET /admin` | 200, the React page (root div present) |
| `GET /api/health` | 200 `API is healthy` |
| `GET /api/services/categories` | 200, 8 rows (live `service_category` = 8) |
| `GET /api/services/browse` | 200, 6 rows (live `provider_service` = 6) |
| `GET /api/admin/pending-users` with no token | 401 |
| `POST /api/auth/login`, admin, **one attempt** | 200, role `admin`, token issued (the login is signed with the new secret) |
| Admin reads with that token: `/api/auth/me`, `pending-users` (2), `pending-services` (0), `categories` (8), `services/uncategorized` (0), `payments/deposits` (3), `payments/payouts` (0), `payments/refunds` (0), `holds` (0), `message-logs` (0), `/api/notifications` (10) | all 200 |
| Old payment proofs, `GET /api/payments/{1..4}/proof` | 200 each, `image/png`, 70 + 40 + 40 + 40 = **190 bytes**, equal to the 190 bytes on 4 rows in the SWA2-BK backup. Ids 5 and 6: 404 (they don't exist) |

What this shows: the start command's `ensure-database` and migrations ran on the app login, the site reads `swa_live` through it, proofs stored in the database come back intact, and the admin login works after the redeploy. The counts agree with the backup counts (categories 8, services 6, 4 proofs).

Not covered here: that the old root and admin passwords fail (step 6, after S2 and S3), and any write path (bookings, registration), which this check avoided on purpose. S2 is clear from QA's side.

## Step 6 verification (Quentin, 2026-12-09, after S2 and S3)

**PASS.** The old root login and the old admin password are both dead, and the site works. Nothing secret was printed; I show only codes, statuses and counts. No writes anywhere. Backup, grants and the test login are covered by the earlier verdicts, not repeated: `SWA2-BK.md` (PASS `6661191`) and `SWA2-DB.md` (PASS `3874307`).

| Check | Result |
|---|---|
| (a) Old root login from `%USERPROFILE%\.swa\tidb.env`, one attempt over verified TLS | **Refused**, `ER_ACCESS_DENIED_ERROR` (1045) |
| (a) `test-db-tidb.env` | It holds the same root login as `tidb.env` (same host, user and password; user is `.root`), so the refusal above covers it. It is dead and belongs in S4 cleanup with the user's OK |
| (b) Old admin password from `staging-admin.txt` (last modified 2026-12-06, so it is the old one), **one attempt** on `/api/auth/login` | **Refused**: HTTP 400 `Invalid email or password`, no token, no `Retry-After` |
| (c) `GET /`, `/admin`, `/api/health` | 200, 200, 200 |
| (c) `GET /api/services/browse`, `/api/services/categories` | 200 with 6 and 8 rows, as in the backup |
| New logins after the root reset (`tidb-app.env`, `tidb-backup.env`, `tidb-test.env`) | Each still connects over verified TLS. `swa_live.users` = 19 on app and backup, `SELECT 1` on test |

**Not tested:**
- **(d)** A JWT issued before S1. I did not keep one, so I cannot show that an old token is rejected. The only evidence is the S1 record: the new `JWT_SECRET` was set and every session was signed out. My step 2c login (after S1) was issued under the new secret.
- The new admin password. The user typed it himself, and I don't have it. This check did not log in as admin.
- The second root reset ran blind (see `SWA2-OPS.md`). The first reset's leaked value was replaced. What I proved is that the root login stored on this PC no longer works. I can't prove the leaked value is dead, only that the stored one is, since I don't hold either.

## Post-deploy check (Quentin, 2026-12-09, after the push of `34c96da..12508b8`)

**PASS.** The new deploy is live and works. Read-only, no login (I don't have the new admin password), no writes.

- **New deploy live:** the home page's bundle changed from `main.400a9ece.js` to **`main.f14f1124.js`** about 63 seconds after I started watching. The new file serves 200 as JavaScript (347,674 bytes). The old name now returns the single-page app's HTML, not the old script. The bundle changed because the frontend lockfile changed, as expected. My clean-copy build in SWA2-AUD had a different hash (`main.f56b9354.js`), which is normal: Render builds with its own environment values.
- **Public checks:**

| Check | Result |
|---|---|
| `GET /`, `GET /admin` | 200, 200 |
| `GET /api/health` | 200 `API is healthy` |
| `GET /api/services/browse` | 200, 6 rows |
| `GET /api/services/categories` | 200, 8 rows |
| `GET /api/admin/pending-users`, `/api/admin/payments/deposits`, `/api/auth/me`, `/api/payments/1/proof`, `/api/bookings/client`, each with no token | 401 each |

The 6 and 8 rows match the backup counts, so the site still reads `swa_live` through the `swa_app` login after the new build with the updated `mysql2`, `multer`, `body-parser` and `path-to-regexp`.

**Not covered:** an admin login and an admin read, a proof opening, and any write path. They need the new admin password or a data change. If Adrian wants one, the user can sign in at `/admin` and open one booking or deposit page; I can then check the same reads with a token he provides, or he can confirm it by eye.
