// Boi Aranya — per-book counts relay. Proxies the backend's ?counts=1 and
// returns { ok: true, counts: { token: { reads, downloads, shares } } }.
// Edge-cached briefly because counts change as readers use the site.
import { execUrl } from "../_shared.js";

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=30, s-maxage=60"
  };
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/counts", { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  try {
    const exec = execUrl(context.env);
    if (!exec) throw new Error("backend not configured");
    const up = await fetch(exec + "?counts=1", { redirect: "follow" });
    const text = await up.text();
    const res = new Response(text, { status: 200, headers });
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false }), { status: 200, headers });
  }
}
