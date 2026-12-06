import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { db, startApp } from "./helpers.js";

let app;
before(async () => {
  app = await startApp();
});
after(() => app.close());

// Runs the real script as a child process; it inherits the harness's test database settings.
const createAdmin = (vars) =>
  spawnSync(process.execPath, ["scripts/create-admin.js"], {
    env: { ...process.env, ADMIN_FIRST_NAME: "Ada", ADMIN_LAST_NAME: "Admin", ...vars },
    encoding: "utf8",
  });

const countUsers = async (email) => {
  const [[row]] = await db.execute("SELECT COUNT(*) AS n FROM users WHERE email = ?", [email]);
  return row.n;
};

const login = (email, password) =>
  fetch(`${app.baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

test("A3: the created admin logs in with role admin, and the script never prints the password", async () => {
  const email = `a3-ok-${process.pid}@example.test`;
  const password = "correct-horse-battery-12";
  const run = createAdmin({ ADMIN_EMAIL: email, ADMIN_PASSWORD: password });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(!run.stdout.includes(password) && !run.stderr.includes(password));

  const res = await login(email, password);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).user.role, "admin");

  const [[row]] = await db.execute("SELECT approval_status, is_active FROM users WHERE email = ?", [email]);
  assert.equal(row.approval_status, "approved");
  assert.equal(row.is_active, 1);
});

test("A3: a second run with the same email exits non-zero and changes nothing", async () => {
  const email = `a3-dup-${process.pid}@example.test`;
  assert.equal(createAdmin({ ADMIN_EMAIL: email, ADMIN_PASSWORD: "first-password-123456" }).status, 0);
  const [[before]] = await db.execute("SELECT password_hash FROM users WHERE email = ?", [email]);

  const again = createAdmin({ ADMIN_EMAIL: email, ADMIN_PASSWORD: "other-password-123456" });
  assert.notEqual(again.status, 0);
  assert.equal(await countUsers(email), 1);
  const [[after]] = await db.execute("SELECT password_hash FROM users WHERE email = ?", [email]);
  assert.equal(after.password_hash, before.password_hash);
});

test("A3: a password shorter than 12 characters exits non-zero and inserts nothing", async () => {
  const email = `a3-short-${process.pid}@example.test`;
  const run = createAdmin({ ADMIN_EMAIL: email, ADMIN_PASSWORD: "elevenchars" });
  assert.notEqual(run.status, 0);
  assert.equal(await countUsers(email), 0);
});

test("A3: a missing variable exits non-zero and inserts nothing", async () => {
  const email = `a3-missing-${process.pid}@example.test`;
  const run = createAdmin({ ADMIN_EMAIL: email, ADMIN_PASSWORD: "" });
  assert.notEqual(run.status, 0);
  assert.equal(await countUsers(email), 0);
});
