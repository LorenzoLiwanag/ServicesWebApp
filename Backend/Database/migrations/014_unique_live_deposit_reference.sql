-- Migration 014 (A4): one GCash reference can back only one live deposit.
-- live_deposit_reference equals gcash_reference while a deposit is live
-- (submitted or verified) and is NULL otherwise. A UNIQUE index allows many
-- NULLs, so a rejected deposit's reference can be used again.
-- Two statements, not one ALTER: TiDB cannot index a column added in the
-- same ALTER (HOST-1 T2).
-- If existing rows already hold two live deposits with one reference, the
-- index statement fails with a duplicate-key error. The column then exists but
-- the migration is not recorded, so a rerun fails on ADD COLUMN. Run the
-- duplicate check in docs/assignments/A6A4.md before applying.
ALTER TABLE booking_payment
  ADD COLUMN live_deposit_reference VARCHAR(64)
    GENERATED ALWAYS AS (
      CASE WHEN kind = 'deposit' AND status IN ('submitted', 'verified') THEN gcash_reference END
    ) VIRTUAL;

ALTER TABLE booking_payment
  ADD UNIQUE INDEX uq_booking_payment_live_deposit_reference (live_deposit_reference);
