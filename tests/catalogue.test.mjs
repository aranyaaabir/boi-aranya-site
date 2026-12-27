import test from "node:test";
import assert from "node:assert/strict";
import { onRequestGet } from "../functions/api/all.js";

const call = (env) => onRequestGet({ env, request: new Request("https://x/api/all"), waitUntil() {} });
globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };

test("missing token key is a 503 that is never cached", async () => {
  const res = await call({ BOI_EXEC_URL: "https://b.test/exec" });
  assert.equal(res.status, 503);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
});
test("healthy catalogue returns sealed links", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ ok: true, results: [{ name: "a.pdf", read: "https://b.test/exec?read=FILE1", cover: "" }] }));
  const res = await call({ BOI_EXEC_URL: "https://b.test/exec", BOI_TOKEN_KEY: "0123456789abcdef" });
  const d = await res.json();
  assert.equal(res.status, 200);
  assert.match(d.results[0].read, /^\/api\/book\?t=/);
  assert.ok(!JSON.stringify(d).includes("FILE1"));
});
