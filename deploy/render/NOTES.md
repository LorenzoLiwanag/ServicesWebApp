# Render + TiDB: notes for engineers

The owner's guide is `README.md`. This file is for whoever deploys and checks it.

## Files

| File | Purpose |
|---|---|
| `render.yaml` (repo root) | The Blueprint: one free web service, Singapore. Build installs both packages and builds the frontend; start maps `TIDB_*` to `DB_*`, creates the database, runs migrations, then the server. |
| `ensure-database.mjs` | `CREATE DATABASE IF NOT EXISTS` for `DB_NAME` (`swa_live`). Run by Render's start command, and by `prepare-tidb.mjs`. This is what creates `swa_live`; the copy script also creates it if missing. |
| `prepare-tidb.mjs` | One-off from this PC, before the Render service exists: creates `swa_live` and runs every migration over verified TLS. Prints migration names only. |
| `copy-staging-to-tidb.mjs` | One-off copy of `swa_staging` (and the proof files) into TiDB. Skips generated columns, refuses a target that has users not in the source, stops on any warning other than a duplicate key. |
| `Backend/src/config/Database.js` | `DB_SSL=true` turns on TLS with the certificate chain and host name verified (`verifyIdentity`). Off by default. |
| `Backend/app.js` | `TRUST_PROXY` (hops, default 1) replaces the fixed `trust proxy` value; `LOG_XFF_COUNT=true` logs the `X-Forwarded-For` address count (first deploy only). |

## Validating `render.yaml`

Render publishes a JSON Schema for Blueprints. Check the file against it:

```
curl -sL -o render.yaml.schema.json https://render.com/schema/render.yaml.json
# Ajv 2020 (npm i ajv@8 js-yaml@4): validate yaml.load(render.yaml) against the schema
```

Result on this branch: valid. A deliberately broken copy (bad region) is rejected, so the check can fail.
This is a schema check, not a deploy: only the first real deploy proves the build and start commands.

## Client IP behind Render (`TRUST_PROXY`): what is verified and what is not

- **Verified (test `host5-config.test.js`):** with `trust proxy` set to N, Express takes the Nth address from
  the right of `X-Forwarded-For`, so entries a client forges at the left are ignored. `true` is never used (it
  trusts the leftmost, forgeable entry, and express-rate-limit logs a validation error for it).
- **Measured on the first deploy (2026-12-06): `TRUST_PROXY=3`.** The log showed 3 addresses in
  `X-Forwarded-For` on a real visitor `GET /` (and 0 on Render's own internal `HEAD /` health probe, which carries
  no header, so it says nothing about visitors). The rule above gives `TRUST_PROXY` = 3: the client, then two
  proxies. The response headers (`Server: cloudflare`, `x-render-origin-server: Render`) agree: Cloudflare in
  front, then Render's own proxy. `render.yaml` now has `"3"` and no `LOG_XFF_COUNT`. Everything below is how that
  was worked out.
- **Was not verified before the first deploy:** how many proxies Render puts in front of the app. Render's web-services page says only that
  its load balancer terminates TLS. I could not find a Render document that states the header layout (a
  community thread on the topic did not load), so **the default of 1 is a safe starting value, not a
  confirmed one.** Render sits behind Cloudflare, so the real client may be one entry further left, in which
  case 1 yields the Cloudflare edge address and users who share an edge share a rate-limit bucket.
- **Sure method on the first deploy: count the addresses (set `LOG_XFF_COUNT=true`; it was in `render.yaml` for the first deploy and is now removed).**
  For a normal request the right `TRUST_PROXY` equals the number of addresses in `X-Forwarded-For`, by the rule
  the test above proves. The app logs, once per distinct count, a line like
  `X-Forwarded-For has 2 address(es) on GET /` (counts only, never addresses; at most 5 lines). Open the site in a
  browser, read the line for a request that came from a visitor (`GET /`), not the one from Render's own health
  check (`GET /api/health`), which may take a shorter path and show a smaller number. Set `TRUST_PROXY` to that
  count in Render, redeploy, then **delete `LOG_XFF_COUNT`** from `render.yaml`/the dashboard. I expect 2 or more
  (Render appends to the header and sits behind Cloudflare), but that is an inference.
