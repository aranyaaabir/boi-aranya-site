// Boi Aranya — cover image proxy. Accepts an opaque encrypted token
// (t); the backend returns the cover as base64 TEXT, decoded here and
// served as a real image from boi-aranya.pages.dev.
import { execUrl, unseal, decodeBase64 } from "../_shared.js";

function sniff(bytes) {
  if (bytes[0] === 0xFF && bytes[1] === 0xD8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes[0] === 0x47 && bytes[1] === 0x49) return "image/gif";
  if (bytes[0] === 0x52 && bytes[1] === 0x49) return "image/webp";
  return "image/jpeg";
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  let id = ""; // only sealed tokens; never accept a raw Drive id
  const token = url.searchParams.get("t");
  if (token) {
    try { id = await unseal(token, context.env); } catch (e) { id = ""; }
  }
  if (!id) return new Response("Missing id", { status: 400 });
  let text;
  try {
    const exec = execUrl(context.env);
    if (!exec) return new Response("No cover", { status: 404 });
    const upstream = await fetch(exec + "?img=" + encodeURIComponent(id), { redirect: "follow" });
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
