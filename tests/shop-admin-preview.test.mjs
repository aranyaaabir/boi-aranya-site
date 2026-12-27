import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { salePrice, deliveryCharge, sanitizeAvailability, validateOrder, orderTotal, swRoute, paymentOptions } from "../functions/_lib/shop-core.mjs";
import { onRequestGet as availability } from "../functions/api/shop/availability.js";
import { onRequestPost as order } from "../functions/api/shop/order.js";
import { onRequestGet as shopRoute } from "../functions/shop/[[slug]].js";

const root = new URL("../", import.meta.url);

test("seed prices, discount and delivery are exact", () => {
  assert.equal(salePrice(250, 20), 200);
  assert.equal(salePrice(300, 20), 240);
  assert.equal(salePrice(350, 20), 280);
  assert.equal(deliveryCharge("inside_dhaka"), 60);
  assert.equal(deliveryCharge("outside_dhaka"), 120);
  assert.deepEqual(orderTotal(200, "inside_dhaka"), { subtotal: 200, delivery: 60, total: 260 });
  assert.deepEqual(orderTotal(240, "outside_dhaka"), { subtotal: 240, delivery: 120, total: 360 });
  assert.deepEqual(orderTotal(280, "outside_dhaka"), { subtotal: 280, delivery: 120, total: 400 });
});

test("availability sanitizer strips private fields and drops ambiguous matches", () => {
  const items = sanitizeAvailability([
    { slug: "mith", title: "মিথ", author: "লেখক", has_new: true, seller_phone: "secret", margin: 60 },
    { slug: "same-title", title: "মিথ", author: "লেখক", has_used: true },
    { slug: "rich-dad", title: "Rich Dad Poor Dad", author: "Robert T. Kiyosaki", has_new: true },
    { slug: "empty", title: "Empty", author: "Nobody", has_new: false, has_used: false, has_affiliate: false },
  ]);
  assert.deepEqual(items.map((x) => x.slug), ["rich-dad"]);
  assert.equal(JSON.stringify(items).includes("secret"), false);
  assert.equal(JSON.stringify(items).includes("margin"), false);
});

test("feature flag off means availability empty and order disabled", async () => {
  const a = await availability({ env: {} });
  assert.deepEqual(await a.json(), { enabled: false, items: [] });
  const o = await order({ env: {}, request: new Request("https://example.test/api/shop/order", {
    method: "POST", body: JSON.stringify({}), headers: { "Content-Type": "application/json" } }) });
  assert.equal(o.status, 503);
  assert.equal((await o.json()).error, "shop_disabled");
});

test("order validation: guest email, broker COD blocked, manual disabled, qty cap", () => {
  const base = { slug: "mith", option_type: "new", mode: "guest", name: "Reader",
    phone: "01712345678", email: "", address: "Dhaka address", division_id: 6,
    district_id: 55, thana_id: 437, area: "inside_dhaka",
    quantity: 1, payment_method: "cod", source_type: "own_stock" };
  assert.equal(validateOrder(base).ok, false);
  assert.equal(validateOrder({ ...base, email: "reader@example.test" }).ok, true);
  assert.equal(validateOrder({ ...base, email: "reader@example.test", quantity: 2 }).ok, false);
  assert.equal(validateOrder({ ...base, email: "reader@example.test", payment_method: "bkash" }).ok, false);
  assert.equal(validateOrder({ ...base, email: "reader@example.test", option_type: "used",
    used_copy_id: "copy-1", source_type: "broker" }).ok, false);
  assert.equal(paymentOptions({ sourceType: "broker", manualConfigured: true })
    .find((p) => p.id === "cod").enabled, false);
});

