# Render + TiDB: notes for engineers

The owner's guide is `README.md`. This file is for whoever deploys and checks it.

## Files

| File | Purpose |
|---|---|
| `render.yaml` (repo root) | The Blueprint: one free web service, Singapore. Build installs both packages and builds the frontend; start maps `TIDB_*` to `DB_*`, creates the database, runs migrations, then the server. |
| `ensure-database.mjs` | Run by the start command: `CREATE DATABASE IF NOT EXISTS` for `DB_NAME` (`swa_live`). |
| `copy-staging-to-tidb.mjs` | One-off copy of `swa_staging` (and the proof files) into TiDB. |
| `Backend/src/config/Database.js` | `DB_SSL=true` turns on TLS with certificate verification. Off by default. |
| `Backend/app.js` | `TRUST_PROXY` (hops, default 1) replaces the fixed `trust proxy` value. |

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
- **Not verified:** how many proxies Render puts in front of the app. Render's web-services page says only that
  its load balancer terminates TLS. I could not find a Render document that states the header layout (a
  community thread on the topic did not load), so **the default of 1 is a safe starting value, not a
  confirmed one.** Render sits behind Cloudflare, so the real client may be one entry further left, in which
  case 1 yields the Cloudflare edge address and users who share an edge share a rate-limit bucket.
- **Check after the first deploy (two devices):** from the PC, send 6 wrong logins to
  `https://<site>/api/auth/login` (the limit is 5 per 15 minutes per client) until it returns 429. Then try one wrong login from a phone on mobile data.
  - Phone is **also** limited (429): buckets are shared, so the hop count is too low. Set the env var
    `TRUST_PROXY=2` in Render and redeploy.
  - Phone answers normally (401): buckets are per client. Keep the value.
  - After any change, repeat once with a forged header (`X-Forwarded-For: 9.9.9.9`, different value each
    request). If the PC is **no longer** limited, the value is too high: lower it.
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
2. Adrian pushes to GitHub. The owner follows `README.md`.
3. Watch the first deploy log. Migrations run at start; if one fails on TiDB the service does not come up.
4. Run the data copy once the service is Live:
   `node deploy/render/copy-staging-to-tidb.mjs --proofs <folder with the proof files>`.
   It refuses to run against this PC or the dev database, needs the tables to exist (the deploy creates them),
   skips rows already there, and prints counts only. Take a backup of `swa_staging` first
   (`deploy/local-tunnel/backup-staging.ps1`).
5. Smoke test the Render URL the same way as the tunnel site.

## Known limits

- Free web services sleep after idle time; UptimeRobot pings `/api/health` every 5 minutes to prevent it.
- The free instance has little memory. If the frontend build runs out of memory, build with
  `GENERATE_SOURCEMAP=false` (already set) and, if still needed, add `NODE_OPTIONS=--max-old-space-size=400`
  to the build command.
- Database name is `swa_live` (`DB_NAME` in `render.yaml`, `TARGET_DB` in the copy script). Render holds the
  four `TIDB_*` values; the start command exports them as the app's `DB_*` names. Change the name in both places together.
- `EMAIL_DEV_MODE=true`: Render blocks SMTP, and password-reset links are only printed in the service log.
- Check TiDB Cloud's and Render's current free-tier limits before relying on them; they change.
