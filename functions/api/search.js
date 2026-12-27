// Boi Aranya — search proxy. The browser talks ONLY to this endpoint;
// the real backend address stays server-side. Result links are rewritten
// to opaque encrypted tokens (/api/book?t=..., /api/cover?t=...) so no
// storage address or file ID ever reaches a visitor.
import { execUrl, seal } from "../_shared.js";
import { serveIndexedSearch } from "../_lib/search-route.mjs";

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
    "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=86400"
  };
  // Speculative hits and autocomplete are separate from submitted search:
  // they never call Apps Script or alter recent/popular counts.
  const suggest = url.searchParams.get("suggest") === "1";
  if (url.searchParams.has("q") && (suggest || url.searchParams.get("fast") === "1")) {
    return serveIndexedSearch(context, url.searchParams.get("q") || "", suggest);
  }
  const EXEC = execUrl(context.env);
  if (!EXEC) return new Response(JSON.stringify({ ok: false, error: "backend not configured" }), { status: 503, headers: { ...headers, "Cache-Control": "no-store" } });
  // Recent searches must stay fresh: handle them before the edge cache
  // so a new search can appear in the list within seconds, not minutes.
  if (url.searchParams.get("recent")) {
    const recentHeaders = {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store"
    };
    const recentCache = caches.default;
    const recentKey = new Request(url.origin + "/api/search?recent=1", { method: "GET" });
    try {
      const hit = await recentCache.match(recentKey);
      if (hit) {
        return new Response(hit.body, { status: 200, headers: recentHeaders });
      }
    } catch (e) {}
    try {
      const up = await fetch(EXEC + "?recent=1", { redirect: "follow" });
      if (!up.ok) throw new Error("recent failed");
      const data = await up.json();
      const raw = data && Array.isArray(data.recent) ? data.recent : [];
      const seen = new Set();
      const clean = [];
      for (const item of raw) {
        if (typeof item !== "string") continue;
        const s = item.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 60);
        const k = s.toLowerCase();
        if (s.length < 2 || seen.has(k)) continue;
        seen.add(k);
        clean.push(s);
        if (clean.length >= 8) break;
      }
      const body = JSON.stringify({ recent: clean });
      try {
        context.waitUntil(recentCache.put(recentKey, new Response(body, {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=5"
          }
        })));
      } catch (e) {}
      return new Response(body, { status: 200, headers: recentHeaders });
    } catch (e) {
      return new Response(JSON.stringify({ recent: [] }), { status: 200, headers: recentHeaders });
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
      const up = await fetch(EXEC + "?popular=1", { redirect: "follow" });
      if (!up.ok) throw new Error("popular failed");
      const data = await up.json();
      if (!data || data.ok === false) throw new Error("popular failed");
      const res = new Response(JSON.stringify(data), { status: 200, headers });
      try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
      return res;
    }
    const q = url.searchParams.get("q") || "";
    const nc = url.searchParams.get("nocount") ? "&nocount=1" : "";
    const started = Date.now();
    const up = await fetch(EXEC + "?q=" + encodeURIComponent(q) + nc, { redirect: "follow" });
    if (!up.ok) throw new Error("Search upstream failed");
    const data = await up.json();
    const upstreamMs = Date.now() - started;
    if (!data || data.ok === false || !Array.isArray(data.results)) throw new Error("Invalid search response");
    if (data && Array.isArray(data.results)) {
      // Perf: seal in parallel chunks, not one-by-one.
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
    const res = new Response(JSON.stringify(data), { status: 200, headers: {
      ...headers, "Server-Timing": `search-upstream;dur=${upstreamMs}, search-total;dur=${Date.now() - started}`
    }});
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, results: [] }), {
      status: 502, headers: { ...headers, "Cache-Control": "no-store" }
    });
  }
}
