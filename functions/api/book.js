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
import { execUrl, unseal, seal, decodeBase64 } from "../_shared.js";
import { driveConfigured, fetchDriveFile } from "../_drive.js";
import { isDownloadBlocked } from "../_blocked.js";

function typeFor(name) {
  const n = (name || "").toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".epub")) return "application/epub+zip";
  if (n.endsWith(".mobi")) return "application/x-mobipocket-ebook";
  return "application/octet-stream";
}

// Direct-from-Drive serving. Returns a Response, or null when the
// Drive path is unavailable and the caller should fall back.
async function serveFromDrive(context, url, id, name, dl) {
  if (!driveConfigured(context.env)) return null;
  const range = context.request.headers.get("Range");
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  // Range requests always go to Drive (the Cache API cannot slice a
  // stored body per-request reliably); full-file requests reuse the
  // edge cache exactly like the old path did.
  if (!range) {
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
  headers.set("Accept-Ranges",
    upstream.headers.get("Accept-Ranges") || "bytes");
  headers.set("Cache-Control", "public, max-age=86400");
  if (dl) {
    headers.set("Content-Disposition",
      "attachment; filename*=UTF-8''" + encodeURIComponent(name));
  }
  const res = new Response(upstream.body,
    { status: upstream.status, headers });
  if (!range && upstream.status === 200) {
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
  }
  return res;
}

// Original Apps Script proxy path, unchanged — the fallback.
async function serveFromAppsScript(context, url, id, name, dl) {
  // Edge-cache each book file for a day: repeat reads/downloads of the
  // same book are served from Cloudflare's cache and never reach the
  // backend, so download floods cannot drain the backend quota.
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  let text;
  try {
    const exec = execUrl(context.env);
    if (!exec) return new Response("Book unavailable", { status: 502 });
    const upstream = await fetch(exec + "?read=" + encodeURIComponent(id), { redirect: "follow" });
    if (!upstream.ok) return new Response("Book unavailable", { status: 502 });
    text = await upstream.text();
  } catch (e) {
    return new Response("Book unavailable", { status: 502 });
  }
  if (!text || text.length < 100 || text.startsWith("<")) {
    return new Response("Book unavailable", { status: 502 });
  }
  const bytes = decodeBase64(text);
  const headers = new Headers();
  headers.set("Content-Type", typeFor(name));
  headers.set("Cache-Control", "public, max-age=86400");
  if (dl) {
    headers.set("Content-Disposition",
      "attachment; filename*=UTF-8''" + encodeURIComponent(name));
  }
  const res = new Response(bytes, { status: 200, headers });
  try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
  return res;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const name = url.searchParams.get("name") || "book.pdf";
  const dl = url.searchParams.get("dl");
  let id = url.searchParams.get("id") || "";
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
  if (dl) {
    try {
      const tk = token || await seal(id, context.env);
      if (await isDownloadBlocked({ token: tk, name, origin: url.origin })) {
        return new Response("ডাউনলোড বন্ধ আছে", {
          status: 403,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store"
          }
        });
      }
    } catch (e) {}
  }
  const viaDrive = await serveFromDrive(context, url, id, name, dl);
  if (viaDrive) return viaDrive;
  return serveFromAppsScript(context, url, id, name, dl);
}
