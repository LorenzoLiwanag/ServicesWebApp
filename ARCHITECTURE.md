# ARCHITECTURE.md: current architecture and boundaries

Status of this document:

- Section 1 to 4 are **Verified** by code inspection on 2026-12-06 unless marked otherwise.
- Section 5 is **Approved** in PLAN.md but **not built**.

The planned tenancy design is in `PLAN.md` §6 and is not repeated here. A separate `TENANCY.md` will be created only if Phase E needs more than §6 gives.

Specialists update the section for their own layer when a merged change alters it. Arthur reviews those updates.

## 1. Layout

| Path | What it is |
|---|---|
| `Backend/` | Express 5 API (ESM), raw `mysql2` |
| `Backend/app.js` | CORS (allowlist, plus any localhost origin outside production), `express.json`, route mounts, the proof-stream route |
| `Backend/server.js` | Requires `JWT_SECRET` and checks the DB with `SELECT 1`. Listens on **port 3000, which is hardcoded**. Starts `runPaymentJobs()` now and every 5 minutes after |
| `Backend/src/config/Database.js` | `mysql2` pool, `timezone: "+08:00"`, `DB_CONNECTION_LIMIT` (default 10) |
| `Backend/src/{routes,controllers,models,services,middleware,utils}` | Routes → controllers → models. About 4,250 lines |
| `Backend/Database/migrations/001–013*.sql` | Numbered migrations, applied by `npm run migrate` (`Database/migrate.js`) |
| `Backend/seed_admin.js` | **Defect:** hardcoded credentials, and the admin it creates is `pending`. A3 replaces it |
| `Backend/uploads/payment-proofs/` | Deposit screenshots. Ignored by git and **never served statically** |
| `services-web-app/` | Create React App, React 18, Router 6. About 8,500 lines in `src/` |
| `services-web-app/src/api/*.js` | Per-domain fetch modules: admin, bookings, contact, conversations, provider, services. There is no shared wrapper yet (B9) |
| `services-web-app/src/{pages,components/<feature>,styles,utils}` | Pages. Components grouped by feature (`admin/AdminPaymentsTab.jsx`, `booking/`, `messaging/` and so on). `utils/auth.js` keeps the JWT in `localStorage`. `utils/payments.js` holds the payee details, which are build variables (**defect, fixed by B1**) |

Migrations: one change per ALTER statement; no subquery inside a JOIN ... ON clause (TiDB compatibility).

## 2. Request flow and API surface

The flow is: route → `requireAuth` → optionally `requireAdmin` → controller → model → pool.

`requireAuth` (`middleware/auth.js`):

- Verifies the JWT.
- Revalidates the user on every request through `userModel.findAuthStateById`. It checks that the user exists and that the token is not older than `password_changed_at`.
- **Defect A5:** it takes `role` from the token, not from the database.

Route mounts, from `app.js`:

| Mount | Routes |
|---|---|
| `/api/health` | Health check |
| `/api/auth` | Authentication |
| `/api/services` | Services |
| `/api/provider` | Provider |
| `/api/bookings` | Bookings |
| `/api/notifications` | Notifications |
| `/api/conversations` | Conversations (`messageRoutes.js`) |
| `/api` | Contact |
| `/api/admin` | Users, services, categories, message logs, payments, holds |
| `GET /api/payments/:paymentId/proof` | Proof stream, behind `requireAuth`. Controller access check: admin, or the booking's client |

The target rule is that SQL lives only in models. Today 12 calls break it: 9 in `adminController.js` and 3 in `messageController.js`. A7 fixes them.

Errors use `httpError(status, msg)` and `sendError` from `utils/http.js`. There is no global error handler, no helmet and no `trust proxy` setting yet; C1 adds them.

## 3. Payments and the booking lifecycle

The policy is defined in `PRD_PAYMENT_SYSTEM_V2.md` and PLAN §4.

- **Money.** All money math is in `Backend/src/utils/money.js` and uses integer centavos:
  - `computeAmounts`
  - `settleCancellation`
  - `settleCompletion`
  - `sumsToDeposit`
  - `applyPenalty`
  - `hourlyTotal`
  - `formatPeso`

  It has an assert self-check. Both rates are read from the environment when the module is imported: `PLATFORM_FEE_RATE` (default 0.10, at most 0.5) and `CANCEL_FEE_RATE` (default 0.05). B1 changes this so callers pass the rates in from settings. Amounts are stored as `DECIMAL(10,2)`, and `fee_rate` is snapshotted on each booking.
- **States.** `pending → accepted → confirmed → work_done → completed`, plus `declined`, `cancelled` and `expired`. `on_hold` is a flag, not a state. Transitions are conditional UPDATEs; see PRD V2 §4.
- **Ledger.** `booking_payment` has `kind` ∈ {deposit, refund, payout, penalty} and `status` ∈ {submitted, verified, rejected, sent}. Settlement columns live on `booking_request`, and `penalty_balance` lives on `provider_profile`.
- **Jobs.** `paymentController.runPaymentJobs` expires overdue deposits and auto-confirms `work_done` after 48 hours. It runs from a `setInterval` in `server.js` and is safe to run more than once.
- **Admin payment endpoints.** They are implemented in `paymentController.js` and mounted in `adminRoutes.js`. On the frontend they are used by `components/admin/AdminPaymentsTab.jsx`.

## 4. Notifications and email

- **Notifications.** `notify()` and `notifyAdmins()` are in `bookingController.js:23`. The frontend `NotificationBell.jsx` polls every 30 seconds.
- **Email.** `services/emailService.js` uses nodemailer. It sends only signup confirmation, approval, rejection and password reset emails, and the brand strings in them are hardcoded. Booking and payment event emails are not built yet; B2 adds them through `notify()`.

## 5. Planned seams (Approved in PLAN, not built)

| Seam | Item | Purpose |
|---|---|---|
| All SQL in models | A7 | Lets the Phase E `ctx`/`tenant_id` retrofit stay mechanical |
| One-row `settings` table, `GET /api/public/config`, rates passed into `money.js` | B1 | Becomes `tenant_settings` in Phase E |
| One frontend fetch wrapper, brand name read from config | B9 | Base URL, clearing the session on 401, branding in one place |
| Backend integration suite | B3 | Must pass unchanged through Phase E |

## 6. Layer ownership

| Layer | Owner | Reviewer |
|---|---|---|
| Booking, payment, money and jobs logic | Victor | Derek (integrity), Quentin |
| Schema, migrations, models, auth and middleware | Derek | Victor, Arthur (for schema shape) |
| `services-web-app/` | Sofia | Quentin |
| CI, `.gitignore`, scripts, email transport, `app.js`/`server.js` hardening, hosting | Miles | Derek (security), Quentin |
| `Backend/test/` | Quentin | Derek or Victor |
| This document and cross-cutting structure | Arthur reviews; owners update | none |
