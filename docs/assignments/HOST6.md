# HOST6: Test suite on the real TiDB Cloud cluster (HOST-1 item 7)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-013 / HOST-1 §7 item 7 / Stream 4 |
| Accountable owner | Quentin |
| Supporting agents (and their role) | Derek reviews |
| Effort | high |
| Branch / worktree | `s4/HOST6-tidb-run` / `.claude/worktrees/HOST6`, from `main` **after HOST3 merges**. Adrian creates it |
| Test database | `swa_host6_test` **on the TiDB Cloud cluster**. Credentials are in `%USERPROFILE%\.swa\tidb.env` (`TIDB_*`). TLS is required. Never print them |
| Migration numbers reserved | none |
| Depends on (must be merged first) | HOST3 (migration 016) |

**Objective.** Prove, before anyone deploys, that the whole suite and a 5 MB proof work on the real free cluster.

**Scope.**
- In:
  1. Let the harness reach the cluster over TLS through environment overrides only, for example `TEST_DB_SSL=true` read from an env file you choose. Defaults stay unchanged, so local MySQL runs work exactly as before. The `_test` guard and the `SELECT DATABASE()` check must still apply.
  2. Run `npm test` against `swa_host6_test` on the cluster: all migrations 001–016 apply, and every test passes. Run it twice.
  3. Check that a 5 MB proof round-trips on the cluster, which tests the row-size limit (HOST3's test may already cover this).
  4. Drop `swa_host6_test` at the end. **Never touch `swa_live`.**
- Out (do not touch): application code, migrations, and `swa_live`.

**Files you may edit.** These are locked in TASKS.md §5: `Backend/test/lib/**`, `Backend/test/run.js` and `Backend/test/README.md`.

**Acceptance criteria.**
1. The suite is green twice on TiDB Cloud, and still green on local MySQL.
2. The 5 MB proof works.
3. No credentials appear in the output or the repository.
4. The test database is dropped afterwards.

**Required tests.** As above, with the output in the handoff. Keep the request-unit usage small, because the cluster has a monthly quota.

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

### Supporting review: Derek

---

## QA verdict: PENDING

Derek writes the verdict, because the owner is Quentin.
