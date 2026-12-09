// One-off, from this PC (SWA2-DB): creates three least-privilege TiDB logins with the root login in tidb.env,
// so nothing needs root after this.
//   swa_app     the site: DML + CREATE, ALTER, INDEX, REFERENCES on swa_live only (no DROP, no other database)
//   swa_backup  read-only on swa_live (SELECT; backup-live.ps1 dumps with --skip-lock-tables --no-tablespaces)
//   swa_test    everything, but only on databases named swa_<something>_test (the harness's names)
//
//   node deploy/render/create-tidb-logins.mjs           create the logins and tidb-app.env, tidb-backup.env, tidb-test.env
//   node deploy/render/create-tidb-logins.mjs --check   prove each login from its file: grants, allowed and refused statements
//   --dir=<folder>   read and write another folder than %USERPROFILE%\.swa (local rehearsal against a local TiDB)
//
// Each password is 32 random bytes (43 base64url characters), written only into its own file, which is locked to
// this Windows user before the password goes in. Nothing secret is printed: errors show codes only, grants show the
// cluster's user prefix as <prefix>. It refuses to run if any of the three files or logins already exists, and if
// one step fails it removes the logins and files this run made, so a rerun never silently rotates anything.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, "../../Backend");
const mysql = createRequire(path.join(backend, "package.json"))("mysql2/promise");

const fail = (msg) => {
  console.error(`create-tidb-logins: ${msg}`);
  process.exit(1);
};
const args = process.argv.slice(2);
const dir = args.find((a) => a.startsWith("--dir="))?.slice(6) || path.join(os.homedir(), ".swa");

const readEnv = (file) => {
  const cfg = {};
  for (const line of fs.readFileSync(path.join(dir, file), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_]+)=(.*)$/);
    if (m) cfg[m[1]] = m[2].trim();
  }
  return cfg;
};

let root;
try {
  root = readEnv("tidb.env");
} catch {
  fail("could not read tidb.env.");
}
for (const key of ["TIDB_HOST", "TIDB_USER", "TIDB_PASSWORD"]) if (!root[key]) fail(`tidb.env is missing ${key}.`);
const port = root.TIDB_PORT || "4000";
// A local TiDB (rehearsal only) has no TLS; the cloud always gets verified TLS and REQUIRE SSL.
const local = /^(localhost|127\.0\.0\.1|::1)$/i.test(root.TIDB_HOST);
const ssl = local ? undefined : { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true };

// TiDB Cloud Starter user names are "<prefix>.<name>"; the prefix is whatever precedes ".root".
const dot = root.TIDB_USER.lastIndexOf(".");
const prefix = dot > 0 ? root.TIDB_USER.slice(0, dot) : "";
const userName = (n) => (prefix ? `${prefix}.${n}` : n);
const mask = (s) => (prefix ? s.split(prefix).join("<prefix>") : s);

const LOGINS = [
  {
    name: "swa_app",
    file: "tidb-app.env",
    grant: "GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES ON `swa_live`.* TO ?@'%'",
    lines: (u, p) => [`TIDB_HOST=${root.TIDB_HOST}`, `TIDB_PORT=${port}`, `TIDB_USER=${u}`, `TIDB_PASSWORD=${p}`],
  },
  {
    name: "swa_backup",
    file: "tidb-backup.env",
    grant: "GRANT SELECT ON `swa_live`.* TO ?@'%'",
    lines: (u, p) => [`TIDB_HOST=${root.TIDB_HOST}`, `TIDB_PORT=${port}`, `TIDB_USER=${u}`, `TIDB_PASSWORD=${p}`],
  },
  {
    name: "swa_test",
    file: "tidb-test.env",
    // \_ is a literal underscore in a grant's database pattern: matches swa_x_test, not swaXx_test or swa_live.
    grant: "GRANT ALL PRIVILEGES ON `swa\\_%\\_test`.* TO ?@'%'",
    lines: (u, p) => [`TEST_DB_HOST=${root.TIDB_HOST}`, `TEST_DB_PORT=${port}`, `TEST_DB_USER=${u}`, `TEST_DB_PASSWORD=${p}`, `TEST_DB_SSL=${!local}`],
  },
];

const connect = (user, password) => mysql.createConnection({ host: root.TIDB_HOST, port: Number(port), user, password, ssl });

