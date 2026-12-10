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
