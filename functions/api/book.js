// Boi Aranya — book file proxy for the in-site reader + downloads.
// Accepts an opaque encrypted token (t) so real file IDs and the
// backend address never reach visitors.
//
// Primary path (IDEAS #8): bytes stream directly from the Google
// Drive API with HTTP Range passthrough (see _drive.js), so pdf.js
// range-loads the first page immediately and books over the Apps
// Script ~50 MB ceiling open normally. Fallback: the original Apps
// Script proxy, which returns the file as base64 TEXT (Apps Script
// cannot serve raw binary); this function decodes it and serves the
// real bytes from boi-aranya.pages.dev. The fallback runs whenever
// the Drive secret is absent or the Drive call fails, so deploying
// this file before the secret lands changes nothing.
import { execUrl, unseal, decodeBase64 } from "../_shared.js";
import { driveConfigured, fetchDriveFile } from "../_drive.js";
import { isDownloadBlocked } from "../_blocked.js";
import { isLoggedIn, loginRequired } from "../_authgate.js";

function typeFor(name) {
  const n = (name || "").toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".epub")) return "application/epub+zip";
  if (n.endsWith(".mobi")) return "application/x-mobipocket-ebook";
  return "application/octet-stream";
}

// Direct-from-Drive serving. Returns a Response, or null when the
// Drive path is unavailable and the caller should fall back.
async function serveFromDrive(context, url, id, name, dl, blocked, rangeOverride) {
  if (!driveConfigured(context.env)) return null;
  const range = rangeOverride || context.request.headers.get("Range");
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  // Range requests always go to Drive (the Cache API cannot slice a
  // stored body per-request reliably); full-file requests reuse the
  // edge cache exactly like the old path did.
  if (!range && !blocked) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    } catch (e) {}
  }
  const upstream = await fetchDriveFile(context.env, id, range);
  if (!upstream) return null;
  const headers = new Headers();
  headers.set("Content-Type",
    upstream.headers.get("Content-Type") || typeFor(name));
  const len = upstream.headers.get("Content-Length");
  if (len) headers.set("Content-Length", len);
  const crange = upstream.headers.get("Content-Range");
  if (crange) headers.set("Content-Range", crange);
  headers.set("X-Boi-Source", "drive");
  headers.set("Accept-Ranges",
    upstream.headers.get("Accept-Ranges") || "bytes");
  headers.set("Cache-Control", blocked ? "private, no-store" : "private, max-age=86400");
  if (dl) {
    headers.set("Content-Disposition",
      "attachment; filename*=UTF-8''" + encodeURIComponent(name));
  }
  const res = new Response(upstream.body,
    { status: upstream.status, headers });
  if (!range && !blocked && upstream.status === 200) {
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
  }
  return res;
}

// In-isolate bytes cache for the Apps Script fallback: without it
// every 256 KB reader range re-downloaded the WHOLE file as base64
// (blocked PDFs skip the edge cache), so one slow upstream turned
// book opening into minutes of spinning. Max 3 books / 120 MB.
const appsBytesCache = new Map(); // id -> {bytes, at}
let appsBytesTotal = 0;
function appsCacheGet(id){
  const hit = appsBytesCache.get(id);
  if (!hit) return null;
  if (Date.now() - hit.at > 10 * 60 * 1000){
    appsBytesCache.delete(id); appsBytesTotal -= hit.bytes.length; return null;
  }
  return hit.bytes;
}
function appsCachePut(id, bytes){
  if (!bytes || bytes.length > 60 * 1024 * 1024) return;
  const old = appsBytesCache.get(id);
  if (old) appsBytesTotal -= old.bytes.length;
  appsBytesCache.set(id, { bytes, at: Date.now() });
  appsBytesTotal += bytes.length;
  while (appsBytesCache.size > 3 || appsBytesTotal > 120 * 1024 * 1024){
    const k = appsBytesCache.keys().next().value;
    if (k === id) break;
    appsBytesTotal -= appsBytesCache.get(k).bytes.length;
    appsBytesCache.delete(k);
  }
}

// Original Apps Script proxy path — the fallback.
async function serveFromAppsScript(context, url, id, name, dl, blocked, range) {
  // Edge-cache each book file for a day: repeat reads/downloads of the
  // same book are served from Cloudflare's cache and never reach the
  // backend, so download floods cannot drain the backend quota.
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  if (!blocked) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    } catch (e) {}
  }
  let bytes = appsCacheGet(id);
  if (bytes) return appsBytesResponse(bytes, name, dl, blocked, range, cache, cacheKey, context);
  let text;
  try {
    const exec = execUrl(context.env);
    if (!exec) return new Response("Book unavailable", { status: 502 });
    const upstream = await fetch(exec + "?read=" + encodeURIComponent(id), { redirect: "follow", signal: AbortSignal.timeout(40000) });
    if (!upstream.ok) return new Response("Book unavailable", { status: 502 });
    text = await upstream.text();
  } catch (e) {
    return new Response("Book unavailable", { status: 502 });
  }
  if (!text || text.length < 100 || text.startsWith("<")) {
    return new Response("Book unavailable", { status: 502 });
  }
  bytes = decodeBase64(text);
  appsCachePut(id, bytes);
  return appsBytesResponse(bytes, name, dl, blocked, range, cache, cacheKey, context);
}

