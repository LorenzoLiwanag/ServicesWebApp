import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, seedBasics, signToken, startApp } from "./helpers.js";

let app;
before(async () => {
  app = await startApp();
});
after(() => app.close());

test("GET /api/health returns 200 through the helper", async () => {
  const res = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(res.status, 200);
});

test("the live connection is a _test database", async () => {
  const [[{ name }]] = await db.query("SELECT DATABASE() AS name");
  assert.match(name, /_test$/);
});

test("seeded users authenticate with a signed token", async () => {
  const { client } = await seedBasics();
  const res = await fetch(`${app.baseUrl}/api/auth/me`, {
    headers: { Authorization: `Bearer ${signToken(client.id, "client")}` },
  });
  assert.equal(res.status, 200);
});
