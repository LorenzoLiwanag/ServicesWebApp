import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, createUser, seedBasics, startApp } from "./helpers.js";
import { submitDeposit, rejectDeposit } from "../src/models/paymentModel.js";

let app, who;
before(async () => {
  app = await startApp();
  who = await seedBasics();
});
after(() => app.close());

const REUSED = "This GCash reference number was already used for another booking.";

// An accepted booking waiting for a 250.00 deposit, due tomorrow.
const acceptedBooking = async () => {
  const client = await createUser("client");
  const [result] = await db.execute(
    `INSERT INTO booking_request
       (client_id, provider_id, provider_service_id, requested_date, requested_time, scheduled_start,
        status, deposit_amount, deposit_due_at)
     VALUES (?, ?, ?, CURDATE() + INTERVAL 7 DAY, '10:00:00', TIMESTAMP(CURDATE() + INTERVAL 7 DAY, '10:00:00'),
        'accepted', 250.00, NOW() + INTERVAL 1 DAY)`,
    [client.id, who.provider.id, who.service.id]
  );
  return { bookingId: result.insertId, clientId: client.id };
};

const deposit = (booking, reference) =>
  submitDeposit({ ...booking, reference, gcashNumber: "09171234567", proofPath: "test-proof.png" });

test("A4: two simultaneous deposits with one reference give one success and one 400; a rejected reference can be reused", async () => {
  const reference = `A4REF${process.pid}${Date.now()}`;
  const [a, b] = await Promise.all([acceptedBooking(), acceptedBooking()]);

  const results = await Promise.allSettled([deposit(a, reference), deposit(b, reference)]);
  const ok = results.filter((r) => r.status === "fulfilled");
  const failed = results.filter((r) => r.status === "rejected");
  assert.equal(ok.length, 1);
  assert.equal(failed.length, 1);
  assert.equal(failed[0].reason.status, 400);
  assert.equal(failed[0].reason.message, REUSED);

  // Reject the live deposit; the same reference then works for the other booking.
  const winner = results[0].status === "fulfilled" ? a : b;
  const loser = winner === a ? b : a;
  const [[live]] = await db.execute(
    "SELECT id FROM booking_payment WHERE booking_request_id = ? AND kind = 'deposit'",
    [winner.bookingId]
  );
  await rejectDeposit(live.id, who.admin.id, "Reference does not match");
  await deposit(loser, reference);

  const [rows] = await db.execute(
    "SELECT status FROM booking_payment WHERE gcash_reference = ? ORDER BY id",
    [reference]
  );
  assert.deepEqual(rows.map((r) => r.status), ["rejected", "submitted"]);
});
