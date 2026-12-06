# PLAN.md — Works For You pilot, then multi-tenant platform

Status: v2, adopted 2026-12-06.
Supersedes draft v1 (2026-12-02, the tenancy-first rewrite plan) and the May 2026 feature plan that was previously in this file (see git history).

Estimates in this document are judgment calls for one developer working with coding agents. They are not measurements.

## 0. Strategy

1. Finish Works For You as a production-ready pilot on the existing codebase.
2. Add three cheap seams before launch so the later tenancy retrofit is mechanical.
3. Run the pilot and record every real request for variation.
4. Retrofit tenancy when a second tenant is real, with Works For You as tenant 1.
5. Build platform extras (console, custom domains, ledger) only when a named tenant needs them.

### What changed from draft v1

| v1 | v2 | Why |
|---|---|---|
| "No code has been written"; build order starts from an empty repo | Starts from the audited codebase (§1) | About 14,000 lines exist, including a merged payment system |
| Tenancy core is Phase 1 | Tenancy core is Phase E, after the pilot runs | One tenant cannot tell us what must vary |
| New layout `server/` and `web/` | Keep `Backend/` and `services-web-app/` | A rename is churn with no benefit |
| Money and cancellation defaults re-decided (Q1–Q6) | `PRD_PAYMENT_SYSTEM_V2.md` is the pilot tenant's policy (§4) | Already agreed with the client and implemented |
| Double-entry ledger in Phase 6 | Deferred; a reconciliation query covers the pilot | Per-booking settlement columns plus `booking_payment` are enough at pilot volume |
| BIGINT centavos, UTC timestamps | Keep `DECIMAL(10,2)` with integer-centavo math and the `+08:00` session | Current storage is exact; conversion has no user-visible gain |
| `defineRoute` registry for every route | Isolation tests enumerate routes from the Express router stack | Same guarantee without rewriting nine route files |
| API keys, custom domains with on-demand TLS, TOTP platform console, PWA, refresh-token rotation | Deferred with triggers (§7) | No consumer until tenant 2 |
| Isolation suite gates every phase from Phase 1 | Isolation suite is the exit gate of Phase E | It is the right proof, at the point tenancy exists |

## 1. Current state (audited 2026-12-06)

Stack: Express 5 (ESM), raw `mysql2`, 13 numbered SQL migrations, Create React App (React 18, Router 6), JWT in `localStorage`, nodemailer, multer.

| Area | State |
|---|---|
| Auth, password reset, admin approval of signups | Built |
| Services CRUD, categories, admin approval of services | Built |
| Booking lifecycle (`pending → accepted → confirmed → work_done → completed`, plus `declined`, `cancelled`, `expired`, and an `on_hold` flag) | Built |
| Deposits, payouts, refunds, disputes, 5-minute jobs | Built, no automated tests |
| Messaging, notifications (30s polling), contact inbox | Built |
| Reviews and ratings | Not built (columns only; button disabled) |
| Service and profile photos | Not built (columns only) |
| Email for booking and payment events | Not built |
| Admin user management | Approve and reject only |
| Tests | 3 frontend tests; `money.js` self-check; no backend suite |
| CI, lint, deploy config | None |
| Tenancy | None |

Known defects, all scheduled in Phase A or B:

1. `POST /api/bookings` trusts `providerId` from the request body (`bookingController.js:40`, `bookingModel.js:169`).
2. A provider with a penalty cannot accept bookings and has no way to settle it (`bookingModel.js:284`).
3. Platform GCash payee details come from frontend build variables and the QR image is missing (`services-web-app/src/utils/payments.js:40`).
4. `seed_admin.js` hardcodes credentials and inserts a `pending` admin that login rejects.
5. GCash reference reuse check is a SELECT then INSERT on a non-unique index (`paymentModel.js:36`).
6. Role is read from the token, not the database (`middleware/auth.js:25`).
7. Reset email does not escape the first name; reset token is not consumed atomically.
8. Messages have no length or rate limit; pending requests never expire; a rejected deposit gets no extra time.
9. 1,449 `node_modules` files are committed; 12 SQL calls sit in controllers; no helmet, `trust proxy`, or global error handler; port is hardcoded.

## 2. Open questions

"Needed by" is the phase where a wrong answer starts to cost rework.

### Settled by existing code and PRD V2 (no action)

