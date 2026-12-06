// Shared test helpers. Import this first in a test file; it refuses to load unless
// the harness (npm test) set up the test environment, and it checks the live
// connection with SELECT DATABASE() before handing anything back.
import { once } from "node:events";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { assertTestDbName } from "./lib/testEnv.js";

if (process.env.NODE_ENV !== "test") {
  throw new Error("Run tests with `npm test` (NODE_ENV=test was not set by the harness).");
}
assertTestDbName(process.env.DB_NAME);

// Dynamic imports so the checks above run before any app module (and its pool) loads.
const { default: app } = await import("../app.js");
const { default: db } = await import("../src/config/Database.js");

const [[{ name: connectedTo }]] = await db.query("SELECT DATABASE() AS name");
try {
  assertTestDbName(connectedTo);
} catch (err) {
  await db.end();
  throw err;
}

export { db };

// Starts the real app on an ephemeral port. Call `await close()` in `after`:
// it also ends the shared pool, or the test process would never exit.
export const startApp = async () => {
  const server = app.listen(0);
  await once(server, "listening");
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    close: async () => {
      server.closeAllConnections();
      server.close();
      await db.end();
    },
  };
};

export const signToken = (userId, role) =>
  jwt.sign({ userId, role }, process.env.JWT_SECRET, { expiresIn: "1h" });

export const PASSWORD = "Passw0rd!test";
let passwordHash;
let counter = 0;

// An approved user (and a provider_profile row for providers). Emails are unique per call.
export const createUser = async (role) => {
  passwordHash ??= await bcrypt.hash(PASSWORD, 4);
  const email = `${role}-${process.pid}-${++counter}@example.test`;
  const [result] = await db.execute(
    `INSERT INTO users (first_name, last_name, email, password_hash, role, approval_status)
     VALUES (?, ?, ?, ?, ?, 'approved')`,
    ["Test", role, email, passwordHash, role]
  );
  if (role === "provider") {
    await db.execute("INSERT INTO provider_profile (provider_id, display_name) VALUES (?, ?)", [
      result.insertId,
      "Test Provider",
    ]);
  }
  return { id: result.insertId, email, role, token: signToken(result.insertId, role) };
};

// One approved client, provider and admin, plus one approved hourly service (500.00/hr).
export const seedBasics = async () => {
  const [client, provider, admin] = await Promise.all([
    createUser("client"),
    createUser("provider"),
    createUser("admin"),
  ]);
  const [result] = await db.execute(
    `INSERT INTO provider_service (provider_id, title, pricing_type, price_amount, approval_status)
     VALUES (?, 'Test service', 'hourly', 500.00, 'approved')`,
    [provider.id]
  );
  return { client, provider, admin, service: { id: result.insertId, providerId: provider.id } };
};
