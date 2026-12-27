import test from "node:test";
import assert from "node:assert/strict";
import { sendOrderMails } from "../functions/_lib/order-mail.mjs";
import { onRequestPost } from "../functions/api/shop/order.js";

const env = { SHOP_ENABLED: "true", SHOP_MANUAL_PAYMENT_CONFIGURED: "true",
  MAIL_API_URL: "https://mail.test/send", MAIL_API_KEY: "k", MAIL_FROM: "a@b.co",
  SHOP_ORDER_RPC_URL: "https://db.test/rest/v1/rpc/create_shop_order", SHOP_SUPABASE_PUBLISHABLE_KEY: "p" };
const input = { slug: "x", option_type: "new", mode: "guest", name: "Test", phone: "০১৭১২৩৪৫৬৭৮",
  email: "c@d.co", address: "Road 1, Dhaka", division_id: 6, district_id: 55, thana_id: 437,
  area: "inside_dhaka", quantity: 1, payment_method: "cod",
  payment_reference: "leftover", idempotency_key: "abcdefgh12" };

function stub(t, rpcResult, mailOk = true) {
  const mails = [], rpc = [];
  t.mock.method(globalThis, "fetch", async (u, o) => {
    if (String(u).startsWith("https://mail.test")) { mails.push(JSON.parse(o.body)); return new Response("{}", { status: mailOk ? 201 : 401 }); }
    if (String(u).includes("/rpc/")) { rpc.push(JSON.parse(o.body).payload); return Response.json(rpcResult); }
    return Response.json([{ title: "বই ক", list_price: 250, discount_price: 200 }]);
  });
  t.mock.method(console, "error", () => {});
  return { mails, rpc };
}
const post = () => onRequestPost({ env, request: new Request("https://x/api/shop/order", { method: "POST", body: JSON.stringify(input) }) });

test("invoice sends customer and admin mail with charged amounts", async (t) => {
  const { mails } = stub(t, {});
  const ok = await sendOrderMails(env, input, { ok: true, order_code: "BA-1", subtotal: 200, delivery_charge: 60, total: 260 });
  assert.equal(ok, true);
  assert.equal(mails.length, 2);
  assert.deepEqual(mails[1].to.map((x) => x.email), ["itsmbillah@gmail.com", "aranyaaabir@gmail.com"]);
  for (const s of ["আসল দাম: ৳250", "ছাড়: 20% (৳50)", "সর্বমোট: ৳260", "ঢাকার ভিতরে"]) assert.ok(mails[0].textContent.includes(s), s);
});
test("rejected RPC result is not reported as an order and sends no mail", async (t) => {
  const { mails } = stub(t, { ok: false, error: "out_of_stock" });
  const res = await post();
  assert.equal(res.status, 409);
  assert.equal((await res.json()).reason, "out_of_stock");
  assert.equal(mails.length, 0);
});
test("replayed order sends no second mail", async (t) => {
  const { mails } = stub(t, { ok: true, order_code: "BA-1", message_key: "order_exists" });
  assert.equal((await post()).status, 200);
  assert.equal(mails.length, 0);
});
test("Bangla phone digits are normalised, COD carries no reference, Brevo refusal is reported", async (t) => {
  const { rpc } = stub(t, { ok: true, order_code: "BA-2", subtotal: 200, delivery_charge: 60, total: 260 }, false);
  const body = await (await post()).json();
  assert.equal(rpc[0].phone, "01712345678");
  assert.equal(rpc[0].area, "inside_dhaka");
  assert.deepEqual([rpc[0].division_id, rpc[0].district_id, rpc[0].thana_id], [6, 55, 437]);
  assert.equal(rpc[0].payment_reference, null);
  assert.equal(body.mail_sent, false);
});