- Fee base is the total price, snapshotted per booking as `fee_rate`.
- Pricing: fixed uses the listed price; hourly uses rate × hours the provider enters when accepting; quote uses the total the provider enters when accepting.
- Disputes: either party, while `confirmed` or `work_done`; admin picks an outcome or custom amounts that sum to the deposit.
- Cancelling while a proof is under review is not allowed.
- Messaging: text only, one conversation per client, provider and service, polling.
- Email verification: not required; admin approval of signups takes its place.
- Editing a service sends it back to `pending`.
- File storage: local disk under `Backend/uploads/`, never served statically.

### Still open

| # | Question | Default | Needed by |
|---|---|---|---|
| 1 | Late-cancel split (PRD V2 decision D14) differs from what the client said | Keep the implemented rule until the client confirms | C |
| 2 | Platform GCash name, number and QR image | Blocked on the client | B |
| 3 | Rejected proof: extend the deadline to the later of the current deadline and now + 2h? | Yes | B |
| 4 | Unanswered requests: expire after 48h or when the service time passes, whichever is first? | Yes | B |
| 5 | Reviews: one per completed booking, 1–5 stars and text, admin can hide | Yes | B |
| 6 | Should browsing services require login? Today it requires an approved account | Keep as is for the pilot | B |
| 7 | Hosting, domain and TLS | One VPS, MySQL on the same host, reverse proxy with a normal certificate | C |
| 8 | Production email provider | SMTP provider with SPF and DKIM on the pilot domain | B |
| 9 | Holding client money: BSP rules, AML, tax receipts, Data Privacy Act | Counsel review before any real money moves | C |
| 10 | Retention: how long payment-proof images are kept after a booking ends | Per counsel | C |
| 11 | Who is tenant 2, and what do they need to differ? | Unknown; Phase D collects this | E |
| 12 | Will any tenant operate outside the Philippines? | No. If yes, timezone and currency work moves into Phase E | E |
| 13 | How the platform gets paid by tenants | Out of scope | G |

## 3. Scope

In for the pilot: everything in §1 marked built, plus reviews, event emails, admin user management, server-side settings, tests, deployment.

Out for the pilot: tenancy, theming per tenant, photos, availability calendar, overlap checks, maps, payment gateway, push notifications, i18n, PWA.

In for the platform (Phases E and F): shared database with `tenant_id`, host-based tenant resolution, per-tenant settings, branding, copy, categories, rates and feature flags, script-based onboarding.

Out for the platform until triggered (§7): platform console, custom domains, API keys, ledger, direct payment model, tenant self-signup, platform billing, workflow engine.

## 4. Works For You policy (tenant 1's settings)

These are implemented in `Backend/src/utils/money.js` and `bookingModel.js`. In Phase F each becomes a per-tenant setting with these values as tenant 1's.

| Rule | Value today | Where |
|---|---|---|
| Deposit | 50% of total, odd centavo rounds up | `computeAmounts` |
| Platform fee | 10% of total (`PLATFORM_FEE_RATE`, max 50%) | `computeAmounts` |
| Deposit deadline | Earlier of 24h after acceptance and the service start | `acceptBooking` |
| Client cancels 24h or more before start | Platform keeps 5% of the deposit (`CANCEL_FEE_RATE`); rest refunded | `settleCancellation` |
| Client cancels under 24h | Provider gets deposit minus fee; platform keeps the fee | `settleCancellation` |
| Provider cancels | Full refund; under 24h adds a penalty equal to the fee | `settleCancellation` |
| Penalty collection | Netted against the next payout; blocks accepting new bookings | `applyPenalty`, `acceptBooking` |
| Auto-confirm | 48h after the provider marks the job done | `autoConfirmWorkDone` |
| Signup | Admin approval required before login | `authService.js` |
| Service listing | Admin approval required; any edit re-queues it | `providerModel.js` |
| Currency, timezone | PHP, Asia/Manila | `Database.js` |
| Payment method | Manual GCash QR plus screenshot proof | `paymentController.js` |

## 5. Roadmap

Do not start a phase until the previous phase's Verify passes. Phases A and B can overlap where §8 says streams are parallel.

### Phase A — Stabilize (about 1 week)

