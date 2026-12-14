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

const ID_RE = /^[A-Za-z0-9_-]{10,128}$/;
const ALLOWLIST_TTL_MS = 5 * 60 * 1000;
let allowlistCache = null; // { ids:Set, expiresAt:number }

async function loadAllowlist(context, origin) {
  const now = Date.now();
  if (allowlistCache && allowlistCache.expiresAt > now) {
    return allowlistCache.ids;
  }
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
    allowlistCache = { ids, expiresAt: now + ALLOWLIST_TTL_MS };
    return ids;
  } catch (e) {
    // Serve a stale allowlist rather than breaking playback; only a
    // cold isolate with an unreadable audio.json fails closed.
    if (allowlistCache) return allowlistCache.ids;
    return null;
  }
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

async function fetchUpstream(id, range, ifRange, method) {
  for (const url of upstreamUrls(id)) {
    try {
      const headers = {};
      if (range) headers.Range = range;
      if (ifRange) headers["If-Range"] = ifRange;
      const resp = await fetch(url, { method, headers, redirect: "follow" });
      const type = (resp.headers.get("Content-Type") || "").toLowerCase();
      // 200/206 with audio bytes is what we want. Drive sometimes
      // answers 200 text/html (virus-scan / sign-in page) — that is
      // not playable, so fall through to the next URL variant.
      if ((resp.status === 200 || resp.status === 206) &&
          !type.startsWith("text/html")) {
        return resp;
      }
      if (resp.status === 416) return resp; // range past EOF: pass through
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
    return new Response("Missing or bad id", { status: 400 });
  }
  const allowlist = await loadAllowlist(context, url.origin);
  if (!allowlist) {
    return new Response("Audio unavailable", { status: 502 });
  }
  if (!allowlist.has(id)) {
    return new Response("Not an own-voice audio file", { status: 403 });
  }
  const range = request.headers.get("Range");
  const ifRange = request.headers.get("If-Range");
  const upstream = await fetchUpstream(id, range, ifRange, request.method);
  if (!upstream) {
    return new Response("Audio unavailable", { status: 502 });
  }
  const headers = new Headers();
  const upType = upstream.headers.get("Content-Type") || "";
  headers.set("Content-Type",
    upType.startsWith("audio/") ? upType : "audio/mpeg");
  headers.set("Content-Disposition", "inline");
  headers.set("Accept-Ranges",
    upstream.headers.get("Accept-Ranges") || "bytes");
  for (const h of ["Content-Length", "Content-Range", "ETag",
                   "Last-Modified"]) {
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
