# QF1: rate-limit messages reach the user; "Mark as done" only from the start time (server)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | Phase A follow-ups (TASKS §9: HOST7 429 message, UI1 QA work-done rule) / Stream 1 |
| Accountable owner | Victor |
| Supporting agents (and their role) | Quentin (QA) |
| Effort | high |
| Branch / worktree | `s1/QF1-limits-and-done-time` / `.claude/worktrees/QF1` |
| Test database | `swa_QF1_test` |
| Migration numbers reserved | none |
| Depends on (must be merged first) | none |

**Objective.** The user approved these fixes on 2026-12-10, directly in Adrian's chat. They cover two problems:

1. **Blank "too many attempts" message.** When someone is rate-limited, the page shows nothing.
   - Root cause: all 6 limiters send `{ error: "..." }`. Every frontend caller reads `data.message`, for example `LoginForm.jsx:56` and all of `src/api/*.js`.
2. **"Mark as done" opens too early.** The server allows it from midnight of the service day, but the approved rule is from the booking's start time.
   - The rule is DEC-008 Q-E. The UI already enforces it in `ProviderUpcomingJobsWidget.jsx`.

**Scope.**

- In:
  - **(a) Limiter key.** Change every limiter's message to the `message` key: `authRoutes.js` `makeLimiter`, `bookingRoutes.js` and `contactRoutes.js`. Change the login text to say "Too many login attempts. Please try again in 15 minutes."
    - Don't add a frontend fallback. The one-key server fix covers every caller.
  - **(b) Mark-as-done rule.** In `bookingModel.js`:
    - Replace `service_day_reached` (`DATE(br.scheduled_start) <= CURDATE()`) with a start-time check, `br.scheduled_start <= NOW()`, so it matches the Manila `NOW()` the other flags use.
    - Update the 400 message in `markWorkDone`, for example "You can mark the job done from the booking's start time."
    - Grep for every other reader of `service_day_reached` before renaming it.
- Out (do not touch):
  - the frontend
  - limiter windows and limits
  - `completeLegacyBooking`
  - the auto-confirm job
  - any money math

**Files you may edit.** These are locked in TASKS.md §5.

- `Backend/src/routes/authRoutes.js`
- `Backend/src/routes/bookingRoutes.js`
- `Backend/src/routes/contactRoutes.js`
- `Backend/src/models/bookingModel.js`
- new or existing test files under `Backend/test/`

**Acceptance criteria.** Each criterion must be testable.

1. A rate-limited response on any of the 6 limiters has the JSON body `{ "message": "<text>" }` with status 429. The login text says 15 minutes.
2. `POST /api/bookings/:id/work-done` on a `confirmed` booking returns 400 when `scheduled_start` is later today and in the future. No status change follows (`affectedRows` path untouched).
3. The same call succeeds when `scheduled_start` is in the past, and the status becomes `work_done`.
4. `npm test` passes in full on `swa_QF1_test`, and `node Backend/src/utils/money.js` passes.

**Required tests.**

- One test for criterion 2 and one for criterion 3. Use bookings seeded with a start time relative to the DB's `NOW()`: about 2 hours ahead on the same day, and about 1 hour past.
- One test that a limiter returns `message` on 429. The limiters skip when `NODE_ENV=test`, so test the limiter config directly, for example by exporting `makeLimiter`, or mount it on a tiny app with skip off. Choose the lightest way and say which in the handoff.

**Deliverables.** Commits on the branch, plus the handoff below.

**Business or policy constraints.**

- Q-E (DEC-008, approved default): a provider may mark a job done only from the booking's start time.
- This doesn't change the 48-hour confirmation window or any amount.

---

## Handoff (written by the owner)

- **Summary:**
  - **(a) Limiter key.** All 6 limiters now send `{ message }` instead of `{ error }`: the 4 in `authRoutes.js` `makeLimiter`, plus `bookingLimiter` and `contactLimiter`. The login text is now "Too many login attempts. Please try again in 15 minutes." Windows, limits and the other texts are unchanged. The frontend is untouched.
  - **(b) Mark as done.** In `loadBooking`, `DATE(br.scheduled_start) <= CURDATE() AS service_day_reached` becomes `br.scheduled_start <= NOW() AS start_reached`. That is the same Manila `NOW()` as `is_late` and `deposit_overdue`.
    - The grep found one reader, `markWorkDone`. `service_day_reached` was never sent to the client.
    - The 400 text is now "You can mark the job done from the booking's start time."
    - The `transition(...)` / `affectedRows` path is unchanged.
