import { sanitizeAvailability } from "../../_lib/shop-core.mjs";

// Availability comes from the same Supabase books table the admin
// writes and the public shop reads, so an admin-added available book
// gets a কিনুন button without editing SHOP_AVAILABILITY_JSON by hand.
// SHOP_AVAILABILITY_JSON remains a fallback if Supabase is unreachable.
// Fail closed: flag off / no items = no Buy buttons. The publishable
// key is public (already in assets/shop.js); env overrides it.
const DEFAULT_SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
const DEFAULT_PUBLISHABLE_KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";


// Title-variant aliases so homepage/search cards (৬ vs ৬ষ্ঠ, টিনটিন
// suffix, subtitle) match the exact shop slug. Key: normalized title.
const ALIASES = {
  "উপন্যাস সমগ্র ৬ষ্ঠ": ["উপন্যাস সমগ্র ৬","উপন্যাস সমগ্র ৬ষ্ঠ খণ্ড","উপন্যাস সমগ্র ষষ্ঠ খণ্ড"],
  "উপন্যাস সমগ্র ৬": ["উপন্যাস সমগ্র ৬ষ্ঠ","উপন্যাস সমগ্র ৬ষ্ঠ খণ্ড"],
  "গোয়েন্দা গার্গী সমগ্র ৫": ["গোয়েন্দা গার্গী সমগ্র পঞ্চম খণ্ড","গোয়েন্দা গার্গী সমগ্র 5"],
  "বর্ণশিল্প রহস্য": ["বর্ণশিল্প রহস্য টিনটিন","বর্ণশিল্প রহস্য (টিনটিন)","দুঃসাহসী টিনটিন বর্ণশিল্প রহস্য"],
  "সাতগাঁর হাওয়াতাঁতিরা": ["সাতগাঁর হাওয়াতাতিরা"],
  "সালাত": ["সালাত নবীজির শেষ আদেশ"],
  "হুমায়ূন আহমেদ স্মারকগ্রন্থ": ["হুমায়ুন আহমেদ স্মারকগ্রন্থ"],
};
function aliasesFor(r) {
  const list = ALIASES[String(r.title || "").trim()] || [];
  const authors = [r.author, "অ্যার্জে", "হার্জে", "সুদীপ দেব", "রামপদ চৌধুরী", "তপন বন্দোপাধ্যায়"];
  const out = [];
  for (const t of list) for (const a of authors) if (a) out.push({ title: t, author: a });
  return out.slice(0, 20);
}

async function supabaseItems(env) {
  const base = (env && env.SUPABASE_URL) || DEFAULT_SUPABASE_URL;
  const key = (env && (env.SUPABASE_PUBLISHABLE_KEY || env.SHOP_SUPABASE_PUBLISHABLE_KEY)) ||
    DEFAULT_PUBLISHABLE_KEY;
  const tail = "&status=eq.available&stock=gt.0&order=title.asc";
  const selects = [
    "slug,old_slug,title,author,cover_url,stock,status,copy_type,price,discount_price,format,series_slug",
    "slug,title,author,cover_url,stock,status,copy_type,price,discount_price",
  ];
  let res = null;
  for (const sel of selects) {
    res = await fetch(base + "/rest/v1/books?select=" + sel + tail, {
      headers: { apikey: key, Authorization: "Bearer " + key },
      cf: { cacheTtl: 60, cacheEverything: true },
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) break;
  }
  if (!res || !res.ok) throw new Error("supabase availability " + (res && res.status));
  const rows = await res.json();
  return (Array.isArray(rows) ? rows : []).map((r) => ({
    slug: r.slug,
    old_slug: r.old_slug || null,
    title: r.title,
    author: r.author,
    cover_url: r.cover_url || null,
    price: r.price,
    discount_price: r.discount_price,
    aliases: aliasesFor(r),
    has_new: r.copy_type !== "used",
    has_used: r.copy_type === "used",
    has_affiliate: false,
    format: r.format || "print",
    series_slug: r.series_slug || null,
  }));
}

export async function onRequestGet({ env }) {
  const enabled = env && env.SHOP_ENABLED === "true";
  let items = [];
  if (enabled) {
    try { items = sanitizeAvailability(await supabaseItems(env)); }
    catch {
      if (env.SHOP_AVAILABILITY_JSON) {
        try { items = sanitizeAvailability(JSON.parse(env.SHOP_AVAILABILITY_JSON)); }
        catch { items = []; }
      }
    }
  }
  return Response.json(
    { enabled: enabled && items.length > 0, items: enabled ? items : [] },
    { headers: { "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=300",
      "X-Content-Type-Options": "nosniff" } }
  );
}