- A1. Derive the provider from the service row in `createBooking`; ignore any `providerId` in the body.
- A2. Admin action "record penalty paid": one transaction that reduces `penalty_balance` and writes an audit row. `booking_payment.booking_request_id` is NOT NULL, so reference the booking that incurred the penalty.
- A3. Replace `seed_admin.js` with a script that takes email and password from arguments or env and inserts an approved admin. No credentials in the repo.
- A4. Unique live GCash reference: generated column that is NULL for rejected deposits, with a unique index. Handle the duplicate-key error as the existing 400.
- A5. `requireAuth` reads `role` from the database alongside the fields it already loads.
- A6. Escape the first name in the reset email. Consume the reset token with `UPDATE ... WHERE used_at IS NULL` and check the affected row count.
- A7. Move the 12 SQL calls in `adminController.js` and `messageController.js` into models.
- A8. Untrack `node_modules/`, `Backend/node_modules/`, `Backend/backend-run.log`, QA result files and stray text dumps; extend `.gitignore`.
- A9. CI on every push: `npm ci`, ESLint for `Backend/`, backend tests against a MySQL service, frontend tests and build.

Verify: CI is green. A test proves a booking cannot be created against a provider who does not own the service. A penalised provider can be cleared by an admin and can accept again. No controller file contains SQL. A fresh clone has no committed `node_modules`.

### Phase B — Pilot-ready (about 2 weeks)

- B1. Settings seam. One-row `settings` table: brand name, contact email, GCash name, number and QR file, fee rate, cancel-fee rate. `GET /api/public/config` returns brand and contact. Payee details and the QR are returned only to authenticated users. `money.js` takes rates as arguments (it already accepts them) instead of reading env at import. Admin "Settings" tab edits values and uploads the QR, reusing the magic-byte check in `paymentController.js`.
- B2. Event emails. Send from the existing `notify()` helper so there is one place: new request, deposit due, proof rejected, deposit verified, job marked done, on hold, payout sent, refund sent, expired. One shared layout function; brand name from settings. This removes the 23 hardcoded brand strings in `emailService.js`.
- B3. Integration tests. `node:test` and `fetch` against the app on an ephemeral port with a real MySQL test database. Time-dependent cases backdate rows with SQL, since the rules use `NOW()`. Scenarios, each asserting literal amounts:
  - completed booking; auto-confirm after 48h
  - client cancels before deposit, 24h or more before start, and under 24h
  - provider cancels early and late, including the penalty and its deduction from the next payout
  - deposit expiry; proof rejected then resubmitted; reused reference blocked
  - dispute with each outcome and a custom split
  - two simultaneous actions on one booking produce one winner and one 409
  - authorisation: a third user cannot read or act on a booking, proof or conversation
- B4. Reviews. `review` table (booking unique, rating 1–5, comment, hidden flag). Client posts once per completed booking; the provider's `average_rating` and `total_reviews` update in the same transaction. Show on service detail; enable the existing button. Admin can hide.
- B5. Request expiry job (question 4).
- B6. Rejected-proof grace period (question 3).
- B7. Admin: user list with deactivate and reactivate (the `is_active` checks already exist); read-only bookings list.
- B8. Message body limit of 2,000 characters and a rate limiter on conversation routes.
- B9. Frontend: one fetch wrapper used by all `src/api/*` modules that sets the base URL and clears the session on 401; brand name read from `/api/public/config` instead of the nine hardcoded places.
- B10. Reconciliation query for admins: any terminal booking with a verified deposit where refund + payout + platform earned does not equal the deposit. Must return no rows.

Verify: all B3 scenarios pass in CI. A client can pay using payee details and QR served by the API, and an admin can change them without a deploy. Each event in B2 produces one email in a local mail catcher. Reconciliation returns no rows after the full test run.

### Phase C — Launch (about 1 week of engineering, plus legal)

- C1. Same-origin deployment: the API and the built frontend on one host. Port from env, `trust proxy` set, helmet, a global error handler, `NODE_ENV=production`.
- C2. Process manager, HTTPS, persistent volume for `uploads/`.
- C3. Nightly backups of the database and `uploads/`, and one restore drill.
- C4. Production starts from a clean migrated database. Do not import development data: timestamps written before the `+08:00` change are off by hours.
- C5. Production SMTP with SPF and DKIM.
- C6. Terms of service page. Privacy policy updated to state that admins can read messages and payment proofs, and the retention period.
- C7. Uptime check on `/api/health`; alert on job failure and failed emails.
- C8. Non-engineering gates: legal sign-off (question 9), client confirmation of the late-cancel split (question 1), production admin created with A3.
- C9. UAT: one small real GCash booking from request through payout.

Verify: restore drill passed. Rate limits apply per client IP behind the proxy. UAT booking settled and reconciliation returns no rows. C8 gates signed off.

