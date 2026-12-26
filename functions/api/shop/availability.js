import { sanitizeAvailability } from "../../_lib/shop-core.mjs";

// Fail closed: flag off, bad JSON or missing data means no Buy buttons.
// SHOP_AVAILABILITY_JSON is a temporary preview bridge. Replace with a
// Supabase public availability view/RPC after Bro final schema is confirmed.
// Never put seller, asking price, payout, margin or customer data here.
export async function onRequestGet({ env }) {
  const enabled = env && env.SHOP_ENABLED === "true";
  let items = [];
  if (enabled && env.SHOP_AVAILABILITY_JSON) {
    try { items = sanitizeAvailability(JSON.parse(env.SHOP_AVAILABILITY_JSON)); }
    catch { items = []; }
  }
  return Response.json(
    { enabled: enabled && items.length > 0, items: enabled ? items : [] },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      "X-Content-Type-Options": "nosniff" } }
  );
}
