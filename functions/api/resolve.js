// Boi Aranya — token resolver: given ANY valid sealed token (including
// old random-IV ones issued before tokens became deterministic), return
// that book's catalogue record with fresh stable links. The frontend
// uses this to heal stored shelf marks / shared links whose tokens no
// longer match the current catalogue tokens: it re-keys the stored
// entry to the record's current token and renders the book normally.
import { execUrl, seal, unseal } from "../_shared.js";

function idFrom(url, param) {
  if (!url) return "";
  const m = new RegExp("[?&]" + param + "=([^&]+)").exec(url);
  return m ? decodeURIComponent(m[1]) : "";
}

// The catalogue fetch is the one external dependency of every heal;
// a single transient Apps Script failure used to surface to readers
// as a shelf that would not load, so try twice before giving up.
async function fetchAll(env) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const exec = execUrl(env);
    if (!exec) throw new Error("backend not configured");
    const up = await fetch(exec + "?all=1", { redirect: "follow" });
      return await up.json();
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error("backend");
}

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  };
  const url = new URL(context.request.url);
  const token = url.searchParams.get("t") || "";
  let id = "";
  try { id = await unseal(token, context.env); } catch (e) { id = ""; }
  if (!id) {
    return new Response(JSON.stringify({ ok: false, error: "bad token" }),
      { status: 400, headers });
  }
  try {
    const data = await fetchAll(context.env);
    const results = (data && Array.isArray(data.results)) ? data.results : [];
    for (const r of results) {
      const bookId = idFrom(r.read, "read") || idFrom(r.dl, "dl");
      if (bookId !== id) continue;
      const coverId = idFrom(r.cover, "img");
      const tk = await seal(bookId, context.env);
      const out = {
        name: r.name || "",
        folder: r.folder || "",
        read: "/api/book?t=" + tk + "&name=" + encodeURIComponent(r.name || "book.pdf"),
        dl: "/api/book?t=" + tk + "&dl=1&name=" + encodeURIComponent(r.name || "book.pdf"),
        cover: coverId ? ("/api/cover?t=" + await seal(coverId, context.env)) : ""
      };
      return new Response(JSON.stringify({ ok: true, result: out }),
        { status: 200, headers });
    }
    return new Response(JSON.stringify({ ok: false, error: "not found" }),
      { status: 404, headers });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: "backend" }),
      { status: 502, headers });
  }
}