### Phase D — Pilot operation (4 weeks or more)

- D1. Operate. Run reconciliation weekly.
- D2. Keep a log of every request to change a rule, a label, a rate or a flow. This log is the input to Phases E and F.
- D3. Fix what the pilot finds.
- D4. Get tenant 2's requirements in writing.

Exit: at least four weeks of operation with clean reconciliation, and tenant 2 identified (or an explicit decision to build tenancy speculatively).

### Phase E — Tenancy core (about 3–4 weeks)

Design reference in §6.

- E1. Migration: `tenants`, `tenant_domains` (subdomains only). `settings` becomes `tenant_settings` keyed by tenant. Seed Works For You as tenant 1.
- E2. `tenant_id NOT NULL` on every tenant-owned table, backfilled to 1. Replace the global unique email with `(tenant_id, email)`; category names unique per tenant.
- E3. `resolveTenant` middleware on the Host header, mounted before every route. Unknown host: 404. Suspended tenant: 503.
- E4. Every model function takes `ctx` first and scopes by `ctx.tenant.id`. Lint rule: the pool is imported only by models and migrations.
- E5. Tokens carry the tenant id; a mismatch with the resolved tenant is a 401.
- E6. Composite foreign keys `(tenant_id, x_id)` between tenant-owned tables, with `UNIQUE (tenant_id, id)` on each parent.
- E7. Jobs process rows by their own `tenant_id` and skip suspended tenants.
- E8. Uploads move to `uploads/{tenantId}/...`.
- E9. Links in emails come from the tenant's primary domain, not `FRONTEND_URL`.
- E10. Isolation suite (§6.3), required in CI.

Verify: the Phase B suite still passes unchanged for tenant 1. The isolation suite is green. The same email registers independently on two tenants. Tenant A's token on tenant B's host returns 401. A raw SQL insert of a booking in A that references B's service fails on the foreign key.

### Phase F — Per-tenant configuration and onboarding (about 2–3 weeks)

- F1. Migrate the frontend from Create React App to Vite.
- F2. Theme: `/theme.css` generated from `tenant_settings.theme` as CSS custom properties. Replace the remaining hex literals in `src/styles/` (146 today against 642 `var()` uses) with tokens.
- F3. Copy: flat dictionary with a `t(key)` helper; defaults in code, overrides per tenant; text only.
- F4. Title, favicon and manifest per tenant.
- F5. Feature flags enforced on the server: signup approval, service approval, reviews, messaging, contact form.
- F6. Policy settings: deposit rate, fee rate, cancel-fee rate, deposit window, late-cancel window, auto-confirm window. Snapshot them on the booking at acceptance (`fee_rate` already is).
- F7. `create-tenant` script: tenant, subdomain, settings defaults, default categories, first admin. Tenant admin settings page for brand, payee details and rates.
- F8. Only if question 12 is yes: per-tenant timezone and currency.

Verify: a throwaway second tenant shows a different name, logo, colors, copy and rates from the same build with no code change. Tenant 2 goes live through the script alone.

### Phase G — On demand

Each item in §7 is built when its trigger occurs.

## 6. Tenancy design (reference for Phase E)

Carried over from draft v1 unless noted.

### 6.1 Model

- Shared database, shared schema, `tenant_id` on every tenant-owned table.
- A user belongs to exactly one tenant. Roles are per tenant by construction.
- Platform tables without `tenant_id`: `tenants`, `tenant_domains`, `tenant_settings`, `_migrations`.
- The tenant is derived from the Host header. Each tenant is its own browser origin, so storage and CORS are isolated by the browser.
- Cross-tenant ids return 404, never 403.

### 6.2 Enforcement layers

1. Routing: `resolveTenant` precedes every route; a test walks the router stack and fails if any route is reachable before it.
2. Models: `ctx` is the first parameter; in dev and test the query helper throws if SQL touches a tenant-owned table without `tenant_id`.
3. Tokens: bound to the tenant id.
4. Database: composite foreign keys.

Changed from v1: no `defineRoute` registry and no API-key resolution path.

### 6.3 Isolation suite

Fixtures create tenants A and B with colliding data (same email, same category name, same service titles).

