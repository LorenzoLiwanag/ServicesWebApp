import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { db, createUser, startApp } from "./helpers.js";
import { passwordResetEmailHtml } from "../src/services/emailService.js";

let app;
before(async () => {
  app = await startApp();
});
after(() => app.close());

const NEW_PASSWORD = "NewPassw0rd!";

// Inserts a reset token for the user; returns the raw token the email link would carry.
const issueToken = async (userId, expiresSql) => {
  const raw = crypto.randomBytes(32).toString("hex");
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  await db.execute(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ${expiresSql})`,
    [userId, hash]
  );
  return raw;
};

const reset = (token) =>
  fetch(`${app.baseUrl}/api/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, newPassword: NEW_PASSWORD, confirmPassword: NEW_PASSWORD }),
  });

test("A6: two simultaneous resets with one token give exactly one success", async () => {
  const user = await createUser("client");
  const token = await issueToken(user.id, "NOW() + INTERVAL 15 MINUTE");

  const statuses = (await Promise.all([reset(token), reset(token)])).map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 400]);

  const [[row]] = await db.execute("SELECT password_hash FROM users WHERE id = ?", [user.id]);
  assert.equal(await bcrypt.compare(NEW_PASSWORD, row.password_hash), true);
  assert.equal((await reset(token)).status, 400);
});

test("A6: an expired token is refused and the password is unchanged", async () => {
  const user = await createUser("client");
  const token = await issueToken(user.id, "NOW() - INTERVAL 1 MINUTE");

  assert.equal((await reset(token)).status, 400);
  const [[row]] = await db.execute("SELECT password_hash FROM users WHERE id = ?", [user.id]);
  assert.equal(await bcrypt.compare(NEW_PASSWORD, row.password_hash), false);
});

test("A6: the reset email escapes HTML in the first name", () => {
  const html = passwordResetEmailHtml({ firstName: "<script>", resetLink: "http://localhost/reset" });
  assert.ok(html.includes("Hi &lt;script&gt;,"));
  assert.ok(!html.includes("<script>"));
});
