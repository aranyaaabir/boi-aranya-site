import locations from "../../assets/bd-locations.json" with { type: "json" };

// Pure shop rules shared by Pages Functions and tests. No secrets, no network.
export const DELIVERY = { inside_dhaka: 60, outside_dhaka: 120 };
const divisionsById = new Map(locations.divisions.map(([id]) => [Number(id), true]));
const districtsById = new Map(locations.districts.map(([id, divisionId]) =>
  [Number(id), Number(divisionId)]));
const thanasById = new Map(locations.thanas.map(([id, districtId]) =>
  [Number(id), Number(districtId)]));

export function deliveryZoneForLocation(input) {
  const divisionId = Number(input?.division_id);
  const districtId = Number(input?.district_id);
  const thanaId = Number(input?.thana_id);
  const districtDivisionId = districtsById.get(districtId);
  if (!divisionsById.has(divisionId) || districtDivisionId !== divisionId ||
      thanasById.get(thanaId) !== districtId) return "";
  return districtId === 55 ? "inside_dhaka" : "outside_dhaka";
}

// Bangla keyboards type ০-৯; store and validate ASCII digits.
export function asciiDigits(v) {
  return String(v ?? "").replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6));
}

export function salePrice(listPrice, discountPercent) {
  const list = Math.max(0, Number(listPrice) || 0);
  const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  return Math.round(list * (100 - pct) / 100);
}

export function deliveryCharge(area) {
  return area === "outside_dhaka" ? DELIVERY.outside_dhaka : DELIVERY.inside_dhaka;
}

export function normalizeKey(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\.(pdf|epub|mobi)$/i, "")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function availabilityKey(title, author) {
  const t = normalizeKey(title);
  const a = normalizeKey(author);
  return t && a ? `${t}::${a}` : "";
}

// Public availability must never carry seller, asking price, payout, margin,
// customer or payment-account data. Ambiguous title/author keys are dropped.
export function sanitizeAvailability(input) {
  const rows = Array.isArray(input) ? input : [];
  const seen = new Map();
  const ambiguous = new Set();
  for (const row of rows) {
    if (!row || typeof row.slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,120}$/.test(row.slug)) continue;
    const aliases = Array.isArray(row.aliases) ? row.aliases.slice(0, 20) : [];
    const clean = {
      slug: row.slug,
      title: String(row.title || "").slice(0, 300),
      author: String(row.author || "").slice(0, 200),
      cover_url: (typeof row.cover_url === "string" &&
        (/^https:\/\//i.test(row.cover_url) || /^\/assets\/covers\//.test(row.cover_url)))
        ? row.cover_url.slice(0, 500) : null,
      aliases: aliases.map((x) => ({
        title: String(x?.title || "").slice(0, 300),
        author: String(x?.author || "").slice(0, 200),
      })).filter((x) => availabilityKey(x.title, x.author)),
      has_new: row.has_new === true,
      has_used: row.has_used === true,
      has_affiliate: row.has_affiliate === true,
    };
    if (!clean.has_new && !clean.has_used && !clean.has_affiliate) continue;
    const keys = [availabilityKey(clean.title, clean.author),
      ...clean.aliases.map((x) => availabilityKey(x.title, x.author))].filter(Boolean);
    if (!keys.length) continue;
    for (const key of keys) {
      if (seen.has(key) && seen.get(key).slug !== clean.slug) ambiguous.add(key);
      else seen.set(key, clean);
    }
  }
  const bySlug = new Map();
  for (const [key, row] of seen) {
    if (ambiguous.has(key)) continue;
    if (!bySlug.has(row.slug)) bySlug.set(row.slug, row);
  }
  // If every key for a slug was ambiguous, it disappears: fail closed.
  return [...bySlug.values()];
}

export function paymentOptions({ sourceType = "own_stock", manualConfigured = false } = {}) {
  const broker = sourceType === "broker";
  return [
    { id: "cod", enabled: !broker },
    { id: "bkash", enabled: manualConfigured === true },
    { id: "nagad", enabled: manualConfigured === true },
  ];
}

export function validateOrder(input, { manualConfigured = false } = {}) {
  const errors = [];
  const x = input || {};
  const deliveryZone = deliveryZoneForLocation(x);
  if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(x.slug || ""))) errors.push("slug");
  if (!["new", "used"].includes(x.option_type)) errors.push("option_type");
  if (x.option_type === "used" && !String(x.used_copy_id || "").trim()) errors.push("used_copy_id");
  if (String(x.name || "").trim().length < 2) errors.push("name");
  if (!/^01[3-9]\d{8}$/.test(asciiDigits(x.phone).replace(/[\s-]/g, ""))) errors.push("phone");
  if (String(x.address || "").trim().length < 8) errors.push("address");
  if (x.mode === "guest" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(x.email || ""))) errors.push("email");
  if (!deliveryZone) errors.push("location");
  else if (x.area && x.area !== deliveryZone) errors.push("area");
  const qty = Math.floor(Number(x.quantity) || 0);
  if (qty < 1 || qty > 1) errors.push("quantity"); // pilot stock is one copy
  if (!["own_stock", "broker"].includes(x.source_type || "own_stock")) errors.push("source_type");
  const pay = paymentOptions({ sourceType: x.source_type, manualConfigured })
    .find((p) => p.id === x.payment_method);
  if (!pay || !pay.enabled) errors.push("payment_method");
  if (["bkash", "nagad"].includes(x.payment_method) &&
      String(x.payment_reference || "").trim().length < 4) errors.push("payment_reference");
  if (x.idempotency_key && !/^[A-Za-z0-9_-]{8,80}$/.test(String(x.idempotency_key))) errors.push("idempotency_key");
  if (x.website) errors.push("spam"); // honeypot
  return { ok: errors.length === 0, errors, delivery_zone: deliveryZone };
}

