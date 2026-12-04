// Boi Aranya — reader reviews relay. GET returns the published reviews
// (edge-cached briefly so the backend is not hit on every view); POST
// forwards a new review to the backend, which stores it.
import { EXEC } from "../_shared.js";

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=60, s-maxage=120"
  };
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/reviews", { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  try {
    const up = await fetch(EXEC + "?reviews=1", { redirect: "follow" });
    const text = await up.text();
    const res = new Response(text, { status: 200, headers });
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, reviews: [] }), { status: 200, headers });
  }
}

export async function onRequestPost(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  };
  try {
    const body = await context.request.text();
    if (body.length > 16 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: "too big" }), { status: 200, headers });
    }
    const up = await fetch(EXEC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      redirect: "follow"
    });
    const text = await up.text();
    return new Response(text, { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: "relay failed" }), { status: 200, headers });
  }
}
