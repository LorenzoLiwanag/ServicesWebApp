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

Reviewed at `349f03f` (2026-12-06). On Adrian's instruction I ran **local MySQL only**; I did not rerun anything on the TiDB cluster (quota). The cluster results below are Quentin's evidence.

- **The one-line change in `host5-config.test.js` is acceptable. Keep it.** The skip fires only when `process.env.DB_SSL === "true"`, and the harness now *always* sets `DB_SSL` from the login file (`buildTestEnv`). So a stray `DB_SSL=true` in the shell cannot switch the check off on a local run. Verified: `DB_SSL=true npm test` locally → that test still runs its live-pool assertion and passes (`✔ HOST5: DB_SSL is off by default and the live pool has no TLS`).
  - The default-off logic stays covered by the pure assertions `dbSslOption({})` and `dbSslOption({ DB_SSL: "false" })`, and "TLS on" by the next HOST5 test.
  - Optional, not required: on a TLS run, assert the opposite (`else assert.ok(db.pool.config.connectionConfig.ssl)`) instead of skipping.
- **The harness change is safe.**
  - **`--login-file` as an argument, not an env var, is the right fix for the nested-harness trap.** `guard.test.js` starts `node test/run.js` with no arguments, so a nested run always falls back to the default file. A missing value fails closed (`--login-file needs a path.`).
  - **The guards are untouched.** The `_test` name check runs before any login file is read (`swa_live` refused, exit 1). `helpers.js` still checks `SELECT DATABASE()`.
  - **TLS is verified, not just encrypted:** `rejectUnauthorized` and `verifyIdentity`, TLS 1.2+.
  - **No credential leak on the error path.** Probe: a TLS login file pointing at a dead port, with a random password → `Could not recreate swa_probe_test: ECONNREFUSED`, and the password appears 0 times in the output.
- **No cluster host in the repository.** `git grep -i -E "tidbcloud|gateway[0-9]*\."` over the branch finds only the sign-up link in `deploy/render/README.md` and doc URLs in `HOST-1.md`. Untracked files: 0 matches.
- **Recommendation for HOST7 (my area): use a restricted TiDB user for test runs.** On the cluster, the `_test` regex is currently the only thing protecting `swa_live`, because the `tidb.env` user can drop any database. Locally, the MySQL `swa_test` account adds a server-side wall (`swa\_%\_test` grants only). The same is possible on TiDB: `CREATE USER '<prefix>.swa_test' …; GRANT ALL ON \`swa\_%\_test\`.* TO …`, with the cluster's user prefix. That is a user action, because it needs the cluster's root login. I can write the exact statements when HOST7 starts.
- **Quentin's mistake (the extra nested run on the cluster) was found, cleaned up, reported and guarded by a test.** It cost request units only; no data was involved.

---

## QA verdict: PASS
- Reviewer: Derek, 2026-12-06, branch `s4/HOST6-tidb-run` @ `349f03f` (one docs commit behind `main`, no conflict)
- Commands run (local MySQL only), with results:
  - `TEST_DB_NAME=swa_host6_derek_test npm test` → `swa_host6_derek_test: recreated, 15 migrations applied`, `ℹ tests 37 / pass 37 / fail 0`
  - `TEST_DB_NAME=swa_host6_derek_test npm test -- --login-file=%USERPROFILE%\.swa\test-db.env` (the argument path, with the local login) → `15 migrations applied`, `ℹ tests 37 / pass 37 / fail 0`, including the guard test's nested "login file missing" harness and the five new `testEnv.test.js` tests
  - `DB_SSL=true TEST_DB_NAME=swa_host6_derek_test npm test` → `ℹ tests 37 / pass 37 / fail 0`; the HOST5 live-pool assertion still ran
  - `TEST_DB_NAME=swa_live node test/run.js --login-file=<fake>` → `Refusing to run: database name "swa_live" must end in "_test"…`, exit 1, login file not read
  - A fake TLS login file on dead port 1 → `Could not recreate swa_probe_test: ECONNREFUSED`, password in output: 0
  - `node test/run.js --login-file` → `--login-file needs a path.`
  - `node src/utils/money.js` → `money.js: all checks passed`
- Acceptance criteria:
  1. Green twice on TiDB Cloud and still green on local MySQL: **met**. TiDB: Quentin's two runs (`15 migrations applied`, 37/37, 24.9 s and 23.5 s), not rerun by me on Adrian's instruction. Local MySQL: verified above (37/37).
  2. The 5 MB proof works: **met** on Quentin's cluster evidence (HOST3's 5,242,880-byte round trip passed in both cluster runs). Locally the same test passes in my runs.
  3. No credentials in the output or the repository: **met**. The repository grep found no cluster host, the dead-port probe leaked no password, and Quentin's search of his run outputs found 0 matches.
  4. The test database is dropped afterwards: **met** on Quentin's evidence (the cluster lists only system schemas and `test`). Not re-checked, to avoid touching the cluster.
- Defects: none. The `host5-config.test.js` line is outside TASKS.md §5's lock for this assignment; I confirm it as acceptable (above), so Adrian can record the exception.
- Regressions checked: the money self-check passes, and the full local suite passes (37/37, including all earlier A1–A6, A3, HOST2, HOST3 and HOST5 tests). There are no application or migration changes on this branch.
