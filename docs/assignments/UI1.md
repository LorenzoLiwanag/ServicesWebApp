# UI1: Quick UI fixes from the UI audit (before more pilot users)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-014 / `docs/audits/UI-AUDIT-2026-12-06.md` §6 items 1–9 / frontend (Sofia) |
| Accountable owner | Sofia |
| Supporting agents (and their role) | Quentin does QA |
| Effort | medium (send `/effort high` only if you need it) |
| Branch / worktree | `s7/UI1-quick-fixes` / `.claude/worktrees/UI1` |
| Test database | none needed. Frontend tests: `cd services-web-app && npm test -- --watchAll=false` |
| Migration numbers reserved | none |
| Depends on (must be merged first) | nothing |

**Objective.** Fix the audit's "before more pilot users" list. These are small, targeted changes, not a redesign.

**Scope.**
- In (audit §6, in this order):
  1. **C1:** remove the inner scroll on the client's bookings list. A booking that needs a deposit comes first, with a clear "Pay ₱X deposit by <deadline>" action that reaches the payment form.
  2. **A1:** add a count badge on the admin Payments tab, and a "needs action" count for deposits to verify and payouts to send on the admin dashboard. Use data the existing admin endpoints already return.
  3. **C2:** fix the stretched payout card, so booking requests show above the fold.
  4. **A2:** show the role (and phone, if the API already returns it) on pending registrations.
  5. **S3:** a solid navbar background, so the menu items pass contrast.
  6. **S9 (part):** a 404 page and footer links (privacy, contact) to pages that already exist.
  7. **S1 (part):** replace the React favicon and app icons with a simple Works For You mark, and set `theme-color`.
  8. **S7:** run every amount through `formatPeso`, and use one en-PH date formatter.
  9. **C6/C7 (user decision DEC-014):** **hide star ratings and the "Leave Review" button everywhere** until reviews (B4) exist. On the provider side, disable "Mark as done" before the booking's start time, and show the reason. That matches the approved default Q-E; the matching server rule is a separate backend item.
- Out (do not touch):
  - the full redesign or design-system work (that comes later, as its own decision)
  - backend files. If an item needs a field the API doesn't return, skip that part and list it in the handoff
  - `render.yaml` and `deploy/`

**Files you may edit.** These are locked in TASKS.md §5: `services-web-app/src/**` and `services-web-app/public/**` (icons, manifest).

**Acceptance criteria.**
1. Each item above is done, or skipped with a reason.
2. `npm run build` passes, and `npm test -- --watchAll=false` passes.
3. No rating or review UI is visible anywhere.
4. A client sees the deposit action without scrolling inside a box, on a desktop and at phone width.
5. Before and after screenshots for items 1, 2 and 9 are in the handoff. Keep them out of git; give the local paths.

**Business or policy constraints.** No change to money, deadlines or policy. Amounts are display-only, and `formatPeso` must not change any value.

---

## Handoff (written by the owner)

