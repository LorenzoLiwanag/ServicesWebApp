# HOST-1: Free, no-card, always-on host for the test site (design review)

## Brief (from Adrian's message, 2026-12-06)

| Field | Value |
|---|---|
| PLAN phase / item / stream | User directive DEC-012 / subset of C1 / Stream 10 |
| Accountable owner | Arthur (design only, read-only) |
| Branch / worktree | none |

**Hard constraints.** $0. No credit card anywhere. Reachable like a normal website when this PC is off. Data persists, including payment-proof uploads. Stable URL.

**Ruled out.** Oracle or any VPS (card), the PC tunnel, Fly (card), Aiven free MySQL (closed).

**Candidate.** Render free web service + TiDB Cloud Starter + proof files stored in the DB + a free uptime pinger. Needs a push to the user's private GitHub.

**Asked.** (1) Verify TiDB against our migrations and SQL, or name a better no-card MySQL. (2) Is uploads-in-DB acceptable, and the smallest way. (3) Any better no-card option. (4) The minimal list of user sign-ups and actions.

---

## Handoff (written by Arthur)

Labels: **Verified** = I ran it or read it in the code. **Inferred** = follows from docs or code, not run. **Unknown** = could not establish.

### 1. Verdict

**Go with the candidate, as the test-site host only.** It works, but not as-is: 4 migrations and 2 queries fail on TiDB. All the fixes are small and keep MySQL behaviour identical. Nothing in the money path needs a policy change.

This does not decide PLAN §2 question 7 (production host). Render's own docs say free services are not for production. The launch gates (B Verify, C8, C9) are unchanged.

### 2. TiDB check (question 1)

How: I ran our real migrations and code against a throwaway local TiDB (`pingcap/tidb:v8.5.0` in Docker, reports `8.0.11-TiDB-v8.5.0`), in databases named `swa_host1*_test`. Code under test was a scratch copy of branch `s1/A6A4-reset-and-reference` (includes migration 014). No repository file was changed. The container is removed.

**Fails as written (Verified):**

| # | What | Error | Fix |
|---|---|---|---|
| T1 | Migrations 004, 005, 006 | `[1054] Unknown column` | Each adds a column and uses it (`AFTER`, FK) in the same `ALTER`. TiDB checks every change against the table as it was before the statement. One change per `ALTER` fixes it. 011 fails only as a knock-on |
| T2 | Migration 014 (A6A4, not on `main` yet) | `[1072] column does not exist: live_deposit_reference` | Same cause. Split into `ADD COLUMN`, then `ADD UNIQUE INDEX`, **before it merges** |
| T3 | `bookingModel.js:64-69` (`BOOKING_SELECT`) | `ON condition doesn't support subqueries yet` | Every booking read and `POST /api/bookings` returns 500. Move the "latest row" subquery out of the `ON` clause |
| T4 | `messageModel.js:50-55` (`getConversationsForUser`) | same | same |

A grep for other subqueries inside `ON` found none.

**Passes (Verified):**

- With one change per `ALTER`, all 14 migrations apply with 0 failures. That includes 013 (enum changes) and the 014 generated column with its unique index.
- The 014 unique index rejects a second live deposit reference (`ER_DUP_ENTRY`) and allows duplicates on rejected rows.
- Foreign keys are enforced in both directions. `SET time_zone = '+08:00'` works; `NOW()` is 8 hours ahead of UTC. `SELECT ... FOR UPDATE` with joins works. Default transaction mode is pessimistic, as on MySQL.
- CHECK constraints are off by default on TiDB, but no migration uses one.
- Test harness on TiDB: 16 tests, 14 pass, including the A4 live-reference and A6 password-reset concurrency tests. The 2 failures are both T3.
- With T3 patched in the scratch copy, a full lifecycle run passed with the right literal amounts: accept (deposit 1000.00, fee 200.00), early client cancel preview (950.00 / 50.00), hold resolved as complete (payout 800.00), provider late cancel (refund 1000.00, penalty 200.00), payout sent 600.00 with 200.00 deducted, double payout refused, expiry job, 48-hour auto-confirm. Races: two cancels gave one success and one 400; two payouts gave one success and one 404. Final penalty balance 0.00. The only failure left was T4.

