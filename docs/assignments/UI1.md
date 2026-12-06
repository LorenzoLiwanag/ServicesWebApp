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

- Summary:
- Files modified:
- Tests performed:
- Outstanding issues:
- New dependencies:
- Commits and branch:

---

## QA verdict: PENDING
