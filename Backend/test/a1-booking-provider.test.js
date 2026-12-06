import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, createUser, seedBasics, startApp } from "./helpers.js";

let app, who;
before(async () => {
  app = await startApp();
  who = await seedBasics();
});
after(() => app.close());

// A week ahead, so the "must be in the future" check always passes.
const requestedDate = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);

const book = (token, body) =>
  fetch(`${app.baseUrl}/api/bookings`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ requestedDate, requestedTime: "10:00", ...body }),
  });

const providerOf = async (bookingId) => {
  const [[row]] = await db.execute("SELECT provider_id FROM booking_request WHERE id = ?", [bookingId]);
  return row.provider_id;
};

test("A1: a body providerId for another provider is ignored; the service owner is stored", async () => {
  const other = await createUser("provider");
  const client = await createUser("client");
  const res = await book(client.token, { providerServiceId: who.service.id, providerId: other.id });
  assert.equal(res.status, 201);
  const { booking } = await res.json();
  assert.equal(await providerOf(booking.bookingId), who.provider.id);
});

test("A1: a request with no providerId creates the booking", async () => {
  const client = await createUser("client");
  const res = await book(client.token, { providerServiceId: who.service.id });
  assert.equal(res.status, 201);
  const { booking } = await res.json();
  assert.equal(await providerOf(booking.bookingId), who.provider.id);
});

test("A1: a request with no providerServiceId still returns 400", async () => {
  const client = await createUser("client");
  const res = await book(client.token, { providerId: who.provider.id });
  assert.equal(res.status, 400);
});
