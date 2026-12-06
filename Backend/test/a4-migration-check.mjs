// A4: shows that migration 014 applies to a booking_payment table that already
// has rows, and that a pre-existing duplicate live reference makes it fail
// without changing anything. Run after `npm test` (which leaves rows behind):
//   node test/a4-migration-check.mjs
// It only touches this worktree's _test database.
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { assertTestDbName, backendDir, dbNameFor, readCredentials } from "./lib/testEnv.js";

const dbName = assertTestDbName(dbNameFor(path.resolve(backendDir, "..")));
const creds = readCredentials();
const conn = await mysql.createConnection({ ...creds, database: dbName });
const [[{ db }]] = await conn.query("SELECT DATABASE() AS db");
assertTestDbName(db);

const migration = fs
  .readFileSync(path.join(backendDir, "Database/migrations/014_unique_live_deposit_reference.sql"), "utf8")
  .split("\n").filter((l) => !l.trim().startsWith("--")).join("\n").trim().replace(/;$/, "");
const undo = `ALTER TABLE booking_payment
  DROP INDEX uq_booking_payment_live_deposit_reference, DROP COLUMN live_deposit_reference`;
const hasColumn = async () =>
  (await conn.query("SHOW COLUMNS FROM booking_payment LIKE 'live_deposit_reference'"))[0].length === 1;
const DUPLICATES = `SELECT gcash_reference, COUNT(*) AS n FROM booking_payment
  WHERE kind = 'deposit' AND status IN ('submitted', 'verified')
  GROUP BY gcash_reference HAVING COUNT(*) > 1`;

try {
  // 1. Back to the pre-014 shape, keeping the rows, then apply 014 again.
  await conn.query(undo);
  const [[{ total }]] = await conn.query("SELECT COUNT(*) AS total FROM booking_payment");
  const [[{ rejectedShared }]] = await conn.query(
    `SELECT COUNT(*) AS rejectedShared FROM booking_payment p
     WHERE status = 'rejected' AND EXISTS (SELECT 1 FROM booking_payment q
       WHERE q.id <> p.id AND q.gcash_reference = p.gcash_reference)`
  );
  await conn.query(migration);
  console.log(`1. 014 applied to ${total} existing rows (${rejectedShared} rejected rows share a reference): column present = ${await hasColumn()}`);

  // 2. Pre-014 shape plus a duplicate live deposit: 014 must fail and change nothing.
  await conn.query(undo);
  await conn.query(
    `INSERT INTO booking_payment (booking_request_id, kind, status, amount, gcash_reference)
     SELECT booking_request_id, 'deposit', 'submitted', amount, gcash_reference FROM booking_payment
     WHERE kind = 'deposit' AND status = 'submitted' LIMIT 1`
  );
  const [dups] = await conn.query(DUPLICATES);
  try {
    await conn.query(migration);
    console.log("2. UNEXPECTED: 014 applied despite a duplicate live reference");
    process.exitCode = 1;
  } catch (err) {
    console.log(`2. duplicate check query found ${dups.length} reference(s); 014 failed with ${err.code}; column present = ${await hasColumn()}`);
  }
} finally {
  await conn.end();
}
