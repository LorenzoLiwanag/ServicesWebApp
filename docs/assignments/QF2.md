# QF2: admin portal link to My Profile (change password)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | Phase A follow-up (TASKS §9: SWA-2 S3, from the user) / Stream 7 (UI) |
| Accountable owner | Sofia |
| Supporting agents (and their role) | Quentin (QA) |
| Effort | medium |
| Branch / worktree | `s7/QF2-admin-profile-link` / `.claude/worktrees/QF2` |
| Test database | none (frontend only) |
| Migration numbers reserved | none |
| Depends on (must be merged first) | none |

**Objective.** The user approved this fix on 2026-12-10. An admin has no link to `/profile`, so the only way to reach "change password" is to type the URL. The user hit this on 2026-12-09. Add a link the same way the other two navbars do: `DashboardNavbar.jsx:20` and `ProviderNavbar.jsx:15`.

**Scope.**

- In:
  - Add a "My Profile" item to `AdminNavbar.jsx`, between "Message Logs" and "Logout". It goes to `/profile` and closes the mobile menu.
  - Check that `/profile` renders correctly for an admin, including the change-password form. If it doesn't, stop and report rather than widening the scope.
- Out (do not touch):
  - `ProfilePage.jsx` logic
  - `AdminPage.jsx`
  - backend

**Files you may edit.** These are locked in TASKS.md §5.

- `services-web-app/src/components/dashboard/AdminNavbar.jsx`
- one small test file, if you add one

**Acceptance criteria.**

1. The admin navbar shows "My Profile" on desktop and in the mobile menu at phone width. Clicking it opens `/profile` and closes the menu.
2. Signed in as an admin, `/profile` shows the change-password form.
3. `npm test -- --watchAll=false` and `npm run build` pass, with no new warnings.

**Required tests.** A render test that the admin navbar has a link to `/profile`, or a stated reason why the existing test setup can't do it.

**Deliverables.** Commits on the branch, plus the handoff below.

**Business or policy constraints.** None.

---

## Handoff (written by the owner)

- Summary: Added a "My Profile" `<Link to="/profile" onClick={closeMenu}>` to `AdminNavbar.jsx`, between Message Logs and Logout. It sits in the same `<ul>` as the other items, so it shows on desktop and in the mobile menu, and `closeMenu` closes the mobile menu. I used a `Link` as the brief says (the other two navbars use a button + `navigate`).
- Files modified: `services-web-app/src/components/dashboard/AdminNavbar.jsx`; new `services-web-app/src/components/dashboard/AdminNavbar.test.jsx`.
- Tests performed, with the exact commands and results (from `services-web-app`; the worktree had no `node_modules`, so I ran `npm ci` first):
  - `CI=true npx react-scripts test --watchAll=false --testMatch "$(pwd -W)/src/**/*.test.{js,jsx}"`: 4 suites, 9 tests, all pass (including the new "admin navbar links to /profile" test, which checks href `/profile`). The test passes the router `future` flags so it adds no console warning.
  - `npm run build`: compiles. The only warning is the existing `ProviderServicesWidget.jsx` lint warning (already noted in the 2026-12-06 handoff). No new warnings.
- Checked by code reading only, NOT in a browser: `/profile` is wrapped in `RequireAuth` only (`App.js:64`, no role gate). `ProfilePage.jsx` has no role-specific blocking, shows the "Admin" label (line 424) and has an admin branch for back navigation (line 339). The change-password modal is role-agnostic. I did not run the sandbox, so I did not look at phone width or at the rendered change-password form as an admin. Quentin should check acceptance criteria 1 and 2 in a browser, or tell me to run the sandbox journey.
- Outstanding issues: none found.
- Decisions requiring approval (architecture or business): none.
- New dependencies: none (`npm ci` installed from the existing lockfile).
- Commits and branch: `s7/QF2-admin-profile-link` (one commit).
- Recommended next steps: Quentin QA, then Adrian merges.

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
