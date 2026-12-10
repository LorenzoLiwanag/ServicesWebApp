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

## QA verdict: PASS

**Reviewer:** Quentin, 2026-12-10. Branch `s7/QF2-admin-profile-link` at 22e757d, worktree `.claude/worktrees/QF2`. I changed no source files.

**What I ran**

- Diff since the branch point (1b7d1e0): one `<li><Link to="/profile" onClick={closeMenu}>My Profile</Link></li>` in `AdminNavbar.jsx` between Message Logs and Logout, plus the new test file. Nothing else in `services-web-app/`.
- I rebuilt the frontend from this commit, then served it from the real app. The Backend serves `services-web-app/build` on the same origin, so I started it on port 3000 against my own `swa_qf2_test` database (a scratch script using the test login and a seeded admin, `NODE_ENV=test`, name guard checked). I drove it with headless Chrome (playwright-core installed only in my scratchpad, not in the repo). The server is stopped and the tree is clean.
- The browser journey logged in through the real `/login` form as an admin with no console errors or warnings in any of the 3 sessions.

**Criteria**

1. **Pass.**
   - *Desktop, 1280 wide:* the navbar shows "ADMIN DASHBOARD, MESSAGE LOGS, MY PROFILE, LOGOUT" in that order. Clicking My Profile goes to `/profile`.
   - *Phone, 390 and 360 wide:*
     - The menu is closed behind the toggle at first.
     - After the toggle opens it (`aria-expanded=true`), "MY PROFILE" is listed between Message Logs and Logout.
     - Clicking it goes to `/profile`.
     - Going back to `/admin` shows the menu closed (`aria-expanded=false`).
   - Caveat on "closes the menu": the `/profile` page has no admin navbar, so the menu is gone as soon as the route changes. I could not watch it close on the same page. The `onClick={closeMenu}` is the same as on the other links in that navbar.
2. **Pass.**
   - Signed in as an admin, `/profile` shows "My Profile" with name, email, the "ADMIN" badge and a Password field.
   - The Change Password button is disabled until "Edit Profile" is clicked. That is the existing behaviour for every role, not a QF2 effect.
   - After Edit Profile, the Change Password dialog opens. I entered the seeded password and the dialog moved on to step 2, showing the New Password and Confirm fields.
   - I did not submit a new password.
3. **Pass.**
   - `npm test -- --watchAll=false` equivalent (`CI=true npx react-scripts test --watchAll=false --testMatch ...`): 4 suites, 9 tests, all pass, including `admin navbar links to /profile`.
   - `npm run build`: compiles. The only warning is the existing `ProviderServicesWidget.jsx:187` react-hooks/exhaustive-deps, so there are no new warnings.
   - Backend suite on my own `swa_qf2_test`: 37/37 pass. This is a baseline check; the branch has no backend change.

**Defects:** none.

**Notes (not blockers)**

- Admin Dashboard and Message Logs are the only other admin pages with this navbar. Neither was changed.
- Back on `/profile`, the admin's "Back" button goes to `/admin` through the existing role branch. I saw "BACK" in the bar but did not click it.
- Not tested: the live site (nothing is deployed from this branch), and an actual password change as admin. Adrian reports Lorenzo changed his password there on 2026-12-09, and I only ran the first step of the dialog locally.