- **Why it matters until it is set:** with too low a value, everyone behind the same proxy address shares one
  login limit bucket, so five wrong logins by anyone lock all of them out for 15 minutes (`authRoutes.js`).
- **Optional cross-check with two devices** (weaker: with a too-low value a PC and a phone can land on different
  Cloudflare addresses and look like separate clients, so a pass proves little): 6 wrong logins from the PC until
  429, then one from a phone on mobile data. Phone also 429: value too low. A forged `X-Forwarded-For: 9.9.9.9`
  header must not let the PC escape the limit; if it does, the value is too high.
- No code change is needed to adjust it: it is an environment variable.

## Will TiDB accept Render's outbound addresses?

**Short answer: yes, as long as TiDB's default rule is still in place.** What I could and could not confirm:

- **TiDB side (from TiDB's documentation, "Configure Firewall Rules for Public Endpoints"):** a new Starter
  cluster's public endpoint starts with the rule `Allow_all_public_connections`, which allows
  `0.0.0.0` to `255.255.255.255`. The console text "your current IP is allowed" is therefore just that
  rule at work; it does not mean only this PC is allowed. Connections still need the user, password and TLS.
  I cannot see the cluster's console, so I cannot confirm nobody has deleted that rule.
- **Render side (from Render's documentation, "Outbound IP addresses"):** outbound traffic leaves through ranges
  that depend on the region and are shared by all services in that region, and a service "might use any IP
  address within its associated ranges". The page does **not** list the Singapore ranges (they are shown in the
  dashboard, see below) and does not say whether free services use them, so do not rely on a single address.
- **If the rule has been narrowed** (or you want to narrow it): in TiDB Cloud open the cluster, then
  **Settings → Networking → Authorized Networks**. Rules are a **Start IP Address / End IP Address** pair (up to
  200 rules). Once the Render service exists, open it in Render, **Connect → Outbound**, and add every range
  shown there as a start/end pair. Keep `Allow_all_public_connections` if in doubt: for this test site the
  password plus verified TLS is the protection, and an IP list that misses an address would take the site down.
- **How to tell it is the IP list if the first deploy cannot reach the database:** the Render log shows
  `ensure-database: could not reach or prepare the database (...)` with an error code. A refused or timed-out
  connection points at the IP list; an access-denied code points at the `TIDB_*` values.

## First deploy checklist

1. HOST2, HOST3 and HOST4 on `main` first (query and migration fixes for TiDB, proofs stored in the database).
   Render's disk is wiped on every deploy and sleep, so proofs must not live on disk.
2. Adrian pushes to GitHub.
3. The owner does README Part 1 (TiDB sign-up, fill `tidb.env`) and says "Database ready".
4. **Before the Render service exists**, from this PC (backup `swa_staging` first with
   `deploy/local-tunnel/backup-staging.ps1`):
   1. `node deploy/render/prepare-tidb.mjs`: creates `swa_live`, runs the migrations on the real cluster over
      verified TLS. This also proves the credentials, the TLS host-name match and the migrations before the owner
      touches Render.
   2. `node deploy/render/copy-staging-to-tidb.mjs --proofs <folder with the proof files>`: counts only. It
      refuses this PC as a target, refuses a target with strangers in `users`, skips rows already there, and
      stops on unexpected warnings. Safe to run twice.
   3. Register one throwaway user later and confirm it gets a fresh id (TiDB continues after the copied ids).
   Why before: if the site went live first, whoever registered first would take user id 1 and the copy would
   silently skip the staging user with that id.
5. The owner does README Part 2. Render's start command then finds the database and every migration already in
   place; a failing migration would stop the server from starting, so a bad deploy fails closed.
6. Read the `X-Forwarded-For` count line in the Render log, set `TRUST_PROXY`, remove `LOG_XFF_COUNT`.
7. Smoke test the Render URL the same way as the tunnel site. The URL is whatever Render shows on the service
   page: Render adds random characters to a subdomain that is already taken, so it may not be
   `worksforyou.onrender.com`.

## Backups of swa_live

- `deploy/render/backup-live.ps1` dumps `swa_live` (the name is fixed in the script) to `%USERPROFILE%\.swa\backups\swa_live-<stamp>.sql`, plus a `.counts.txt` with row counts per table, and keeps the newest 14. Login file: `-EnvFile` (default `tidb.env`, in `%USERPROFILE%\.swa\`).
- TLS is verified (`ssl-mode=VERIFY_IDENTITY`, CA bundle from Node's public roots), like `DB_SSL=true` in the app. The password goes in a private temp option file, deleted right after.
- No `--single-transaction`: it issues `SAVEPOINT`, which TiDB rejects (error 1305). Tables are read one after another; the counts taken before and after the dump say whether rows moved (`counts stable during dump`).
- Restore check, local MySQL only, target name must end in `_test`: `backup-live.ps1 -RestoreFile <dump> -RestoreTo swa_<ID>_test` (login from `test-db.env`), then it prints the restored row counts. Drop the database afterwards.
- The dump contains password hashes and payment proofs. Keep it under `.swa\backups\`, never in the repo.
- Daily task (SWA2-BT): `backup-live.ps1 -Register -EnvFile tidb-backup.env` registers `SWA-Live-Backup` (read-only `backup` login). Triggers: daily 03:00 and at logon, with `StartWhenAvailable`. It runs as the user, interactive only, **so it needs the user to be logged in** (no stored Windows password); a day with the PC off or nobody logged in has no dump. `-IfOlderThanHours 20` in the task makes a logon run skip when a dump from the last 20 h exists, so logons don't push older dumps out of the newest-14 window. `-Keep` below 1 is refused. The task runs the script from the path it was registered from: re-run `-Register` from the main checkout so it doesn't point into a worktree.

## Logins (SWA2-DB)

`create-tidb-logins.mjs` made three least-privilege logins on 2026-12-09 with the old root login. Root is not needed after that. Each login is `'<prefix>.<name>'@'%' REQUIRE SSL`, and its password (43 random base64url characters) lives only in its own file in `%USERPROFILE%\.swa\`. Each file is locked to the Windows user alone, with no inheritance.

| Login | File | Grants | Used by |
|---|---|---|---|
| `swa_app` | `tidb-app.env` (`TIDB_*`) | SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES on `swa_live`.* | Render: the start command and the site |
| `swa_backup` | `tidb-backup.env` (`TIDB_*`) | SELECT on `swa_live`.* | `backup-live.ps1 -EnvFile tidb-backup.env` |
| `swa_test` | `tidb-test.env` (`TEST_DB_*`, `TEST_DB_SSL=true`) | ALL on `` `swa\_%\_test`.* `` (`\_` is a literal underscore) | `npm test -- --login-file=%USERPROFILE%\.swa\tidb-test.env` |

- `node deploy/render/create-tidb-logins.mjs --check` re-proves all three from their files. It prints the grants with the prefix masked, runs the start-command steps as `swa_app`, and probes each refusal with statements that are harmless even if allowed. It creates and drops `swa_swa2_db_test`.
- The script refuses to run again if any of the files or logins exists, so it never rotates a password. To rotate one, drop that login and delete its file, both with the owner's OK, then rerun.
- No DROP for the app: no migration uses it, and `TRUNCATE` needs it too. A future migration that drops something must run on a login that has DROP. Root's password is not stored after SWA-2 S2, so the owner resets it in the TiDB console for that run.
- mysqldump with `backup-live.ps1`'s flags (`--skip-lock-tables --no-tablespaces`) needs only SELECT. If a view or trigger is ever added, `swa_backup` also needs SHOW VIEW or TRIGGER on `swa_live`.*.
- TiDB checks whether a table exists before it checks DML privileges, so "is INSERT refused?" has to be probed on a real table with a statement that touches zero rows, inside a transaction that is rolled back. A refused UPDATE comes back as TiDB error 8121, not 1142.

## Known limits

- Free web services sleep after idle time; UptimeRobot pings `/api/health` every 5 minutes to prevent it.
- The free instance has little memory. If the frontend build runs out of memory, build with
  `GENERATE_SOURCEMAP=false` (already set) and, if still needed, add `NODE_OPTIONS=--max-old-space-size=400`
  to the build command.
- Database name is `swa_live` (`DB_NAME` in `render.yaml`, `TARGET_DB` in the copy script). Render holds the
  four `TIDB_*` values; the start command exports them as the app's `DB_*` names. Change the name in both places together.
- `EMAIL_DEV_MODE=true`: Render blocks SMTP, and password-reset links are only printed in the service log.
- Check TiDB Cloud's and Render's current free-tier limits before relying on them; they change.
