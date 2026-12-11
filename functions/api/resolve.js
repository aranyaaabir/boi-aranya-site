// Boi Aranya — token resolver: given ANY valid sealed token (including
// old random-IV ones issued before tokens became deterministic), return
// that book's catalogue record with fresh stable links. The frontend
// uses this to heal stored shelf marks / shared links whose tokens no
// longer match the current catalogue tokens: it re-keys the stored
// entry to the record's current token and renders the book normally.
import { seal, unseal } from "../_shared.js";

function idFrom(url, param) {
  if (!url) return "";
  const m = new RegExp("[?&]" + param + "=([^&]+)").exec(url);
  return m ? decodeURIComponent(m[1]) : "";
}

// Fetch the catalogue through /api/all so resolve benefits from its
// Cloudflare edge cache instead of hitting Apps Script directly.
async function fetchAll(requestUrl) {
  const allUrl = new URL("/api/all", requestUrl).toString();
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const up = await fetch(allUrl, { redirect: "follow" });
      if (!up.ok) throw new Error("all " + up.status);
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
  try { id = await unseal(token); } catch (e) { id = ""; }
  if (!id) {
    return new Response(JSON.stringify({ ok: false, error: "bad token" }),
      { status: 400, headers });
  }
  try {
    const targetTk = await seal(id);
    const data = await fetchAll(context.request.url);
    const results = (data && Array.isArray(data.results)) ? data.results : [];
    for (const r of results) {
      const tk = idFrom(r.read, "t") || idFrom(r.dl, "t");
      if (tk !== targetTk) continue;
      const out = {
        name: r.name || "",
        folder: r.folder || "",
        read: r.read || "",
        dl: r.dl || "",
        cover: r.cover || ""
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