**Also change (Inferred from TiDB docs):**

- T5. TiDB auto-increment ids are unique but not guaranteed to increase in commit order across servers. "Latest payment row" must order by `created_at DESC, id DESC`, not `MAX(id)`. This applies to T3 and to `loadBooking` (`bookingModel.js:194-208`). `AUTO_ID_CACHE 1` cannot be set on an existing table (Verified: the `ALTER` is refused).
- T6. TiDB Cloud requires TLS. `Backend/src/config/Database.js` has no `ssl` option. Add one behind an env flag (`DB_SSL=true`), off by default.

**T3 rewrite that I tested.** Deposit columns become select-list subqueries of the form `(SELECT d.status FROM booking_payment d WHERE d.booking_request_id = br.id AND d.kind = 'deposit' ORDER BY d.created_at DESC, d.id DESC LIMIT 1) AS depositStatus`. Payout and refund joined directly on `booking_request_id` and `kind`. That direct join is only right if a booking has at most one payout row and one refund row. Victor must confirm that or use the subquery form for all three.

**No better no-card MySQL found.** alwaysdata (MariaDB) is the only other candidate; see §4.

### 3. Uploads in the DB (question 2)

**Acceptable for the pilot.** Proofs are at most 5 MB each (multer limit) and low in number. 5 GiB holds about 1,000 at the maximum size.

Smallest way:

- One nullable column: `booking_payment.proof_data MEDIUMBLOB` (migration 016, next free in TASKS). A column, not a new table, so PLAN §9 holds.
- Keep `proof_path` as the stored file name; it gives the content type. Replace `fs.writeFile` (`paymentController.js:70`) with the column write and `res.sendFile` (`:93`) with `res.type(ext).send(buffer)`. Remove the disk path, do not keep both.
- Every `booking_payment` query already names its columns (no `bp.*`, Verified), so list queries will not drag blobs along. Keep it that way.
- The QR image is a build asset today. When B1 adds admin upload, store it as a column on `settings`. Nothing to do now.

Verified on local TiDB: the column adds cleanly; 1, 4 and 5 MiB blobs store and read back intact. **Unknown:** the row-size limit on the real Starter cluster. Test one 5 MB proof there before go-live.

Two consequences:

- This changes PLAN §2's settled item "file storage: local disk". It needs user approval (P-008).
- Database dumps now contain payment proofs. Treat every backup as sensitive (CLAUDE.md §5 rule 6).

### 4. Other options (question 3)

| Option | Result |
|---|---|
| alwaysdata free (1 GB disk, MariaDB, one sign-up) | Would avoid both the DB change and the proofs change. But the plan is "for personal needs", and I could not confirm it still runs a long-lived Node process on the free plan (help pages 404). **Unknown; fallback only** |
| Koyeb | No confirmed no-card free instance |
| Vercel Hobby | Rejected: non-commercial terms, 4.5 MB request limit (below our 5 MB proofs), no 5-minute jobs, needs a serverless rewrite |
| Object storage for proofs (R2, S3) | Rejected: card or an extra sign-up and secret, for no gain at pilot size |

Nothing beats the candidate on verified facts.

### 5. Limits the user accepts with this choice

From Render and TiDB docs, fetched 2026-12-06:

- Render free: 0.1 CPU, 512 MB. It may restart at any time. It sleeps after 15 minutes without traffic and takes about a minute to wake; the pinger prevents the sleep. 750 instance-hours a month covers exactly one always-on service. Suspended for the rest of the month if hours or the 5 GB bandwidth run out.
- Render blocks outbound SMTP ports 25, 465 and 587. Email stays `EMAIL_DEV_MODE=true`, which DEC-011 already requires. Real email later needs an HTTP email API.
- TiDB Starter free: 5 GiB and 50 million request units a month. When the quota is used up it refuses new connections until the next month. Our steady load is the 30-second notification poll per open tab; fine at pilot size (Inferred).
- The site runs on a different engine from the MySQL we test on. So the harness must run on both (§7).

