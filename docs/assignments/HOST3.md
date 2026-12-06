# HOST3: Payment proofs stored in the database (migration 016)

## Brief (written by Adrian)

| Field | Value |
|---|---|
| PLAN phase / item / stream | DEC-013, item 3 / HOST-1 §3 / Stream 1 |
| Accountable owner | Victor |
| Supporting agents (and their role) | Derek reviews the migration and the security of the proof stream. Quentin does QA |
| Effort | high |
| Branch / worktree | `s1/HOST3-proofs-in-db` / `.claude/worktrees/HOST3`. Create it from `main` **after HOST2 merges**; Adrian creates the worktree |
| Test database | `swa_host3_test` |
| Migration numbers reserved | **016** |
| Depends on (must be merged first) | HOST2, and A6A4 (`paymentModel.js`) |

**Objective.** Payment proofs survive on a host that has no persistent disk.

**Scope.**
- In:
  1. Migration 016: `ALTER TABLE booking_payment ADD COLUMN proof_data MEDIUMBLOB NULL`. One change per `ALTER` (HOST4 rule).
  2. Proof upload (`paymentController.js:~70`) stores the bytes in `proof_data` and keeps `proof_path` as the stored file name, which gives the extension and content type. Do not write the file to disk any more. Remove the disk path; do not keep both.
  3. The proof stream (`paymentController.js:~93`) sends the bytes with the right content type. Access stays limited to the admin and the paying client, as today.
  4. **Fallback for existing rows:** if `proof_data` is NULL and the file exists on disk, serve it from disk, so that local and LIVE1 data keep working until HOST5's copy script fills the column. Mark it with a `ponytail:` comment saying it can be removed after the data move.
  5. No list query selects `proof_data`. Check every `booking_payment` select.
  6. Tests:
     - a 5 MB proof round-trips byte for byte
     - a third user gets 403 or 404
     - the magic-byte check still rejects a non-image
- Out (do not touch):
  - the QR image (it waits for B1)
  - the frontend, unless the upload request has to change (it should not)

**Files you may edit.** These are locked in TASKS.md §5: `Backend/src/controllers/paymentController.js` (upload and stream), `Backend/src/models/paymentModel.js` (the proof columns only), new `Backend/Database/migrations/016_*.sql`, and new `Backend/test/host3*.test.js`.

**Acceptance criteria.** All the tests above pass. No proof file is written under `uploads/`. The existing tests still pass, and `money.js` passes.

**Business or policy constraints.** CLAUDE.md §5 rule 6: never log proof contents or paths. Backups now contain proofs, so treat them as sensitive.

---

## Handoff (written by the owner)

