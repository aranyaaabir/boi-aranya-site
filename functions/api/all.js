// Boi Aranya — all-books proxy: returns the whole catalogue as a list,
// with the same sealed-token link rewriting as /api/search, so no
// storage address or file ID ever reaches a visitor.
// Edge-cached via caches.default for 30 minutes (matching Cache-Control).
import { EXEC, seal } from "../_shared.js";

function idFrom(url, param) {
  if (!url) return "";
  const m = new RegExp("[?&]" + param + "=([^&]+)").exec(url);
  return m ? decodeURIComponent(m[1]) : "";
}

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=1800"
  };
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/all", { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  try {
    const up = await fetch(EXEC + "?all=1", { redirect: "follow" });
    if (!up.ok) throw new Error("upstream " + up.status);
    const data = await up.json();
    if (data && Array.isArray(data.results)) {
      for (const r of data.results) {
        const bookId = idFrom(r.read, "read") || idFrom(r.dl, "dl");
        const coverId = idFrom(r.cover, "img");
        if (bookId) {
          const tk = await seal(bookId);
          r.read = "/api/book?t=" + tk + "&name=" + encodeURIComponent(r.name || "book.pdf");
          r.dl = "/api/book?t=" + tk + "&dl=1&name=" + encodeURIComponent(r.name || "book.pdf");
        }
        r.cover = coverId ? ("/api/cover?t=" + await seal(coverId)) : "";
      }
    }
    const res = new Response(JSON.stringify(data), { status: 200, headers });
    if (data && data.ok !== false && Array.isArray(data.results) && data.results.length > 0) {
      try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    }
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, results: [] }), { status: 200, headers });
  }
}
