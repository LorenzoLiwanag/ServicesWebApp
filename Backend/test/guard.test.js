// Guard tests. No database connection: these must pass (and be safe) even with no login file.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { assertTestDbName, backendDir, dbNameFor } from "./lib/testEnv.js";

test("name guard refuses non-test databases and accepts swa_x_test", () => {
  assert.throws(() => assertTestDbName("Services_Web_App"), /must end in "_test"/);
  assert.throws(() => assertTestDbName("swa_x_test; DROP DATABASE y"), /must end in "_test"/);
  assert.throws(() => assertTestDbName(undefined), /must end in "_test"/);
  assert.equal(assertTestDbName("swa_x_test"), "swa_x_test");
});

test("database name comes from the worktree folder, lower-cased", () => {
  assert.equal(dbNameFor("C:/repos/.claude/worktrees/A10"), "swa_a10_test");
});

const runHarness = (env) =>
  spawnSync(process.execPath, ["test/run.js"], { cwd: backendDir, env: { ...process.env, ...env }, encoding: "utf8" });

test("npm test refuses TEST_DB_NAME=Services_Web_App before connecting", () => {
  const r = runHarness({ TEST_DB_NAME: "Services_Web_App" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /must end in "_test"/);
});

test("npm test stops with a clear message when the login file is missing", () => {
  const emptyHome = fs.mkdtempSync(path.join(os.tmpdir(), "swa-nohome-"));
  try {
    const r = runHarness({ USERPROFILE: emptyHome, HOME: emptyHome, TEST_DB_NAME: "swa_guard_test" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /test-db\.env/);
    assert.match(r.stderr, /No database was touched/);
  } finally {
    fs.rmSync(emptyHome, { recursive: true });
  }
});