test("order endpoint fails closed without RPC even when flag on", async () => {
  const body = { slug: "mith", option_type: "new", mode: "guest", name: "Reader",
    phone: "01712345678", email: "reader@example.test", address: "Dhaka address",
    division_id: 6, district_id: 55, thana_id: 437, area: "inside_dhaka",
    quantity: 1, payment_method: "cod", source_type: "own_stock" };
  const res = await order({ env: { SHOP_ENABLED: "true" },
    request: new Request("https://example.test/api/shop/order", { method: "POST",
      body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }) });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, "order_backend_not_ready");
  const forged = await order({ env: { SHOP_ENABLED: "true" },
    request: new Request("https://example.test/api/shop/order", { method: "POST",
      body: JSON.stringify({ ...body, area: "outside_dhaka" }),
      headers: { "Content-Type": "application/json" } }) });
  assert.equal(forged.status, 422);
  assert.deepEqual((await forged.json()).fields, ["area"]);
});

test("shop route validates slug and references scoped assets", async () => {
  const ok = await shopRoute({ params: { slug: ["mith-puran-o-jyotish-bijnan"] } });
  assert.equal(ok.status, 200);
  const html = await ok.text();
  assert.match(html, /\/assets\/shop\.css/);
  assert.match(html, /\/assets\/shop\.js/);
  const bad = await shopRoute({ params: { slug: ["../admin"] } });
  assert.equal(bad.status, 404);
});

test("service worker route rules protect root, shop, admin and api", () => {
  assert.equal(swRoute("/", "navigate"), "root-shell");
  assert.equal(swRoute("/book/x/", "navigate"), "navigation-network");
  assert.equal(swRoute("/shop/mith/", "navigate"), "network-only");
  assert.equal(swRoute("/admin/", "navigate"), "no-store");
  assert.equal(swRoute("/assets/admin.js"), "no-store");
  assert.equal(swRoute("/api/shop/availability"), "network-only");
  const swPatch = readFileSync(new URL("patches/sw.js.patch", root), "utf8");
  assert.match(readFileSync(new URL("sw.js", root), "utf8"), /boi-aranya-v4/);
  assert.match(swPatch, /boi-aranya-v4/);
  assert.match(swPatch, /url\.pathname === "\/" \? networkFirst\(e, "\/"\) : networkFirst\(e\)/);
  assert.doesNotMatch(swPatch, /^\+\s*e\.respondWith\(networkFirst\(e, "\/"\)\);/m);
});

test("patch files and internal references exist, no secret-shaped values", () => {
  const files = ["assets/shop-buy.js", "assets/shop-buy.css", "assets/shop.js", "assets/shop.css",
    "assets/admin.js", "assets/admin.css", "admin/index.html", "functions/shop/[[slug]].js",
    "functions/api/shop/availability.js", "functions/api/shop/order.js",
    "patches/index.html.patch", "patches/audio.js.patch", "patches/openlibrary.js.patch",
    "patches/sw.js.patch", "patches/_headers.patch"];
  for (const f of files) assert.equal(existsSync(new URL(f, root)), true, f);
  const all = files.map((f) => readFileSync(new URL(f, root), "utf8")).join("\n");
  assert.doesNotMatch(all, /service[_-]?role|SUPABASE_SECRET|sb_secret_|eyJ[A-Za-z0-9_-]{30,}/i);
  assert.match(all, /কিনুন/);
  assert.match(all, /নতুন নাকি পুরান/);
  assert.match(all, /পুরান বইটি নিন/);
  assert.match(all, /noindex/);
});

test("preview visual fix seed disabled login shell no long dash", () => {
 const shop=readFileSync(new URL("assets/shop.js",root),"utf8");
 const admin=readFileSync(new URL("admin/index.html",root),"utf8");
 for (const pair of [[250,200],[300,240],[350,280]]) { assert.match(shop,new RegExp("list_price: "+pair[0])); assert.equal(Math.round(pair[0]*0.8),pair[1]); }
 assert.match(shop,/discount_percent: 20/); assert.match(shop,/stock: 1/);
 assert.match(shop,/disabled aria-disabled/); assert.match(shop,/ba-shop-noorder/);
 assert.match(admin,/id="baAdminInternal" hidden/);
 assert.doesNotMatch(shop+admin,/[\u2013\u2014]/);
});
