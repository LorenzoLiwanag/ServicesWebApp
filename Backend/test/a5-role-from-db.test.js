import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, createUser, signToken, startApp } from "./helpers.js";

let app;
before(async () => {
  app = await startApp();
});
after(() => app.close());

const adminRoute = (token) =>
  fetch(`${app.baseUrl}/api/admin/pending-users`, {
    headers: { Authorization: `Bearer ${token}` },
  });

test("A5: an admin token stops working on admin routes once the database role is client", async () => {
  const admin = await createUser("admin");
  assert.equal((await adminRoute(admin.token)).status, 200);

  await db.execute("UPDATE users SET role = 'client' WHERE id = ?", [admin.id]);
  assert.equal((await adminRoute(admin.token)).status, 403);
});

test("A5: a client's token that claims role admin is refused", async () => {
  const client = await createUser("client");
  assert.equal((await adminRoute(signToken(client.id, "admin"))).status, 403);
});
