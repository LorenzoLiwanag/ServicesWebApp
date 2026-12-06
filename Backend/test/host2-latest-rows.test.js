import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, createUser, seedBasics, startApp } from "./helpers.js";
import { submitDeposit } from "../src/models/paymentModel.js";

let app, who;
before(async () => {
  app = await startApp();
  who = await seedBasics();
});
after(() => app.close());

const get = async (path, token) => {
  const res = await fetch(`${app.baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json() };
};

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
  return { bookingId: result.insertId, client };
};

const addDeposit = (bookingId, status, createdAtSql, reference) =>
  db.execute(
    `INSERT INTO booking_payment (booking_request_id, kind, status, amount, gcash_reference, note, created_at)
     VALUES (?, 'deposit', ?, 250.00, ?, ?, ${createdAtSql})`,
    [bookingId, status, reference, status === "rejected" ? "Reference does not match" : null]
  );

const depositStatusOf = async ({ bookingId, client }) => {
  const { status, body } = await get("/api/bookings/client", client.token);
  assert.equal(status, 200);
  return body.bookings.find((b) => b.bookingId === bookingId);
};

test("HOST2: a rejected deposit followed by a resubmitted one reports the latest deposit", async () => {
  const booking = await acceptedBooking();
  await addDeposit(booking.bookingId, "rejected", "NOW() - INTERVAL 1 HOUR", `H2A${booking.bookingId}`);
  await addDeposit(booking.bookingId, "submitted", "NOW()", `H2B${booking.bookingId}`);

  const row = await depositStatusOf(booking);
  assert.equal(row.depositStatus, "submitted");
  assert.equal(row.depositNote, null);
});

test("HOST2: the latest deposit is chosen by created_at even when ids are out of commit order (T5)", async () => {
  const booking = await acceptedBooking();
  // The newer submission gets the lower id, as TiDB can hand out across servers.
  await addDeposit(booking.bookingId, "submitted", "NOW()", `H2C${booking.bookingId}`);
  await addDeposit(booking.bookingId, "rejected", "NOW() - INTERVAL 1 HOUR", `H2D${booking.bookingId}`);

  assert.equal((await depositStatusOf(booking)).depositStatus, "submitted");

  // loadBooking sees the same deposit: a live one blocks another submission.
  await assert.rejects(
    submitDeposit({
      bookingId: booking.bookingId, clientId: booking.client.id, reference: `H2E${booking.bookingId}`,
      gcashNumber: "09171234567", proofPath: "test-proof.png",
    }),
    { status: 400, message: "Your payment is already being verified." }
  );
});

test("HOST2: the conversation list loads and shows each conversation's latest message", async () => {
  const client = await createUser("client");
  const insertConversation = async () => {
    const [r] = await db.execute(
      "INSERT INTO conversation (client_id, provider_id, provider_service_id) VALUES (?, ?, ?)",
      [client.id, who.provider.id, who.service.id]
    );
    return r.insertId;
  };
  const withMessages = await insertConversation();
  const empty = await insertConversation();
  // The newer message gets the lower id.
  await db.execute(
    `INSERT INTO message (conversation_id, sender_id, body, created_at) VALUES
       (?, ?, 'newest', NOW()), (?, ?, 'older', NOW() - INTERVAL 1 HOUR)`,
    [withMessages, who.provider.id, withMessages, client.id]
  );

  const { status, body } = await get("/api/conversations", client.token);
  assert.equal(status, 200);
  const byId = Object.fromEntries(body.conversations.map((c) => [c.conversationId, c]));
  assert.equal(byId[withMessages].lastMessage, "newest");
  assert.equal(byId[withMessages].lastSenderId, who.provider.id);
  assert.equal(byId[withMessages].unreadCount, 1);
  assert.equal(byId[empty].lastMessage, null);
});
