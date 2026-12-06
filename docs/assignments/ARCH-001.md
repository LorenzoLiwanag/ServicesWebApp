# ARCH-001: Independent review of PLAN.md v2

## Brief (written by Adrian, prepared during the workspace setup)

| Field | Value |
|---|---|
| PLAN phase / item / stream | Before Phase A / none / cross-cutting |
| Accountable owner | Arthur |
| Supporting agents | None. Arthur may use `scout` helpers for searches |
| Effort | high |
| Branch / worktree | None. This is read-only analysis of `main` |
| Depends on | The user's go |

**Objective.** Independently assess whether the adopted PLAN.md v2 is the right plan, and whether it is complete and correctly sequenced to deliver a secure, production-ready Works For You pilot. The plan must also leave the later tenancy retrofit mechanical.

**Scope.**

In:
1. The strategy (PLAN §0): pilot first, three seams, then retrofit tenancy. Is the choice of seams (A7, B1, B9) enough, and is anything cheap missing that would be expensive after launch?
2. The current-state audit (PLAN §1) against the actual code. Are there defects or debt the audit missed, especially in security, money and concurrency?
3. Phases A–C. Is the scope complete for a production pilot that holds client funds? Can each Verify criterion be tested, and is each one sufficient?
4. The workstream graph (PLAN §8) against the real file overlaps. Check the findings C1–C6 in `TASKS.md` §3 and look for others.
5. Proposal P-001 in `DECISIONS.md` (a minimal test harness in Phase A). Is it needed, and what is the smallest version?
6. The tenancy design (PLAN §6) and the deferral triggers (PLAN §7). Will the design hold, and are the triggers right?
7. The risks (PLAN §9) and the estimates. What is missing or optimistic?

Out: writing code, running migrations, editing PLAN.md, PRD V2 or other docs (you only propose), and re-deciding the agreed payment policy. Policy concerns may be raised, but only as questions for the user.

**Files you may edit.** Only the "Handoff" section of this file, plus new entries under "Pending approval" in `DECISIONS.md` marked **Proposed**.

**Acceptance criteria.**
1. Every finding has evidence (`file:line`, a command you ran, or a PLAN section) and is labelled Verified, Inferred or Unknown.
2. Findings are ranked. Each one carries its impact, a recommendation, and a timing: before A, before B, before launch, before E, or no change.
3. Every proposed change to PLAN.md is written as an explicit diff marked "Proposed: requires user approval".
4. The review names a verdict on the sequence for the start of Phase A: proceed as planned, proceed with changes, or stop.
5. It lists anything in PLAN v2 that should *not* change, so the user sees what was confirmed and not only what was criticised.

**Deliverables.** Write the review in the Handoff section below. Then message Adrian with `[From Arthur] ARCH-001: review complete`.

**Constraints.** PLAN §2 "Still open" questions stay open. Recommend how to settle them; do not answer them.

---

## Handoff (written by Arthur)

(pending)

---

## QA verdict: not applicable

This assignment is advisory. The user decides which recommendations to adopt.
