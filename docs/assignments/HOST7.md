# HOST7: Go live on Render (data move, push support, first-deploy checks)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-011/012/013 / HOST-1 §6 and §7 / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Quentin checks the deployed site. Adrian pushes to GitHub and guides the user |
| Effort | high |
| Branch / worktree | `s10/HOST7-go-live` / `.claude/worktrees/HOST7` (for the guide fix only). The data steps run from the main checkout |
| Test database | none. **This touches `swa_staging` (source) and `swa_live` on TiDB (target)** |
| Migration numbers reserved | none |
| Depends on (must be merged first) | HOST5 (merged). HOST6 (the TiDB suite run) must pass before step 3 |

**Objective.** The site runs on Render at a permanent URL with all current test data, and the local tunnel site keeps working until then.

**Steps.**
1. **Guide fix (Quentin's note).** `deploy/render/README.md` Part 1 says `tidb.env` is created with blank lines, but the file already exists and holds working credentials (verified). Reword steps 4–7 to "already done; skip". Commit on your branch. I'll merge it.
2. **Local site on current main.** Back up `swa_staging` with your backup script. Run Derek's duplicate check (in A6A4.md, with `IS NOT NULL`). Migrate `swa_staging` to 014 and 016 as the `swa_staging` user. Then restart the local tunnel site from the main checkout and reply with the new URL. Proof uploads now go into the database; old proofs still open through the disk fallback.
3. **After my go (HOST6 pass):** run `prepare-tidb.mjs`, then `copy-staging-to-tidb.mjs --proofs <main checkout uploads/payment-proofs>`. Report counts only: rows per table, and proofs copied.
4. **After the user's Render deploy:**
   - Smoke test through the `onrender.com` URL: home, `/admin`, `/api/health`, the admin login, and an old proof opening.
   - Read the `LOG_XFF_COUNT` log and set `TRUST_PROXY`.
   - Tell me what to put in UptimeRobot.
- Out (do not touch): any real sign-up (the user does them), pushing (Adrian does it), and printing any secret, email or proof path.

**Acceptance criteria.**
1. The Render URL serves the site with the same users, services and bookings as `swa_staging`.
2. The admin login from `staging-admin.txt` works there.
3. An old proof opens.
4. `TRUST_PROXY` is set from evidence.

---

## Handoff (written by the owner)

- Summary:
- Tests performed:
- Outstanding issues:

---

## QA verdict: PENDING
