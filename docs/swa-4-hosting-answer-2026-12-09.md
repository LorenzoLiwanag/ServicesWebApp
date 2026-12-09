# SWA-4: Is the live site saving data, and how far does the free setup go? (2026-12-09)

Question only. Nothing was changed and nothing was written to live.

## 1. Yes, the site saves to the live database

- **Where data goes:** the live site uses the cloud database `swa_live` on TiDB (`render.yaml`: `DB_NAME=swa_live`, and the `TIDB_*` login is mapped to the app's database settings at start).
- **What is stored there:** accounts, services, bookings and their statuses, deposits and payouts, notifications and messages, all as database rows. Payment proof images are stored in the database too (HOST3, migration 016; uploads are held in memory, never on Render's disk). All of it survives redeploys, restarts and sleep, and it is the same from any device.
- **Evidence (read-only):**
  - At go-live on 2026-12-06, Quentin found live identical to the old local copy, with 47 notifications.
  - Today's backup (SWA2-BK) has 51. So the live site has written new rows since go-live.
  - The backup also holds all 4 payment proofs (19 users, 5 bookings).
- **What does not persist, or works differently:**
  - **Being signed in** is stored per browser and lasts 24 hours. Your account works on any device, but you sign in on each one. Today's security step (a new `JWT_SECRET`) signs everyone out once.
  - **The "too many wrong logins" counter** is kept in memory and resets on each redeploy or restart. A minor weakness.
  - **Emails are not sent.** Render's free plan blocks email, so password-reset links appear only in the Render log.
  - **Render's disk** is wiped on every deploy and sleep. Nothing important is kept there now.
  - **Backups:** TiDB keeps its own daily backup for only about 24 hours. Our longer-lived copies are on the user's PC (SWA2-BK); a daily one is being set up.

## 2. Free-tier limits and how far they go

| Piece | Free limit | What it means here |
|---|---|---|
| Render web service | Sleeps after 15 minutes without traffic, then takes about a minute to wake. 750 free instance hours per month per workspace; when they run out, free services are suspended until next month. A small shared machine (512 MB of memory per Render's plan pages; not rechecked today). Render can restart free services at any time. | UptimeRobot keeps the site awake. One service running all month uses about 744 hours, just under 750, so **a second free service in the same Render account would run out the hours.** |
| TiDB Cloud Starter | Per database, free: 5 GiB of storage and 50 million "request units" a month. Over the limit, reads and writes are throttled until next month unless a spending limit is set. | Today's data is 39 KB. |
| Email | None: Render free blocks outgoing email | No password-reset or booking emails until there is a paid host or an email service. |
| UptimeRobot | Free plan, checks every 5 minutes | Enough for now. |

**Rough capacity** (an estimate, not measured):
- **Storage:** real payment screenshots are about 0.2–1 MB each (the cap is 5 MB), and they will fill the database first. 5 GiB holds roughly **5,000–20,000 bookings with proofs**. Everything else is tiny.
- **Request units:** 50 million a month comfortably covers **hundreds to a few thousand active users a month**, if a typical page costs a few to a few dozen units.
- **The real ceiling is Render's free machine.** It is small and shared, and it is slow on logins, because password checking is deliberately heavy. Expect it to feel sluggish with **a few dozen people using it at the same moment**. It also has no email and no uptime promise.

**Which limit hits first:** the Render free machine. It's not about user count: it's the lack of email, the restarts and the slowness under load. The database limits are far away.

**Warning signs:**
- the site feels slow or times out at busy moments;
- Render shows restarts or memory errors;
- TiDB's usage page passes about 70% of its request units or storage;
- testers can't get password-reset emails.

**Cost to move up** (from the providers' pages; check before buying):
- **Render:** the always-on paid instance starts at **US$7 a month**. A real launch also needs an email service; several are free at low volume.
- **TiDB:** set a monthly spending limit to keep going past the free quota, paying only for use above it. At pilot size that is likely about $0 to a few dollars.
- **PLAN** expects production hosting before launch (Phase C, PLAN §2 question 7). The free setup is fine for the test site and early pilot testing.

**Sources:**
- [Render: free tier blog](https://render.com/blog/free-tier)
- [Render FAQ](https://render.com/docs/faq)
- [Render Node.js hosting, from $7/mo](https://render.com/hosting/nodejs)
- [TiDB Cloud Starter limits and quotas](https://docs.pingcap.com/tidbcloud/serverless-limitations/)
- [TiDB Cloud Starter pricing details](https://www.pingcap.com/tidb-cloud-starter-pricing-details/)
- [TiDB spending limit](https://docs.pingcap.com/tidbcloud/manage-serverless-spend-limit/)
- Repo: `render.yaml`, `deploy/render/NOTES.md`, `docs/assignments/SWA2-BK.md`, `docs/assignments/HOST7.md`, `Backend/src/controllers/paymentController.js:37-38`