// Owner-only: inherited entries removed, only this Windows user, full control.
const lock = (file) => {
  const r = spawnSync("icacls", [file, "/inheritance:r", "/grant:r", `${process.env.USERNAME}:F`], { encoding: "utf8" });
  if (r.status !== 0) throw Object.assign(new Error("icacls failed"), { code: "ICACLS" });
};
const showAcl = (file) => process.stdout.write(spawnSync("icacls", [file], { encoding: "utf8" }).stdout);

async function create() {
  for (const l of LOGINS) if (fs.existsSync(path.join(dir, l.file))) fail(`${l.file} already exists. Nothing was created.`);
  const conn = await connect(root.TIDB_USER, root.TIDB_PASSWORD).catch((e) => fail(`root login failed (${e.code || "error"}).`));
  const [existing] = await conn
    .query("SELECT User FROM mysql.user WHERE User IN (?)", [LOGINS.map((l) => userName(l.name))])
    .catch((e) => fail(`could not list existing logins (${e.code || e.errno}).`));
  if (existing.length) fail(`login(s) already exist: ${existing.map((r) => mask(r.User)).join(", ")}. Nothing was created.`);

  const made = []; // { user, file } this run created, undone if a later step fails
  try {
    for (const l of LOGINS) {
      const user = userName(l.name);
      const file = path.join(dir, l.file);
      const password = crypto.randomBytes(32).toString("base64url");
      fs.closeSync(fs.openSync(file, "wx")); // empty, exclusive: never overwrites
      made.push({ file });
      lock(file); // locked before the password goes in
      await conn.query(`CREATE USER ?@'%' IDENTIFIED BY ?${local ? "" : " REQUIRE SSL"}`, [user, password]);
      made.at(-1).user = user;
      await conn.query(l.grant, [user]);
      fs.writeFileSync(file, l.lines(user, password).join("\n") + "\n");
      console.log(`created ${mask(user)} -> ${file}`);
    }
  } catch (err) {
    // Codes only: the error's SQL text would hold the password.
    for (const m of made.reverse()) {
      if (m.user) await conn.query("DROP USER IF EXISTS ?@'%'", [m.user]).catch(() => console.error(`  could not remove ${mask(m.user)}`));
      fs.rmSync(m.file, { force: true });
    }
    await conn.end();
    fail(`failed (${err.code || "error"} ${err.errno || ""}); the logins and files of this run were removed.`);
  }
  await conn.end();
  for (const l of LOGINS) showAcl(path.join(dir, l.file));
}

// ---- --check: prove each login from its own file ----
let failures = 0;
const ok = async (conn, label, sql) => {
  try {
    const [rows] = await conn.query(sql);
    console.log(`  allowed  ${label}${Array.isArray(rows) && rows[0] ? ` -> ${Object.values(rows[0]).join(", ")}` : ""}`);
  } catch (e) {
    failures++;
    console.log(`  FAIL     ${label}: refused (${e.code})`);
  }
};
// Each probe is harmless even if allowed (missing table or database), so "allowed" shows up as a different error.
const refused = async (conn, label, sql, codes) => {
  try {
    await conn.query(sql);
    failures++;
    console.log(`  FAIL     ${label}: was allowed`);
  } catch (e) {
    if (codes.includes(e.errno)) return console.log(`  refused  ${label} (${e.code || e.errno})`);
    failures++;
    console.log(`  FAIL     ${label}: ${e.code || e.errno}, not a privilege error, so it was allowed`);
  }
};
const DB_DENIED = [1044]; // ER_DBACCESS_DENIED_ERROR
const TABLE_DENIED = [1142, 8121]; // ER_TABLEACCESS_DENIED_ERROR; TiDB's "privilege check for 'Update' fail"

