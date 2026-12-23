// Boi Aranya — Open Library / Internet Archive public-domain module.
// Separate from existing search/books: if archive.org is down this
// endpoint returns ok:false and the rest of the site is untouched.
// Public domain only, ALL languages (user order 23 Dec 2026: "sob nao").
// Strict rule, every item must satisfy all of:
//   - mediatype:texts, published 1500-1929 (pre-1930 = public domain)
//   - NOT access-restricted, NOT in lending/inlibrary collections
//     (no borrow/DRM items ever)
//   - NOT newspapers/periodicals/magazine_rack (books, not issues)
//   - AND (explicit public-domain licence
//          OR a South Asian / Arabic / Persian language, where licence
//          metadata is almost never recorded on archive.org — e.g.
//          Bengali licence-tagged items are only ~148 of 14,201, the
//          rest are Digital Library of India scans; the 1929 date cap
//          is the public-domain guard for those)
// Date-only for all languages would pull ~9.65M items (newspapers,
// government/microfilm sets, misdated uploads); the licence clause
// keeps other languages to curated public-domain books.
// Live count 23 Dec 2026: 1,018,100 total (eng 214,185, ben 14,199,
// san 18,049, tam 19,828, chi 20,703, ger ~79k pre-periodical-filter,
// spa ~41k, fre ~33k, urd 11,946, ara 9,462, hin 7,885, ...).
const FIELDS = ["identifier", "title", "creator", "date", "language", "downloads"];
const SA_LANGS = "ben OR hin OR urd OR ara OR san OR tam OR tel OR mar OR guj OR pan OR kan OR mal OR ori OR asm OR nep OR sin OR pus OR per";
const BASE = "mediatype:texts AND date:[1500 TO 1929]" +
  " AND NOT access-restricted-item:true" +
  " AND NOT collection:(inlibrary OR lendinglibrary OR newspapers OR periodicals OR magazine_rack)" +
  " AND (licenseurl:(*publicdomain*) OR language:(" + SA_LANGS + "))";

function clean(s, n) {
  return String(s == null ? "" : s).replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, n || 200);
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
  };
  const q = clean(url.searchParams.get("q") || "", 80);
  const page = Math.min(500, Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1));
  const rows = Math.min(48, Math.max(1, parseInt(url.searchParams.get("rows") || "24", 10) || 24));
  // Default: all languages. Optional lang=<2-3 letter code> narrows to
  // one language under the same strict public-domain rule.
  const langRaw = (url.searchParams.get("lang") || "").toLowerCase();
  const lang = /^[a-z]{2,3}$/.test(langRaw) ? langRaw : "";
  let query = BASE;
  if (lang) query += " AND language:" + lang;
  if (q) query += " AND (title:(" + q.replace(/[()"]/g, " ") + ") OR creator:(" + q.replace(/[()"]/g, " ") + "))";
  const api = new URL("https://archive.org/advancedsearch.php");
  api.searchParams.set("q", query);
  FIELDS.forEach((f) => api.searchParams.append("fl[]", f));
  api.searchParams.set("rows", String(rows));
  api.searchParams.set("page", String(page));
  api.searchParams.append("sort[]", "downloads desc");
  api.searchParams.set("output", "json");
  try {
    const up = await fetch(api.toString(), { headers: { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" } });
    if (!up.ok) throw new Error("archive " + up.status);
    const data = await up.json();
    const resp = data && data.response ? data.response : {};
    const docs = Array.isArray(resp.docs) ? resp.docs : [];
    const seen = new Set();
    const books = [];
    for (const d of docs) {
      const id = clean(d.identifier, 120);
      const title = clean(d.title, 200);
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      books.push({
        id,
        title,
        author: clean(Array.isArray(d.creator) ? d.creator[0] : d.creator, 120),
        year: clean(d.date, 4),
        language: clean(Array.isArray(d.language) ? d.language[0] : d.language, 10),
        cover: "https://archive.org/services/img/" + encodeURIComponent(id),
        pdf: "",
        download: "https://archive.org/download/" + encodeURIComponent(id),
        source: "Internet Archive",
      });
    }
    // Resolve exact PDF/EPUB file per book (parallel, cached at edge by
    // the response headers) so Download starts the file directly instead
    // of landing on archive.org. Falls back to the item download page.
    await Promise.all(books.map(async (b) => {
      try {
        const m = await fetch("https://archive.org/metadata/" + encodeURIComponent(b.id),
          { headers: { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" } });
        if (!m.ok) return;
        const md = await m.json();
        const files = (md.files || []).map((f) => f.name || "")
          .filter((n) => /\.(pdf|epub)$/i.test(n));
        const pick = files.find((n) => /\.pdf$/i.test(n) && !/_text\.pdf$/i.test(n))
          || files.find((n) => /\.epub$/i.test(n)) || files[0];
        const fileUrl = (n) => "https://archive.org/download/" + encodeURIComponent(b.id) +
          "/" + n.split("/").map(encodeURIComponent).join("/");
        if (pick) b.download = fileUrl(pick);
        const pdf = files.find((n) => /\.pdf$/i.test(n) && !/_text\.pdf$/i.test(n))
          || files.find((n) => /\.pdf$/i.test(n));
        if (pdf) b.pdf = fileUrl(pdf);
      } catch (e) { /* keep fallback */ }
    }));
    return new Response(
      JSON.stringify({ ok: true, total: resp.numFound || 0, page, rows, books, source: "Internet Archive" }),
      { status: 200, headers }
    );
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: "openlibrary unavailable", books: [], total: 0 }),
      { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
  }
}
