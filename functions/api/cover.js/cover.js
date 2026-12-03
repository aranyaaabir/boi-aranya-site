// Boi Aranya — same-origin cover image proxy.
const EXEC = "https://script.google.com/macros/s/AKfycbw0EZE6brQOmhdtcTQ4MjfcsekQQwYevawZDUYzkTTvLsfOVQWUuaLKhOAXEv_-V0DmDQ/exec";

function decodeBase64(b64) {
  const clean = b64.replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
  return bytes;
}

function sniff(bytes) {
  if (bytes[0] === 0xFF && bytes[1] === 0xD8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return "image/gif";
  if (bytes[0] === 0x52 && bytes[1] === 0x49) return "image/webp";
  return "image/jpeg";
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const id = url.searchParams.get("id");
  if (!id) return new Response("Missing id", { status: 400 });
  let text;
  try {
    const upstream = await fetch(EXEC + "?img=" + encodeURIComponent(id), { redirect: "follow" });
    if (!upstream.ok) return new Response("No cover", { status: 404 });
    text = await upstream.text();
  } catch (e) {
    return new Response("No cover", { status: 404 });
  }
  if (!text || text.length < 100 || text.startsWith("<")) {
    return new Response("No cover", { status: 404 });
  }
  const bytes = decodeBase64(text.trim());
  const headers = new Headers();
  headers.set("Content-Type", sniff(bytes));
  headers.set("Cache-Control", "public, max-age=604800");
  return new Response(bytes, { status: 200, headers });
}