**Unknown, find out at sign-up or first deploy:**

- Whether Render asks for a card. Its docs do not say. If it does, stop; there is no verified fallback.
- Whether the CRA build fits in Render's free build memory. Fallback: commit the build output or build in a GitHub Action.
- What backups Starter keeps. DEC-012 needs a daily backup. Fallback: a daily `mysqldump` from this PC when it is on.

### 6. What the user must do (question 4)

Approve (P-008): the push of `main` to the private GitHub repo; splitting the `ALTER` statements in migrations 004, 005 and 006; proofs stored in the DB; the limits in §5.

Sign up, all free, no card. Use "Sign in with GitHub" for each to avoid new passwords:

1. **TiDB Cloud.** Create one Starter cluster, region Singapore. Generate the password. Save host, port, user and password in `%USERPROFILE%\.swa\tidb.env`. Do not paste them into any chat.
2. **Render.** Grant access to the one repository only. New → Blueprint → pick the repo. Choose the service name; it becomes the permanent URL `https://<name>.onrender.com`. Paste the four database values when asked.
3. **UptimeRobot.** One HTTP monitor on `https://<name>.onrender.com/api/health`, every 5 minutes.

That is all. The team prepares everything else, including the blueprint file, so step 2 is a few clicks.

### 7. Team work before go-live

| # | Work | Suggested owner |
|---|---|---|
| 1 | Split 014 into two statements before A6A4 merges | Derek |
| 2 | Split 004, 005, 006 into one change per `ALTER` (after approval). The resulting schema is identical; databases that already ran them are untouched because `migrate.js` tracks by file name | Derek |
| 3 | T3, T4, T5 query rewrites. Engine-neutral; existing tests cover them | Victor |
| 4 | Migration 016 and proofs in the DB (§3) | Victor, Derek reviews |
| 5 | `DB_SSL` option (T6); `HOST` env so the server binds `0.0.0.0` on Render (LIVE1 pinned it to loopback); check `req.ip` is the real client behind Render's proxy (the `trust proxy` hop count); `render.yaml` with region Singapore and a generated `JWT_SECRET` | Miles |
| 6 | One-off copy of `swa_staging` rows and proof files into the new database (DEC-012: data is kept). Never print proof paths | Miles |
| 7 | Harness green on local MySQL **and** on a `_test` database on the real Starter cluster; one 5 MB proof round trip there | Quentin |

Rule for all future migrations: one change per `ALTER` statement, and no subquery inside an `ON` clause. Worth a line in ARCHITECTURE.md.

If item 2 is not approved, the alternative is to load a schema dump of `swa_staging` instead of running 001–013 on TiDB. It avoids editing merged migrations, but I have not tested it, and the harness could then not build a schema on TiDB.

### 8. Housekeeping

I started Docker Desktop on this PC for the check. The test container is removed, but Docker Desktop is still running; quit it from the tray if it is not wanted.

### 9. Sources

- https://docs.pingcap.com/tidb/stable/sql-statement-alter-table/
- https://docs.pingcap.com/tidb/stable/mysql-compatibility/
- https://docs.pingcap.com/tidb/stable/auto-increment/
- https://docs.pingcap.com/tidb/stable/foreign-key/
- https://docs.pingcap.com/tidb/stable/constraints/
- https://docs.pingcap.com/tidbcloud/serverless-limitations/
- https://docs.pingcap.com/tidbcloud/select-cluster-tier
- https://render.com/docs/free
- https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports
- https://www.alwaysdata.com/en/pricing/
- https://www.koyeb.com/pricing
- https://uptimerobot.com/pricing/

---

## QA verdict: not applicable (design review)