function appsBytesResponse(bytes, name, dl, blocked, range, cache, cacheKey, context) {
  const headers = new Headers();
  headers.set("Content-Type", typeFor(name));
  headers.set("Cache-Control", blocked ? "private, no-store" : "private, max-age=86400");
  headers.set("Accept-Ranges", "bytes");
  headers.set("X-Boi-Source", "apps-script");
  // Blocked PDF via fallback: serve only the requested slice as a
  // proper 206, never the whole file in one response.
  if (blocked && range) { const start = range.suffix ? Math.max(0, bytes.length - range.suffix) : range.start; const end = range.suffix ? bytes.length - 1 : Math.min(range.end, bytes.length - 1);
    if (start >= bytes.length) {
      return new Response("Range not satisfiable", { status: 416,
        headers: { "Content-Range": "bytes */" + bytes.length } });
    }
    headers.set("Content-Range",
      "bytes " + start + "-" + end + "/" + bytes.length);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(bytes.slice(start, end + 1),
      { status: 206, headers });
  }
  if (dl) {
    headers.set("Content-Disposition",
      "attachment; filename*=UTF-8''" + encodeURIComponent(name));
  }
  const res = new Response(bytes, { status: 200, headers });
  if (!blocked) {
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
  }
  return res;
}

export async function onRequestOptions() { return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Range, X-Boi-Reader, Authorization", "Access-Control-Max-Age": "86400" }}); } export async function onRequestGet(context) {
  // Login gate (2026-12-29): reading or downloading a book file
  // requires the shared account. Checked before token/cache work
  // so an unauthenticated pasted link never reaches the file.
  if (!(await isLoggedIn(context.request, context.env))) return loginRequired();
  const url = new URL(context.request.url);
  const name = url.searchParams.get("name") || "book.pdf";
  const dl = url.searchParams.get("dl");
  let id = ""; // only sealed tokens; never accept a raw Drive id
  const token = url.searchParams.get("t");
  if (token) {
    try { id = await unseal(token, context.env); } catch (e) { id = ""; }
  }
  if (!id) return new Response("Missing id", { status: 400 });
  // Server-side download block (2026-12-12): an admin download-off
  // book must refuse dl=1 even when the parameter is added by hand to
  // a reading link. Reading requests (no dl) skip this entirely, so
  // reading speed and behaviour are unchanged. The check runs before
  // either serving path, so an edge-cached download copy cannot slip
  // past a block added later. Any failure here fails open, as before.
  // Hardening (2026-12-17, user: aro kothin kore dao): a download-off
  // book no longer serves its file to a plain reading link either.
  // Removing dl=1 and pasting the link, or saving the one full-file
  // response from DevTools, used to hand over the whole PDF. Now a
  // blocked book is served only to the site reader itself (custom
  // X-Boi-Reader header, which a pasted link / address-bar navigation
  // cannot send) and, for PDFs, only in Range slices of at most
  // 1 MB, which is how pdf.js already reads (64 KB chunks), so
  // reading speed and smoothness are unchanged. EPUB/MOBI readers
  // fetch the whole file by design, so they keep that path but only
  // with the reader header and no-store. Download-on books skip all
  // of this: direct links and downloads work exactly as before.
  // Honest limit: a technical user can still script many range
  // requests and reassemble, or screenshot pages; this raises the
  // effort from one click to real work, it cannot make copying
  // impossible while reading stays smooth.
  let blocked = false; const isPdfEarly = (name || "").toLowerCase().endsWith(".pdf"); if (isPdfEarly && !dl && context.request.headers.get("Sec-Fetch-Dest") !== "document") { blocked = true; } else { try { const tk = token; blocked = await isDownloadBlocked({ token: tk, name, origin: url.origin }); } catch (e) { blocked = false; } }
  if (blocked) {
    const deny = () => new Response("ডাউনলোড বন্ধ আছে", {
      status: 403,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store"
      }
    });
    if (dl) return deny();
    const lower = (name || "").toLowerCase();
    const isPdf = lower.endsWith(".pdf");
    let range = null;
    if (isPdf) {
      const rangeHeader = context.request.headers.get("Range") || ""; if (!rangeHeader) { if (context.request.headers.get("Sec-Fetch-Dest") === "document") return deny(); range = { start: 0, end: 65535 }; } else { const m = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader); if (!m || (!m[1] && !m[2])) return deny(); if (!m[1]) { const suffix = parseInt(m[2], 10); if (!(suffix > 0) || suffix > 1048576) return deny(); range = { suffix }; } else {
      const start = parseInt(m[1], 10);
      const end = m[2] ? parseInt(m[2], 10) : start + 1048575;
      if (!(end >= start) || end - start + 1 > 1048576) return deny();
      range = { start, end }; } }
    }
    else if (context.request.headers.get("X-Boi-Reader") !== "1") { return deny(); } const cappedRange = range ? (range.suffix ? "bytes=-" + range.suffix : "bytes=" + range.start + "-" + range.end) : null; const viaDriveBlocked = await serveFromDrive(context, url, id, name, dl, true, cappedRange);
    if (viaDriveBlocked) return viaDriveBlocked;
    return serveFromAppsScript(context, url, id, name, dl, true, range);
  }
  const viaDrive = await serveFromDrive(context, url, id, name, dl, false);
  if (viaDrive) return viaDrive;
  return serveFromAppsScript(context, url, id, name, dl, false, null);
}
