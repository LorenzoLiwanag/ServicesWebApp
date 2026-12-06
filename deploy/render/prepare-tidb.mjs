// One-off, from this PC, BEFORE the Render site exists: creates the database swa_live on TiDB Cloud and runs
// every migration on it over verified TLS. Then run copy-staging-to-tidb.mjs. Safe to run again (migrations
// that are already applied are skipped).
//
//   node deploy/render/prepare-tidb.mjs
//
// Reads %USERPROFILE%\.swa\tidb.env (TIDB_HOST, TIDB_PORT, TIDB_USER, TIDB_PASSWORD). Prints only the
// migration names and a result; never the credentials.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const backend = path.resolve(here, "../../Backend");

const cfg = {};
try {
  for (const line of fs.readFileSync(path.join(os.homedir(), ".swa", "tidb.env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_]+)=(.*)$/);
    if (m) cfg[m[1]] = m[2].trim();
  }
} catch {
  console.error("prepare-tidb: could not read tidb.env in your .swa folder.");
  process.exit(1);
}
for (const key of ["TIDB_HOST", "TIDB_PORT", "TIDB_USER", "TIDB_PASSWORD"]) {
  if (!cfg[key]) {
    console.error(`prepare-tidb: tidb.env is missing ${key}.`);
    process.exit(1);
  }
}
if (/^(localhost|127\.0\.0\.1|::1)$/i.test(cfg.TIDB_HOST)) {
  console.error("prepare-tidb: the target is this PC. It must be the TiDB Cloud host.");
  process.exit(1);
}

// The app's own DB_* names, as Render's start command sets them. Backend/.env is not read: these win.
const env = {
  ...process.env,
  DB_HOST: cfg.TIDB_HOST,
  DB_PORT: cfg.TIDB_PORT,
  DB_USER: cfg.TIDB_USER,
  DB_PASSWORD: cfg.TIDB_PASSWORD,
  DB_NAME: "swa_live",
  DB_SSL: "true",
  NODE_ENV: "production",
};

for (const [label, script] of [
  ["create database swa_live", path.join(here, "ensure-database.mjs")],
  ["run migrations", path.join(backend, "Database", "migrate.js")],
]) {
  const r = spawnSync(process.execPath, [script], { cwd: backend, env, encoding: "utf8" });
  process.stdout.write(r.stdout || "");
  if (r.status !== 0) {
    // Our own scripts print only error codes; never forward anything else.
    process.stderr.write((r.stderr || "").split("\n").filter((l) => /^(ensure-database|Migration|.*apply)/.test(l)).join("\n") + "\n");
    console.error(`prepare-tidb: step "${label}" failed.`);
    process.exit(1);
  }
}
console.log("TiDB is ready: swa_live exists and all migrations are applied.");
