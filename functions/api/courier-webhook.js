// Generic courier webhook: POST /api/courier-webhook
// Auth: header `x-courier-secret: <COURIER_WEBHOOK_SECRET>` (or Bearer).
// Keys live only in Cloudflare env, never in chat or code:
//   COURIER_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL (opt)
// Body (any courier's shape, fields are picked by alias):
//   { tracking_id|consignment_id|tracking_code,
//     order_number|reference|invoice,
//     status|delivery_status|courier_status,
//     location|current_location|hub, courier|provider, updated_at }
// Updates orders.courier_status / courier_location / courier_updated_at
// (and courier_name / tracking_id when sent). Delivered/in-transit also
// advances order_status, never backwards past delivered/cancelled.
// See docs/courier-tracking.md.

const DEFAULT_SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";

function json(body, status = 200) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

function pick(obj, names) {
  for (const n of names) {
    const v = obj && obj[n];
    if (v != null && String(v).trim() !== "") return String(v).trim();
  }
  return "";
}

export function normalizePayload(input) {
  const o = (input && typeof input === "object")
    ? (input.data && typeof input.data === "object" ? { ...input, ...input.data } : input)
    : {};
  return {
    tracking_id: pick(o, ["tracking_id", "consignment_id", "tracking_code",
                          "tracking_number", "parcel_id"]).slice(0, 120),
    order_number: pick(o, ["order_number", "reference", "invoice",
                           "invoice_id", "merchant_order_id", "order_code"])
      .replace(/[\s#]/g, "").toUpperCase().slice(0, 60),
    courier_name: pick(o, ["courier", "courier_name", "provider"]).slice(0, 80),
    courier_status: pick(o, ["courier_status", "delivery_status", "status",
                             "parcel_status", "event"]).slice(0, 200),
    courier_location: pick(o, ["courier_location", "current_location",
                               "location", "hub", "current_hub"]).slice(0, 200),
    updated_at: pick(o, ["updated_at", "timestamp", "event_time", "time"]),
  };
}

export function secretOk(given, expected) {
  if (!expected || !given || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++)
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// Map courier status text to shop order_status advance (or null).
export function orderStatusFor(courierStatus) {
  const s = String(courierStatus || "").toLowerCase();
  if (/deliver(ed|y done|y complete)|complete/.test(s) &&
      !/undeliver|not[\s_-]*deliver|incomplete|partial|pending|cancel|failed|return/.test(s)) return "delivered";
  if (/transit|out.for|shipped|dispatch|handover|picked|on.the.way|courier/.test(s))
    return "shipped";
  return null;
}

export async function onRequestPost({ request, env }) {
  const secret = env && env.COURIER_WEBHOOK_SECRET;
  const serviceKey = env && env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !serviceKey)
    return json({ ok: false, error: "webhook_not_configured" }, 503);
  const given = request.headers.get("x-courier-secret") ||
    (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!secretOk(given, secret))
    return json({ ok: false, error: "unauthorized" }, 401);

  let input;
  try { input = await request.json(); }
  catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const p = normalizePayload(input);
  if (!p.tracking_id && !p.order_number)
    return json({ ok: false, error: "tracking_id_or_order_number_required" }, 422);
  if (!p.courier_status && !p.courier_location)
    return json({ ok: false, error: "status_or_location_required" }, 422);

  const base = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  const headers = { apikey: serviceKey, Authorization: "Bearer " + serviceKey,
                    "Content-Type": "application/json" };

  // Find the order by tracking id first, then order number variants.
  const filters = [];
  if (p.tracking_id) filters.push("tracking_id=eq." + encodeURIComponent(p.tracking_id));
  if (p.order_number) {
    filters.push("order_number=eq." + encodeURIComponent(p.order_number));
    filters.push("reference=eq." + encodeURIComponent(p.order_number));
    filters.push("order_code=eq." + encodeURIComponent(p.order_number));
  }
  let order = null;
  for (const f of filters) {
    const r = await fetch(base + "/rest/v1/orders?select=id,order_status,status&" + f + "&limit=1",
      { headers, cache: "no-store" }).catch(() => null);
    if (!r || !r.ok) continue; // unknown column on this schema: try next
    const rows = await r.json().catch(() => []);
    if (rows && rows[0]) { order = rows[0]; break; }
  }
  if (!order) return json({ ok: false, error: "order_not_found" }, 404);

  const when = p.updated_at && !isNaN(Date.parse(p.updated_at))
    ? new Date(p.updated_at).toISOString() : new Date().toISOString();
  const patch = { courier_updated_at: when };
  if (p.courier_status) patch.courier_status = p.courier_status;
  if (p.courier_location) patch.courier_location = p.courier_location;
  if (p.courier_name) patch.courier_name = p.courier_name;
  if (p.tracking_id) patch.tracking_id = p.tracking_id;
  const advance = orderStatusFor(p.courier_status);
  const current = String(order.order_status || order.status || "").toLowerCase();
  if (advance && !/delivered|cancel/.test(current)) patch.order_status = advance;

  const r = await fetch(base + "/rest/v1/orders?id=eq." + encodeURIComponent(order.id), {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify(patch),
  }).catch(() => null);
  if (!r || !r.ok) return json({ ok: false, error: "update_failed" }, 502);
  const rows = await r.json().catch(() => []);
  if (!rows || !rows.length) return json({ ok: false, error: "update_failed" }, 502);
  return json({ ok: true, updated: true,
                courier_status: patch.courier_status || null,
                courier_location: patch.courier_location || null,
                courier_updated_at: when });
}
