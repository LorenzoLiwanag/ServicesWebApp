// Creates one approved admin. Values come from env vars, or --email/--password/--first-name/--last-name:
//   ADMIN_EMAIL=.. ADMIN_PASSWORD=.. ADMIN_FIRST_NAME=.. ADMIN_LAST_NAME=.. npm run admin:create
// Never prints the password. Prefer env vars: arguments are visible in the process list.
import bcrypt from "bcrypt";
import database from "../src/config/Database.js";

const MIN_PASSWORD_LENGTH = 12;
const BCRYPT_COST = 10; // same as authService.js

const fail = (message) => {
  console.error(`create-admin: ${message}`);
  process.exit(1);
};

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  args[process.argv[i]?.replace(/^--/, "")] = process.argv[i + 1];
}

const email = (args.email ?? process.env.ADMIN_EMAIL ?? "").trim().toLowerCase(); // login lowercases it
const password = args.password ?? process.env.ADMIN_PASSWORD ?? "";
const firstName = (args["first-name"] ?? process.env.ADMIN_FIRST_NAME ?? "").trim();
const lastName = (args["last-name"] ?? process.env.ADMIN_LAST_NAME ?? "").trim();

if (!email || !password || !firstName || !lastName) {
  fail("ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_FIRST_NAME and ADMIN_LAST_NAME are all required.");
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("invalid email.");
if (password.length < MIN_PASSWORD_LENGTH) fail(`password must be at least ${MIN_PASSWORD_LENGTH} characters.`);

try {
  const [existing] = await database.execute("SELECT id FROM users WHERE email = ?", [email]);
  if (existing.length > 0) fail(`a user with email "${email}" already exists. Nothing changed.`);

  const hash = await bcrypt.hash(password, BCRYPT_COST);
  const [result] = await database.execute(
    `INSERT INTO users (first_name, last_name, email, password_hash, role, approval_status, approved_at, is_active)
     VALUES (?, ?, ?, ?, 'admin', 'approved', NOW(), 1)`,
    [firstName, lastName, email, hash]
  );
  console.log(`Admin created: id=${result.insertId} email=${email}`);
} catch (err) {
  fail(err.code === "ER_DUP_ENTRY" ? `email "${email}" already exists.` : `failed: ${err.message}`);
} finally {
  await database.end();
}
