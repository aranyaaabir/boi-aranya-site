import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateOrder, validateCartOrder, canVerifyPayment, canChangePrice, canCancelOrder,
  stockAfterReserve, stockAfterCancel, deliveryZoneForLocation } from "../functions/_lib/shop-core.mjs";

const guest = { slug: "rich-dad-poor-dad", option_type: "new", source_type: "own_stock",
  mode: "guest", name: "Test Buyer", phone: "01712345678", email: "buyer@example.com",
  address: "House 1, Dhaka", division_id: 6, district_id: 55, thana_id: 437,
  area: "inside_dhaka", quantity: 1, payment_method: "cod" };

test("delivery zone requires a matching division-district-thana cascade", () => {
  const locations = JSON.parse(readFileSync(new URL("../assets/bd-locations.json", import.meta.url)));
  const outside = locations.districts.find(([id]) => Number(id) !== 55);
  const thana = locations.thanas.find(([, districtId]) => Number(districtId) === Number(outside[0]));
  const outsideOrder = { ...guest, division_id: Number(outside[1]),
    district_id: Number(outside[0]), thana_id: Number(thana[0]), area: "outside_dhaka" };
  assert.equal(deliveryZoneForLocation(guest), "inside_dhaka");
  assert.equal(validateOrder(outsideOrder).delivery_zone, "outside_dhaka");
  assert.equal(validateOrder({ ...outsideOrder, area: "inside_dhaka" }).errors.includes("area"), true);
  assert.equal(validateOrder({ ...guest, thana_id: Number(thana[0]) }).errors.includes("location"), true);
});

test("cart order validates items, cascade and broker COD", () => {
  const cart = { mode: "guest", customer: { name: "Test Buyer", phone: "01712345678",
    email: "buyer@example.com", address: "House 1, Dhaka", division_id: 6,
    district_id: 55, thana_id: 437, area: "inside_dhaka" },
    items: [{ slug: "a-book", quantity: 2, copy_type: "new", source_type: "own_stock" },
      { slug: "b-book", quantity: 1, copy_type: "used", source_type: "own_stock" }],
    payment_method: "cod", idempotency_key: "abcdefgh12" };
  assert.equal(validateCartOrder(cart).ok, true);
  assert.equal(validateCartOrder({ ...cart, customer: { ...cart.customer, area: "outside_dhaka" } }).ok, false);
  assert.equal(validateCartOrder({ ...cart, items: [{ slug: "x", quantity: 1, source_type: "broker" }] }).ok, false);
});

test("guest COD order validates, broker COD and manual off denied", () => {
  assert.equal(validateOrder(guest).ok, true);
  assert.equal(validateOrder({ ...guest, source_type: "broker" }).ok, false);
  assert.equal(validateOrder({ ...guest, payment_method: "bkash" }).ok, false);
  assert.equal(validateOrder({ ...guest, payment_method: "bkash", payment_reference: "TXN123" },
    { manualConfigured: true }).ok, true);
  assert.equal(validateOrder({ ...guest, payment_method: "bkash" },
    { manualConfigured: true }).ok, false);
});

test("atomic stock reserve and cancel reverse", () => {
  assert.equal(stockAfterReserve(1, 1), 0);
  assert.equal(stockAfterReserve(0, 1), null);
  assert.equal(stockAfterCancel(0, 1), 1);
  assert.equal(canCancelOrder("pending"), true);
  assert.equal(canCancelOrder("delivered"), false);
});

test("payment verify and price change admin only", () => {
  assert.equal(canVerifyPayment("admin"), true);
  assert.equal(canVerifyPayment("salesman"), false);
  assert.equal(canVerifyPayment("customer"), false);
  assert.equal(canChangePrice("admin"), true);
  assert.equal(canChangePrice("salesman"), false);
});
