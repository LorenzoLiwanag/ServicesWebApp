// Render start step: creates the database named by DB_NAME if it does not exist yet, so the migrations
// that follow have somewhere to run. Uses the DB_* settings (TLS when DB_SSL=true). Prints nothing secret.
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const mysql = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../Backend/package.json"))("mysql2/promise");

const name = process.env.DB_NAME;
if (!name || !/^[A-Za-z0-9_]+$/.test(name)) {
  console.error("ensure-database: DB_NAME is missing or has unexpected characters.");
  process.exit(1);
}

try {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === "true" ? { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true } : undefined,
  });
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4`);
  await conn.end();
  console.log(`Database ${name} is ready.`);
} catch (err) {
  console.error(`ensure-database: could not reach or prepare the database (${err.code || "error"}). Check the TIDB_* values in Render.`);
  process.exit(1);
}
