-- Migration 015 (A2, ARCH-001 F3): record each provider penalty on the booking
-- that caused it, so an admin's "penalty paid" record can point at a booking.
-- Additive only: one new nullable column, then a backfill of that column.
-- Arrives after 016 on live; migrate.js applies by file name, so that is fine.
ALTER TABLE booking_request ADD COLUMN penalty_amount DECIMAL(10,2) NULL;

-- Backfill, only where the existing columns prove a penalty was applied (D16:
-- penalty = the booking's platform fee). Two code paths ever applied one:
--   1. a late provider cancel of a paid booking: cancelled_by provider, refund
--      set (paid), never held, and the start was under 24h after the cancel;
--   2. a dispute resolved as a provider no-show (hold_resolution "provider_no_show: ...").
UPDATE booking_request
SET penalty_amount = platform_fee
WHERE penalty_amount IS NULL
  AND status = 'cancelled'
  AND cancelled_by = 'provider'
  AND refund_due IS NOT NULL
  AND platform_fee > 0
  AND (hold_resolution LIKE 'provider_no_show:%'
       OR (hold_resolution IS NULL AND scheduled_start < cancelled_at + INTERVAL 24 HOUR));
