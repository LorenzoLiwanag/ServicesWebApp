import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { db, createUser, seedBasics, startApp } from "./helpers.js";

// The proof folder for this file only: a fresh temp folder whose own name starts
// with a dot, so the disk fallback is tested under a dot-folder (QA-1). The real
// uploads/payment-proofs is never touched. The controller reads
// PAYMENT_PROOF_DIR per request, so setting it here (after the imports) works.
const PROOF_DIR = fs.mkdtempSync(path.join(os.tmpdir(), ".dot-swa-host3-"));
process.env.PAYMENT_PROOF_DIR = PROOF_DIR;
const proofFiles = () => fs.readdirSync(PROOF_DIR).length;

let app, who;
before(async () => {
  app = await startApp();
  who = await seedBasics();
});
after(async () => {
  await app.close();
  fs.rmSync(PROOF_DIR, { recursive: true, force: true });
});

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

const upload = (booking, bytes, reference) => {
  const form = new FormData();
  form.append("gcashReference", reference);
  form.append("gcashNumber", "09171234567");
  form.append("screenshot", new Blob([bytes]), "proof.png");
  return fetch(`${app.baseUrl}/api/bookings/${booking.bookingId}/deposit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${booking.client.token}` },
    body: form,
  });
};

const getProof = (paymentId, token) =>
  fetch(`${app.baseUrl}/api/payments/${paymentId}/proof`, { headers: { Authorization: `Bearer ${token}` } });

const paymentIdOf = async (bookingId) => {
  const [rows] = await db.execute(
    "SELECT id FROM booking_payment WHERE booking_request_id = ? AND kind = 'deposit'",
    [bookingId]
  );
  return rows.map((r) => r.id);
};

// PNG signature followed by random bytes, exactly 5 MB (the upload limit).
const fiveMbPng = () => {
  const bytes = crypto.randomBytes(5 * 1024 * 1024);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  return bytes;
};

test("HOST3: a 5 MB proof round-trips byte for byte from the database, with no file in the proof folder", async () => {
  const booking = await acceptedBooking();
  const bytes = fiveMbPng();
  const filesBefore = proofFiles();

  const res = await upload(booking, bytes, `H3A${booking.bookingId}`);
  assert.equal(res.status, 201);
  assert.equal(proofFiles(), filesBefore);

  const [paymentId] = await paymentIdOf(booking.bookingId);
  for (const token of [booking.client.token, who.admin.token]) {
    const proof = await getProof(paymentId, token);
    assert.equal(proof.status, 200);
    assert.equal(proof.headers.get("content-type"), "image/png");
    assert.equal(proof.headers.get("x-content-type-options"), "nosniff");
    const body = Buffer.from(await proof.arrayBuffer());
    assert.equal(body.length, 5 * 1024 * 1024);
    assert.ok(body.equals(bytes));
  }

  // The admin queue lists the deposit without the bytes.
  const queue = await fetch(`${app.baseUrl}/api/admin/payments/deposits`, {
    headers: { Authorization: `Bearer ${who.admin.token}` },
  });
  assert.equal(queue.status, 200);
  const listed = (await queue.json()).deposits.find((d) => d.paymentId === paymentId);
  assert.ok(listed);
  assert.equal("proofData" in listed, false);
});

test("HOST3: another client and the provider get 404 for someone else's proof", async () => {
  const booking = await acceptedBooking();
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  assert.equal((await upload(booking, png, `H3B${booking.bookingId}`)).status, 201);
  const [paymentId] = await paymentIdOf(booking.bookingId);

  const stranger = await createUser("client");
  assert.equal((await getProof(paymentId, stranger.token)).status, 404);
  assert.equal((await getProof(paymentId, who.provider.token)).status, 404);
});

test("HOST3: the magic-byte check still rejects a non-image", async () => {
  const booking = await acceptedBooking();
  const res = await upload(booking, Buffer.from("%PDF-1.7 not an image"), `H3C${booking.bookingId}`);
  assert.equal(res.status, 400);
  assert.equal((await res.json()).message, "Upload a screenshot of your GCash payment (JPG, PNG or WebP).");
  assert.deepEqual(await paymentIdOf(booking.bookingId), []);
});

test("HOST3: an old row with no proof_data is served from disk, even under a dot-folder (QA-1)", async () => {
  // A synthetic file in the temp .dot- folder; a joined absolute path made
  // sendFile refuse anything under a dot-folder.
  const booking = await acceptedBooking();
  const fileName = `${crypto.randomUUID()}.png`;
  const bytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), crypto.randomBytes(256)]);
  fs.writeFileSync(path.join(PROOF_DIR, fileName), bytes);
  try {
    const [result] = await db.execute(
      `INSERT INTO booking_payment (booking_request_id, kind, status, amount, gcash_reference, proof_path)
       VALUES (?, 'deposit', 'submitted', 250.00, ?, ?)`,
      [booking.bookingId, `H3E${booking.bookingId}`, fileName]
    );
    const res = await getProof(result.insertId, booking.client.token);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/png");
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(bytes));
  } finally {
    fs.rmSync(path.join(PROOF_DIR, fileName), { force: true });
  }
});

test("HOST3: an old row with no proof_data and no file on disk gets 404", async () => {
  const booking = await acceptedBooking();
  const [result] = await db.execute(
    `INSERT INTO booking_payment (booking_request_id, kind, status, amount, gcash_reference, proof_path)
     VALUES (?, 'deposit', 'submitted', 250.00, ?, ?)`,
    [booking.bookingId, `H3D${booking.bookingId}`, `${crypto.randomUUID()}.png`]
  );
  const res = await getProof(result.insertId, booking.client.token);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).message, "Proof file is missing");
});
