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
  // Failures must never be cached: a cached empty catalogue outlives the fix.
  const fail = (error) => new Response(JSON.stringify({ ok: false, error, results: [] }),
    { status: 503, headers: { ...headers, "Cache-Control": "no-store" } });
  const EXEC = execUrl(context.env);
  if (!EXEC) return fail("backend not configured");
  if (String(context.env.BOI_TOKEN_KEY || "").length < 16) return fail("token key not configured");
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/all?v=2", { method: "GET" });
  try { const hit = await cache.match(cacheKey); if (hit) return hit; } catch (e) {}
  try {
    const up = await fetch(EXEC + "?all=1", { redirect: "follow" });
    if (!up.ok) return fail("catalogue unavailable");
    const data = await up.json();
    if (!data || data.ok === false || !Array.isArray(data.results) || !data.results.length) return fail("catalogue unavailable");
    {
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
    return fail("catalogue unavailable");
  }
}
