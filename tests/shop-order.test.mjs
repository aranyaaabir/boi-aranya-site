import test from "node:test";
import assert from "node:assert/strict";
import { validateOrder, canVerifyPayment, canChangePrice, canCancelOrder,
  stockAfterReserve, stockAfterCancel } from "../functions/_lib/shop-core.mjs";

const guest = { slug: "rich-dad-poor-dad", option_type: "new", source_type: "own_stock",
  mode: "guest", name: "Test Buyer", phone: "01712345678", email: "buyer@example.com",
  address: "House 1, Dhaka", area: "inside_dhaka", quantity: 1, payment_method: "cod" };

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
