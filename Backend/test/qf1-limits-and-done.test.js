import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, createUser, seedBasics, startApp } from "./helpers.js";

let app, who;
before(async () => {
  app = await startApp();
  who = await seedBasics();
});
after(() => app.close());

// ── (b) "Mark as done" opens at the booking's start time (Q-E, DEC-008) ──────

// A confirmed booking whose start is `startSql`, computed by the DB (Manila NOW()).
const confirmedBooking = async (startSql) => {
  const [result] = await db.execute(
    `INSERT INTO booking_request
       (client_id, provider_id, provider_service_id, requested_date, requested_time, scheduled_start,
        status, deposit_amount, deposit_due_at)
     VALUES (?, ?, ?, DATE(${startSql}), TIME(${startSql}), ${startSql},
        'confirmed', 250.00, NOW() - INTERVAL 1 DAY)`,
    [who.client.id, who.provider.id, who.service.id]
  );
  return result.insertId;
};

const markDone = (bookingId) =>
  fetch(`${app.baseUrl}/api/bookings/${bookingId}/work-done`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${who.provider.token}` },
  });

const statusOf = async (bookingId) => {
  const [[row]] = await db.execute("SELECT status, work_done_at FROM booking_request WHERE id = ?", [bookingId]);
  return row;
};

test("QF1: Mark as done is refused later the same day, before the start time", async () => {
  // About 2 hours ahead, capped at the end of today so it stays on the same service day.
  const bookingId = await confirmedBooking("LEAST(NOW() + INTERVAL 2 HOUR, TIMESTAMP(CURDATE(), '23:59:59'))");
  const [[pre]] = await db.execute(
    "SELECT DATE(scheduled_start) = CURDATE() AS same_day, scheduled_start > NOW() AS future FROM booking_request WHERE id = ?",
    [bookingId]
  );
  assert.deepEqual([pre.same_day, pre.future], [1, 1], "precondition: start is later today");

  const res = await markDone(bookingId);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).message, "You can mark the job done from the booking's start time.");
  const row = await statusOf(bookingId);
  assert.equal(row.status, "confirmed");
  assert.equal(row.work_done_at, null);
});

test("QF1: Mark as done succeeds once the start time has passed", async () => {
  const bookingId = await confirmedBooking("NOW() - INTERVAL 1 HOUR");
  const res = await markDone(bookingId);
  assert.equal(res.status, 200);
  const row = await statusOf(bookingId);
  assert.equal(row.status, "work_done");
  assert.notEqual(row.work_done_at, null);
});

// ── (a) Every limiter answers 429 with { message } ──────────────────────────
// The limiters skip only while NODE_ENV === "test", and they read it per request.
// Flipping it here (own process, nothing else reads it per request) exercises the
// real mounted limiters with their real limits.

test("QF1: all 6 rate limiters return 429 with a message key", async () => {
  const client = await createUser("client");
  const limiters = [
    ["/api/auth/login", 5, "Too many login attempts. Please try again in 15 minutes."],
    ["/api/auth/register", 10, "Too many registration attempts. Please try again later."],
    ["/api/auth/forgot-password", 5, "Too many password reset requests. Please try again later."],
    ["/api/auth/reset-password", 5, "Too many password reset attempts. Please try again later."],
    ["/api/bookings", 20, "Too many requests. Please try again later."],
    ["/api/contact", 5, "Too many requests. Please try again later."],
  ];
  const post = (path) =>
    fetch(`${app.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${client.token}` },
      body: "{}",
    });

  process.env.NODE_ENV = "development";
  try {
    for (const [path, max, text] of limiters) {
      for (let i = 0; i < max; i++) {
        const res = await post(path);
        await res.arrayBuffer();
        assert.notEqual(res.status, 429, `${path} request ${i + 1} of ${max} should pass the limiter`);
      }
      const res = await post(path);
      assert.equal(res.status, 429, `${path} request ${max + 1}`);
      assert.deepEqual(await res.json(), { message: text }, path);
    }
  } finally {
    process.env.NODE_ENV = "test";
  }
});