- **Files modified:**
  - `Backend/src/routes/authRoutes.js`
  - `Backend/src/routes/bookingRoutes.js`
  - `Backend/src/routes/contactRoutes.js`
  - `Backend/src/models/bookingModel.js`
  - new: `Backend/test/qf1-limits-and-done.test.js`
- **Tests performed, with the exact commands and results:**
  - `cd Backend && npm test` on `swa_qf1_test`: **40/40 pass**. That is the 37 existing tests plus 3 new ones.
  - `node Backend/src/utils/money.js`: "all checks passed".
  - New tests:
    1. *Refused later the same day.* The booking is `confirmed` and starts at `LEAST(NOW() + 2h, today 23:59:59)`. A precondition asserts that the start is today and in the future. The test expects 400 with the new text, `status` still `confirmed` and `work_done_at` NULL. This is criterion 2.
    2. *Allowed after the start.* The start is `NOW() - 1h`. The test expects 200, `status = work_done` and `work_done_at` set. This is criterion 3.
    3. *All 6 limiters.* For each limiter, the test sends `max` POSTs, none of which may get a 429. Request `max+1` must get 429 with a body that deep-equals `{ message: "<exact text>" }`. This is criterion 1.
  - **How the limiter test works (lightest option, no source change):** the limiters' `skip` reads `NODE_ENV` per request. The test sets `NODE_ENV=development` for its own body only and restores `test` in `finally`. So it hits the real mounted limiters with their real limits.
    - It is safe because each test file runs in its own process, and nothing else reads `NODE_ENV` per request (checked by grep).
    - `makeLimiter` is not exported, and no test-only hooks were added.
  - **Negative control:** after committing, I ran `git checkout main -- <the 4 sources>` and then `npm test`.
    - The new before-start test failed (`actual: 200, expected: 400`).
    - The limiter test failed (`actual: { error: 'Too many login attempts. Please try again later.' }`).
    - The after-start test still passed, which is expected.
    - I then ran `git checkout HEAD -- <files>`. The tree is clean.
- **Outstanding issues:**
  - The brief says `POST /api/bookings/:id/work-done`, but the route is `PATCH` (`bookingRoutes.js:35`). The tests use PATCH. No route change was made.
  - The before-start test caps the start at 23:59:59 so it stays on the same day. As a result it fails only if it runs in the last second of a Manila day.
  - **Environment note, not code:** the first `npm test` failed with `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`. The local MySQL server had lost its `caching_sha2_password` cache, probably because it restarted. One TLS login with `swa_test` fixed it. The script I used for that login is in my scratchpad and is not in the repo. Anyone who hits this can fix it the same way, by logging in once with `mysql --ssl-mode=REQUIRED -u swa_test -p`.
- **Decisions requiring approval (architecture or business):** none. Q-E's start-time rule is the approved default (DEC-008). Per §5.8 it is still marked as a default, not a confirmed decision.
- **New dependencies:** none.
- **Commits and branch:** `s1/QF1-limits-and-done-time`. Code and tests are in `38c472e`. This handoff is in the next commit.
- **Recommended next steps:** Quentin runs QA. After merge, close the HOST7 429 item and the UI1 "Mark as done too early" item in TASKS §9.

---

## QA verdict: PASS

**Reviewer:** Quentin, 2026-12-10. Branch `s1/QF1-limits-and-done-time` at 3cae959, worktree `.claude/worktrees/QF1`, test database `swa_qf1_test`. I read the diff against main and changed no source files.

**Commands and results**

| Check | Result |
|---|---|
| `cd Backend && npm test`, my own run | 40/40 pass (37 existing + 3 QF1) |
| `node Backend/src/utils/money.js` | all checks passed |
| Negative control: `git checkout main --` the 4 source files, then `npm test` | 38 pass, 2 fail. Before-start test: actual 200, expected 400. Limiter test: actual `{ error: "Too many login attempts. Please try again later." }`. The after-start test still passes, as expected. Restored with `git checkout HEAD --`; tree clean. |
| My own probe (temporary test file, deleted, never committed) | 42/42 pass; details below |

**Criteria**

1. **Pass.** All 6 limiters (4 in `makeLimiter`, `bookingLimiter`, `contactLimiter`) now use `{ message }`. The test sends `max` requests per limiter with none refused, then checks request `max+1` is 429 with a body that deep-equals `{ message: "<text>" }`. The login text is "Too many login attempts. Please try again in 15 minutes." Windows and limits are unchanged in the diff. My probe on the real login route: 5 bad logins give 400 "Invalid email or password", and the 6th gives 429 `application/json` with `Retry-After: 900` and `RateLimit-Limit: 5`. A grep found no other `rateLimit` user in `Backend/`, and `LoginForm.jsx:56` reads `data.message`.
2. **Pass.** A confirmed booking that starts later today gets 400 with the new text, status stays `confirmed` and `work_done_at` stays NULL. My probe: a start at NOW()+1 minute, NOW()+30 seconds and tomorrow 00:00 all give 400 and stay `confirmed`.
3. **Pass.** A start at NOW()-1 hour gives 200, status `work_done` and `work_done_at` set. My probe: a start at NOW()-1 second, today 00:00 and 3 days ago all give 200 and `work_done`. The today-00:00 case was the old "service day reached" window. It is still allowed because that time is already past.
4. **Pass.** Full suite and money self-check as in the table.

