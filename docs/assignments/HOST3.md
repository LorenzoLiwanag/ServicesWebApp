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
  - **Fallback.** If `proof_data` is NULL, it serves the old file from `uploads/payment-proofs` exactly as before, or returns 404 `"Proof file is missing"`. It is marked `ponytail:` in the code, to be removed with `PROOF_DIR` once HOST5's copy script has filled the column.
  - **QA-1 (added to scope).** The fallback used `res.sendFile(path.join(PROOF_DIR, name))`. `send` refuses any absolute path that has a dot-folder in it, such as `.claude/worktrees`, so it returned the 404. It now calls `res.sendFile(name, { root: PROOF_DIR })`. With `root`, `send` checks for dotfiles only in the relative part (`node_modules/send/index.js:424-458`), and still refuses `..`. The name is also passed through `path.basename`.
  - **List queries.** I checked every `booking_payment` read under `Backend/src`. None uses `*` or `bp.*`. All list explicit columns, and only `getDepositProof` names `proof_data`. The admin deposit queue test confirms the bytes are not in its response.
  - **Logging (rule 6).** No log line prints proof bytes or paths. mysql2 errors carry the SQL text and message, not the bound values, so a failed INSERT cannot log the image.
- Files modified:
  - `Backend/src/controllers/paymentController.js` (`submitDeposit` upload, `streamDepositProof`, imports, the `PROOF_DIR` comment)
  - `Backend/src/models/paymentModel.js` (`submitDeposit` INSERT gains `proof_data`; `getDepositProof` selects it)
  - new `Backend/Database/migrations/016_payment_proof_data.sql`
  - new `Backend/test/host3-proofs.test.js` (5 tests, after QA-1)
- Tests performed, with the exact commands and results:
  - `cd Backend && npm ci`, then `npm test` on `swa_host3_test`: `14 migrations applied` (001–013 plus 016; 014 and 015 are not on `main` yet), then `tests 16, pass 16, fail 0` (the 12 existing tests plus 4 new):
    - A 5 MB proof (exactly 5,242,880 bytes, PNG signature plus random bytes) uploads with 201. The file count in `uploads/payment-proofs` is unchanged. The client and the admin each get it back with 200, `image/png` and `nosniff`, and identical bytes (`Buffer.equals`). The admin deposit queue lists the payment with no `proofData` key.
    - Another client and the booking's provider each get 404.
    - A PDF-looking upload gets 400 `"Upload a screenshot of your GCash payment (JPG, PNG or WebP)."`, and no payment row is created.
    - An old row with NULL `proof_data` and no file on disk gets 404 `"Proof file is missing"`. That exercises the fallback branch without writing anything to `uploads/`.
  - **After the QA-1 fix**, `npm test` gives `tests 17, pass 17, fail 0`. The new test is "an old row with no proof_data is served from disk, even under a dot-folder (QA-1)". It writes one synthetic file (a PNG signature plus 256 random bytes, random UUID name) into the worktree's `Backend/uploads/payment-proofs`. That folder sits under `.claude/`, so the test reproduces the bug. The test checks 200, `image/png` and identical bytes, then deletes the file in `finally`. Afterwards the folder held 0 files. **Flag for Adrian and Derek:** this test writes and reads its own fake file under `uploads/`, never a real proof. If that conflicts with rule 6, drop the test and keep the fix. Negative control: with the old `sendFile` line, `pass 16, fail 1`, and the failure is this test. Restored: `17/17`.
  - `node src/utils/money.js`: `money.js: all checks passed`.
  - No negative control on `main`'s code: the old upload would have written test files into `uploads/payment-proofs`, which is exactly what this change removes. On `main` the disk write is visible in `paymentController.js` (`fs.writeFile`).
- Outstanding issues:
  - **TiDB (Inferred, not Verified):** TiDB limits one row (`txn-entry-size-limit`) to 6 MB by default, and a 5 MB proof plus the other columns fits under it. Quentin's TiDB run should include the 5 MB test.
  - `getDepositProof` loads the bytes before the access check, so a refused request still reads up to 5 MB once. Requests are authenticated, and I kept the check in the controller where it was. To avoid the read, the query could filter by client id or admin. Derek can decide.
  - **Rebase on A6A4:** both change the INSERT in `submitDeposit`, so I will resolve that by hand when told it has merged.
  - Rows written before 016 keep `proof_data` NULL until HOST5's copy script runs.
- Decisions requiring approval (architecture or business): none. Note for the user: database backups now contain payment proofs (rule 6), so they need the same care as the proofs themselves.
- New dependencies: none.
- Commits and branch: `s1/HOST3-proofs-in-db` (base `87933fd`): `0c20bdd` (migration, code, tests), `3838573` (handoff), `6f6cf01` (QA-1 sendFile root fix and test), plus this handoff update.
- Recommended next steps: Derek reviews 016 and the stream, Quentin verifies on MySQL and on TiDB (5 MB row), then merge after A6A4 and HOST2, rebased. Then HOST5 copies the old files, and after that the fallback can be removed.

### Supporting review: Derek

---

## QA verdict: PENDING

The verdict format is in QA.md §3.
