// A7 characterisation tests: every endpoint whose SQL moved from adminController.js and messageController.js
// into models. Written against main's code first; they must pass unchanged before and after the move.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, createUser, startApp } from "./helpers.js";

let app, admin, provider, client, category;
before(async () => {
  app = await startApp();
  [admin, provider, client] = await Promise.all([createUser("admin"), createUser("provider"), createUser("client")]);
  const [c] = await db.execute("INSERT INTO service_category (name) VALUES (?)", [`A7 category ${process.pid}`]);
  category = c.insertId;
});
after(() => app.close());

const call = async (method, path, token, body) => {
  const res = await fetch(`${app.baseUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};

const pendingUser = async () => {
  const u = await createUser("client");
  await db.execute("UPDATE users SET approval_status = 'pending' WHERE id = ?", [u.id]);
  return u;
};
const userRow = async (id) =>
  (await db.execute("SELECT approval_status, approved_by, approved_at, rejection_reason FROM users WHERE id = ?", [id]))[0][0];

const service = async (fields = {}) => {
  const f = { approval_status: "pending", is_visible: true, is_deleted: false, title: "A7 service", ...fields };
  const [r] = await db.execute(
    `INSERT INTO provider_service
       (provider_id, title, description, pricing_type, price_amount, currency, service_location_type,
        approval_status, is_visible, is_deleted, category_id)
     VALUES (?, ?, 'desc', 'hourly', 750.50, 'PHP', 'remote', ?, ?, ?, ?)`,
    [provider.id, f.title, f.approval_status, f.is_visible, f.is_deleted, category]
  );
  return r.insertId;
};
const serviceRow = async (id) =>
  (await db.execute("SELECT approval_status, approved_by, approved_at, rejection_reason FROM provider_service WHERE id = ?", [id]))[0][0];
const notificationsFor = async (userId, type) =>
  (await db.execute("SELECT title, message, related_entity_type, related_entity_id FROM notification WHERE user_id = ? AND type = ? ORDER BY id", [userId, type]))[0];

// ── Admin: users ────────────────────────────────────────────────────────────

test("A7 approve user: 400 bad id, 404 missing, 400 already approved, 200 sets approved_by", async () => {
  assert.deepEqual(await call("PATCH", "/api/admin/users/abc/approve", admin.token), { status: 400, body: { message: "Invalid user ID" } });
  assert.deepEqual(await call("PATCH", "/api/admin/users/999999999/approve", admin.token), { status: 404, body: { message: "User not found" } });
  assert.deepEqual(await call("PATCH", `/api/admin/users/${client.id}/approve`, admin.token), { status: 400, body: { message: "User is already approved" } });

  const u = await pendingUser();
  assert.deepEqual(await call("PATCH", `/api/admin/users/${u.id}/approve`, admin.token), {
    status: 200,
    body: { message: "User approved successfully", user: { id: u.id, approval_status: "approved" } },
  });
  const row = await userRow(u.id);
  assert.equal(row.approval_status, "approved");
  assert.equal(row.approved_by, admin.id);
  assert.ok(row.approved_at);
});

test("A7 reject user: 404 missing, 400 not pending, 200 stores the reason (and null without one)", async () => {
  assert.deepEqual(await call("PATCH", "/api/admin/users/0/reject", admin.token, {}), { status: 400, body: { message: "Invalid user ID" } });
  assert.deepEqual(await call("PATCH", "/api/admin/users/999999999/reject", admin.token, {}), { status: 404, body: { message: "User not found" } });
  assert.deepEqual(await call("PATCH", `/api/admin/users/${client.id}/reject`, admin.token, {}), { status: 400, body: { message: "Only pending users can be rejected" } });

  const u = await pendingUser();
  assert.deepEqual(await call("PATCH", `/api/admin/users/${u.id}/reject`, admin.token, { reason: "blurry ID" }), {
    status: 200,
    body: { message: "User rejected successfully", user: { id: u.id, approval_status: "rejected" } },
  });
  assert.deepEqual({ ...(await userRow(u.id)), approved_at: undefined }, { approval_status: "rejected", approved_by: admin.id, approved_at: undefined, rejection_reason: "blurry ID" });

  const v = await pendingUser();
  assert.equal((await call("PATCH", `/api/admin/users/${v.id}/reject`, admin.token, {})).status, 200);
  assert.equal((await userRow(v.id)).rejection_reason, null);
});

// ── Admin: services ─────────────────────────────────────────────────────────

test("A7 pending services: exact row shape, numeric price, deleted and approved ones left out", async () => {
  const pending = await service({ title: "A7 pending" });
  const deleted = await service({ title: "A7 deleted", is_deleted: true });
  const approved = await service({ title: "A7 approved", approval_status: "approved" });

  const { status, body } = await call("GET", "/api/admin/pending-services", admin.token);
  assert.equal(status, 200);
  const ids = body.services.map((s) => s.serviceId);
  assert.ok(!ids.includes(deleted) && !ids.includes(approved));
  const row = body.services.find((s) => s.serviceId === pending);
  assert.deepEqual(Object.keys(row).sort(), [
    "approvalStatus", "categoryName", "createdAt", "currency", "description", "priceAmount", "pricingType",
    "providerEmail", "providerFirstName", "providerId", "providerLastName", "serviceId", "serviceLocationType",
    "title", "updatedAt",
  ]);
  assert.deepEqual({ ...row, createdAt: typeof row.createdAt, updatedAt: typeof row.updatedAt }, {
    serviceId: pending,
    title: "A7 pending",
    description: "desc",
    pricingType: "hourly",
    priceAmount: 750.5,
    currency: "PHP",
    serviceLocationType: "remote",
    approvalStatus: "pending",
    createdAt: "string",
    updatedAt: "string",
    providerId: provider.id,
    providerFirstName: "Test",
    providerLastName: "provider",
    providerEmail: provider.email,
    categoryName: `A7 category ${process.pid}`,
  });
  // ORDER BY updated_at ASC
  const times = body.services.map((s) => Date.parse(s.updatedAt));
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
});

test("A7 approve service: 400, 404 (missing or deleted), 400 already approved, 200 + notification", async () => {
  assert.deepEqual(await call("PATCH", "/api/admin/services/abc/approve", admin.token), { status: 400, body: { message: "Invalid service ID" } });
  const deleted = await service({ is_deleted: true });
  assert.deepEqual(await call("PATCH", `/api/admin/services/${deleted}/approve`, admin.token), { status: 404, body: { message: "Service not found" } });
  const approved = await service({ approval_status: "approved" });
  assert.deepEqual(await call("PATCH", `/api/admin/services/${approved}/approve`, admin.token), { status: 400, body: { message: "Service is already approved" } });

  const before = (await notificationsFor(provider.id, "service_approved")).length;
  const s = await service({ title: "A7 to approve" });
  assert.deepEqual(await call("PATCH", `/api/admin/services/${s}/approve`, admin.token), {
    status: 200,
    body: { message: "Service approved successfully", service: { id: s, approval_status: "approved" } },
  });
  const row = await serviceRow(s);
  assert.equal(row.approval_status, "approved");
  assert.equal(row.approved_by, admin.id);
  assert.ok(row.approved_at);
  const notes = await notificationsFor(provider.id, "service_approved");
  assert.equal(notes.length, before + 1);
  assert.equal(notes.at(-1).message, 'Your service "A7 to approve" has been approved and is now visible to users.');

  // A rejected service can be approved (only "approved" is refused).
  const rejected = await service({ approval_status: "rejected" });
  assert.equal((await call("PATCH", `/api/admin/services/${rejected}/approve`, admin.token)).status, 200);
});

test("A7 reject service: 404 deleted, 400 not pending, 200 stores reason (null without one)", async () => {
  const deleted = await service({ is_deleted: true });
  assert.deepEqual(await call("PATCH", `/api/admin/services/${deleted}/reject`, admin.token, {}), { status: 404, body: { message: "Service not found" } });
  const approved = await service({ approval_status: "approved" });
  assert.deepEqual(await call("PATCH", `/api/admin/services/${approved}/reject`, admin.token, {}), { status: 400, body: { message: "Only pending services can be rejected" } });

  const s = await service();
  assert.deepEqual(await call("PATCH", `/api/admin/services/${s}/reject`, admin.token, { reason: "no photos" }), {
    status: 200,
    body: { message: "Service rejected successfully", service: { id: s, approval_status: "rejected" } },
  });
  assert.deepEqual({ ...(await serviceRow(s)), approved_at: undefined }, { approval_status: "rejected", approved_by: admin.id, approved_at: undefined, rejection_reason: "no photos" });

  const t = await service();
  assert.equal((await call("PATCH", `/api/admin/services/${t}/reject`, admin.token, {})).status, 200);
  assert.equal((await serviceRow(t)).rejection_reason, null);
});

// ── Admin: message logs ─────────────────────────────────────────────────────

test("A7 message logs: rows, receiver from either side, pagination and clamping", async () => {
  const s = await service({ approval_status: "approved", title: "A7 logged" });
  const [c] = await db.execute("INSERT INTO conversation (client_id, provider_id, provider_service_id) VALUES (?, ?, ?)", [client.id, provider.id, s]);
  // Far in the future, so they are the two newest messages in the table.
  const [m1] = await db.execute("INSERT INTO message (conversation_id, sender_id, body, created_at) VALUES (?, ?, 'from client', NOW() + INTERVAL 1 DAY)", [c.insertId, client.id]);
  const [m2] = await db.execute("INSERT INTO message (conversation_id, sender_id, body, created_at) VALUES (?, ?, 'from provider', NOW() + INTERVAL 2 DAY)", [c.insertId, provider.id]);

  const { status, body } = await call("GET", "/api/admin/message-logs?page=1&limit=2", admin.token);
  assert.equal(status, 200);
  assert.deepEqual(body.messages.map(({ sentAt, ...r }) => ({ ...r, sentAt: typeof sentAt })), [
    {
      messageId: m2.insertId, conversationId: c.insertId, senderId: provider.id, senderName: "Test provider", senderEmail: provider.email,
      receiverId: client.id, receiverName: "Test client", receiverEmail: client.email,
      providerServiceId: s, serviceTitle: "A7 logged", messageBody: "from provider", sentAt: "string",
    },
    {
      messageId: m1.insertId, conversationId: c.insertId, senderId: client.id, senderName: "Test client", senderEmail: client.email,
      receiverId: provider.id, receiverName: "Test provider", receiverEmail: provider.email,
      providerServiceId: s, serviceTitle: "A7 logged", messageBody: "from client", sentAt: "string",
    },
  ]);
  const { page, limit, total, totalPages } = body.pagination;
  assert.deepEqual({ page, limit }, { page: 1, limit: 2 });
  assert.ok(Number.isInteger(total) && total >= 2);
  assert.equal(totalPages, Math.ceil(total / 2));

  // Clamping: page < 1 -> 1, limit > 100 -> 100, junk -> defaults (1, 25).
  assert.deepEqual(
    { ...(await call("GET", "/api/admin/message-logs?page=0&limit=1000", admin.token)).body.pagination, total: 0, totalPages: 0 },
    { page: 1, limit: 100, total: 0, totalPages: 0 }
  );
  const junk = (await call("GET", "/api/admin/message-logs?page=x&limit=y", admin.token)).body;
  assert.deepEqual({ page: junk.pagination.page, limit: junk.pagination.limit }, { page: 1, limit: 25 });
  assert.ok(junk.messages.length <= 25);

  // A page too big for a safe integer: 500 on main (inlined as 2.5e+21, a SQL syntax error) and still 500 now
  // (the model refuses it before any query).
  assert.deepEqual(await call("GET", "/api/admin/message-logs?page=99999999999999999999", admin.token), {
    status: 500, body: { message: "Failed to load message logs" },
  });
});

// ── Messages ────────────────────────────────────────────────────────────────

test("A7 start conversation: every refusal, then 201 with message and provider notification", async () => {
  const start = (body, who = client) => call("POST", "/api/conversations", who.token, body);
  assert.deepEqual(await start({ message: "hi" }), { status: 400, body: { message: "provider_service_id and message are required" } });
  assert.deepEqual(await start({ provider_service_id: 999999999, message: "hi" }), { status: 404, body: { message: "Service not found" } });
  assert.deepEqual(await start({ provider_service_id: await service({ approval_status: "approved", is_deleted: true }), message: "hi" }), { status: 400, body: { message: "Service is no longer available" } });
  assert.deepEqual(await start({ provider_service_id: await service({ approval_status: "approved", is_visible: false }), message: "hi" }), { status: 400, body: { message: "Service is not visible" } });
  assert.deepEqual(await start({ provider_service_id: await service(), message: "hi" }), { status: 400, body: { message: "Service is not approved" } });

  const s = await service({ approval_status: "approved", title: "A7 chat" });
  assert.deepEqual(await start({ provider_service_id: s, message: "hi" }, provider), { status: 400, body: { message: "You cannot message yourself" } });

  const res = await start({ provider_service_id: String(s), message: "  hello there  " });
  assert.equal(res.status, 201);
  assert.equal(res.body.message, "Message sent successfully.");
  const conversationId = res.body.conversationId;
  const [[conv]] = await db.execute("SELECT client_id, provider_id, provider_service_id FROM conversation WHERE id = ?", [conversationId]);
  assert.deepEqual({ ...conv }, { client_id: client.id, provider_id: provider.id, provider_service_id: s });
  const [msgs] = await db.execute("SELECT sender_id, body FROM message WHERE conversation_id = ?", [conversationId]);
  assert.deepEqual(msgs.map((m) => ({ ...m })), [{ sender_id: client.id, body: "hello there" }]);
  const note = (await notificationsFor(provider.id, "message_received")).filter((n) => n.related_entity_id === conversationId);
  assert.deepEqual(note.map((n) => ({ ...n })), [
    { title: "New message", message: "You received a new message about A7 chat.", related_entity_type: "conversation", related_entity_id: conversationId },
  ]);
});

test("A7 reply: notification names the sender from users (client -> message, provider -> reply)", async () => {
  const s = await service({ approval_status: "approved" });
  const { body } = await call("POST", "/api/conversations", client.token, { provider_service_id: s, message: "q" });
  const id = body.conversationId;

  assert.deepEqual(await call("POST", `/api/conversations/${id}/messages`, provider.token, { message: "answer" }), { status: 201, body: { message: "Reply sent." } });
  assert.deepEqual(await call("POST", `/api/conversations/${id}/messages`, client.token, { message: "thanks" }), { status: 201, body: { message: "Reply sent." } });

  const toClient = (await notificationsFor(client.id, "reply_received")).filter((n) => n.related_entity_id === id);
  assert.deepEqual(toClient.map((n) => [n.title, n.message]), [["New reply", "New reply from Test provider."]]);
  const toProvider = (await notificationsFor(provider.id, "message_received")).filter((n) => n.related_entity_id === id);
  assert.deepEqual(toProvider.map((n) => [n.title, n.message]), [
    ["New message", "You received a new message about A7 service."],
    ["New message", "New message from Test client."],
  ]);
});
