// Exits 1 if the database holds any of the accounts from `npm run seed` / the old seed_admin.js.
// Their passwords are in git history, so they must never exist on a public site.
// Run from Backend/ with the staging env loaded: node --env-file=<staging.env> <this file>
import database from "../../Backend/src/config/Database.js";

const SEEDED = [
  "alice@example.com", "bob@example.com", "carol@example.com", "dan@example.com",
  "admin@example.com", "admin@test.com",
];

try {
  const [rows] = await database.query("SELECT email FROM users WHERE email IN (?)", [SEEDED]);
  if (rows.length > 0) {
    console.error(`Seeded accounts found (${rows.length}). Delete them before going public.`);
    process.exitCode = 1;
  }
} catch (err) {
  console.error("Seeded-account check failed:", err.message);
  process.exitCode = 1;
} finally {
  await database.end();
}
