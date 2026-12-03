// Boi Aranya — same-origin book proxy for the in-site reader + downloads.
// The Apps Script backend returns the file as base64 TEXT (Apps Script
// cannot serve raw binary); this function decodes it and serves the
// real bytes from boi-aranya.pages.dev — no Drive link is ever exposed.
const EXEC = "https://script.google.com/macros/s/AKfycbw0EZE6brQOmhdtcTQ4MjfcsekQQwYevawZDUYzkTTvLsfOVQWUuaLKhOAXEv_-V0DmDQ/exec";

function decodeBase64(b64) {
  const clean = b64.replace(/\s+/g, "");
  const chunks = [];
  const CHUNK = 32768;
  for (let i = 0; i < clean.length; i += CHUNK) {
    const bin = atob(clean.slice(i, i + CHUNK));
    const bytes = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
    chunks.push(bytes);
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

function typeFor(name) {
  const n = (name || "").toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".epub")) return "application/epub+zip";
  if (n.endsWith(".mobi")) return "application/x-mobipocket-ebook";
  return "application/octet-stream";
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const id = url.searchParams.get("id");
  const name = url.searchParams.get("name") || "book.pdf";
  const dl = url.searchParams.get("dl");
  if (!id) return new Response("Missing id", { status: 400 });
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
  return new Response(bytes, { status: 200, headers });
}
