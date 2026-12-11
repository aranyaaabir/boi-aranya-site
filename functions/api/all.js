// Boi Aranya — all-books proxy: returns the whole catalogue as a list,
// with the same sealed-token link rewriting as /api/search, so no
// storage address or file ID ever reaches a visitor.
import { execUrl, seal } from "../_shared.js";

function idFrom(url, param) {
  if (!url) return "";
  const m = new RegExp("[?&]" + param + "=([^&]+)").exec(url);
  return m ? decodeURIComponent(m[1]) : "";
}

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=1800"
  };
  try {
    const exec = execUrl(context.env);
    if (!exec) throw new Error("backend not configured");
    const up = await fetch(exec + "?all=1", { redirect: "follow" });
    const data = await up.json();
    if (data && Array.isArray(data.results)) {
      for (const r of data.results) {
        const bookId = idFrom(r.read, "read") || idFrom(r.dl, "dl");
        const coverId = idFrom(r.cover, "img");
        if (bookId) {
          const tk = await seal(bookId, context.env);
          r.read = "/api/book?t=" + tk + "&name=" + encodeURIComponent(r.name || "book.pdf");
          r.dl = "/api/book?t=" + tk + "&dl=1&name=" + encodeURIComponent(r.name || "book.pdf");
        }
        r.cover = coverId ? ("/api/cover?t=" + await seal(coverId, context.env)) : "";
      }
    }
    return new Response(JSON.stringify(data), { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, results: [] }), { status: 200, headers });
  }
}
