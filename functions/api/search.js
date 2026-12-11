// Boi Aranya — search proxy. The browser talks ONLY to this endpoint;
// the real backend address stays server-side. Result links are rewritten
// to opaque encrypted tokens (/api/book?t=..., /api/cover?t=...) so no
// storage address or file ID ever reaches a visitor.
import { execUrl, seal } from "../_shared.js";

function idFrom(url, param) {
  if (!url) return "";
  const m = new RegExp("[?&]" + param + "=([^&]+)").exec(url);
  return m ? decodeURIComponent(m[1]) : "";
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=60, s-maxage=600"
  };
  // Recent searches must stay fresh: handle them before the edge cache
  // so a new search can appear in the list within seconds, not minutes.
  if (url.searchParams.get("recent")) {
    try {
      const exec = execUrl(context.env);
      if (!exec) throw new Error("backend not configured");
      const up = await fetch(exec + "?recent=1", { redirect: "follow" });
      const data = await up.json();
      return new Response(JSON.stringify(data), { status: 200, headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=0, s-maxage=60"
      } });
    } catch (e) {
      return new Response(JSON.stringify({ recent: [] }), { status: 200, headers });
    }
  }
  // Edge-cache identical searches for 10 minutes: repeat queries (the
  // popular books everyone asks for) never reach the backend at all,
  // which keeps the backend quota safe from refresh floods and bots.
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  try {
    if (url.searchParams.get("popular")) {
      const exec = execUrl(context.env);
      if (!exec) throw new Error("backend not configured");
      const up = await fetch(exec + "?popular=1", { redirect: "follow" });
      const data = await up.json();
      const res = new Response(JSON.stringify(data), { status: 200, headers });
      try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
      return res;
    }
    const q = url.searchParams.get("q") || "";
    const nc = url.searchParams.get("nocount") ? "&nocount=1" : "";
    const exec = execUrl(context.env);
    if (!exec) throw new Error("backend not configured");
    const up = await fetch(exec + "?q=" + encodeURIComponent(q) + nc, { redirect: "follow" });
    const data = await up.json();
    if (data && Array.isArray(data.results)) {
      for (const r of data.results) {
        const bookId = idFrom(r.read, "read") || idFrom(r.dl, "dl");
        const coverId = idFrom(r.cover, "img");
        if (bookId) {
          const t = await seal(bookId, context.env);
          r.read = "/api/book?t=" + t + "&name=" + encodeURIComponent(r.name || "book.pdf");
          r.dl = "/api/book?t=" + t + "&dl=1&name=" + encodeURIComponent(r.name || "book.pdf");
        }
        r.cover = coverId ? ("/api/cover?t=" + await seal(coverId, context.env)) : "";
      }
    }
    const res = new Response(JSON.stringify(data), { status: 200, headers });
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, results: [] }), { status: 200, headers });
  }
}