**Other checks**

- `service_day_reached` has no other reader in the repo. `loadBooking` is the only place it was defined. The SQL `NOW()` is the same Manila clock (`SET time_zone = '+08:00'`) that `is_late` and `deposit_overdue` use.
- The `transition(...)` conditional UPDATE and its `affectedRows` check are untouched. The other gates still hold in my probe:
  - The client calling work-done gets 403 and nothing changes.
  - An on-hold booking gets 400 and nothing changes.
  - A second call on a `work_done` booking gets 400.
- Diff scope: only the 4 locked source files, the new test and the handoff. No frontend, no money math, no migration, no new dependency.
- **NODE_ENV toggle in the limiter test: acceptable.**
  - The 3 limiter `skip` lambdas read `NODE_ENV` on every request. The test sets `development` only inside its own body and restores `test` in `finally`.
  - No other source file reads `NODE_ENV` per request. `app.js:44` (`isProduction`) is read once at import, and the other uses are in the harness.
  - Each test file runs in its own process (`node --test`), so the toggle cannot leak into other files.
  - The test posts `{}` to real handlers. They answer with 4xx validation errors, so nothing is written or emailed.
  - This is less invasive than adding a test-only export.

**Defects:** none.

**Notes (not blockers)**

- The before-start test caps the start at 23:59:59, so it fails only in the last second of a Manila day. The owner said so, and I accept it.
- `Backend/test/README.md` says "Rate limiters are skipped when `NODE_ENV=test`". That is still true. The owner may add one line about the QF1 toggle (optional).
- The `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` note in the handoff is a local MySQL cache issue, not code. My run did not hit it.
- Not tested: how the 429 text looks in a browser. The frontend is untouched and out of scope.

---

## QF post-deploy check

**Checker:** Quentin, 2026-12-10, after Adrian pushed 1876fc7..7945861 (QF1 + QF2). Read-only against https://worksforyou.onrender.com: GET requests, plus 6 failed logins with one made-up email. No real account, no token, no writes, no Mark-as-done.

**Result: PASS**

| # | Check | Result |
|---|---|---|
| 1 | New bundle served | The home page served `main.f14f1124.js` for the first 46 s of my watch, then `main.5fb2d7b5.js` at about 62 s. The new file serves 200 as JavaScript, 347,765 bytes. The old name now returns the single-page app's HTML, as before. |
| 1 | "My Profile" in the admin navbar code | Yes. The bundle holds the three admin items in order: `Link to="/admin"` "Admin Dashboard", `Link to="/admin/messages"` "Message Logs", `Link to="/profile" onClick=…` "My Profile", then the Logout button. |
| 2 | Site and API respond | `/`, `/admin`, `/profile` and `/api/health` return 200 (health body `{"message":"API is healthy"}`). `/api/services/browse` returns 200 with the services list, and `/api/services/categories` returns 200 with categories, so the app still reads `swa_live`. |
| 2 | Protected routes still need a token | `/api/auth/me`, `/api/admin/pending-users`, `/api/admin/message-logs`, `/api/bookings/client` and `/api/bookings/provider` all return 401. |
| 3 | Login limiter | Logins 1 to 5 returned 400 `{"message":"Invalid email or password"}`. Login 6 returned **429**, `application/json; charset=utf-8`, `Retry-After: 899`, `RateLimit-Limit: 5`, body `{"message":"Too many login attempts. Please try again in 15 minutes."}`. The body uses the `message` key and has the new 15-minute text. |

**Side effect to know about:** the limiter counts per client address. My 6 failed logins mean the address I ran this from cannot log in on the live site for about 15 minutes (until about 15 minutes after the 6th attempt). If Lorenzo is on the same network address as this computer, a sign-in from here will show the new 429 message until then. The made-up email does not exist, so no account was touched or locked.

**Not covered:** a signed-in admin seeing "My Profile" in a browser on the live site (the same navbar was checked in a browser locally under QF2), and Mark as done on live (the QF1 tests cover it, and I did not touch live bookings).
