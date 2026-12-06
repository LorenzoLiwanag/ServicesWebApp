// One-off: copies every row of swa_staging (the local test site) into the new TiDB Cloud database,
// then the payment-proof files into booking_payment.proof_data (once migration 016 exists there).
//
//   node deploy/render/copy-staging-to-tidb.mjs --proofs <folder with the proof files>
//
// Source: %USERPROFILE%\.swa\staging.env (the restricted swa_staging user).
// Target: %USERPROFILE%\.swa\tidb.env (TIDB_HOST, TIDB_PORT, TIDB_USER, TIDB_PASSWORD), database swa_live
// (created here if it is missing). Run deploy/render/prepare-tidb.mjs BEFORE this, so the tables exist, and do
// both BEFORE the Render site is public: otherwise a stranger who registers first takes user id 1.
// Generated columns are skipped (the database computes them).
// Safe to run twice: rows already in the target are skipped (INSERT IGNORE by primary key); proofs are
// only written where proof_data is still empty. Prints only table names and counts, never credentials,
// data or proof file names.
// ponytail: loads each table in memory (fine for test-site volumes); page by primary key if a table grows past ~100k rows.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

// mysql2 lives in Backend/node_modules; this folder has no package.json of its own.
const mysql = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../Backend/package.json"))("mysql2/promise");

const BATCH = 500;
const TARGET_DB = "swa_live";
const swaDir = path.join(os.homedir(), ".swa");

const readEnv = (file) => {
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
};
const fail = (message) => {
  console.error(`copy-staging-to-tidb: ${message}`);
  process.exit(1);
};

const proofsArg = process.argv.indexOf("--proofs");
const proofsDir = proofsArg > -1 ? process.argv[proofsArg + 1] : null;

let source, target;
try {
  source = readEnv(path.join(swaDir, "staging.env"));
  target = readEnv(path.join(swaDir, "tidb.env"));
} catch {
  fail("could not read staging.env or tidb.env in your .swa folder (see deploy/render/README.md).");
}
if (source.DB_NAME !== "swa_staging" || source.DB_USER !== "swa_staging") fail("staging.env must be the swa_staging user and database.");
for (const key of ["TIDB_HOST", "TIDB_PORT", "TIDB_USER", "TIDB_PASSWORD"]) if (!target[key]) fail(`tidb.env is missing ${key}.`);
const targetName = TARGET_DB;
if (/^(localhost|127\.0\.0\.1|::1)$/i.test(target.TIDB_HOST)) fail("the target is this PC. It must be the TiDB Cloud host.");

const session = async (config, name) => {
  const conn = await mysql.createConnection({ ...config, database: name, dateStrings: true });
  await conn.query("SET time_zone = '+08:00'");
  return conn;
};

const src = await session(
  { host: source.DB_HOST || "localhost", port: Number(source.DB_PORT || 3306), user: source.DB_USER, password: source.DB_PASSWORD },
  source.DB_NAME
);
let dst;
try {
  const tidb = { host: target.TIDB_HOST, port: Number(target.TIDB_PORT), user: target.TIDB_USER, password: target.TIDB_PASSWORD, ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true } };
  const admin = await mysql.createConnection(tidb);
  await admin.query(`CREATE DATABASE IF NOT EXISTS \`${targetName}\` CHARACTER SET utf8mb4`);
  await admin.end();
  dst = await session(tidb, targetName);
} catch (err) {
  await src.end();
  fail(`could not connect to TiDB (${err.code || "error"}). Check tidb.env.`);
}

const tablesOf = async (conn, db) => {
  const [rows] = await conn.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'", [db]);
  return rows.map((r) => r.t);
};
// Real columns only: generated columns (e.g. from migration 014) are computed by the database and refuse inserts.
const columnsOf = async (conn, db, table) => {
  const [rows] = await conn.query(
    "SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COALESCE(GENERATION_EXPRESSION, '') = '' ORDER BY ORDINAL_POSITION",
    [db, table]
  );
  return rows.map((r) => r.c);
};