export function orderTotal(unitPrice, area) {
  const subtotal = Math.max(0, Math.round(Number(unitPrice) || 0));
  const delivery = deliveryCharge(area);
  return { subtotal, delivery, total: subtotal + delivery };
}

export function swRoute(pathname, mode = "") {
  const path = String(pathname || "/");
  if (path.startsWith("/api/shop/") || path.startsWith("/api/")) return "network-only";
  if (path === "/admin" || path.startsWith("/admin/") || path.startsWith("/assets/admin.")) return "no-store";
  if (path === "/shop" || path.startsWith("/shop/")) return "network-only";
  if (mode === "navigate") return path === "/" ? "root-shell" : "navigation-network";
  return "default";
}

export function canVerifyPayment(role) { return role === "admin"; }
export function canChangePrice(role) { return role === "admin"; }
export function canCancelOrder(status) {
  return ["pending", "confirmed", "payment_pending"].includes(String(status || ""));
}
export function stockAfterReserve(stock, quantity = 1) {
  const s = Math.floor(Number(stock) || 0);
  const q = Math.floor(Number(quantity) || 0);
  return q > 0 && s >= q ? s - q : null;
}
export function stockAfterCancel(stock, quantity = 1) {
  return Math.max(0, Math.floor(Number(stock) || 0)) + Math.max(0, Math.floor(Number(quantity) || 0));
}

export function validateCartOrder(input, { manualConfigured = false } = {}) {
  const errors = []; const x = input || {}; const c = x.customer || {};
  const deliveryZone = deliveryZoneForLocation(c);
  if (String(c.name || "").trim().length < 2) errors.push("name");
  if (!/^01[3-9]\d{8}$/.test(asciiDigits(c.phone).replace(/[\s-]/g, ""))) errors.push("phone");
  if (String(c.address || "").trim().length < 8) errors.push("address");
  if (x.mode !== "account" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(c.email || ""))) errors.push("email");
  if (!deliveryZone) errors.push("location");
  else if (c.area && c.area !== deliveryZone) errors.push("area");
  const items = Array.isArray(x.items) ? x.items : [];
  if (!items.length || items.length > 50) errors.push("items");
  let broker = false;
  for (const it of items) {
    if (!/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(it?.slug || ""))) errors.push("slug");
    const q = Math.floor(Number(it?.quantity) || 0);
    if (q < 1 || q > 99) errors.push("quantity");
    if (it?.copy_type === "used" && q !== 1) errors.push("quantity");
    if (!["own_stock", "broker"].includes(it?.source_type || "own_stock")) errors.push("source_type");
    if (it?.source_type === "broker") broker = true;
  }
  const pay = paymentOptions({ sourceType: broker ? "broker" : "own_stock", manualConfigured }).find((p) => p.id === x.payment_method);
  if (!pay || !pay.enabled) errors.push("payment_method");
  if (["bkash", "nagad"].includes(x.payment_method) && String(x.payment_reference || "").trim().length < 4) errors.push("payment_reference");
  if (x.idempotency_key && !/^[A-Za-z0-9_-]{8,80}$/.test(String(x.idempotency_key))) errors.push("idempotency_key");
  if (x.website) errors.push("spam");
  return { ok: errors.length === 0, errors: [...new Set(errors)], delivery_zone: deliveryZone };
}