- Summary: Items 1, 2, 3, 5, 6, 7, 8 and 9 are done. Item 4 (A2) is skipped because it needs the backend (see Outstanding). The changes are frontend only, with no change to money, deadlines or policy.
  1. **C1 (client deposit):** removed the inner scroll regions on My Bookings. The booking that needs a deposit is sorted first. A full-width "Pay ₱X deposit by <deadline>" button scrolls to the deposit form and focuses its "Payment screenshot" field.
  2. **A1 (admin):** the first stat card is now "Payments needing action", showing deposits to verify plus payouts to send with a sub-line breakdown. It turns amber when the count is above zero, and clicking it opens the Payments tab. The Payments tab has a badge (all four queues). Both use the existing `/admin/payments/*` endpoints. AdminPaymentsTab reports its counts back after each action.
  3. **C2:** the payout card is no longer stretched (`.provider-column-left > .pay-panel { flex: none }`). The cause was `flex-basis: 100%` from payment.css.
  4. **A2:** skipped, because `findPendingUsers` does not return role or phone (backend item).
  5. **S3:** every navbar (client, provider, admin, landing, profile) is solid `#002554` through one token `--app-navbar-bg`. Gradients and backdrop blur are removed.
  6. **S9:** added a `*` route with a NotFoundPage ("Page not found" plus a role-aware link home). Added a SiteFooter (© year, Privacy policy, Contact us → `/#contact`) on every non-admin page.
  7. **S1:** new navy "W" `favicon.svg`. Regenerated `favicon.ico`, `logo192.png` and `logo512.png`. `theme-color` and manifest `theme_color` are `#002554`.
  8. **S7:** every displayed amount goes through `formatPeso` or the new `formatRate` (adds "/hr"). There is one en-PH date format (`formatCalendarDate`, `formatDate`, `formatTime` and `formatDateAndTime` in `utils/payments.js`). Message and notification timestamps are en-PH in Manila time. All of these are display-only.
  9. **C6/C7:** star ratings, the "Rating:" line, the Rating search filter and "Leave Review" are removed everywhere. "Mark as done" is disabled before the booking's start time, with the reason "Available from <start>" linked through aria-describedby (Q-E default, flagged below).
- Files modified (39, `git diff --stat main..HEAD`):
  - `src/utils/payments.js` (+test); `src/App.js`; `src/pages/AdminPage.jsx`, `ServiceDetailPage.jsx`, `ServicesPage.jsx`, `MessagesPage.jsx`, `AdminMessagesPage.jsx`, `NotFoundPage.jsx` (new)
  - `src/components/admin/AdminPaymentsTab.jsx`; `src/components/booking/BookModal.jsx`; `src/components/dashboard/DashboardMyBookings.jsx` (+test), `DashboardSearch.jsx`, `DashboardServiceSection.jsx`; `src/components/provider-mode/ProviderRequestsWidget.jsx`, `ProviderServicesWidget.jsx`, `ProviderUpcomingJobsWidget.jsx`; `src/components/shared/NotificationBell.jsx`, `SiteFooter.jsx` (new)
  - Styles: `global.css`, `admin/adminPanel.css`, `dashboard/dashboardBookings.css`, `dashboard/dashboardNav.css`, `provider-mode/providerDashboard.css`, `providerNavbar.css`, `providerUpcomingJobsWidget.css`, `shared/navbar.css`, `shared/siteFooter.css` (new), `profile.css`
  - `public/`: `favicon.svg` (new), `favicon.ico`, `logo192.png`, `logo512.png`, `index.html`, `manifest.json`
  - No backend files, `render.yaml` or `deploy/` were touched.
