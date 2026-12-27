import test from "node:test";
import assert from "node:assert/strict";
import { onRequestPost } from "../functions/api/shop/cart-order.js";

const env = { SHOP_ENABLED: "true", SHOP_MANUAL_PAYMENT_CONFIGURED: "true",
  MAIL_API_URL: "https://mail.test/send", MAIL_API_KEY: "k", MAIL_FROM: "boiaranyabd@gmail.com",
  SHOP_ORDER_RPC_URL: "https://db.test/rest/v1/rpc/create_shop_order",
  SHOP_SUPABASE_PUBLISHABLE_KEY: "p" };
const body = { mode: "account",
  customer: { name: "Test", phone: "01712345678", email: "c@d.co",
    address: "Road 1, Dhaka", division_id: 6, district_id: 55, thana_id: 437,
    area: "inside_dhaka" },
  items: [{ slug: "a-book", quantity: 2, copy_type: "new", source_type: "own_stock" },
    { slug: "b-book", quantity: 1, copy_type: "new", source_type: "own_stock" }],
  payment_method: "cod", idempotency_key: "abcdefgh12" };

test("cart order calls items RPC with user token, cascade and invoice mail", async (t) => {
  const calls = [], mails = [];
  t.mock.method(globalThis, "fetch", async (u, o) => {
    if (String(u).startsWith("https://mail.test")) { mails.push(JSON.parse(o.body)); return new Response("{}", { status: 201 }); }
    calls.push({ u: String(u), o });
    return Response.json({ ok: true, order_code: "BA-C1", subtotal: 520,
      delivery_charge: 60, total: 580, item_count: 3 });
  });
  t.mock.method(console, "error", () => {});
  const res = await onRequestPost({ env, request: new Request("https://x/api/shop/cart-order", {
    method: "POST", headers: { Authorization: "Bearer user-token" },
    body: JSON.stringify(body) }) });
  assert.equal(res.status, 201);
  assert.match(calls[0].u, /create_shop_order_items$/);
  assert.equal(calls[0].o.headers.Authorization, "Bearer user-token");
  const payload = JSON.parse(calls[0].o.body).payload;
  assert.equal(payload.items.length, 2);
  assert.equal(payload.area, "inside_dhaka");
  assert.equal(payload.idempotency_key, "abcdefgh12");
  assert.equal(mails[0].replyTo.email, "boiaranyabd@gmail.com");
  assert.ok(mails[0].textContent.includes("সর্বমোট: ৳580"));
});

test("cart order fails closed without backend and rejects forged area", async () => {
  const forged = await onRequestPost({ env, request: new Request("https://x/api/shop/cart-order", {
    method: "POST", body: JSON.stringify({ ...body,
      customer: { ...body.customer, area: "outside_dhaka" } }) }) });
  assert.equal(forged.status, 422);
  const closed = await onRequestPost({ env: { SHOP_ENABLED: "true" },
    request: new Request("https://x/api/shop/cart-order", {
      method: "POST", body: JSON.stringify(body) }) });
  assert.equal(closed.status, 503);
});
