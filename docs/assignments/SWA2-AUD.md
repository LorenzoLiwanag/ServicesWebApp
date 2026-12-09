# SWA2-AUD: npm audit review and safe fixes

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | SWA-2 step 4 (ORCA brief, item 4) / Stream 2 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Quentin (verification); Derek is consulted if a backend item touches auth or crypto |
| Effort | high |
| Branch / worktree | `s2/SWA2-AUD-npm-audit` / `.claude/worktrees/SWA2-AUD` |
| Test database | `swa_swa2_aud_test` (local) |
| Depends on | none |

**Objective.** List every `npm audit` warning in `Backend/` and `services-web-app/`, judge which ones actually affect the live site, and apply only the safe, non-breaking fixes. Propose the rest.

The Render build log from 2026-12-06 showed:
- backend: 8 warnings (1 moderate, 6 high, 1 critical);
- frontend: 95 warnings (5 low, 49 moderate, 37 high, 4 critical).

**Scope.**
- In:
  - `npm audit --json` in both folders. Write a table in the handoff for each package: package, severity, advisory, whether it is a runtime or build/dev-only dependency, whether it reaches the live site (the server code, or the browser bundle), the fix available, and whether that fix is breaking.
  - Apply `npm audit fix` only. **Never `--force`.** Change no major versions, and make no manual version edits beyond what `npm audit fix` does.
  - After the fixes:
    - backend `npm test` (local `_test` DB), frontend `npm test -- --watchAll=false` and `npm run build`;
    - `node Backend/src/utils/money.js`;
    - `npm ci` in both folders with Node 24 and npm 11 (Render uses `NODE_VERSION=24`), so the lockfiles still install.
  - For each remaining warning, propose one of: upgrade, override, replace, accept (and why), or deferred to F1 (the Vite migration replaces `react-scripts`, which pulls in most of the frontend warnings).
- Out:
  - Major upgrades.
  - `npm audit fix --force`.
  - New dependencies.
  - Pushing: a push redeploys the live site and needs the user's OK, which Adrian asks for.

**Acceptance criteria.**
1. The handoff has the full table, and the counts before and after for both folders.
2. Every test, the build and the money check pass after the fixes. `npm ci` works on Node 24.
3. Only lockfiles change, plus `package.json` where `npm audit fix` itself changes it. The diff is listed.
4. The remaining warnings each have a recommendation. Anything that reaches the live site and is high or critical is called out first.

---

## Handoff (written by the owner)

---

## QA verdict: PENDING
