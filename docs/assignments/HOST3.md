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

The verdict format is in QA.md §3.
