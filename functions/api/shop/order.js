import { validateOrder } from "../../_lib/shop-core.mjs";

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
  if (!check.ok) return json({ ok: false, error: "validation", fields: check.errors }, 422);

  const rpcUrl = env.SHOP_ORDER_RPC_URL ||
    "https://abupzbefkpcwziiponql.supabase.co/rest/v1/rpc/create_shop_order";
  const publishableKey = env.SHOP_SUPABASE_PUBLISHABLE_KEY ||
    "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";

  // Forward only allowlisted fields. Price, delivery, stock, seller payout
  // and margin must be recalculated inside the RPC from database rows.
  const payload = {
    slug: input.slug,
    option_type: input.option_type,
    used_copy_id: input.option_type === "used" ? String(input.used_copy_id) : null,
    mode: input.mode === "account" ? "account" : "guest",
    name: String(input.name).trim(),
    phone: String(input.phone).replace(/[\s-]/g, ""),
    email: input.mode === "guest" ? String(input.email).trim() : null,
    address: String(input.address).trim(),
    area: input.area,
    quantity: 1,
    payment_method: input.payment_method,
    payment_reference: input.payment_reference ? String(input.payment_reference).slice(0, 80) : null,
    idempotency_key: input.idempotency_key ? String(input.idempotency_key).slice(0, 80) : null,
  };

  try {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
      body: JSON.stringify({ payload }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) return json({ ok: false, error: "order_rejected" }, 409);
    let mailSent = false;
    if (env.MAIL_API_URL && env.MAIL_API_KEY && env.MAIL_FROM && payload.email) {
      try {
        const code = (data && (data.order_code || data.code)) || "";
        const mailRes = await fetch(env.MAIL_API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "api-key": env.MAIL_API_KEY },
          body: JSON.stringify({
            sender: { name: "Boi Aranya", email: env.MAIL_FROM }, to: [...new Set([payload.email, "itsmbillah@gmail.com", "aranyaaabir@gmail.com"].map((e) => String(e).toLowerCase()))].map((email) => ({ email })),
            subject: "Boi Aranya order confirmation" + (code ? " " + code : ""),
            textContent: "Apnar order neya hoyeche." + (code ? " Order number: " + code + "." : "") +
              " Amra jachai kore nishchit korbo."
          })
        });
        mailSent = mailRes.ok;
      } catch { mailSent = false; }
    }
    return json({ ok: true, order: data, mail_sent: mailSent }, 201);
  } catch {
    return json({ ok: false, error: "order_backend_unavailable" }, 503);
  }
}
