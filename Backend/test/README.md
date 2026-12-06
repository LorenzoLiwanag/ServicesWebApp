# Backend tests

`cd Backend && npm test` drops and recreates the test database, runs every migration on it, then runs `node --test test/**/*.test.js`. It cannot reach the dev database: the name must end in `_test`, and `helpers.js` re-checks the live connection with `SELECT DATABASE()`.

## One-time setup (the user does this)

Create `%USERPROFILE%\.swa\test-db.env` (outside every worktree) with a MySQL account limited to databases matching `swa\_%\_test`:

```
TEST_DB_HOST=localhost
TEST_DB_PORT=3306
TEST_DB_USER=...
TEST_DB_PASSWORD=...
```

The harness never reads `Backend/.env` and never prints the password. The database is `swa_<worktree folder, lower case>_test` (for example `swa_a10_test`). Override it with `TEST_DB_NAME=swa_something_test`.

## Running against a TLS cloud cluster (TiDB Cloud)

Put the same four keys, plus `TEST_DB_SSL=true`, in a login file outside the repository (the cluster's user, for example, and never `swa_live`), then point the harness at it with an argument (not an environment variable: a variable would be inherited by the harness that `guard.test.js` starts, and that would run on the cluster too):

```
set TEST_DB_NAME=swa_<name>_test
npm test -- --login-file=%USERPROFILE%\.swa\test-db-tidb.env
```

One check assumes a local, non-TLS run and skips itself when the run uses TLS (`DB_SSL=true`): the live-pool line of "DB_SSL is off by default" in `host5-config.test.js`.

With `TEST_DB_SSL=true` every connection (the harness and the app's pool, through `DB_SSL`) uses TLS with the certificate chain and host name verified. Unset, nothing changes. The `_test` name check and the `SELECT DATABASE()` check still apply, so `swa_live` is refused. The run drops and recreates `TEST_DB_NAME` only. A cluster has a monthly request quota, so run it sparingly, and drop the test database afterwards.

## Writing a test

Add `Backend/test/<name>.test.js`. Import `./helpers.js` before anything else from the app:

```js
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { db, seedBasics, startApp } from "./helpers.js";

let app, who;
before(async () => { app = await startApp(); who = await seedBasics(); });
after(() => app.close());          // also ends the pool; without it the process hangs

test("example", async () => {
  const res = await fetch(`${app.baseUrl}/api/bookings/client`, {
    headers: { Authorization: `Bearer ${who.client.token}` },
  });
  assert.equal(res.status, 200);
});
```

Helpers: `startApp()` (real app on an ephemeral port), `signToken(userId, role)`, `createUser(role)`, `seedBasics()` (approved client, provider, admin and one approved 500.00/hr service), `db` (the pool).

## Rules

- Never set `process.env` inside a test file for anything read at import time: ES imports run first, so it is too late. (A variable the code reads per request, such as `PAYMENT_PROOF_DIR`, is fine: each test file runs in its own process.) The runner sets the environment (`NODE_ENV=test`, `PLATFORM_FEE_RATE=0.10`, `CANCEL_FEE_RATE=0.05`, a test `JWT_SECRET`, `EMAIL_DEV_MODE=true`) before any app module loads.
- Test files run in parallel on one shared database. Create your own rows (emails are unique per call) and never assume a table is empty.
- Time rules use `NOW()`: backdate rows with SQL instead of waiting.
- Money assertions use literal peso amounts, such as `950.00`, never a recomputed value.
- A file that imports `helpers.js` without going through `npm test` refuses to load.
- Rate limiters are skipped when `NODE_ENV=test`.
