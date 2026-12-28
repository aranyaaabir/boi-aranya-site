import { sendOrderMails } from "../../_lib/order-mail.mjs";
import { validateOrder, asciiDigits, rpcReason, isAuthExpired } from "../../_lib/shop-core.mjs";
import { fetchShopSettings, shopSettingsGate } from "../../_lib/shop-settings.mjs";

function json(body, status = 200) {
  return Response.json(body, { status, headers: {
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

// Preview-safe order endpoint. It never trusts client price and never writes
// directly to tables from the browser. Live order creation requires a
// server-side Supabase RPC that atomically validates price/stock, reserves
// the copy, creates order+items and snapshots margin. That RPC does not
// exist yet, so even with SHOP_ENABLED=true this fails closed until
// SHOP_ORDER_RPC_URL and SHOP_SUPABASE_PUBLISHABLE_KEY are configured and
// Bro confirms the RPC contract.
export async function onRequestPost({ request, env }) {
  if (!env || env.SHOP_ENABLED !== "true") return json({ ok: false, error: "shop_disabled" }, 503);
  let input;
  try { input = await request.json(); }
  catch { return json({ ok: false, error: "invalid_json" }, 400); }
  const manualConfigured = env.SHOP_MANUAL_PAYMENT_CONFIGURED === "true";
  const check = validateOrder(input, { manualConfigured });
  const shopSettings = await fetchShopSettings(env);
  const gate = shopSettingsGate(input, env, shopSettings);
  if (gate) return json({ ok: false, error: gate }, 409);
  if (!check.ok) return json({ ok: false, error: "validation", fields: check.errors }, 422);

  const rpcUrl = env.SHOP_ORDER_RPC_URL || "";
  const publishableKey = env.SHOP_SUPABASE_PUBLISHABLE_KEY || "";
  if (!rpcUrl || !publishableKey) {
    return json({ ok: false, error: "order_backend_not_ready" }, 503);
  }
  const userToken = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");

  // Forward only allowlisted fields. Price, delivery, stock, seller payout
  // and margin must be recalculated inside the RPC from database rows.
  const payload = {
    slug: input.slug,
    // Used books are separate books rows; base RPC reserves that slug's
    // stock atomically. Keep a real used_copy_id only if one was supplied.
    option_type: input.option_type === "used" && input.used_copy_id ? "used" : "new",
    copy_type: input.option_type,
    used_copy_id: input.option_type === "used" && input.used_copy_id ? String(input.used_copy_id) : null,
    mode: input.mode === "account" ? "account" : "guest",
    name: String(input.name).trim(),
    phone: asciiDigits(input.phone).replace(/[\s-]/g, ""),
    email: input.email ? String(input.email).trim() : null,
    address: String(input.address).trim(),
    address_detail: input.address_detail ? String(input.address_detail).trim().slice(0, 400) : null,
    division_id: Number(input.division_id),
    district_id: Number(input.district_id),
    thana_id: Number(input.thana_id),
    area: check.delivery_zone,
    quantity: 1,
    payment_method: input.payment_method,
    payment_reference: input.payment_method !== "cod" && input.payment_reference ? String(input.payment_reference).trim().slice(0, 80) : null,
    idempotency_key: input.idempotency_key ? String(input.idempotency_key).slice(0, 80) : crypto.randomUUID(),
    source_type: input.source_type === "broker" ? "broker" : "own_stock",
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
    // The RPC reports business failures (out of stock, disabled payment) as
    // HTTP 200 with ok:false. Those are not orders: no success, no mail.
    if (!res.ok || !data || data.ok === false) {
      console.error("Order RPC rejected", res.status, data?.code || "", rpcReason(data) || "");
      return json({ ok: false, error: "order_rejected", reason: rpcReason(data) }, 409);
    }
    if (data.message_key === "order_exists") return json({ ok: true, order: data, duplicate: true }, 200);
    let mailSent = false;
    try { mailSent = await sendOrderMails(env, payload, data); }
    catch (e) { console.error("Order mail error", e?.message); }
    return json({ ok: true, order: data, mail_sent: mailSent }, 201);
  } catch {
    return json({ ok: false, error: "order_backend_unavailable" }, 503);
  }
}
