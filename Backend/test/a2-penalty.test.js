import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, createUser, startApp } from "./helpers.js";

let app, admin, client;
before(async () => {
  app = await startApp();
  [admin, client] = await Promise.all([createUser("admin"), createUser("client")]);
});
after(() => app.close());

const api = (path, token, method = "GET", body) =>
  fetch(`${app.baseUrl}/api${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

// A provider with GCash details and one approved hourly service (500.00/hr). Each test gets its own.
const newProvider = async () => {
  const provider = await createUser("provider");
  await db.execute("UPDATE provider_profile SET gcash_name = 'Test', gcash_number = '09171234567' WHERE provider_id = ?", [provider.id]);
  const [svc] = await db.execute(
    `INSERT INTO provider_service (provider_id, title, pricing_type, price_amount, approval_status)
     VALUES (?, 'Test service', 'hourly', 500.00, 'approved')`,
    [provider.id]
  );
  return { ...provider, serviceId: svc.insertId };
};

// A paid (confirmed) ₱2,000 job: ₱1,000 deposit, ₱200 fee, starting `startSql`.
const confirmedBooking = async (provider, startSql = "NOW() + INTERVAL 2 HOUR", extra = "") => {
  const [result] = await db.execute(
    `INSERT INTO booking_request
       (client_id, provider_id, provider_service_id, requested_date, requested_time, scheduled_start,
        status, agreed_total, fee_rate, platform_fee, deposit_amount, deposit_due_at ${extra ? ", on_hold, hold_reason, held_by, held_at" : ""})
     VALUES (?, ?, ?, DATE(${startSql}), TIME(${startSql}), ${startSql},
        'confirmed', 2000.00, 0.100, 200.00, 1000.00, NOW() - INTERVAL 1 DAY ${extra ? ", TRUE, 'No-show', ?, NOW()" : ""})`,
    extra ? [client.id, provider.id, provider.serviceId, client.id] : [client.id, provider.id, provider.serviceId]
  );
  return result.insertId;
};

const pendingBooking = async (provider) => {
  const [result] = await db.execute(
    `INSERT INTO booking_request (client_id, provider_id, provider_service_id, requested_date, requested_time, status)
     VALUES (?, ?, ?, CURDATE() + INTERVAL 7 DAY, '10:00:00', 'pending')`,
    [client.id, provider.id, provider.serviceId]
  );
  return result.insertId;
};

const accept = (provider, bookingId) =>
  api(`/bookings/${bookingId}/respond`, provider.token, "PATCH", { status: "accepted", estimatedHours: 2 });

const balanceOf = async (provider) => {
  const [[row]] = await db.execute("SELECT penalty_balance FROM provider_profile WHERE provider_id = ?", [provider.id]);
  return row.penalty_balance;
};
const penaltyAmountOf = async (bookingId) => {
  const [[row]] = await db.execute("SELECT penalty_amount FROM booking_request WHERE id = ?", [bookingId]);
  return row.penalty_amount;
};
const penaltyRows = async (provider) => {
  const [rows] = await db.execute(
    `SELECT bp.booking_request_id, bp.status, bp.amount, bp.gcash_reference, bp.created_by, bp.reviewed_by
     FROM booking_payment bp JOIN booking_request br ON br.id = bp.booking_request_id
     WHERE bp.kind = 'penalty' AND br.provider_id = ? ORDER BY bp.id`,
    [provider.id]
  );
  return rows;
};
const pay = (provider, body, token = admin.token) =>
  api(`/admin/providers/${provider.id}/penalty-paid`, token, "POST", body);

// A provider who cancelled a paid booking late: owes 200.00.
const penalisedProvider = async () => {
  const provider = await newProvider();
  const bookingId = await confirmedBooking(provider);
  const res = await api(`/bookings/${bookingId}/cancel`, provider.token, "PATCH");
  assert.equal(res.status, 200);
  return { provider, bookingId };
};

test("A2-1: a late provider cancel records penalty_amount 200.00 on the booking and raises the balance by 200.00", async () => {
  const { provider, bookingId } = await penalisedProvider();
  assert.equal(await penaltyAmountOf(bookingId), "200.00");
  assert.equal(await balanceOf(provider), "200.00");
});

test("A2-1b: an early provider cancel (no penalty) leaves penalty_amount NULL", async () => {
  const provider = await newProvider();
  const bookingId = await confirmedBooking(provider, "NOW() + INTERVAL 3 DAY");
  assert.equal((await api(`/bookings/${bookingId}/cancel`, provider.token, "PATCH")).status, 200);
  assert.equal(await penaltyAmountOf(bookingId), null);
  assert.equal(await balanceOf(provider), "0.00");
});

test("A2-2: a dispute resolved as provider no-show records penalty_amount 200.00 and raises the balance by 200.00", async () => {
  const provider = await newProvider();
  const bookingId = await confirmedBooking(provider, "NOW() - INTERVAL 1 HOUR", "held");
  const res = await api(`/admin/bookings/${bookingId}/resolve`, admin.token, "POST",
    { outcome: "provider_no_show", note: "Provider did not arrive." });
  assert.equal(res.status, 200);
  assert.equal(await penaltyAmountOf(bookingId), "200.00");
  assert.equal(await balanceOf(provider), "200.00");
});

test("A2-3/4: a penalised provider can't accept; after a full 200.00 payment the balance is 0.00, one penalty row exists, and accept works", async () => {
  const { provider, bookingId } = await penalisedProvider();
  const pending = await pendingBooking(provider);

  const refused = await accept(provider, pending);
  assert.equal(refused.status, 400);
  assert.match((await refused.json()).message, /unpaid cancellation penalty of ₱200\.00/);

  const res = await pay(provider, { amount: 200, reference: "PEN200REF" });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.remaining, 0);
  assert.equal(await balanceOf(provider), "0.00");
  assert.deepEqual(await penaltyRows(provider), [{
    booking_request_id: bookingId, status: "verified", amount: "200.00",
    gcash_reference: "PEN200REF", created_by: admin.id, reviewed_by: admin.id,
  }]);

  assert.equal((await accept(provider, pending)).status, 200);
});

test("A2-5: a partial 50.00 payment leaves 150.00, and the provider still can't accept", async () => {
  const { provider } = await penalisedProvider();
  const res = await pay(provider, { amount: "50.00" });
  assert.equal(res.status, 200);
  assert.equal(await balanceOf(provider), "150.00");
  const rows = await penaltyRows(provider);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount, "50.00");
  assert.equal(rows[0].gcash_reference, null);
  assert.equal((await accept(provider, await pendingBooking(provider))).status, 400);
});

test("A2-6: refusals write no row and leave the balance unchanged", async () => {
  const { provider } = await penalisedProvider();
  const clean = await newProvider();
  const cases = [
    [provider, { amount: 250 }, admin.token, 400, /more than the ₱200\.00 owed/],
    [provider, { amount: 200.01 }, admin.token, 400, /more than/],
    [provider, { amount: 0 }, admin.token, 400, /more than ₱0/],
    [provider, { amount: -5 }, admin.token, 400, /more than ₱0/],
    [provider, { amount: 1.005 }, admin.token, 400, /2 decimal places/],
    [provider, { amount: "abc" }, admin.token, 400, /more than ₱0/],
    [provider, {}, admin.token, 400, /more than ₱0/],
    [provider, { amount: true }, admin.token, 400, /more than ₱0/],
    [provider, { amount: 200, reference: "x" }, admin.token, 400, /reference/],
    [clean, { amount: 50 }, admin.token, 400, /no unpaid penalty/],
    [provider, { amount: 200 }, provider.token, 403, null],
    [provider, { amount: 200 }, client.token, 403, null],
  ];
  for (const [who, body, token, status, message] of cases) {
    const res = await pay(who, body, token);
    assert.equal(res.status, status, JSON.stringify(body));
    if (message) assert.match((await res.json()).message, message);
  }
  assert.equal(await balanceOf(provider), "200.00");
  assert.equal(await balanceOf(clean), "0.00");
  assert.deepEqual(await penaltyRows(provider), []);
  assert.deepEqual(await penaltyRows(clean), []);
});

test("A2-6: two simultaneous 200.00 payments give one success and one refusal", async () => {
  const { provider } = await penalisedProvider();
  const statuses = (await Promise.all([pay(provider, { amount: 200 }), pay(provider, { amount: 200 })]))
    .map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 400]);
  assert.equal(await balanceOf(provider), "0.00");
  assert.equal((await penaltyRows(provider)).length, 1);
});

test("A2: with two penalised bookings, the payment references the oldest", async () => {
  const provider = await newProvider();
  const first = await confirmedBooking(provider);
  const second = await confirmedBooking(provider);
  assert.equal((await api(`/bookings/${first}/cancel`, provider.token, "PATCH")).status, 200);
  assert.equal((await api(`/bookings/${second}/cancel`, provider.token, "PATCH")).status, 200);
  // Move the first cancel a minute later, so the second booking is unambiguously the oldest
  // penalty (and "oldest" can't be confused with "lowest id").
  await db.execute("UPDATE booking_request SET cancelled_at = cancelled_at + INTERVAL 1 MINUTE WHERE id = ?", [first]);
  assert.equal(await balanceOf(provider), "400.00");

  assert.equal((await pay(provider, { amount: 200 })).status, 200);
  assert.equal(await balanceOf(provider), "200.00");
  assert.equal((await penaltyRows(provider))[0].booking_request_id, second);
});

test("A2: a balance with no penalised booking is refused (409), not recorded against an invented booking", async () => {
  const provider = await newProvider();
  await db.execute("UPDATE provider_profile SET penalty_balance = 200.00 WHERE provider_id = ?", [provider.id]);
  const res = await pay(provider, { amount: 200 });
  assert.equal(res.status, 409);
  assert.equal(await balanceOf(provider), "200.00");
  assert.deepEqual(await penaltyRows(provider), []);
});

test("A2: the admin penalties list shows owing providers only, with the booking to record against", async () => {
  const { provider, bookingId } = await penalisedProvider();
  const clean = await newProvider();
  const res = await api("/admin/payments/penalties", admin.token);
  assert.equal(res.status, 200);
  const { penalties } = await res.json();
  const mine = penalties.find((p) => p.providerId === provider.id);
  assert.equal(mine.penaltyBalance, 200);
  assert.equal(mine.bookingId, bookingId);
  assert.equal(penalties.some((p) => p.providerId === clean.id), false);
  assert.equal((await api("/admin/payments/penalties", client.token)).status, 403);
});
