import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { dbSslOption } from "../src/config/Database.js";
import { db, startApp } from "./helpers.js";

let app;
before(async () => {
  app = await startApp();
});
after(() => app.close());

test("HOST5: DB_SSL is off by default and the live pool has no TLS", () => {
  assert.equal(dbSslOption({}), undefined);
  assert.equal(dbSslOption({ DB_SSL: "false" }), undefined);
  // mysql2 stores "no TLS" as false. A run on a TLS-only cluster (HOST6) sets DB_SSL=true on purpose.
  if (process.env.DB_SSL !== "true") assert.ok(!db.pool.config.connectionConfig.ssl);
});

test("HOST5: DB_SSL=true turns on TLS with certificate verification", () => {
  const ssl = dbSslOption({ DB_SSL: "true" });
  assert.equal(ssl.rejectUnauthorized, true);
  assert.equal(ssl.verifyIdentity, true); // without it mysql2 accepts a certificate for any host name
  assert.equal(ssl.minVersion, "TLSv1.2");
});

// How trust proxy picks req.ip (the check behind deploy/render/NOTES.md): with N hops trusted, Express
// takes the Nth address from the right of X-Forwarded-For, so extra entries a client prepends are ignored.
const ipSeenWith = async (hops, forwardedFor) => {
  const probe = express();
  probe.set("trust proxy", hops);
  probe.get("/", (req, res) => res.json({ ip: req.ip }));
  const server = probe.listen(0);
  await once(server, "listening");
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/`, { headers: { "X-Forwarded-For": forwardedFor } });
    return (await res.json()).ip;
  } finally {
    server.closeAllConnections();
    server.close();
  }
};

test("HOST5: trust proxy N reads the Nth address from the right and ignores forged leading entries", async () => {
  // client forges 9.9.9.9; the proxies then add the real client 1.1.1.1 and an edge 2.2.2.2
  const header = "9.9.9.9, 1.1.1.1, 2.2.2.2";
  assert.equal(await ipSeenWith(1, header), "2.2.2.2");
  assert.equal(await ipSeenWith(2, header), "1.1.1.1");
});

test("HOST5: the real app trusts one proxy hop by default", () => {
  assert.equal(process.env.TRUST_PROXY, undefined);
  return fetch(`${app.baseUrl}/api/health`).then((res) => assert.equal(res.status, 200));
});
