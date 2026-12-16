// Boi Aranya — all-books proxy. Perf 2026-12-16: edge-cached 1h
// (stale-while-revalidate 1 day) and tokens sealed in parallel
// chunks. Before: no edge cache + 18,664x2 sequential AES seals,
// ~33s and 15 MB on every catalogue open.
import { execUrl, seal } from "../_shared.js";

function idFrom(url, param) {
  if (!url) return "";
  const m = new RegExp("[?&]" + param + "=([^&]+)").exec(url);
  return m ? decodeURIComponent(m[1]) : "";
}

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
  };
  const EXEC = execUrl(context.env);
  if (!EXEC) return new Response(JSON.stringify({ ok: false, error: "backend not configured" }), { status: 503, headers });
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/all", { method: "GET" });
  try { const hit = await cache.match(cacheKey); if (hit) return hit; } catch (e) {}
  try {
    const up = await fetch(EXEC + "?all=1", { redirect: "follow" });
    const data = await up.json();
    if (data && Array.isArray(data.results)) {
      const rows = data.results;
      for (let i = 0; i < rows.length; i += 100) {
        await Promise.all(rows.slice(i, i + 100).map(async (r) => {
          const bookId = idFrom(r.read, "read") || idFrom(r.dl, "dl");
          const coverId = idFrom(r.cover, "img");
          if (bookId) {
            const tk = await seal(bookId, context.env);
            r.read = "/api/book?t=" + tk + "&name=" + encodeURIComponent(r.name || "book.pdf");
            r.dl = "/api/book?t=" + tk + "&dl=1&name=" + encodeURIComponent(r.name || "book.pdf");
          }
          r.cover = coverId ? ("/api/cover?t=" + await seal(coverId, context.env)) : "";
        }));
      }
    }
    const res = new Response(JSON.stringify(data), { status: 200, headers });
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, results: [] }), { status: 200, headers });
  }
}
