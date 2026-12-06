// Pure helpers for the test harness: no database connection, no side effects.
// Used by test/run.js (before anything is dropped or created) and test/helpers.js.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const backendDir = path.resolve(here, "../..");

// Letters, digits and underscores only, so the name is safe inside backticks.
const TEST_DB_NAME = /^[A-Za-z0-9_]+_test$/;

export const assertTestDbName = (name) => {
  if (typeof name !== "string" || !TEST_DB_NAME.test(name)) {
    throw new Error(
      `Refusing to run: database name "${name}" must end in "_test" ` +
        `(letters, digits and underscores only). Tests never touch any other database.`
    );
  }
  return name;
};

// MySQL on Windows lower-cases database names, so we do it up front.
export const dbNameFor = (worktreeDir) =>
  `swa_${path.basename(worktreeDir).toLowerCase().replace(/[^a-z0-9]+/g, "_")}_test`;

// `npm test -- --login-file=<path>` points the harness at another login file (for example one for a
// TLS-only cloud cluster). It is a command-line argument, not an environment variable, on purpose: an
// environment variable would be inherited by the harness that guard.test.js starts, and that nested run
// would then use the cluster too. Without the argument the default is unchanged.
export const loginFileFromArgs = (argv = process.argv) => {
  const i = argv.findIndex((a) => a === "--login-file" || a.startsWith("--login-file="));
  if (i === -1) return undefined;
  const value = argv[i].includes("=") ? argv[i].slice(argv[i].indexOf("=") + 1) : argv[i + 1];
  if (!value) throw new Error("--login-file needs a path.");
  return value;
};

export const credentialsPath = (file) => file || path.join(os.homedir(), ".swa", "test-db.env");

// TLS options for a connection that needs them (TEST_DB_SSL=true): chain AND host name verified.
export const sslOptionFor = (creds) =>
  creds.ssl ? { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true } : undefined;

// Reads the TEST_DB_* keys (TEST_DB_PORT and TEST_DB_SSL are optional). Never prints values, and never
// touches Backend/.env.
export const readCredentials = (file = credentialsPath()) => {
  if (!fs.existsSync(file)) {
    throw new Error(
      `Test database login not found: ${file}\n` +
        `Create it with the keys TEST_DB_HOST, TEST_DB_PORT, TEST_DB_USER and TEST_DB_PASSWORD ` +
        `(a MySQL account limited to databases matching swa\\_%\\_test). No database was touched.`
    );
  }
  const values = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const i = trimmed.indexOf("=");
    if (i === -1) continue;
    values[trimmed.slice(0, i).trim()] = trimmed.slice(i + 1).trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  for (const key of ["TEST_DB_HOST", "TEST_DB_USER", "TEST_DB_PASSWORD"]) {
    if (values[key] === undefined) {
      throw new Error(`${file} is missing ${key}. No database was touched.`);
    }
  }
  return {
    host: values.TEST_DB_HOST,
    port: Number(values.TEST_DB_PORT || 3306),
    user: values.TEST_DB_USER,
    password: values.TEST_DB_PASSWORD,
    ssl: values.TEST_DB_SSL === "true",
  };
};

// The environment every test process runs with. It is passed to child processes,
// so it is in place before any app module loads. loadEnv.js only fills keys that
// are still undefined, so a Backend/.env can never override any of these.
export const buildTestEnv = (creds, dbName) => ({
  NODE_ENV: "test",
  DB_HOST: creds.host,
  DB_PORT: String(creds.port),
  DB_USER: creds.user,
  DB_PASSWORD: creds.password,
  DB_NAME: assertTestDbName(dbName),
  // Always set, so a DB_SSL left in the caller's environment cannot change the connection.
  DB_SSL: creds.ssl ? "true" : "false",
  JWT_SECRET: "test-only-jwt-secret",
  PLATFORM_FEE_RATE: "0.10",
  CANCEL_FEE_RATE: "0.05",
  // Never send real email from a test.
  EMAIL_DEV_MODE: "true",
  ADMIN_NOTIFICATION_EMAIL: "admin@example.test",
});
