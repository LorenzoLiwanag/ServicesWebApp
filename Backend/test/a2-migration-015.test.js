// Migration 015 arrives on live after 016 is already applied. This rebuilds that
// state in a throwaway database of its own (<test db>_m015_test, so it never
// disturbs the shared test database other files use in parallel), seeds bookings
// for every settlement path, and runs the real Database/migrate.js again.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import mysql from "mysql2/promise";
import { assertTestDbName, backendDir } from "./lib/testEnv.js";

if (process.env.NODE_ENV !== "test") throw new Error("Run tests with `npm test`.");
assertTestDbName(process.env.DB_NAME);
const DB = assertTestDbName(process.env.DB_NAME.replace(/_test$/, "_m015_test"));
const FILE_015 = "015_booking_penalty_amount.sql";

const login = {
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  ssl: process.env.DB_SSL === "true" ? { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true } : undefined,
};
const migrate = () => {
  const run = spawnSync(process.execPath, ["Database/migrate.js"], {
    cwd: backendDir, env: { ...process.env, DB_NAME: DB }, encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  return run.stdout;
};

let server, conn;
before(async () => {
  server = await mysql.createConnection(login);
  await server.query(`DROP DATABASE IF EXISTS \`${DB}\``);
  await server.query(`CREATE DATABASE \`${DB}\` CHARACTER SET utf8mb4`);
  migrate();
  conn = await mysql.createConnection({ ...login, database: DB });
  await conn.query("SET time_zone = '+08:00'");
  // Live's state before this deploy: 016 applied, 015 not.
  await conn.query("ALTER TABLE booking_request DROP COLUMN penalty_amount");
  await conn.execute("DELETE FROM _migrations WHERE filename = ?", [FILE_015]);
});
after(async () => {
  await conn?.end();
  await server?.query(`DROP DATABASE IF EXISTS \`${DB}\``);
  await server?.end();
});

test("A2: 015 applies after 016 and backfills only provable penalties", async () => {
  const user = async (role) => {
    const [r] = await conn.execute(
      `INSERT INTO users (first_name, last_name, email, password_hash, role, approval_status)
       VALUES ('M', ?, ?, 'x', ?, 'approved')`,
      [role, `${role}-m015@example.test`, role]
    );
    return r.insertId;
  };
  const clientId = await user("client");
  const providerId = await user("provider");
  await conn.execute("INSERT INTO provider_profile (provider_id, display_name) VALUES (?, 'P')", [providerId]);
  const [svc] = await conn.execute(
    `INSERT INTO provider_service (provider_id, title, pricing_type, price_amount, approval_status)
     VALUES (?, 'S', 'hourly', 500.00, 'approved')`,
    [providerId]
  );

  // cancelled_at is fixed; scheduled_start is relative to it, as is_late was at cancel time.
  const booking = async ({ by, refund = "1000.00", fee = "200.00", start, resolution = null }) => {
    const [r] = await conn.execute(
      `INSERT INTO booking_request
         (client_id, provider_id, provider_service_id, requested_date, requested_time, scheduled_start,
          status, platform_fee, deposit_amount, cancelled_by, refund_due, payout_due, platform_earned,
          cancelled_at, hold_resolution)
       VALUES (?, ?, ?, '2026-11-01', '10:00:00', TIMESTAMP('2026-11-01 08:00:00') + INTERVAL ${start},
          'cancelled', ?, 1000.00, ?, ?, 0, 0, '2026-11-01 08:00:00', ?)`,
      [clientId, providerId, svc.insertId, fee, by, refund, resolution]
    );
    return r.insertId;
  };
  const ids = {
    lateProvider: await booking({ by: "provider", start: "2 HOUR" }),
    lateProviderOddFee: await booking({ by: "provider", fee: "150.51", start: "23 HOUR" }),
    earlyProvider: await booking({ by: "provider", start: "25 HOUR" }),
    unpaidProvider: await booking({ by: "provider", refund: null, start: "2 HOUR" }),
    providerNoShow: await booking({ by: "provider", start: "-1 DAY", resolution: "provider_no_show: did not come" }),
    lateClient: await booking({ by: "client", refund: "0.00", start: "2 HOUR" }),
    customAdmin: await booking({ by: "admin", start: "-1 DAY", resolution: "custom: split" }),
  };

  const out = migrate();
  assert.match(out, /skip {2}016_payment_proof_data\.sql/);
  assert.match(out, new RegExp(`apply ${FILE_015.replace(/\./g, "\\.")}`));

  const [rows] = await conn.query("SELECT id, penalty_amount FROM booking_request");
  const got = Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, rows.find((r) => r.id === id).penalty_amount]));
  assert.deepEqual(got, {
    lateProvider: "200.00",
    lateProviderOddFee: "150.51",
    earlyProvider: null,
    unpaidProvider: null,
    providerNoShow: "200.00",
    lateClient: null,
    customAdmin: null,
  });

  // Re-running is a no-op: 015 is recorded once.
  assert.match(migrate(), /skip {2}015_booking_penalty_amount\.sql/);
});
