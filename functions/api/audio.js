// Boi Aranya — own-voice audio proxy.
//
// Why: Drive's usercontent host sends Cross-Origin-Resource-Policy:
// same-site (plus a sandbox CSP), so some browsers refuse to play it
// inside an <audio> element on boi-aranya.pages.dev ("Unable to play
// media") even though the same URL range-tests fine with curl.
// Serving the bytes same-origin from /api/audio removes that block.
//
// GET/HEAD /api/audio?id=<drive_file_id>
// - Only IDs listed as own-voice (rights:"own") in /audio.json are
//   proxied, so this cannot be used to fetch arbitrary Drive files.
//   New own-voice books work automatically once they are in
//   audio.json; the allowlist is cached in-isolate for 5 minutes.
// - The client's Range header is forwarded upstream and the 206 /
//   Content-Range / Content-Length come back untouched, so seeking
//   and resume work exactly like a static file.
// - Response is inline audio from our own origin: no Drive page,
//   no redirect, no attachment disposition.
// - CORS/CORP are explicit (public own-voice audio): cross-origin
//   fetch/<audio> embeds work and preflight (OPTIONS) is answered.
//   Error and 416 responses are no-store and never labelled
//   audio/mpeg, so a transient Drive error page cannot be cached
//   for an hour as if it were audio (live bug found 14 Dec 2026:
//   416 returned Google's HTML error page as cached audio/mpeg).

const ID_RE = /^[A-Za-z0-9_-]{10,128}$/;
const ALLOWLIST_TTL_MS = 5 * 60 * 1000;
const ALLOWLIST_RETRY_MS = 60 * 1000;
let allowlistCache = null; // { ids:Set, expiresAt:number }
let allowlistInflight = null; // Promise<Set|null>, dedupes cold loads

function corsHeaders(headers) {
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cross-Origin-Resource-Policy", "cross-origin");
  headers.set("X-Content-Type-Options", "nosniff");
  return headers;
}

