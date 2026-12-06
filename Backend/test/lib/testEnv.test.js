// Pure checks of the harness env helpers (no database): TLS is off unless the login file says so.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertTestDbName, buildTestEnv, credentialsPath, loginFileFromArgs, readCredentials, sslOptionFor } from "./testEnv.js";

const loginFile = (text) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "swa-testenv-"));
  const file = path.join(dir, "login.env");
  fs.writeFileSync(file, text);
  return { file, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
};

test("TLS is off by default: no TEST_DB_SSL means no ssl option and DB_SSL=false", () => {
  const { file, cleanup } = loginFile("TEST_DB_HOST=h\nTEST_DB_USER=u\nTEST_DB_PASSWORD=p\n");
  try {
    const creds = readCredentials(file);
    assert.equal(creds.ssl, false);
    assert.equal(sslOptionFor(creds), undefined);
    assert.equal(buildTestEnv(creds, "swa_x_test").DB_SSL, "false");
  } finally {
    cleanup();
  }
});

test("TEST_DB_SSL=true gives verified TLS (chain and host name) and DB_SSL=true", () => {
  const { file, cleanup } = loginFile("TEST_DB_HOST=h\nTEST_DB_PORT=4000\nTEST_DB_USER=u\nTEST_DB_PASSWORD=p\nTEST_DB_SSL=true\n");
  try {
    const creds = readCredentials(file);
    assert.equal(creds.port, 4000);
    assert.deepEqual(sslOptionFor(creds), { minVersion: "TLSv1.2", rejectUnauthorized: true, verifyIdentity: true });
    assert.equal(buildTestEnv(creds, "swa_x_test").DB_SSL, "true");
  } finally {
    cleanup();
  }
});

test("--login-file picks the login file; without it the default path is unchanged", () => {
  assert.equal(loginFileFromArgs(["node", "run.js", "--login-file=C:/somewhere/other.env"]), "C:/somewhere/other.env");
  assert.equal(loginFileFromArgs(["node", "run.js", "--login-file", "C:/x/y.env"]), "C:/x/y.env");
  assert.equal(loginFileFromArgs(["node", "run.js"]), undefined);
  assert.throws(() => loginFileFromArgs(["node", "run.js", "--login-file"]), /needs a path/);
  assert.equal(credentialsPath(undefined), path.join(os.homedir(), ".swa", "test-db.env"));
  assert.equal(credentialsPath("C:/x/y.env"), "C:/x/y.env");
});

test("an inherited TEST_DB_ENV_FILE variable does nothing (the nested guard-test harness must not reach a cluster)", () => {
  const saved = process.env.TEST_DB_ENV_FILE;
  process.env.TEST_DB_ENV_FILE = "C:/should/be/ignored.env";
  try {
    assert.equal(credentialsPath(loginFileFromArgs(["node", "run.js"])), path.join(os.homedir(), ".swa", "test-db.env"));
  } finally {
    if (saved === undefined) delete process.env.TEST_DB_ENV_FILE;
    else process.env.TEST_DB_ENV_FILE = saved;
  }
});

test("the _test name guard still refuses the live database name", () => {
  assert.throws(() => assertTestDbName("swa_live"), /must end in "_test"/);
  assert.throws(() => buildTestEnv({ host: "h", port: 1, user: "u", password: "p" }, "swa_live"), /must end in "_test"/);
  assert.equal(assertTestDbName("swa_host6_test"), "swa_host6_test");
});
