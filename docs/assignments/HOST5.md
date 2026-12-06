# HOST5: Render deploy configuration and the user's sign-up guide

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-013 / HOST-1 §6 and §7 items 5 and 6 / Stream 10 |
| Accountable owner | Miles |
| Supporting agents (and their role) | Arthur reviews `render.yaml` and the guide. Quentin does QA |
| Effort | high |
| Branch / worktree | `s10/HOST5-render-config` / `.claude/worktrees/HOST5`, **branched from `s10/LIVE1-free-test-site`** (it needs LIVE1's `server.js` and `app.js`). It merges after LIVE1 |
| Test database | `swa_host5_test` |
| Migration numbers reserved | none |
| Depends on (must be merged first) | LIVE1 (in QA). HOST2, HOST3 and HOST4 must be on `main` before the first real deploy, but not before this branch is ready |

**Objective.** Once the user has signed up, the always-on free site at `https://<name>.onrender.com` takes a few clicks, and the existing test data comes with it.

**Scope.**
- In:
  1. **`DB_SSL`** in `Backend/src/config/Database.js`. When it is `true`, connect with TLS and verify the server certificate (TiDB Cloud requires TLS). Off by default, so nothing changes locally.
  2. **`render.yaml`** (a Blueprint):
     - one free web service, region Singapore
     - the build installs the backend and frontend and builds the frontend, with `REACT_APP_API_BASE_URL=""`, `GENERATE_SOURCEMAP=false` and the `TEST SITE - DO NOT PAY` payee values
     - the start command runs migrations, then the server. Render free has no pre-deploy step, so migrations go in the start command
     - `NODE_ENV=production`, `EMAIL_DEV_MODE=true`, `DB_SSL=true`, a generated `JWT_SECRET`, and `HOST` left unset so the server binds all interfaces
     - the four `DB_*` values marked `sync: false`, so the user pastes them in Render's dashboard and they never sit in the repository
     - the health check path `/api/health`
  3. **`trust proxy`.** Confirm the correct setting behind Render's proxy, so that `req.ip` is the real client: rate limits per user, not per proxy. Document how you checked.
  4. **Data move (DEC-012).** A one-off script, `deploy/render/copy-staging-to-tidb.mjs`, copies every row from `swa_staging` into the new TiDB database, plus the proof files into the new `proof_data` column once HOST3 lands.
     - Read the source credentials from `staging.env` and the target credentials from `%USERPROFILE%\.swa\tidb.env`.
     - Print nothing secret and no proof paths. Make it safe to run twice (skip rows that already exist, or refuse to run on a non-empty target).
     - Write it now, and run it only when I say so.
  5. **`deploy/render/README.md`: the user's click-by-click guide.** Keep it short, plain language, numbered, one screen per step. The user is non-technical.
     - TiDB Cloud: Sign in with GitHub, create a free Starter cluster in Singapore, generate the password, then copy host, port, user and password into `%USERPROFILE%\.swa\tidb.env`.
     - Render: Sign in with GitHub, grant access to this repository only, then New → Blueprint, choose the name `worksforyou` (the URL becomes `worksforyou.onrender.com`; give a fallback name), and paste the four DB values.
     - UptimeRobot: Sign in, then add an HTTP monitor on `/api/health` every 5 minutes.
     - The user signs up with their own GitHub account. Do not put any email address in the repository.
  6. A test that `DB_SSL` is off by default. `npm test` and the frontend build still pass.
- Out (do not touch):
  - the query and migration fixes (HOST2, HOST4)
  - proofs in the database (HOST3)
  - pushing to GitHub (Adrian does this once everything has merged)
  - any real sign-up

**Files you may edit.** These are locked in TASKS.md §5: `Backend/src/config/Database.js` (the SSL option only), `render.yaml` (new), `deploy/render/**` (new), and `Backend/app.js` (`trust proxy` only).

**Acceptance criteria.**
1. `render.yaml` is valid. Check it against Render's Blueprint spec and say how.
2. No secret appears in the repository.
3. Local development, the LIVE1 tunnel site and `npm test` still work.
4. The README is something a non-technical CEO can follow.
5. The copy script refuses to print secrets and is safe to rerun.

**Required tests.** `npm test`, `node src/utils/money.js` and the frontend build, with their output in the handoff.

**Business or policy constraints.**
- No real money: keep the payee TEST values.
- No real email: Render blocks SMTP anyway, and `EMAIL_DEV_MODE` stays `true`.
- Test site only; the production launch gates are unchanged.

---

## Handoff (written by the owner)

- **Update after Adrian's naming decision (supersedes the `DB_NAME=test` / `DB_*` details below):** the TiDB file is `%USERPROFILE%\.swa\tidb.env` with `TIDB_HOST`, `TIDB_PORT`, `TIDB_USER`, `TIDB_PASSWORD`, and the database is `swa_live`. `render.yaml` now asks for the four `TIDB_*` values (`sync: false`) and sets `DB_NAME=swa_live`; the start command is `export DB_HOST="$TIDB_HOST" ... FRONTEND_URL="$RENDER_EXTERNAL_URL" && cd Backend && node ../deploy/render/ensure-database.mjs && node Database/migrate.js && node server.js`. New `deploy/render/ensure-database.mjs` creates `swa_live` if missing (TLS when `DB_SSL=true`); `copy-staging-to-tidb.mjs` reads `TIDB_*`, creates `swa_live` if missing and copies into it; README and NOTES use the new names. Re-verified: `render.yaml` still valid against Render's schema; **the actual start command run in `bash` against a scratch database** created the database, ran all migrations (12 tables) and served `/api/health` 200; the copy script re-tested twice (second run adds nothing, proof copied once). The `DB_NAME=test` assumption is gone.
- Summary: Everything for the Render + TiDB move is written and tested locally; nothing was signed up for, deployed or pushed, and the LIVE1 tunnel site was left running (health 200 after my work). The first real deploy is the only thing still unproven.
- Files modified:
  - New `render.yaml`: one free web service, Singapore; build installs backend (`--omit=dev`) and frontend, writes `.env.production.local` with an empty `REACT_APP_API_BASE_URL` (a file, because an empty dashboard variable may be dropped, which would make the build fall back to `localhost:3000`), the `TEST SITE - DO NOT PAY` / `NOT A REAL NUMBER` payee values and `GENERATE_SOURCEMAP=false`, then `CI=false npm run build`. Start: `cd Backend && node Database/migrate.js && FRONTEND_URL="$RENDER_EXTERNAL_URL" node server.js`. Env: `NODE_ENV=production`, `EMAIL_DEV_MODE=true`, `DB_SSL=true`, `DB_NAME=test`, `TRUST_PROXY=1`, `NODE_VERSION=22`, generated `JWT_SECRET`, `HOST` unset, and `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` as `sync: false`. Health check `/api/health`.
  - `Backend/src/config/Database.js`: exported `dbSslOption()`; the pool gets `ssl` only when `DB_SSL=true` (TLS 1.2+, certificate verified).
  - `Backend/app.js` (trust proxy only): hops now come from `TRUST_PROXY` (integer, default 1, invalid values fall back to 1), instead of the fixed 1.
  - New `deploy/render/copy-staging-to-tidb.mjs`, `deploy/render/README.md` (owner guide), `deploy/render/NOTES.md` (engineer notes).
  - New `Backend/test/host5-config.test.js`.
  - I merged `main` into this branch (no history rewrite) because the branch predates A10 and had no test harness.
- Tests performed, with the exact commands and results:
  - `cd Backend && npm test` (database `swa_host5_test`): 16 tests, 16 pass, 0 fail. Four are new: `DB_SSL` is off by default (helper returns nothing and the live pool has no TLS); `DB_SSL=true` gives `rejectUnauthorized: true` and TLS 1.2; Express with `trust proxy` N takes the Nth address from the right of `X-Forwarded-For` and ignores forged leading entries; the real app answers with the default of one hop.
  - `node src/utils/money.js` → `money.js: all checks passed`.
  - `cd services-web-app && npm run build` → compiled (with the existing warnings), "ready to be deployed".
  - `render.yaml` validated against Render's own JSON Schema (`https://render.com/schema/render.yaml.json`, downloaded) with Ajv 2020: valid. A copy with a bogus region is rejected, so the check can fail. This is a schema check, not a deploy.
  - Copy script, tested end to end against a scratch local database `swa_host5copy_test` (created, migrated, dropped afterwards) with the real `swa_staging` as the source. The only differences in the test copy: the "target is this PC" guard and TLS were removed, since the real script refuses a local target. Run 1: 11 tables copied (e.g. 11 users, 2 bookings, 23 notifications); run 2: 0 added, every row skipped, exit 0. With a `proof_data` column added to the scratch table and `--proofs` pointing at LIVE1's proof folder: run 1 copied the 1 proof (bytes present), run 2 reported it already there. Output is table names and counts only; no credentials, data or file names.
  - `git grep` for email addresses in `render.yaml` and `deploy/render`: none. `git grep -i -E "password=[^ ]|jwt_secret=[^ ]"`: only placeholders and variable references in LIVE1's files, no secret.
- Outstanding issues:
  - **`TRUST_PROXY=1` is a safe default, not a confirmed one.** I could not find a Render document stating the proxy chain (the community thread did not load). Behind Render and Cloudflare the real client may be one entry further left. `deploy/render/NOTES.md` has a two-device check to run after the first deploy (login limit is 5 per 15 minutes per client) and says to set `TRUST_PROXY=2` if buckets turn out to be shared. It is an environment variable, so no code change is needed.
  - The Render build and start commands, TiDB compatibility of the migrations, and CRA build memory on the free instance are untested until a real deploy (HOST2/HOST4 cover the migration and query fixes).
  - The owner guide describes the Render, TiDB and UptimeRobot pages from general knowledge, not from looking at the live sites. Button names may differ slightly; the guide tells the owner to screenshot and send anything unexpected. It also tells them to stop if any page asks for a card.
  - `DB_NAME=test` (TiDB Cloud's default database) is my assumption; the brief did not name the database. Change it in `render.yaml` and in `tidb.env` together if you prefer another name.
  - Proof copy only runs once migration 016 (HOST3) exists in TiDB, and needs `--proofs <folder>`; until then it says so and skips them.
  - `copy-staging-to-tidb.mjs` keeps one table in memory at a time; fine at test volumes (noted with a `ponytail:` comment).
- Decisions requiring approval (architecture or business): none. Defaults I chose, to confirm: `DB_NAME=test`; fallback name `worksforyou-test` (the guide tells the owner to ask you, rather than edit `render.yaml` themselves).
- New dependencies: none.
- Commits and branch: `s10/HOST5-render-config` (includes a merge of `main`), commit message "HOST5: Render Blueprint, DB_SSL, TRUST_PROXY, TiDB copy script, owner guide", plus this handoff commit. Not pushed.
- Recommended next steps: Arthur reviews `render.yaml` and the guide; Quentin runs `npm test` and re-reads the guide as a non-technical user would. After HOST2/3/4 are on `main` and the code is on GitHub, the owner follows `deploy/render/README.md`; then you run the copy script (back up `swa_staging` first) and I run the trust-proxy check and a smoke test on the Render URL.

### Fixes after Arthur's review (Miles)

1. **Generated columns:** `columnsOf` now excludes columns with a generation expression, on both sides. Tested on two scratch databases that both carry a stored generated column (like 014's `live_deposit_reference`): copy succeeds and the generated value is recomputed correctly in the target.
2. **Data before the site is public.** New `deploy/render/prepare-tidb.mjs` (from this PC: creates `swa_live`, runs every migration over verified TLS, prints migration names only) then `copy-staging-to-tidb.mjs`, and only then the owner creates the Render service. The guide is reordered: Part 1 TiDB and `tidb.env` (pre-made, four lines to fill) → "Database ready" → the team moves the data → "data moved" → Part 2 Render → Part 3 UptimeRobot. Step 8 of the old Part 2 is gone. **Does anything create `swa_live`? Yes: `ensure-database.mjs` (4950f7c) does on Render's start, now also called by `prepare-tidb.mjs`, and the copy script creates it too if missing.** Added Arthur's guard: the copy refuses a target that holds any user not in the source with the same id and email (tested: stranger at id 1, nothing copied, exit 1). Also from his recommended list: it stops on any `SHOW WARNINGS` entry other than duplicate key (1062), fails if the target has fewer rows than the source after a table, and prints only the error code for database errors.
3. **TLS host name:** `verifyIdentity: true` in `Database.js`, the copy script and `ensure-database.mjs` (`prepare-tidb.mjs` goes through them); `host5-config.test.js` asserts it. I confirmed in `mysql2` 3.20.0 (`lib/base/connection.js`) that without it the host-name check is replaced by a function that always passes. That TiDB's certificate matches its host name is untested until `prepare-tidb.mjs` runs against the real cluster.
4. **Guide, Render name:** Part 2 now tells the owner to copy the real address from the service page (Render adds characters to a name that is taken), send it to Adrian, and use it in Part 3. Also added: never click Generate Password again; any answer is fine if Render asks about the project first.
5. **`TRUST_PROXY`:** `LOG_XFF_COUNT=true` (set in `render.yaml` for the first deploy) logs once per distinct count how many addresses `X-Forwarded-For` holds: counts only, at most five lines. Tested locally with 3, 1 and 3 addresses: it logged `3`, then `1`, and the repeated `3` stayed silent. `NOTES.md` explains reading the `GET /` line (not the health check), setting `TRUST_PROXY` to it and deleting the flag, and demotes the two-device check to a weak cross-check.
- Left as they were: Node 22 on Render (Arthur: either is fine); the app connecting as the cluster's root user (his note: acceptable for the test site).
- **Not run:** `prepare-tidb.mjs` and the copy against the real TiDB. Tested only against scratch local databases (create/migrate twice, copy twice, guard). Needs Adrian's go, and HOST2/3/4 (and 014/015/016) on this branch's base first, otherwise the real TiDB would get only migrations up to 013 and the copy would skip proofs.
- `npm test`: 16/16 (new `verifyIdentity` assertion included); `node src/utils/money.js` passes; `render.yaml` still valid against Render's schema.

### Supporting review: Arthur (2026-12-06)

Read-only review of commit `4909be0`. I changed no code. Labels: **Verified** = I ran it or read it in the code; **Inferred** = from docs or reasoning; **Unknown** = could not establish. Nothing here was deployed; the first real deploy is still the proof of `render.yaml`.

**Must fix before merge**

1. **The copy script fails once migration 014 is in.** (Verified on a throwaway local TiDB 8.5.) `columnsOf` returns the generated column `live_deposit_reference`, and inserting into it is refused: `ER_NON_DEFAULT_VALUE_FOR_GENERATED_COLUMN`, even with `INSERT IGNORE`. Miles's test did not hit it because this branch has no 014. Fix: leave out columns whose `EXTRA` contains `GENERATED` (`copy-staging-to-tidb.mjs:79-82`). With that column left out, the same insert worked and the generated value was right.
2. **Move the data before the site is public, not after.** (Verified by reading; not run.) As written, the site is Live with an empty database until Adrian runs the copy. Two problems:
   - Anyone who registers in that window takes user id 1. `INSERT IGNORE` (`:106`) then silently skips the staging user with id 1, and that user's bookings and payments attach to the stranger.
   - `DB_NAME` is becoming `swa_live`. Nothing creates that database: `migrate.js` connects to it and fails with "Unknown database", so the first deploy fails.

   One change fixes both. After Part 1 of the guide, the owner tells Adrian "database ready" and waits. The team then, from this PC with `tidb.env`: creates `swa_live`, runs `node Database/migrate.js` against it with `DB_SSL=true`, and runs the copy. Only then does the owner do Part 2. Render's start command then skips every migration. This also proves TLS, the credentials and the migrations on the real cluster before the owner touches Render, and it removes step 8 from the guide.

   As a guard, the script should refuse a target that holds any `users` row not present in the source with the same id and email.
3. **TLS checks the certificate chain but not the host name.** (Verified: `mysql2` 3.20.0, `lib/base/connection.js:391-406`.) Without `verifyIdentity: true`, the driver replaces the host-name check with a function that always passes. Any valid public certificate for any other site would be accepted. Add `verifyIdentity: true` in `Database.js:9` and in the copy script (`:67`), and assert it in `host5-config.test.js`. That TiDB's certificate matches its host name is Inferred; the pre-step in item 2 shows it at once.
4. **Guide, Part 2 step 5 is wrong.** Render does not say "name already taken". Subdomains are unique across all of Render, and if `worksforyou` is in use it silently adds random characters (Render community moderators; see Sources). The address is fixed at creation. So the guide must not promise `worksforyou.onrender.com`. Tell the owner to copy the address shown at the top of the service page, send it to Adrian, and use that address in Part 3. `FRONTEND_URL` already follows the real address, so no code changes.

**Must check on the first deploy (not a merge blocker)**

5. **`TRUST_PROXY`.** The hop count is still Unknown; Render's forum now redirects to a host that does not resolve, so I could not read the two threads on it either. Keep 1 as the starting value: too low is the safe side. But:
   - The two-device check in `NOTES.md` can pass falsely. If the app sees a Cloudflare address, a PC and a phone can land on different Cloudflare addresses and look like separate clients.
   - A sure method: for a normal request, the right value equals the number of addresses in `X-Forwarded-For`. This follows from the rule Miles's test already proves. Log that count once (the count only, no addresses), behind an env flag, then set `TRUST_PROXY` to it and remove the flag.
   - Render appends to the header and sits behind Cloudflare, so I expect 2 or more (Inferred). Until it is set, everyone behind the same proxy address shares one login bucket: 5 wrong logins by anyone locks them all out for 15 minutes (`authRoutes.js:28`).
6. **New ids after the copy.** Register one throwaway user and confirm it gets a fresh id. Verified locally that TiDB continues after explicitly inserted ids (7 and 9, then 10); confirm it on the real cluster.

**Recommended, non-blocking**

- **Guide: the `tidb.env` step is the hard one for a non-technical owner** (new file, exact name, hidden `.txt`). Have Miles create the file beforehand with the four empty `DB_...=` lines. The owner then only opens it and pastes. Steps 6 and most of 7 disappear.
- Guide: add "never click Generate Password again; it replaces the password and the site stops", and "if Render asks about you or your project first, any answer is fine".
- Copy script: `IGNORE` also hides problems other than duplicates. After each table, fail if `SHOW WARNINGS` holds anything except duplicate-key (1062), or if source and target counts differ.
- Copy script: the final `catch` prints `err.message`. A MySQL error message can contain row values such as an email. Print `err.code` for database errors.
- `render.yaml`: tests ran on Node 24 locally; the Blueprint pins 22. Either is fine, but one version is simpler.
- The app connects as the cluster's root user. Acceptable for the test site, since the cluster holds nothing else. A restricted user belongs with the production host decision.

**Checked and fine**

- `render.yaml`: `plan: free`, `region: singapore`, the four `DB_*` values as `sync: false`, generated `JWT_SECRET`, `healthCheckPath`, `HOST` unset with `PORT` from the environment (`server.js:12,25`).
- Migrations in the start command: if one fails, the server does not start, so a bad deploy fails closed.
- Build: `--include=dev` is needed because `NODE_ENV=production`, and it is there. `CI=false` is right for CRA. `.env.production.local` carries the empty API base and the TEST payee values. Both lock files are tracked. No `.env` and no `gcash-qr.png` is tracked, so none can reach the build.
- `DB_SSL` is off by default, and the test covers it.
- Guide: the card warning, the "never paste a password into a chat" line and the screenshot fallback are right. With items 2 and 4 and the pre-made `tidb.env`, I think a non-technical owner can follow it.

**Sources**

- https://community.render.com/t/can-i-change-my-existing-subdomain-onrender-com-to-a-new-one/9999 (subdomain suffix; read through search results)
- https://feedback.render.com/features/p/send-the-correct-xforwardedfor (Render appends to `X-Forwarded-For`; read through search results)
- https://expressjs.com/en/guide/behind-proxies.html

---

## QA verdict: PASS for everything that can be tested before a real deploy (the first deploy is the final proof)

- **Reviewer / date:** Quentin, 2026-12-06
- **Branch @ commit:** `s10/HOST5-render-config` @ `035168d` (base: includes a merge of `main` at `388ce86`). Proportionate review: I read `render.yaml`, `Database.js`, the `app.js` changes, all three `deploy/render` scripts and the owner guide; I re-ran the suite on the branch and on the merged result, and spot-checked the copy script and the build step myself. I did not read `NOTES.md` line by line.

| Check | Command / method | Result |
|---|---|---|
| Tests, branch | `cd Backend && npm test` | `swa_host5_test: recreated, 13 migrations applied`; tests 16, pass 16, fail 0 (includes the 4 new HOST5 tests). |
| Tests, merged result | `git merge --no-commit main` (current `main`, with HOST2, HOST3, HOST4 and A6A4), `npm test`, then `git merge --abort` (HEAD unchanged, tree clean) | `15 migrations applied`; tests 32, pass 32, fail 0. The merge is conflict-free. The 10 stray old QA files and PDFs on this branch are removed by it, because `main` deleted them. |
| Money | `node src/utils/money.js` | `money.js: all checks passed` |
| AC1, `render.yaml` valid | Downloaded Render's own schema (`render.com/schema/render.yaml.json`, 2020-12) and validated with Ajv 8 | **valid**. Controls: `region: mars` and an unknown plan are both rejected, so the check can fail. This is a schema check, not a deploy. |
| AC2, no secret in the repo | `git grep` over `render.yaml`, `deploy/render` and the new test for email addresses, `password/secret/token/key = <value>`, private keys and TiDB host names | No email, no secret, no host name. The four `TIDB_*` values are `sync: false`, `JWT_SECRET` is `generateValue`. |
| Build step of the Blueprint | Ran the same steps locally: wrote `.env.production.local` with the Blueprint's values, `CI=false npm run build` | Builds (exit 0). The bundle contains `TEST SITE - DO NOT PAY`, has no source maps, and the API base compiles to `""` (the string `localhost:3000` is only a dead branch, `null!==""?"":…`), so calls are same-origin. I removed the env file and `build/` afterwards. |
| AC5, copy script | A patched copy of `copy-staging-to-tidb.mjs` against my own scratch DBs: source = the test DB left by the merged-result run, target = a fresh database migrated through 016. Patches: the local-target guard, the name check and TLS only | Run 1: 11 tables, 90 rows, all added, exit 0. Run 2: 0 added, every row skipped, exit 0. Row-by-row comparison, source vs target, all non-generated columns: **0 differences**. The generated `live_deposit_reference` was recomputed (7 non-null on both sides). Stranger guard: after changing one target user's email, run 3 exits 1 with "TiDB already has 1 user(s) that are not in the source … Nothing was copied". Output of all three runs contains no password, no email and no proof name (table names and counts only). |
| Start command pieces | Read `ensure-database.mjs` and `prepare-tidb.mjs`; checked `migrate.js` | Database name is validated (`[A-Za-z0-9_]+`), errors print only codes, TLS with `verifyIdentity`. `migrate.js` needs no `JWT_SECRET`, so `prepare-tidb.mjs` (which sets none) can run it. |
| AC3, local and LIVE1 unaffected | `DB_SSL` is off by default (tested); `TRUST_PROXY` defaults to 1, the LIVE1 value | The LIVE1 site is unchanged. |
| AC4, guide readable | Read `deploy/render/README.md` end to end as a non-technical user | Short, numbered, one action per step, card warning, never-regenerate-password warning, "data moved" gate before Part 2, a way to report surprises. See observation 3 below. |
| Scratch cleanup | | My scratch database is dropped and the fake home is removed. |

**Acceptance criteria:** AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS (with observation 3), AC5 PASS.

**Defects:** none.

**Regressions:** none on MySQL. Merged result is 32/32.

**Not verified by me (the first real deploy will be the proof):**
1. **Nothing was run against the real TiDB cluster or Render.** `prepare-tidb.mjs`, the real copy, TLS host-name matching on the real certificate, and Render's build and start commands are untested. HOST-1 item 7 (the harness on TiDB) is the next gate for the cluster side. On TiDB I also did not check `SET FOREIGN_KEY_CHECKS = 0`, `INSERT IGNORE ... VALUES ?` or `SHOW WARNINGS`; Arthur and Derek's TiDB runs cover some of this only.
2. **`TRUST_PROXY` is a safe default, not a confirmed value.** Until it is set from the logged count, everyone behind one proxy address may share one login bucket (5 per 15 minutes). The first-deploy check in `NOTES.md` must be run. `LOG_XFF_COUNT` and its middleware are in `app.js`, slightly beyond the brief's "trust proxy only"; Arthur asked for it, so I accept it.
3. **Guide wording versus reality.** The guide says the team pre-made `tidb.env` with four blank lines. Adrian says the real file already holds the cluster credentials. If so, Part 1 steps 4 to 7 should be reworded to "already done" before the owner sees it. Also, the TiDB, Render and UptimeRobot page and button names are from general knowledge, not from the live sites.
4. **Free-tier limits** (CRA build memory on Render's free instance, 15-minute sleep, TiDB Starter request-unit quota) are untested.
5. The copy was tested on a copy of the script with three guards patched out (local target, name check, TLS). The unpatched script's own paths (TLS option, `swa_staging` name check) were read, not run.
