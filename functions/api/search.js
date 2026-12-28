// Boi Aranya — search proxy. The browser talks ONLY to this endpoint;
// the real backend address stays server-side. Result links are rewritten
// to opaque encrypted tokens (/api/book?t=..., /api/cover?t=...) so no
// storage address or file ID ever reaches a visitor.
import { execUrl, seal } from "../_shared.js";
import { indexedSearch, serveIndexedSearch } from "../_lib/search-route.mjs";
import { mergeSearchRows, rankSearchRows } from "../_lib/search-index.mjs";

// The Apps Script backend scans the whole Drive index per query and was
// measured at ~5s for সাতকাহন and ~7.7s for a no-result query (28 Dec
// 2026), past the browser's abort, while the built index answers in
// ~1s. Submitted search therefore races both: the live backend gets a
// bounded window to add books newer than the index, then the indexed
// answer (including an empty one) is returned instead of hanging.
const UPSTREAM_WAIT_WITH_INDEX_MS = 2600;
const UPSTREAM_WAIT_WITHOUT_INDEX_MS = 5000;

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
  // No backend configured: submitted search can still answer from the
  // built index below; only recent/popular truly need the backend.
  if (!EXEC && !url.searchParams.has("q"))
    return new Response(JSON.stringify({ ok: false, error: "backend not configured" }), { status: 503, headers: { ...headers, "Cache-Control": "no-store" } });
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
    // Start both sources together: the index is the fast, stable answer;
    // the live backend only has to beat the deadline to contribute.
    const indexedPromise = indexedSearch(context, q, false)
      .catch(() => ({ data: null, matches: [] }));
    const livePromise = (async () => {
      if (!EXEC) throw new Error("backend not configured");
      const up = await fetch(EXEC + "?q=" + encodeURIComponent(q) + nc, { redirect: "follow" });
      if (!up.ok) throw new Error("Search upstream failed");
      const data = await up.json();
      if (!data || data.ok === false || !Array.isArray(data.results))
        throw new Error("Invalid search response");
      const rows = data.results;
      // Perf: seal in parallel chunks, not one-by-one.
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
      return rows;
    })();
    // A late live answer still fills the edge cache (below), so the next
    // identical search is complete; never let it reject unobserved.
    livePromise.catch(() => {});
    const indexed = await indexedPromise;
    const budget = indexed.data
      ? UPSTREAM_WAIT_WITH_INDEX_MS : UPSTREAM_WAIT_WITHOUT_INDEX_MS;
    const remaining = Math.max(0, started + budget - Date.now());
    let liveRows = null;
    try {
      liveRows = await Promise.race([
        livePromise,
        new Promise(resolve => setTimeout(() => resolve(null), remaining))
      ]);
    } catch (e) { liveRows = null; }
    const upstreamMs = Date.now() - started;
    const buildBody = (rows, partial) => JSON.stringify({
      ok: true, query: q, count: rows.length, results: rows,
      indexed: Boolean(indexed.data), ...(partial ? { partial: true } : {}),
      ...(indexed.data ? { generated: indexed.data.generated } : {})
    });
    if (liveRows) {
      const rows = mergeSearchRows(liveRows, indexed.matches, q).slice(0, 1000);
      const res = new Response(buildBody(rows, false), { status: 200, headers: {
        ...headers,
        "Server-Timing": `search-upstream;dur=${upstreamMs}, search-total;dur=${Date.now() - started}`
      }});
      try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
      return res;
    }
    // Live backend slow or down. A fresh index answer, empty included,
    // is a real answer: return it now (short cache) instead of making
    // the reader wait for a timeout message. The live request keeps
    // running in waitUntil and upgrades the cached copy when it lands.
    try {
      context.waitUntil(livePromise.then(rows => {
        const merged = mergeSearchRows(rows, indexed.matches, q).slice(0, 1000);
        return cache.put(cacheKey, new Response(buildBody(merged, false),
          { status: 200, headers }));
      }).catch(() => {}));
    } catch (e) {}
    if (indexed.data) {
      const rows = rankSearchRows(indexed.matches, q);
      return new Response(buildBody(rows, true), { status: 200, headers: {
        ...headers,
        "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=300",
        "Server-Timing": `search-index;dur=${upstreamMs}, search-total;dur=${Date.now() - started}`
      }});
    }
    throw new Error("Search upstream timed out");
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, results: [] }), {
      status: 502, headers: { ...headers, "Cache-Control": "no-store" }
    });
  }
}