1. Route matrix: enumerate every route from the Express router stack. For each, call it with A's ids on B's host as a B user. Expect 404 or an empty list, and A's rows unchanged. A route without a fixture fails the build.
2. The same matrix for every POST, PATCH and DELETE.
3. Token replay across tenants returns 401.
4. Same email on two tenants: independent passwords and reset tokens.
5. Raw SQL cross-tenant inserts fail on foreign keys.
6. Schema test reading `information_schema`: every non-platform table has `tenant_id NOT NULL`, `UNIQUE (tenant_id, id)` and only composite foreign keys.
7. Lists, counts, unread counts and rating averages include only the caller's tenant.
8. Files: B cannot fetch A's payment proof or QR.
9. Jobs: due rows in both tenants transition only within their own tenant; suspended tenants are skipped.

## 7. Deferred, with triggers

| Item | Build when |
|---|---|
| Platform admin console, TOTP, platform audit log | Script-based onboarding is slowing down a third tenant |
| Custom domains and on-demand TLS | A tenant asks for their own domain |
| API keys | A non-browser consumer exists |
| Double-entry ledger | A second payment model, platform billing, or an auditor requires it |
| Direct-to-provider payment model | A tenant needs it, or counsel rules out holding funds |
| Refresh-token rotation | Session length or token theft becomes a reported problem |
| PWA and offline page | A tenant asks for installability |
| Service and profile photos | Pilot feedback asks for them |
| Availability calendar, overlap checks | Double-bookings occur in the pilot |
| Server-side search and pagination | Listings exceed a few hundred |
| Email outbox with retries | Failed sends show up in C7 alerts |
| Redis rate limits, multiple instances | One process is no longer enough |
| Workflow engine or plugin system | Two tenants need flows that settings and flags cannot express |

## 8. Workstreams

Each stream is sized for one coding agent. "After" means it needs the other stream merged first.

| # | Stream | Phase items | Main files | Runs |
|---|---|---|---|---|
| 1 | Booking and payment defects | A1, A2, A4, A5, A6 | `bookingModel.js`, `paymentModel.js`, `middleware/auth.js`, `authController.js` | First |
| 2 | Repo hygiene and CI | A3, A8, A9 | `.gitignore`, workflow file, admin script | Parallel with 1 |
| 3 | SQL into models | A7 | `adminController.js`, `messageController.js` | Parallel with 1 |
| 4 | Integration tests | B3, B10 | new `Backend/test/` | After 1 |
| 5 | Settings seam | B1, B9 | new settings model, `money.js` callers, `payments.js`, `BookingPayment.jsx`, `AdminPage.jsx` | After 1 |
| 6 | Event emails | B2 | `emailService.js`, `bookingController.js` | After 5 (brand name from settings) |
| 7 | Reviews | B4 | new migration and model, `DashboardMyBookings.jsx`, `ServiceDetailPage.jsx` | Parallel |
| 8 | Lifecycle rules | B5, B6, B8 | `bookingModel.js`, `messageRoutes.js` | After 1 and 4 |
| 9 | Admin user management | B7 | `adminController.js`, `AdminPage.jsx` | After 3 and 5 |
| 10 | Deployment | C1–C7 | `app.js`, `server.js`, host config | After 2 |

Streams 1, 5 and 8 touch the payment and booking files and must not run at the same time. Streams 5 and 9 both edit `AdminPage.jsx`.

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Legal exposure from holding client funds | Blocks launch or forces a redesign | Counsel before real money (question 9); direct model stays in §7 as the fallback |
| Manual GCash verification: fake screenshots, reused references | Fraud losses | Unique live reference (A4); admin checks against the GCash app; accepted as not scaling |
| Money logic regresses during the tenancy retrofit | Wrong payouts | B3 suite must pass unchanged in Phase E |
| Tenancy retrofit grows with every table added before it | Phase E takes longer | All SQL in models (A7); settings seam (B1); no new tables beyond `review` and `settings` before E |
| Abstracting for imagined tenants | Rework and delay | Phase D log decides what varies; §7 triggers |
| Clients miss the 24h deposit window | Lost bookings | Event emails (B2) |
| Cross-tenant data leak after Phase E | Catastrophic | Four layers (§6.2); isolation suite gates merge |
| Single VPS, single process | Outage loses the service | Backups and restore drill (C3); acceptable for a pilot |
| Timezone assumptions baked into SQL | A non-Philippine tenant needs deeper changes | Question 12 asked before Phase E |
| Off-platform deals to avoid the fee | Lost revenue | The booking API does not expose phone numbers, but it does return the client's email to the provider from the request stage; decide in Phase B whether to withhold it until the deposit is verified |
