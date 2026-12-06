-- Migration 014 (A4): one GCash reference can back only one live deposit.
-- live_deposit_reference equals gcash_reference while a deposit is live
-- (submitted or verified) and is NULL otherwise. A UNIQUE index allows many
-- NULLs, so a rejected deposit's reference can be used again.
-- If existing rows already hold two live deposits with one reference, this
-- ALTER fails with a duplicate-key error and changes nothing.
ALTER TABLE booking_payment
  ADD COLUMN live_deposit_reference VARCHAR(64)
    GENERATED ALWAYS AS (
      CASE WHEN kind = 'deposit' AND status IN ('submitted', 'verified') THEN gcash_reference END
    ) VIRTUAL,
  ADD UNIQUE INDEX uq_booking_payment_live_deposit_reference (live_deposit_reference);
