// Boi Aranya — live counts relay. Proxies the backend's ?stats=1 and
// returns totals (books by format), category counts and writer counts.
// Edge-cached for an hour so the backend is not hit on every visit.
import { execUrl } from "../_shared.js";

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=120, s-maxage=3600"
  };
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/stats", { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  try {
    const exec = execUrl(context.env);
    if (!exec) throw new Error("backend not configured");
    const up = await fetch(exec + "?stats=1", { redirect: "follow" });
    const text = await up.text();
    const res = new Response(text, { status: 200, headers });
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false }), { status: 200, headers });
  }
}
