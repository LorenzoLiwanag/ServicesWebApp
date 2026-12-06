// `npm test` entry point. Order matters:
//   1. check the database name (pure, no connection)
//   2. read the login file (fails clearly, no connection)
//   3. DROP + CREATE the test database, run migrations with the test env
//   4. run node --test with that env, so it is set before any app module loads
import path from "node:path";
import { spawnSync } from "node:child_process";
import mysql from "mysql2/promise";
import {
  assertTestDbName, backendDir, buildTestEnv, credentialsPath, dbNameFor, loginFileFromArgs, readCredentials, sslOptionFor,
} from "./lib/testEnv.js";

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

let dbName, creds;
try {
  dbName = assertTestDbName(process.env.TEST_DB_NAME || dbNameFor(path.resolve(backendDir, "..")));
  creds = readCredentials(credentialsPath(loginFileFromArgs()));
} catch (err) {
  fail(err.message);
}

const testEnv = { ...process.env, ...buildTestEnv(creds, dbName) };

// The login has no database selected, so a mistake cannot land in another one.
let admin;
try {
  admin = await mysql.createConnection({
    host: creds.host, port: creds.port, user: creds.user, password: creds.password, ssl: sslOptionFor(creds),
  });
  await admin.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
  await admin.query(`CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4`);
} catch (err) {
  fail(`Could not recreate ${dbName}: ${err.code || err.message}`);
} finally {
  await admin?.end();
}

const migrate = spawnSync(process.execPath, ["Database/migrate.js"], { cwd: backendDir, env: testEnv, encoding: "utf8" });
if (migrate.status !== 0) fail(`Migrations failed on ${dbName}:\n${migrate.stdout}${migrate.stderr}`);
console.log(`${dbName}: recreated, ${(migrate.stdout.match(/apply /g) || []).length} migrations applied`);

const tests = spawnSync(process.execPath, ["--test", "test/**/*.test.js"], { cwd: backendDir, env: testEnv, stdio: "inherit" });
process.exit(tests.status ?? 1);
