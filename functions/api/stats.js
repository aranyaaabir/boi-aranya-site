// Boi Aranya - live counts relay. Proxies the backend's ?stats=1 and
// returns totals (books by format), category counts and writer counts.
// Edge-cached for 5 minutes, but only when total > 1000, so a transient
// zero / bad backend response is never cached.
import { execUrl } from "../_shared.js";

export async function onRequestGet(context) {
  const baseHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  };
  const cacheHeaders = { ...baseHeaders, "Cache-Control": "public, max-age=120, s-maxage=300" };
  const noStoreHeaders = { ...baseHeaders, "Cache-Control": "no-store" };
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/stats?v=2", { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  try {
    const exec = execUrl(context.env);
    if (!exec) throw new Error("backend not configured");
    const up = await fetch(exec + "?stats=1", { redirect: "follow" });
    const text = await up.text();
    let total = 0;
    try { total = Number(JSON.parse(text)?.total) || 0; } catch (e) {}
    if (total > 1000) {
      const res = new Response(text, { status: 200, headers: cacheHeaders });
      try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
      return res;
    }
    return new Response(text, { status: 200, headers: noStoreHeaders });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false }), { status: 200, headers: noStoreHeaders });
  }
}