- Summary:
  - **Migration 016** (`016_payment_proof_data.sql`) is one statement: `ALTER TABLE booking_payment ADD COLUMN proof_data MEDIUMBLOB NULL`. MEDIUMBLOB holds up to 16 MB, and the upload limit is 5 MB.
  - **Upload.** `submitDeposit` (controller) passes the uploaded buffer as `proofData`. The model's `submitDeposit` adds `proof_data` to its INSERT, and that is the only change to the function. `proof_path` keeps `<uuid>.<ext>`, and the extension still comes from the magic-byte check (jpg, png or webp). Nothing is written to disk: the `fs.mkdir`, `fs.writeFile` and cleanup `unlink` are gone, and so is the `fs` import.
  - **Stream.** `getDepositProof` also selects `proof_data`. It is a single-row lookup by payment id, and the only query that reads the column. If the bytes are present, the stream sends them with `res.type(<extension>)`, which gives `image/jpeg`, `image/png` or `image/webp`. The headers `X-Content-Type-Options: nosniff` and `Cache-Control: private, no-store` are unchanged. Access is unchanged too: the admin and the paying client only; anyone else, including the provider, gets 404.
  - **Fallback.** If `proof_data` is NULL, it serves the old file from `uploads/payment-proofs` exactly as before, or returns 404 `"Proof file is missing"`. It is marked `ponytail:` in the code, to be removed with `proofDir` once HOST5's copy script has filled the column.
  - **`PAYMENT_PROOF_DIR` (added at Adrian's request).** The fallback folder is `process.env.PAYMENT_PROOF_DIR`, or `Backend/uploads/payment-proofs` if unset, so the default is unchanged. `proofDir()` reads it per request, not at import, so a test can set it. It is optional and needs no `.env.example` entry.
  - **QA-1 (added to scope).** The fallback used `res.sendFile(path.join(<proof folder>, name))`. `send` refuses any absolute path that has a dot-folder in it, such as `.claude/worktrees`, so it returned the 404. It now calls `res.sendFile(name, { root: proofDir() })`. With `root`, `send` checks for dotfiles only in the relative part (`node_modules/send/index.js:424-458`), and still refuses `..`. The name is also passed through `path.basename`.
  - **List queries.** I checked every `booking_payment` read under `Backend/src`. None uses `*` or `bp.*`. All list explicit columns, and only `getDepositProof` names `proof_data`. The admin deposit queue test confirms the bytes are not in its response.
  - **Logging (rule 6).** No log line prints proof bytes or paths. mysql2 errors carry the SQL text and message, not the bound values, so a failed INSERT cannot log the image.
- Files modified:
  - `Backend/src/controllers/paymentController.js` (`submitDeposit` upload, `streamDepositProof`, imports, `proofDir` with the `PAYMENT_PROOF_DIR` override)
  - `Backend/src/models/paymentModel.js` (`submitDeposit` INSERT gains `proof_data`; `getDepositProof` selects it)
  - new `Backend/Database/migrations/016_payment_proof_data.sql`
  - new `Backend/test/host3-proofs.test.js` (5 tests, after QA-1)
- Tests performed, with the exact commands and results:
  - `cd Backend && npm ci`, then `npm test` on `swa_host3_test`: `14 migrations applied` (001–013 plus 016; 014 and 015 are not on `main` yet), then `tests 16, pass 16, fail 0` (the 12 existing tests plus 4 new):
    - A 5 MB proof (exactly 5,242,880 bytes, PNG signature plus random bytes) uploads with 201. The proof folder (the test's temp folder, see below) stays empty. The client and the admin each get it back with 200, `image/png` and `nosniff`, and identical bytes (`Buffer.equals`). The admin deposit queue lists the payment with no `proofData` key.
    - Another client and the booking's provider each get 404.
    - A PDF-looking upload gets 400 `"Upload a screenshot of your GCash payment (JPG, PNG or WebP)."`, and no payment row is created.
    - An old row with NULL `proof_data` and no file on disk gets 404 `"Proof file is missing"`. That exercises the fallback branch without writing anything to `uploads/`.
  - **After the QA-1 fix and the `PAYMENT_PROOF_DIR` change**, `npm test` gives `tests 17, pass 17, fail 0`. `host3-proofs.test.js` sets `PAYMENT_PROOF_DIR` to a fresh `fs.mkdtempSync(os.tmpdir()/.dot-swa-host3-*)`. Its name starts with a dot, so the path contains a dot-folder, and the folder is removed in `after`. The QA-1 test ("an old row with no proof_data is served from disk, even under a dot-folder") writes one synthetic file there, checks 200, `image/png` and identical bytes, then deletes it. The real `uploads/payment-proofs` is never read or written. After the run, `.dot-swa-host3-*` folders left in the OS temp folder: `0`. Negative control: with a joined-path `sendFile(path.join(proofDir(), name))`, `pass 16, fail 1`, and the failure is the QA-1 test. Restored: `17/17`.
  - Deviation: `Backend/test/README.md` says not to set `process.env` in a test file, because imports run first. That reasoning does not apply here, since the controller reads the variable per request, and each test file runs in its own process. The runner (`test/run.js`, not in my locks) is the alternative if Quentin prefers.
  - `node src/utils/money.js`: `money.js: all checks passed`.
  - No negative control on `main`'s code: the old upload would have written test files into `uploads/payment-proofs`, which is exactly what this change removes. On `main` the disk write is visible in `paymentController.js` (`fs.writeFile`).
- Outstanding issues:
  - **TiDB (Inferred, not Verified):** TiDB limits one row (`txn-entry-size-limit`) to 6 MB by default, and a 5 MB proof plus the other columns fits under it. Quentin's TiDB run should include the 5 MB test.
  - Done (Derek's hardening): `getDepositProof(paymentId, { userId, isAdmin })` checks access in its WHERE (`AND (? = 1 OR br.client_id = ?)`). A refused request gets no row, so it never reads `proof_data`, and the stream returns 404 as before. The controller no longer compares ids itself. Tests: `17/17`, `money.js` passes.
  - **Rebase on A6A4:** both change the INSERT in `submitDeposit`, so I will resolve that by hand when told it has merged.
  - Rows written before 016 keep `proof_data` NULL until HOST5's copy script runs.
- Decisions requiring approval (architecture or business): none. Note for the user: database backups now contain payment proofs (rule 6), so they need the same care as the proofs themselves.
- New dependencies: none.
- Commits and branch: `s1/HOST3-proofs-in-db`, **rebased onto `main` at `0e3cb1c` (A6A4 and HOST2 merged)**: `46b702c` (migration, code, tests), `a424e33` (QA-1 sendFile root), `0745c9d` (`PAYMENT_PROOF_DIR` and the temp-folder test), `e80031f` (access check in the WHERE), plus handoff and review commits. The rebase onto HOST2 had no conflicts. `npm test` gives `15 migrations applied`, `tests 28, pass 28, fail 0`, and `money.js` passes.
  - Rebase conflict in `submitDeposit`: I kept A6A4's `try/catch` that maps the 014 unique-index `ER_DUP_ENTRY` to the 400, and added `proof_data` to its INSERT. `proofData` defaults to `null`, because A6A4's A4 test calls the model without it and mysql2 rejects `undefined` binds. After the rebase, `npm test` gives `15 migrations applied` (001–014 and 016), `tests 25, pass 25, fail 0`, and `money.js` passes.
- Recommended next steps: Derek reviews 016 and the stream, Quentin verifies on MySQL and on TiDB (5 MB row), then merge after A6A4 and HOST2, rebased. Then HOST5 copies the old files, and after that the fallback can be removed.

### Supporting review: Derek

Reviewed at `2f6bf32` (2026-12-06; the code is as of `6f6cf01`, the QA-1 fix). **Verdict: migration 016 and the proof stream are secure, and the dot-folder fallback works. No defects.** There is one recommended hardening below (answering Victor's question).

- **Access is unchanged: the admin and the paying client only.** The route is still `GET /api/payments/:paymentId/proof` with `requireAuth` (`app.js:53`). `req.userRole` comes from the database (A5). The check `role === 'admin' || proof.clientId === userId` is unchanged. Everyone else, including the provider, gets 404, which also covers a missing id, so the endpoint reveals nothing about which ids exist. Tested: another client and the provider get 404.
- **No list query selects `proof_data`.** Under `Backend/src`, the only `SELECT *` or `x.*` are `users`, `password_reset_tokens` and `booking_request` (`loadBooking`'s `br.*`). None touches `booking_payment`. `proof_data` appears only in `submitDeposit`'s INSERT and in `getDepositProof` (a single row by id). The test confirms the admin queue response has no `proofData`.
- **Nothing logged, tested.** The handlers have no logging of their own. `sendError` logs the full error object, so I forced an `INSERT` that fails during execution (a bad foreign key, `ER_NO_REFERENCED_ROW_2`), with a 1 KB proof buffer carrying a random marker and a random file name, through the app's own pool and `execute`. The inspected error and its stack contain **neither the bytes (hex or raw) nor the file name**: prepared statements keep values out of `err.sql`. Code that switched to `query()` with parameters would inline values into `err.sql`, so keep `execute` here.
- **The disk fallback under a dot-folder (LIVE1 QA-1) works.**
  - In isolation (Express from this branch, file under `…/.dot/payment-proofs/`): the old `sendFile(path.join(dir, name))` → **404**; the new `sendFile(name, { root: dir })` → **200**.
  - With `root`, send's dotfile and traversal checks apply only to the relative name: `..%2Fsecret.txt` → 404 (also when unsanitized) and `.hidden` → 404. The code still applies `path.basename` on top.
  - In place: this worktree runs from `.claude\worktrees\HOST3`, and the test "old row … served from disk, even under a dot-folder" passes with identical bytes and `image/png`.
- **Content type.** `res.type(extname(proof_path))`, where the extension came from the magic-byte check at upload (on `main` too, so HOST5's copied rows are the same), plus `nosniff` and `private, no-store`. Fine. Optional later: allow only `.jpg`, `.png` and `.webp` at the stream.
- **Migration 016 is safe.** It is one `ADD COLUMN … NULL` (HOST4 rule), which is non-destructive and instant on MySQL 8. MEDIUMBLOB holds up to 16 MB against the 5 MB multer limit (`memoryStorage`, `files: 1`). The default `max_allowed_packet` of 64 MB is fine.
  - Rollback: `ALTER TABLE booking_payment DROP COLUMN proof_data` is **destructive once proofs exist only in the database**, so it needs user approval and a backup first (CLAUDE.md §4). Before any rollback, export the bytes to disk.
- **Victor's question (bytes loaded before the access check).** Decision: **not a merge blocker, but fix it during the A6A4 rebase.** Any approved account can make the server read up to 5 MB per request (there is no rate limit on this route) and still get a 404. On MySQL that's minor. On TiDB Starter, every read costs request units from the 50M/month quota, and the cluster refuses connections when the quota runs out, so one abusive account could take the site down. The smallest fix is to move the check into the query, so a refused request reads no bytes. Keep the 404 when no row comes back:
  `getDepositProof(paymentId, userId, isAdmin)` → `… WHERE bp.id = ? AND bp.kind = 'deposit' AND bp.proof_path IS NOT NULL AND (? OR br.client_id = ?)`, with `[paymentId, isAdmin, userId]`.
- **Backups.** I agree with the handoff: they now hold proofs and must be treated as sensitive. This includes LIVE1's daily `swa_staging` backup.
- **My run:**
  - `TEST_DB_NAME=swa_host3_derek_test npm test` → `14 migrations applied`, `ℹ tests 17 / pass 17 / fail 0`, all five HOST3 tests ✔. Afterwards `uploads/payment-proofs` holds 0 files.
  - `node src/utils/money.js` → `money.js: all checks passed`.

---

## QA verdict: PASS (MySQL; the 5 MB row on TiDB is still unverified)

- **Reviewer / date:** Quentin, 2026-12-06
- **Branch @ commit:** `s1/HOST3-proofs-in-db` @ `5e52c79` (this is the rebased branch; Adrian's message said `8e0a8a1`, which is no longer the tip). Base `0e3cb1c`. Proportionate review: I read the full source diff, re-ran the suite, and checked what the tests leave behind. I relied on Victor's negative control for the sendFile `root` fix and on Derek's logging and injection probes.

| Check | Command / method | Result |
|---|---|---|
| Diff scope | `git diff 0e3cb1c HEAD -- Backend` | Only `paymentController.js`, `paymentModel.js` (proof columns only), new `016_payment_proof_data.sql` and new `host3-proofs.test.js`. QR image and frontend untouched. |
| Migration 016 | Read | One statement: `ALTER TABLE booking_payment ADD COLUMN proof_data MEDIUMBLOB NULL`. One change per ALTER (HOST4 rule), non-destructive. The 015 gap is reserved, and `migrate.js` tracks by file name, so a later 015 still applies. |
| Upload writes nothing to disk | Grep `Backend/src` for `fs.`, `PROOF_DIR`, `payment-proofs` | The `fs` import, `mkdir`, `writeFile` and the cleanup `unlink` are gone. Only the read-only fallback uses the folder. |
| No list query selects `proof_data` | Grep `Backend/src` for `proof_data`, `proofData`, `bp.*` and `booking_payment ... *` | `proof_data` appears only in `submitDeposit`'s INSERT and in `getDepositProof`. No `*` select touches `booking_payment`. |
| Access control | Read | Admin or the paying client, enforced in the SQL `WHERE` (`? = 1 OR br.client_id = ?`), so a refused request never reads the bytes. 404 otherwise, with no id probing. The provider is refused (tested). |
| Tests | `cd Backend && npm test` | `swa_host3_test: recreated, 15 migrations applied` (001–014, 016); tests 28, pass 28, fail 0. Includes the 5 MB (5,242,880 bytes) byte-for-byte round trip, another client and the provider (404), the non-image upload (400, no payment row created), the fallback (200 from disk under a dot-folder, 404 `"Proof file is missing"` when absent), and the admin queue response without `proofData`. A6A4's existing tests still pass on the rebase. |
| Money | `node src/utils/money.js` | `money.js: all checks passed` |
| Nothing left behind | After the run | `Backend/uploads/payment-proofs` has 0 entries. No `.dot-swa-host3-*` folders in the OS temp folder. The tests never write under `uploads/`. |
| Merge | `git merge-tree --write-tree main HEAD` | Clean against the current `main` (which has moved since the rebase). |

**Acceptance criteria:** all tests listed in the brief pass; no proof file is written under `uploads/`; the existing tests and `money.js` pass. PASS.

**Defects:** none.

**Regressions:** none on MySQL.

**Not verified by me (please do not read this as covered):**
1. **TiDB and the 5 MB row.** TiDB's default `txn-entry-size-limit` is 6 MB per row, and a 5 MB proof plus the other columns should fit, but I have not run it. The 5 MB test must run on the real cluster in HOST-1 item 7 (Adrian says it is coming to me). TiDB Cloud may also have its own limit.
2. **The fallback with real old data.** Only synthetic files were tested. Existing rows keep `proof_data` NULL until HOST5's copy script runs, so HOST5 verification must show an old proof being served after the copy.
3. **Backups now contain proofs.** They need the same care as the proofs themselves, including LIVE1's daily `swa_staging` backup. This is a policy point for the user, not a defect in this change.
4. **Rollback is destructive.** `DROP COLUMN proof_data` loses proofs once they live only in the database. Export the bytes first (Derek's note).
5. **Deviation, accepted.** The test sets `process.env.PAYMENT_PROOF_DIR` in its own file, against `Backend/test/README.md`. It works because the controller reads the variable per request and each test file runs in its own process. The README rule should say "unless the code reads the variable per request"; I will make that edit after HOST3 merges.
