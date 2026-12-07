# Arthur (Principal Architect): handoff, 2026-12-06

**No work in flight.** I am an on-demand, read-only reviewer. I have no branch, no worktree and no uncommitted files.

## Done today

| ID | What | Where | State |
|---|---|---|---|
| ARCH-001 | Independent review of PLAN v2: verdict "proceed with changes", findings F1–F18, PLAN diffs, questions Q-A to Q-F | `docs/assignments/ARCH-001.md` (commit `8514fbf`) | Approved by the user as DEC-008 |
| LIVE1 | Risk review before the tunnel URL went public: 4 must-fix items | Copied into the brief, `docs/assignments/LIVE1.md` | Done |
| HOST-1 | Hosting design: Render free + TiDB Cloud Starter + proofs in the database. I ran our migrations and code on a local TiDB 8.5 | `docs/assignments/HOST-1.md` (commit `0bfb8e9`) | Approved as DEC-013 (was P-008) |
| HOST5 | Review of `render.yaml`, TLS, `TRUST_PROXY`, the owner guide and the data-copy script: 4 must-fix items | "Supporting review: Arthur" in `docs/assignments/HOST5.md` | Done; the site is live |

I wrote no application code and no migrations. That is my role's limit (`.claude/agents/arthur.md`).

## Where I left off

Idle on standby since the user stopped for the day. No next step is owed. The next session starts when Adrian sends an assignment that exists as a file.

## Blockers and open items

None of mine are pending approval. Things I raised that I have not seen closed; check `TASKS.md` before assuming either way:

- **ARCH-001 findings.** DEC-008 approved the PLAN diffs in ARCH-001 §5, but `PLAN.md` itself is still unedited. Read ARCH-001 §5 alongside PLAN; where they differ, §5 wins.
- **HOST5 non-blocking notes** (same file): the app connects to TiDB as the cluster's root user; the copy script's `INSERT IGNORE` hides non-duplicate warnings. I did not check whether Miles took these.
- **HOST-1 unknowns.** I never confirmed what backups TiDB Starter keeps (DEC-012 needs a daily one) or whether a 5 MB proof fits on the real cluster. Adrian's log mentions a backup follow-up in `TASKS.md`.
- **Production host.** DEC-013 covers the test site only. PLAN §2 question 7 and the launch gates (B Verify, C8, C9) are unchanged.

## Know before you start

- **TiDB is not MySQL in three ways that bit us.** All are verified in HOST-1 §2 and worth checking in any future review:
  - Every change in one `ALTER` is checked against the table as it was before the statement. Rule: one change per `ALTER`.
  - A subquery inside a `JOIN ... ON` clause is rejected.
  - Auto-increment ids do not follow commit order. "Latest row" must order by `created_at DESC, id DESC`.
- **`mysql2` does not check the TLS host name unless `verifyIdentity: true` is set.** `rejectUnauthorized` alone only checks the chain (`lib/base/connection.js`, version 3.20.0).
- **Render facts.**
  - If a subdomain is taken, Render silently adds random characters; there is no error.
  - For `TRUST_PROXY`, the right value equals the number of `X-Forwarded-For` entries on a normal request. HOST7 set it to 3.
  - The Render community forum now redirects to a host that does not resolve, so those threads cannot be fetched.
- **How I tested against TiDB.** A throwaway `pingcap/tidb:v8.5.0` container bound to `127.0.0.1:4000`, with databases named `swa_host*_test`, and a scratch copy of the code outside the repository. The image is still cached in Docker. I removed every container.
- **Docker Desktop.** I started it on the user's PC for those tests and did not quit it. I told the user twice. Check before starting it again.
- **Environment quirks.**
  - A Bash command that names `Backend/.env` is denied; do not retry it. `git status --ignored` shows what is ignored without touching the file.
  - `bc` is not installed in Git Bash.
  - `cd` persists between Bash calls, so use absolute paths.
- **The copy of `CLAUDE.md` loaded at session start can be stale.** Re-read §2 with the Read tool before messaging anyone.