- Tests performed:
  - **Unit:** 3 suites, 8/8 pass. The new `payments.test.js` asserts literal strings ("₱2,500.00", "₱45.00/hr", "Sat, Dec 19, 2026", the Manila day rollover, and the `notStartedYet` boundary at the exact start minute). The `DashboardMyBookings` tests cover no scroll region, the deposit booking first, the Pay button focusing the upload field, and no review button.
    - Worktree workaround: CRA's default testMatch finds nothing under `.claude\` (a backslash escapes the dot). Run from `services-web-app`: `CI=true npx react-scripts test --watchAll=false --testMatch "$(pwd -W)/src/**/*.test.{js,jsx}"`.
  - **Build:** `npm run build` compiles. Its only warning (`ProviderServicesWidget.jsx:187` `loadServices` exhaustive-deps) also appears on main. Render uses `CI=false`.
  - **End-to-end journeys (user request: the original journeys must still work):** Playwright drove the real UI against a sandbox (DB `swa_uiaudit_test` through `test/lib/testEnv.js`, NODE_ENV=test backend on 127.0.0.1:3210, this branch's dev server on :3211, GCash display set to "TEST SITE - DO NOT PAY"). **18/18 PASS, 0 console errors:**
    - public site: footer → privacy policy, 404, svg icon and theme-color
    - client registers → admin approves the user → provider adds a service → admin approves the service → provider saves payout details → client finds and books the service (no rating UI) → provider accepts
    - client: Pay CTA first, no inner scroll, CTA focuses the upload field; submits the ₱750.00 deposit on a ₱1,500.00 job
    - admin card "1 deposit to verify" and tab badge 1 → Verify
    - provider: "Mark as done" disabled with "Available from Dec 20, 10:00 AM" → booking start backdated by SQL on the `_test` DB only → enabled → marked done → client confirms
    - admin card "1 payout to send" → Mark sent → provider sees "₱600.00 sent" (₱750 − ₱150 fee, unchanged server math)
    - admin Categories, Inquiries and Message Logs load; phone (390×844) client dashboard has no horizontal overflow
    - The journey caught one bug of mine, now fixed: the amber "urgent" style lost to the later base `.ap-stat-card` rule.
  - **Screenshots (local only, not in git):**
    - BEFORE: `docs/audits/ui-audit-2026-12-06/` in the main checkout — item 1 `d-bob-dash.png`, `d-bob-deposit.png`, `m-bob-deposit.png`; item 2 `d-admin-users.png`, `d-admin-payments.png`; item 9 `d-service-detail.png`, `d-client-dash.png`, `d-provider2-2.png`.
    - AFTER: `docs/audits/ui-audit-2026-12-06/after-UI1/` — item 1 `d-client-dash.png`, `d-client-deposit-form.png`, `m-client-dash-deposit.png`, `m-client-deposit-form.png`; item 2 `d-admin-users.png`, `d-admin-payments.png`; item 9 `d-service-detail.png`, `d-provider-dash.png`, `d-client-dash-done.png`; plus `d-404.png`, `journey.mjs` and `journey-result.txt`.
- Outstanding issues:
  1. **A2 (backend):** `findPendingUsers` (Backend/src/models/userModel.js:94) returns no role or phone_number. Add both to the query, and the admin table can show them. Note: self-registration always creates role "client".
  2. **Work-done rule mismatch (backend):** the UI gates "Mark as done" on the start time (PLAN Q-E default, **not a confirmed decision**). The server still allows it from the start of the service day (`service_day_reached`, bookingModel.js:333). A provider calling the API directly can mark done a few hours early. Aligning the server is a Victor item.
  3. **Existing client-side money math:** ProviderUpcomingJobsWidget shows "you get `formatPeso(depositAmount − platformFee)`" computed in the browser. It is display only, but it should come from the API's `payoutDue`. Untouched here.
  4. The privacy policy still names "Subic Bay Home Services". The footer hardcodes "Works For You" until branding (B9) is decided.
  5. The existing lint warning at `ProviderServicesWidget.jsx:187` remains, so a `CI=true` build fails on main and on this branch alike.
  6. Left for the design phase: all other audit items (zero-count badges, card patterns, typography, the landing page and so on).
- New dependencies: none. Playwright-core was used only from the session scratchpad and was not added to the repo.
- Commits and branch: `s7/UI1-quick-fixes` (from main 3894d5c): 1379904 (the fixes), plus a follow-up commit with the urgent-card CSS fix and this handoff.

---

## QA verdict: PASS

- **Reviewer / date:** Quentin, 2026-12-06
- **Branch @ commit:** `s7/UI1-quick-fixes` @ `46083c5` (base `3894d5c`, which is `main` at the time). Frontend only: `git diff main...HEAD` touches `services-web-app/src`, `services-web-app/public` and this file. No backend, `render.yaml` or `deploy/` file.

| Check | Result |
|---|---|
| Unit tests | `CI=true npx react-scripts test --watchAll=false --testMatch "<abs path>/src/**/*.test.{js,jsx}"`: 3 suites, **8 of 8 pass**. The assertions are literal strings (`₱2,500.00`, `₱45.00/hr`, a Manila day rollover, and the start-time boundary). |
| Build | `CI=false npm run build`: compiles. Its one warning (`ProviderServicesWidget.jsx:187`, `loadServices` dependency) is the same on `main`, as the handoff says. |
| **My own end-to-end run** (not Sofia's output) | I ran Sofia's journey script on a sandbox I built myself: a new `_test` database (migrated 001–016 plus the seed), this branch's backend on `127.0.0.1:3210`, its dev server on `127.0.0.1:3211`, and my own Chromium run. **18 of 18 steps pass, 0 console errors.** It covers: footer to privacy page, 404, svg icon and `theme-color #002554`; client registers, admin approves the user, provider adds a service, admin approves it, provider saves payout details, client finds and books it (no rating UI), provider accepts; the client sees "Pay ₱750.00 deposit by <deadline>" first, with no inner scroll, and the button focuses the upload field; admin card "1 deposit to verify" and tab badge 1, then verify; provider's "Mark as done" is disabled with "Available from Dec 20, 10:00 AM", then (start time backdated by SQL on the `_test` DB only) enabled, done, and the client confirms; admin "1 payout to send" and mark sent; provider sees "₱600.00 sent" (₱750 deposit − ₱150 fee, unchanged server math); admin Categories, Inquiries and Message Logs load; the phone-width client dashboard has no inner scroll. (My first attempt stopped at the deposit step because the script expects a PNG fixture in a folder I did not have; I added a 1x1 PNG, and nothing else changed.) |
| No rating or review UI | Searched `src` for rating, review, star characters and "Leave Review": nothing renders. What remains is dead data code: `avgRating` and `reviewCount` mapped in `api/services.js`, a sort by them in `DashboardServiceSection` (a no-op while every service has 0 reviews), the `rating` filter state in `DashboardSearch` (no control for it), and `data/mockServices.js` (not imported). A test asserts there is no review button. |
| Amounts | Searched for `toFixed(` and for `₱` or price interpolations: every displayed amount goes through `formatPeso` or the new `formatRate`. The helpers only format; they never change a value. No money, deadline or policy logic changed. |
| **Sofia's flag: the UI gates "Mark as done" on the start time, the server on the service day** | **Confirmed: the UI is only stricter, and nothing breaks.** The UI disables the button while `new Date(job.scheduledStart) > now`, which is an exact-instant comparison, so it does not depend on the browser's time zone. `scheduledStart` is returned by the API (`bookingModel.js:26`). The server allows it when `DATE(scheduled_start) <= CURDATE()` (`bookingModel.js:203` and `:333`), which is from the start of the Manila service day. Every moment at which the UI enables the button is at or after the start time, hence on or after the service day, so the server also allows it. The UI therefore refuses a strict subset of what the server permits, and it can never offer an action the server then rejects. Bookings without a `scheduledStart` (legacy rows) are not gated by the UI. The journey above also showed the full path working once the start time passed. |

**Defects:** none.

**Observations (none blocks the merge):**
1. **The gap is the server's, as Sofia says.** Between the start of the service day and the start time, a provider calling the API directly can still mark the job done. That alignment is a backend item for Victor, and it needs the user's confirmation of Q-E, which is still an approved default, not a confirmed decision.
2. `ProviderUpcomingJobsWidget` still computes "you get `depositAmount − platformFee`" in the browser. It is display only and came before UI1, but it should come from the API's `payoutDue`.
3. Dead rating code (listed above) is worth deleting when reviews (B4) are designed.
4. The privacy page still says "Subic Bay Home Services" (branding B9), and `CI=true` builds fail on the existing lint warning on `main` too. Render uses `CI=false`.
5. **A2 (pending-registration role and phone) is out of scope** (skipped, needs the backend), as Adrian said.

**Not covered:** I did not look at the before and after screenshots as visual design, only at what the UI contains and does; the audit's other items are left for the design phase. No real browser outside Chromium, no screen reader, no check of the live site (this branch is not deployed). All sandbox servers and the sandbox database are stopped and dropped.
