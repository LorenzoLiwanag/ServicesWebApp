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

- Summary:
- Files modified:
- Tests performed, with the exact commands and results:
- Outstanding issues:
- Decisions requiring approval (architecture or business):
- New dependencies:
- Commits and branch:
- Recommended next steps:

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
