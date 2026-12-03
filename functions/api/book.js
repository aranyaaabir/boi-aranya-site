// Boi Aranya — book file proxy for the in-site reader + downloads.
// Accepts an opaque encrypted token (t) so real file IDs and the
// backend address never reach visitors. The backend returns the file
// as base64 TEXT (Apps Script cannot serve raw binary); this function
// decodes it and serves the real bytes from boi-aranya.pages.dev.
import { EXEC, unseal, decodeBase64 } from "../_shared.js";

function typeFor(name) {
  const n = (name || "").toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".epub")) return "application/epub+zip";
  if (n.endsWith(".mobi")) return "application/x-mobipocket-ebook";
  return "application/octet-stream";
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const name = url.searchParams.get("name") || "book.pdf";
  const dl = url.searchParams.get("dl");
  let id = url.searchParams.get("id") || "";
  const token = url.searchParams.get("t");
  if (token) {
    try { id = await unseal(token); } catch (e) { id = ""; }
  }
  if (!id) return new Response("Missing id", { status: 400 });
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
    const upstream = await fetch(EXEC + "?read=" + encodeURIComponent(id), { redirect: "follow" });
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