function errorResponse(message, status) {
  const headers = corsHeaders(new Headers());
  headers.set("Content-Type", "text/plain; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  return new Response(message, { status, headers });
}

async function loadAllowlist(context, origin) {
  const now = Date.now();
  if (allowlistCache && allowlistCache.expiresAt > now) {
    return allowlistCache.ids;
  }
  if (allowlistInflight) return allowlistInflight;
  allowlistInflight = (async () => {
    try {
      let resp;
      const assetReq = new Request(new URL("/audio.json", origin).toString());
      if (context.env && context.env.ASSETS &&
          typeof context.env.ASSETS.fetch === "function") {
        resp = await context.env.ASSETS.fetch(assetReq);
      } else {
        resp = await fetch(assetReq);
      }
      if (!resp.ok) throw new Error("audio.json " + resp.status);
      const data = await resp.json();
      const books = Array.isArray(data) ? data : (data.books || []);
      const ids = new Set();
      for (const e of books) {
        if (!e || (e.rights !== "own" && e.source !== "own-ai-voice")) continue;
        if (e.drive_file_id) ids.add(e.drive_file_id);
        for (const p of (e.parts || [])) {
          if (p && p.drive_file_id) ids.add(p.drive_file_id);
        }
      }
      // An empty allowlist means audio.json changed shape or lost its
      // own-voice entries; do not cache that for 5 minutes and 403
      // every own-voice part. Fall through to stale / fail-closed.
      if (ids.size === 0) throw new Error("audio.json: no own-voice ids");
      allowlistCache = { ids, expiresAt: Date.now() + ALLOWLIST_TTL_MS };
      return ids;
    } catch (e) {
      // Serve a stale allowlist rather than breaking playback; only a
      // cold isolate with an unreadable audio.json fails closed.
      // Back off before re-parsing the multi-MB audio.json so a broken
      // deploy does not make every audio request pay that parse.
      if (allowlistCache) {
        allowlistCache.expiresAt = Date.now() + ALLOWLIST_RETRY_MS;
        return allowlistCache.ids;
      }
      return null;
    } finally {
      allowlistInflight = null;
    }
  })();
  return allowlistInflight;
}

function upstreamUrls(id) {
  const q = encodeURIComponent(id);
  return [
    "https://drive.usercontent.google.com/download?id=" + q + "&export=open",
    "https://drive.usercontent.google.com/download?id=" + q +
      "&export=download&confirm=t",
    "https://drive.google.com/uc?export=open&id=" + q
  ];
}

function isAudioType(type) {
  // Drive serves mp3 as audio/mpeg or application/octet-stream.
  // Anything textual/JSON/XML on a 200 is an error/sign-in page,
  // not playable bytes, however it is labelled upstream.
  return type === "" || type.startsWith("audio/") ||
    type.startsWith("application/octet-stream") ||
    type.startsWith("multipart/byteranges");
}

async function fetchUpstream(id, request) {
  for (const url of upstreamUrls(id)) {
    try {
      const headers = {};
      for (const h of ["Range", "If-Range", "If-None-Match",
                       "If-Modified-Since"]) {
        const v = request.headers.get(h);
        if (v) headers[h] = v;
      }
      const resp = await fetch(url,
        { method: request.method, headers, redirect: "follow" });
      const type = (resp.headers.get("Content-Type") || "").toLowerCase();
      if ((resp.status === 200 || resp.status === 206) &&
          isAudioType(type)) {
        return resp;
      }
      // 304 (conditional hit) and 416 (range past EOF) are real
      // answers for this client; pass them through, do not retry
      // other URL variants or turn them into a 502.
      if (resp.status === 304 || resp.status === 416) return resp;
      try { if (resp.body) await resp.body.cancel(); } catch (e) {}
    } catch (e) { /* try next variant */ }
  }
  return null;
}

async function handle(context) {
  const request = context.request;
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!ID_RE.test(id)) {
    return errorResponse("Missing or bad id", 400);
  }
  const allowlist = await loadAllowlist(context, url.origin);
  if (!allowlist) {
    return errorResponse("Audio unavailable", 502);
  }
  if (!allowlist.has(id)) {
    return errorResponse("Not an own-voice audio file", 403);
  }
  const upstream = await fetchUpstream(id, request);
  if (!upstream) {
    return errorResponse("Audio unavailable", 502);
  }
  const headers = corsHeaders(new Headers());
  headers.set("Access-Control-Expose-Headers",
    "Content-Range, Content-Length, Accept-Ranges");
  for (const h of ["ETag", "Last-Modified"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  if (upstream.status === 304) {
    try { if (upstream.body) await upstream.body.cancel(); } catch (e) {}
    headers.set("Cache-Control", "public, max-age=3600");
    return new Response(null, { status: 304, headers });
  }
  if (upstream.status === 416) {
    // Never forward Drive's HTML error page as cached audio/mpeg.
    try { if (upstream.body) await upstream.body.cancel(); } catch (e) {}
    const range = upstream.headers.get("Content-Range");
    if (range) headers.set("Content-Range", range);
    headers.set("Content-Type", "text/plain; charset=utf-8");
    headers.set("Cache-Control", "no-store");
    return new Response("Range not satisfiable",
      { status: 416, headers });
  }
  const upType = upstream.headers.get("Content-Type") || "";
  headers.set("Content-Type",
    (upType.startsWith("audio/") ||
     upType.startsWith("multipart/byteranges")) ? upType : "audio/mpeg");
  headers.set("Content-Disposition", "inline");
  headers.set("Accept-Ranges",
    upstream.headers.get("Accept-Ranges") || "bytes");
  for (const h of ["Content-Length", "Content-Range"]) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  // Own-voice parts are stable files; an hour of edge/browser cache
  // keeps repeat listens and seeks cheap without pinning a replaced
  // file for long. Range responses are cacheable per-range by
  // browsers; Cloudflare will not store 206s in the shared cache.
  headers.set("Cache-Control", "public, max-age=3600");
  const body = request.method === "HEAD" ? null : upstream.body;
  return new Response(body, { status: upstream.status, headers });
}

export async function onRequestGet(context) { return handle(context); }
export async function onRequestHead(context) { return handle(context); }
export async function onRequestOptions() {
  const headers = corsHeaders(new Headers());
  headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  headers.set("Access-Control-Allow-Headers",
    "Range, If-Range, If-None-Match, If-Modified-Since");
  headers.set("Access-Control-Max-Age", "86400");
  headers.set("Cache-Control", "no-store");
  return new Response(null, { status: 204, headers });
}
