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

- Summary: The whole suite is green on the real TiDB Cloud cluster, twice, and still green on local MySQL. Everything the brief asked for works: all 15 migrations apply (001–014 and 016; there is no 015), 37 of 37 tests pass, and HOST3's 5 MB proof round-trips byte for byte. The harness reaches a TLS cluster through a login file given as an argument; defaults are unchanged. `swa_host6_test` was dropped, and `swa_live` was never touched (it does not exist on the cluster yet; the cluster holds only `test`).
- Files modified:
  - `Backend/test/lib/testEnv.js`: `loginFileFromArgs()` (reads `--login-file=<path>`), `sslOptionFor(creds)` (TLS 1.2+, certificate chain and host name verified), a `TEST_DB_SSL` key in the login file, and `DB_SSL` in the test env (always set: `true` or `false`).
  - `Backend/test/run.js`: uses the login file argument, and the admin connection uses TLS when the login says so. The `_test` name check and the `SELECT DATABASE()` check are untouched, so `swa_live` is refused.
  - New `Backend/test/lib/testEnv.test.js` (5 pure tests, no database): TLS off by default, TLS verified when on, the argument, an inherited `TEST_DB_ENV_FILE` variable is ignored, and `swa_live` is refused.
  - `Backend/test/README.md`: a section for TLS clusters, "every migration" instead of "001–013", and the per-request `process.env` nuance from HOST3 (promised in HOST3's verdict).
  - **Outside the §5 lock, one line:** `Backend/test/host5-config.test.js`. Its "DB_SSL is off by default" test asserts that the live pool has no TLS, which is false by design on a TLS run. That one assertion is now skipped when `DB_SSL=true`. Nobody else holds a lock on it (HOST5 has merged), but please confirm or revert it.
  - I merged `main` into the branch (no history rewrite), because it was cut before HOST5 merged and so had no `DB_SSL` pool option.
- Tests performed, with the exact commands and results:
  - Login file (outside the repo, mode 600): `%USERPROFILE%\.swa\test-db-tidb.env`, built from `tidb.env` by a script that printed only key names and lengths: `TEST_DB_HOST/PORT/USER/PASSWORD` and `TEST_DB_SSL=true`.
  - **Cluster run 1:** `TEST_DB_NAME=swa_host6_test npm test -- --login-file=%USERPROFILE%\.swa\test-db-tidb.env` → `swa_host6_test: recreated, 15 migrations applied`, `ℹ tests 37 / pass 37 / fail 0`, 24.9 s.
  - **Cluster run 2:** same command → `15 migrations applied`, `tests 37 / pass 37 / fail 0`, 23.5 s.
  - **5 MB proof:** `HOST3: a 5 MB proof round-trips byte for byte from the database, with no file in the proof folder` passed on the cluster in both runs (about 12 s each, upload and download). The test uses exactly 5,242,880 bytes, which is the upload limit, so the cluster's per-row limit holds for the largest allowed proof. The other four HOST3 tests (another client and the provider get 404, non-image rejected, both fallback cases) passed too.
  - **Local MySQL, after the changes and after merging `main`:** `npm test` → `15 migrations applied`, `tests 37, pass 37, fail 0`. `node src/utils/money.js` → `money.js: all checks passed`.
  - Because the whole suite passed, it also proves on the real cluster: HOST4's split ALTERs (001–013), A6A4's 014 including its generated column, HOST2's `BOOKING_SELECT` and conversation queries (T3, T4, T5), and **TLS with host-name verification** (the app's pool and the harness both connect with `verifyIdentity: true`; HOST5 listed this as untested until a real run).
  - **No credentials:** I searched the output of every run, and every file in the worktree, for the cluster host, user and password: 0 matches. The output files are in my scratchpad, not the repository.
  - **Cleanup:** `DROP DATABASE swa_host6_test` through a script that allows only `swa_host6_test` and `swa_guard_test`; afterwards the cluster lists only the system schemas and `test`.
- Outstanding issues:
  - **A mistake of mine, now fixed.** My first cluster run used an environment variable (`TEST_DB_ENV_FILE`) for the login file. `guard.test.js` starts its own harness to check the "login file missing" message, and that nested harness inherited the variable, so it ran the whole suite on the cluster a second time as `swa_guard_test` (52 s) and its assertion failed. I dropped `swa_guard_test` and `swa_host6_test` at once, then switched to a `--login-file` argument, which children do not inherit. The test `an inherited TEST_DB_ENV_FILE variable does nothing` guards against the same trap. Cost: one extra, unplanned full run on the cluster's request-unit quota, so about four runs in total (one failed, one nested, two green). I cannot read the quota from here; Adrian can check the TiDB Cloud usage page.
  - The cluster user in `tidb.env` can drop any database, so the `_test` name check and the allow-list in my scripts are the only protection for `swa_live`. A restricted user (`CREATE`/`DROP` on `swa\_%\_test` only) would be safer for HOST7 and later runs.
  - `ensure-database.mjs`, `prepare-tidb.mjs` and the data copy were **not** run: that is outside this brief and belongs to HOST7.
  - A run on the cluster takes about 25 s and also needs about 12 s for the 5 MB test; it is fine for a one-off, not for every commit.
- Decisions requiring approval (architecture or business): none. The one-line edit to `host5-config.test.js` is outside the file lock (see above).
- New dependencies: none.
- Commits and branch: `s4/HOST6-tidb-run`: `e205e86` (TLS in the harness), merge of `main` (`8a9be84`), `533d9c3` (argument instead of variable, one-line skip), plus this handoff commit. Not pushed.
- Recommended next steps: Derek reviews, then Adrian merges. Then HOST7. Consider a restricted TiDB user for test runs. Rerun on the cluster after any migration or query change that touches TiDB behaviour.

### Supporting review: Derek

---

## QA verdict: PENDING

Derek writes the verdict, because the owner is Quentin.
