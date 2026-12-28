import { sendOrderMails } from "../../_lib/order-mail.mjs";
import { validateCartOrder, asciiDigits, rpcReason, isAuthExpired } from "../../_lib/shop-core.mjs";
import { fetchShopSettings, shopSettingsGate } from "../../_lib/shop-settings.mjs";

function json(body, status = 200) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function onRequestPost({ request, env }) {
  if (!env || env.SHOP_ENABLED !== "true") return json({ ok: false, error: "shop_disabled" }, 503);
  let input;
  try { input = await request.json(); }
  catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const manualConfigured = env.SHOP_MANUAL_PAYMENT_CONFIGURED === "true";
  const check = validateCartOrder(input, { manualConfigured });
  const shopSettings = await fetchShopSettings(env);
  const gate = shopSettingsGate(input, env, shopSettings);
  if (gate) return json({ ok: false, error: gate }, 409);
  if (!check.ok) return json({ ok: false, error: "validation", fields: check.errors }, 422);

  const rpcBase = env.SHOP_CART_ORDER_RPC_URL || env.SHOP_ORDER_RPC_URL || "";
  const publishableKey = env.SHOP_SUPABASE_PUBLISHABLE_KEY || "";
  if (!rpcBase || !publishableKey) return json({ ok: false, error: "order_backend_not_ready" }, 503);
  const rpcUrl = rpcBase.includes("create_shop_order_items")
    ? rpcBase : rpcBase.replace(/create_shop_order\/?$/, "create_shop_order_items");
  const userToken = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const c = input.customer || {};
  const customer = {
    name: String(c.name).trim(),
    phone: asciiDigits(c.phone).replace(/[\s-]/g, ""),
    email: c.email ? String(c.email).trim() : null,
    address: String(c.address).trim(),
    address_detail: c.address_detail ? String(c.address_detail).trim().slice(0, 400) : null,
    division_id: Number(c.division_id), district_id: Number(c.district_id),
    thana_id: Number(c.thana_id), area: check.delivery_zone,
  };
  const payload = {
    ...customer,
    customer,
    mode: input.mode === "account" ? "account" : "guest",
    // Merge duplicate lines for the same copy (e.g. slug x1 + slug x1
    // from a stale cart) into one quantity line: base RPCs reserve
    // per item row and a repeated slug can be rejected or double
    // counted. Used copies stay separate (validateCartOrder already
    // rejects a repeated used slug).
    items: Object.values(input.items.reduce((acc, it) => {
      const item = {
        slug: it.slug,
        copy_type: it.copy_type === "used" && it.used_copy_id ? "used" : "new",
        option_type: it.copy_type === "used" && it.used_copy_id ? "used" : "new",
        book_copy_type: it.copy_type === "used" ? "used" : "new",
        used_copy_id: it.used_copy_id || null,
        quantity: Math.floor(Number(it.quantity) || 1),
        source_type: it.source_type === "broker" ? "broker" : "own_stock",
      };
      const k = [item.slug, item.copy_type, item.used_copy_id || "", item.source_type].join("|");
      if (acc[k]) acc[k].quantity += item.quantity; else acc[k] = item;
      return acc;
    }, {})),
    payment_method: input.payment_method,
    payment_reference: input.payment_method !== "cod" && input.payment_reference
      ? String(input.payment_reference).trim().slice(0, 80) : null,
    idempotency_key: input.idempotency_key ? String(input.idempotency_key).slice(0, 80) : crypto.randomUUID(),
    cart_id: input.cart_id || null,
    coupon_code: input.coupon_code ? String(input.coupon_code).trim().toUpperCase().slice(0, 32) : null,
  };
  try {
    const callRpc = async (token) => {
      const r = await fetch(rpcUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: publishableKey,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ payload }),
        signal: AbortSignal.timeout(10000),
      });
      return { res: r, data: await r.json().catch(() => null) };
    };
    let { res, data } = await callRpc(
      input.mode === "account" && userToken ? userToken : publishableKey);
    if (input.mode === "account" && userToken && isAuthExpired(res.status, data)) {
      ({ res, data } = await callRpc(publishableKey));
    }
    if (!res.ok || !data || data.ok === false) {
      console.error("Order RPC rejected", res.status, data?.code || "", rpcReason(data) || "");
      return json({ ok: false, error: "order_rejected", reason: rpcReason(data) }, 409);
    }
    if (data.message_key === "order_exists" || data.duplicate) {
      return json({ ok: true, order: data, duplicate: true }, 200);
    }
    let mailSent = false;
    try { mailSent = await sendOrderMails(env, payload, data); }
    catch (e) { console.error("Order mail error", e?.message); }
    return json({ ok: true, order: data, mail_sent: mailSent }, 201);
  } catch {
    return json({ ok: false, error: "order_backend_unavailable" }, 503);
  }
}
