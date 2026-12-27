import { sanitizeAvailability } from "../../_lib/shop-core.mjs";

// Fail closed: flag off means no Buy buttons.
// When SHOP_ENABLED is exactly "true", items come from Supabase books
// (available + stock > 0), with SHOP_AVAILABILITY_JSON as fallback.
// Never put seller, asking price, payout, margin or customer data here.
const FALLBACK_SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
const FALLBACK_PUBLISHABLE_KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";

export async function onRequestGet({ env }) {
  const enabled = Boolean(env && env.SHOP_ENABLED === "true");
  let items = [];
  if (enabled) {
    try {
      const base = String(env.SUPABASE_URL || FALLBACK_SUPABASE_URL).replace(/\/$/, "");
      const key = env.SUPABASE_PUBLISHABLE_KEY || env.SHOP_SUPABASE_PUBLISHABLE_KEY || FALLBACK_PUBLISHABLE_KEY;
      const url = base + "/rest/v1/books?select=slug,title,author,stock,status,copy_type&status=eq.available&stock=gt.0&order=title.asc";
      const res = await fetch(url, { headers: { apikey: key, Authorization: "Bearer " + key } });
      if (!res.ok) throw new Error("supabase " + res.status);
      const rows = await res.json();
      if (!Array.isArray(rows)) throw new Error("supabase shape");
      items = sanitizeAvailability(rows.map((r) => ({
        slug: r.slug,
        title: r.title,
        author: r.author,
        aliases: [],
        has_new: r.copy_type !== "used",
        has_used: r.copy_type === "used",
        has_affiliate: false,
      })));
    } catch {
      items = [];
    }
    if (!items.length && env.SHOP_AVAILABILITY_JSON) {
      try { items = sanitizeAvailability(JSON.parse(env.SHOP_AVAILABILITY_JSON)); }
      catch { items = []; }
    }
  }
  return Response.json(
    { enabled: enabled && items.length > 0, items: enabled ? items : [] },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      "X-Content-Type-Options": "nosniff" } }
  );
}