try {
  const srcTables = (await tablesOf(src, source.DB_NAME)).filter((t) => t !== "_migrations");
  const dstTables = new Set(await tablesOf(dst, targetName));

  // Every table and column must already exist in the target; otherwise the deploy has not run its migrations yet.
  const plan = [];
  for (const t of srcTables) {
    if (!dstTables.has(t)) throw new Error(`table "${t}" is missing in TiDB. Run deploy/render/prepare-tidb.mjs first (it creates the database and runs the migrations), then run this again.`);
    const srcCols = await columnsOf(src, source.DB_NAME, t);
    const dstCols = new Set(await columnsOf(dst, targetName, t));
    const missing = srcCols.filter((c) => !dstCols.has(c));
    if (missing.length) throw new Error(`table "${t}" has columns in the source that TiDB lacks: ${missing.join(", ")}.`);
    plan.push({ table: t, cols: srcCols });
  }

  // Guard: a user in the target that is not the same person in the source (id and email) means someone signed
  // up on the new site first. INSERT IGNORE would then silently keep the stranger, so refuse instead.
  if (srcTables.includes("users")) {
    const [have] = await dst.query("SELECT id, email FROM users");
    if (have.length) {
      const [theirs] = await src.query("SELECT id, email FROM users");
      const known = new Set(theirs.map((r) => `${r.id}|${r.email}`));
      const strangers = have.filter((r) => !known.has(`${r.id}|${r.email}`)).length;
      if (strangers) throw new Error(`TiDB already has ${strangers} user(s) that are not in the source. Copying would mix two sets of people. Nothing was copied.`);
    }
  }

  await dst.query("SET FOREIGN_KEY_CHECKS = 0"); // rows arrive in table order, not dependency order
  console.log(`Copying ${plan.length} tables...`);
  for (const { table, cols } of plan) {
    const [rows] = await src.query(`SELECT ${cols.map((c) => `\`${c}\``).join(", ")} FROM \`${table}\``);
    let inserted = 0;
    for (let i = 0; i < rows.length; i += BATCH) {
      const chunk = rows.slice(i, i + BATCH).map((r) => cols.map((c) => r[c]));
      const [res] = await dst.query(`INSERT IGNORE INTO \`${table}\` (${cols.map((c) => `\`${c}\``).join(", ")}) VALUES ?`, [chunk]);
      inserted += res.affectedRows;
      // IGNORE also hides truncation and conversion problems; only "duplicate key" (1062) is expected.
      const [warnings] = await dst.query("SHOW WARNINGS");
      const bad = warnings.filter((w) => Number(w.Code) !== 1062);
      if (bad.length) throw new Error(`table "${table}": ${bad.length} unexpected warning(s), codes ${[...new Set(bad.map((w) => w.Code))].join(", ")}. Stopped.`);
    }
    const [[{ n }]] = await dst.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
    if (n < rows.length) throw new Error(`table "${table}": ${rows.length} rows in the source but only ${n} in TiDB afterwards. Stopped.`);
    console.log(`  ${table.padEnd(28)} source ${String(rows.length).padStart(5)}  added ${String(inserted).padStart(5)}  skipped ${String(rows.length - inserted).padStart(5)}  now in TiDB ${n}`);
  }
  await dst.query("SET FOREIGN_KEY_CHECKS = 1");

  // Proof files: only once migration 016 has added proof_data in the target.
  const payCols = new Set(await columnsOf(dst, targetName, "booking_payment"));
  if (!payCols.has("proof_data")) {
    console.log("Proof files: skipped (booking_payment.proof_data does not exist yet; deploy HOST3 first, then run this again).");
  } else if (!proofsDir) {
    console.log("Proof files: skipped (add  --proofs <folder>  to copy them).");
  } else {
    const [proofs] = await src.query("SELECT id, proof_path FROM booking_payment WHERE proof_path IS NOT NULL");
    let filled = 0, already = 0, missing = 0;
    for (const { id, proof_path } of proofs) {
      const file = path.join(proofsDir, path.basename(proof_path)); // basename: never leave the folder
      if (!fs.existsSync(file)) { missing++; continue; }
      const [res] = await dst.query("UPDATE booking_payment SET proof_data = ? WHERE id = ? AND proof_data IS NULL", [fs.readFileSync(file), id]);
      if (res.affectedRows) filled++; else already++;
    }
    console.log(`Proof files: ${filled} copied, ${already} already there, ${missing} not found in the folder.`);
  }
  console.log("Done.");
} catch (err) {
  // A database error's message can contain row values (such as an email), so print only its code.
  console.error(`copy-staging-to-tidb: ${err.sqlState || err.errno ? `database error ${err.code || err.errno}` : err.message}`);
  process.exitCode = 1;
} finally {
  await src.end();
  await dst.end();
}
