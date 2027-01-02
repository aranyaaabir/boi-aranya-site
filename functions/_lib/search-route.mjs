import { normalizeSearch, searchBucket, searchShard, MAX_SHARD_BYTES, SEARCH_INDEX_VERSION } from "./search-index.mjs";

// Worker memory is bounded even with diverse searches. In-flight reads of
// the same shard share a promise, and missing shards are not cached.
const MEMORY_LIMIT = 6 * 1024 * 1024;
const SHARD_AGE = 60_000;
const MAX_AGE = 30 * 86400 * 1000;
const shards = new Map();
const pending = new Map();
let bytes = 0;

async function getShard(context, bucket, started) {
  // Bound state to this Pages asset origin. The asset binding reads the
  // current deployment (including Preview) without production secrets.
  const url = new URL(`/search-index/${bucket}.json`, context.request.url);
  const key = url.href;
  const hit = shards.get(key);
  if (hit) {
    shards.delete(key);
    bytes -= hit.size;
    if (hit.until > started) {
      shards.set(key, hit);
      bytes += hit.size;
      return hit.data;
    }
  }
  const loading = pending.get(key);
  if (loading) return loading;
  if (pending.size >= 8) return null;
  const task = (async () => {
    try {
      if (!context.env?.ASSETS) return null;
      const res = await context.env.ASSETS.fetch(url.toString());
      if (!res.ok || (Number(res.headers.get("Content-Length")) || 0) > MAX_SHARD_BYTES) return null;
      const source = await res.text();
      if (source.length > MAX_SHARD_BYTES) return null;
      const data = JSON.parse(source);
      if (!data || data.v !== SEARCH_INDEX_VERSION || !Array.isArray(data.rows)
        || !Number.isFinite(data.generated) || data.generated > started + 60_000
        || started - data.generated > MAX_AGE) return null;
      // An index built from zero catalogue rows (2 Jan 2027: guest
      // token stripping emptied the build catalogue) must not answer
      // "no book" as a partial result. Treat it as no index so the
      // submitted search waits for the live backend instead.
      if (data.total === 0 || (!data.rows.length && !(data.total > 0)))
        return null;
      const size = source.length * 2;
      while (bytes + size > MEMORY_LIMIT && shards.size) {
        const old = shards.keys().next().value;
        bytes -= shards.get(old).size;
        shards.delete(old);
      }
      shards.set(key, { data, size, until: started + SHARD_AGE });
      bytes += size;
      return data;
    } catch {
      return null;
    }
  })();
  pending.set(key, task);
  try { return await task; } finally { pending.delete(key); }
}

// Returns {data, matches}: data is the shard metadata when a fresh index
// answered (even with zero matches), null when no usable index exists.
export async function indexedSearch(context, query, suggest) {
  const started = Date.now();
  let data = null;
  let matches = [];
  // Limit user-controlled parsing; URLs and output are independently capped.
  if (query.length <= 120 && normalizeSearch(query).length >= (suggest ? 2 : 3)) {
    const bucket = searchBucket(query);
    if (bucket !== -1) data = await getShard(context, bucket, started);
    if (data) {
      try {
        if (!data.parts || data.parts === 1) matches = searchShard(data.rows, query, suggest);
        else {
          // Keep only each part's highest ranked candidates, preserving
          // catalog order for ties, then rank the union with the same rules.
          const candidates = searchShard(data.rows, query, suggest, true);
          for (let i = 1; i < data.parts; i++) {
            const part = await getShard(context, bucket + "-" + i, started);
            if (!part || part.generated !== data.generated) throw new Error("Incomplete index");
            candidates.push(...searchShard(part.rows, query, suggest, true));
          }
          matches = searchShard(candidates, query, suggest);
        }
      }
      catch { data = null; matches = []; } // don't interfere with the authoritative endpoint
    }
  }
  return { data, matches };
}

export async function serveIndexedSearch(context, query, suggest) {
  const started = Date.now();
  const { data, matches } = await indexedSearch(context, query, suggest);
  return new Response(JSON.stringify({ ok: true, indexed: Boolean(data),
    ...(suggest ? { suggestions: matches } : { results: matches }),
    ...(data ? { generated: data.generated } : {})
  }), { headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": data ? "public, max-age=30" : "no-store",
    "Server-Timing": `search-index;dur=${Date.now() - started}`
  }});
}