async function check() {
  for (const l of LOGINS) {
    let cfg;
    try {
      cfg = readEnv(l.file);
    } catch {
      fail(`could not read ${l.file}.`);
    }
    const user = cfg.TIDB_USER || cfg.TEST_DB_USER;
    console.log(`\n${mask(user)} (${l.file})`);
    const conn = await connect(user, cfg.TIDB_PASSWORD || cfg.TEST_DB_PASSWORD).catch((e) => fail(`connect failed (${e.code || "error"}).`));
    const [grants] = await conn.query("SHOW GRANTS");
    for (const g of grants) console.log(`  ${mask(Object.values(g)[0])}`);

    if (l.name === "swa_app") {
      // The start command's steps, as Render runs them, on this login.
      const env = { ...process.env, DB_HOST: root.TIDB_HOST, DB_PORT: port, DB_USER: user, DB_PASSWORD: cfg.TIDB_PASSWORD, DB_NAME: "swa_live", DB_SSL: String(!local), NODE_ENV: "production" };
      for (const script of [path.join(here, "ensure-database.mjs"), path.join(backend, "Database", "migrate.js")]) {
        const r = spawnSync(process.execPath, [script], { cwd: backend, env, encoding: "utf8" });
        const out = (r.stdout || "").trim().split("\n");
        console.log(`  ${r.status === 0 ? "ran     " : "FAIL    "} ${path.basename(script)}: ${out.at(-1)} (${out.filter((s) => /^\s*skip /.test(s)).length} skipped, ${out.filter((s) => /^\s*apply /.test(s)).length} applied)`);
        if (r.status !== 0) {
          failures++;
          console.log((r.stderr || "").split("\n").filter((s) => /^(ensure-database|Migration failed)/.test(s)).join("\n"));
        }
      }
      await ok(conn, "SELECT COUNT(*) FROM swa_live.users", "SELECT COUNT(*) AS users FROM swa_live.users");
      await refused(conn, "DROP TABLE swa_live.__no_such_table", "DROP TABLE swa_live.__no_such_table", TABLE_DENIED);
      await refused(conn, "DROP DATABASE swa_no_such_db", "DROP DATABASE swa_no_such_db", DB_DENIED);
      await refused(conn, "USE swa_no_such_db (another database)", "USE swa_no_such_db", DB_DENIED);
      await refused(conn, "SELECT from mysql.user", "SELECT User FROM mysql.user LIMIT 0", TABLE_DENIED);
    } else if (l.name === "swa_backup") {
      await ok(conn, "SELECT COUNT(*) FROM swa_live.users", "SELECT COUNT(*) AS users FROM swa_live.users");
      // TiDB reports a missing table before a missing privilege for DML, so these use the real users table with
      // statements that touch zero rows, inside a transaction that is rolled back.
      await conn.query("BEGIN");
      await refused(conn, "INSERT into swa_live.users (0 rows)", "INSERT INTO swa_live.users SELECT * FROM swa_live.users WHERE 1 = 0", TABLE_DENIED);
      await refused(conn, "UPDATE swa_live.users (0 rows)", "UPDATE swa_live.users SET id = id WHERE 1 = 0", TABLE_DENIED);
      await refused(conn, "DELETE from swa_live.users (0 rows)", "DELETE FROM swa_live.users WHERE 1 = 0", TABLE_DENIED);
      await conn.query("ROLLBACK");
      await refused(conn, "DROP TABLE swa_live.__no_such_table", "DROP TABLE swa_live.__no_such_table", TABLE_DENIED);
      await refused(conn, "USE swa_no_such_db (another database)", "USE swa_no_such_db", DB_DENIED);
    } else {
      await ok(conn, "CREATE DATABASE swa_swa2_db_test", "CREATE DATABASE swa_swa2_db_test");
      await ok(conn, "CREATE TABLE","CREATE TABLE swa_swa2_db_test.t (id INT PRIMARY KEY)");
      await ok(conn, "INSERT", "INSERT INTO swa_swa2_db_test.t VALUES (1)");
      await ok(conn, "SELECT", "SELECT COUNT(*) AS n FROM swa_swa2_db_test.t");
      await ok(conn, "DROP DATABASE swa_swa2_db_test", "DROP DATABASE swa_swa2_db_test");
      await refused(conn, "USE swa_live", "USE swa_live", DB_DENIED);
      await refused(conn, "SELECT from swa_live.users", "SELECT 1 FROM swa_live.users LIMIT 0", TABLE_DENIED);
      await refused(conn, "USE other_no_such_test (no swa_ prefix)", "USE other_no_such_test", DB_DENIED);
      await refused(conn, "USE swaX_no_such_test (_ is literal)", "USE swaX_no_such_test", DB_DENIED);
    }
    await conn.end();
  }
  console.log(failures ? `\n${failures} check(s) FAILED.` : "\nAll checks passed.");
  process.exit(failures ? 1 : 0);
}

await (args.includes("--check") ? check() : create());
