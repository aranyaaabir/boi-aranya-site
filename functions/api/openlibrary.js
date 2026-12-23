// Boi Aranya — Open Library / Internet Archive public-domain module.
// Separate from existing search/books: if archive.org is down this
// endpoint returns ok:false and the rest of the site is untouched.
// Public domain only, ALL languages (user order 23 Dec 2026: "sob nao").
// Strict rule, every item must satisfy all of:
//   - mediatype:texts
//   - NOT access-restricted, NOT in lending/inlibrary collections
//     (no borrow/DRM items ever)
//   - NOT newspapers/periodicals/magazine_rack (books, not issues)
//   - AND either:
//     (a) published 1500-1929 (pre-1930 = public domain) AND
//         (explicit public-domain licence OR a South Asian / Arabic /
//         Persian language, where licence metadata is almost never
//         recorded on archive.org — e.g. Bengali licence-tagged items
//         are only ~148 of 14,201, the rest are Digital Library of
//         India scans; the 1929 date cap is the guard for those), OR
//     (b) published 1930+ AND explicit public-domain licence AND in
//         the curated government-documents collection, excluding
//         publicsafetycode (23 Dec 2026 expansion, user-approved).
//         Raw post-1929 licence metadata is NOT trusted alone:
//         spot-checks 23 Dec 2026 found modern copyrighted books
//         (Diary of a Wimpy Kid, The Handmaid's Tale, Percy Jackson,
//         The Summer I Turned Pretty) mislabelled CC0 by uploaders,
//         almost all outside government-documents; and
//         publicsafetycode holds copyrighted standards codes (ICC,
//         Indian Standards) also mislabelled. Government works are
//         public domain, so (b) adds ~1.42M verified items instead
//         of the ~1.79M a raw licence filter would pull.
// Date-only for all languages would pull ~9.65M items (newspapers,
// government/microfilm sets, misdated uploads); the licence clause
// keeps other languages to curated public-domain books.
// Trusted counts (user order 23 Dec 2026, no estimates): scope also
// requires a readable format, format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF") OR format:(EPUB),
// so every counted item is actually readable/downloadable and the
// homepage tiles reconcile exactly: total = pdf + epubOnly, where
// epubOnly = EPUB items without a Text PDF (primary-format counting,
// no double count). Live 23 Dec 2026 after gov-documents expansion: pdf 2,340,234 +
// epubOnly 905 = total 2,341,139 (Bangla 14,194, post-1930 Bangla 0) (index drift of a few between queries). The ~98k
// items dropped by the format rule are mostly sheet music / image
// sets with no PDF/EPUB; only 11 Bengali items are affected.
// Authors: archive.org advancedsearch has no distinct-creator facet,
// so OL_AUTHORS below is a counted snapshot: distinct normalized
// creator strings scraped from every item in this exact scope via
// services/search/v1/scrape on 23 Dec 2026. It counts distinct
// creator strings (name variants count separately, items without a
// creator contribute none, overlap with site writers is possible);
// refresh by re-running the scrape. No estimate is used anywhere.
const FIELDS = ["identifier", "title", "creator", "date", "language", "downloads", "format"];
const OL_AUTHORS = 307149; // distinct creator strings, full scrape 23 Dec 2026: 2,341,211 items, 2,162,252 with creator
const OL_AUTHORS_COUNTED = "2026-12-23";
const SA_LANGS = "ben OR hin OR urd OR ara OR san OR tam OR tel OR mar OR guj OR pan OR kan OR mal OR ori OR asm OR nep OR sin OR pus OR per";
const BASE = "mediatype:texts" +
  // Misdated upload excluded: Byomkesh Somogro (Saradindu, d.1970)
  // carries false year 1800 on archive.org, not public domain.
  " AND NOT identifier:ByomkeshSomogroSaradinduBandopadhyay1007Pages77MBAmarboi.com" +
  " AND NOT access-restricted-item:true" +
  " AND NOT collection:(inlibrary OR lendinglibrary OR newspapers OR periodicals OR magazine_rack)" +
  ' AND (format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF") OR format:(EPUB))' +
  " AND ((date:[1500 TO 1929] AND (licenseurl:(*publicdomain*) OR language:(" + SA_LANGS + ")))" +
  " OR (date:[1930 TO 9999] AND licenseurl:(*publicdomain*)" +
  " AND collection:government-documents AND NOT collection:publicsafetycode))";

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
  if (url.searchParams.get("stats") === "1") {
    // Verified tile counts: three rows=0 numFound queries in
    // parallel, edge-cached a day. total is DERIVED as pdf+epubOnly
    // so homepage tiles always sum exactly, even if the live index
    // drifts by a few items between the upstream queries.
    const count = async (extra) => {
      const u = new URL("https://archive.org/advancedsearch.php");
      u.searchParams.set("q", BASE + extra);
      u.searchParams.set("rows", "0");
      u.searchParams.set("output", "json");
      const r = await fetch(u.toString(), {
        headers: { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error("archive " + r.status);
      const d = await r.json();
      return Number(d && d.response && d.response.numFound) || 0;
    };
    try {
      const [pdf, epub, epubOnly] = await Promise.all([
        count(' AND format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF")'),
        count(" AND format:(EPUB)"),
        count(' AND format:(EPUB) AND NOT format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF")'),
      ]);
      return new Response(JSON.stringify({
        ok: true, total: pdf + epubOnly, pdf, epub, epubOnly,
        authors: OL_AUTHORS, authorsCounted: OL_AUTHORS_COUNTED,
        method: "archive.org numFound, primary format pdf/epubOnly; authors = distinct creator strings counted " + OL_AUTHORS_COUNTED,
        source: "Internet Archive",
      }), { status: 200, headers: { ...headers, "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: "openlibrary stats unavailable" }),
        { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
    }
  }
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
    const up = await fetch(api.toString(), { headers: { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" }, signal: AbortSignal.timeout(8000) });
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
        // Primary format from search metadata; the download proxy
        // resolves the exact filename from item metadata on click,
        // so search needs no per-book metadata fan-out (fast).
        pdf: "",
        download: "https://archive.org/download/" + encodeURIComponent(id) + "/" +
          encodeURIComponent(id) + ((Array.isArray(d.format) ? d.format : [d.format]).some((f) => /PDF$/.test(f)) ? ".pdf" : ".epub"),
        source: "Internet Archive",
      });
    }
    books.forEach((b) => { if (/\.pdf$/.test(b.download)) b.pdf = b.download; });
    return new Response(
      JSON.stringify({ ok: true, total: resp.numFound || 0, page, rows, books, source: "Internet Archive" }),
      { status: 200, headers }
    );
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: "openlibrary unavailable", books: [], total: 0 }),
      { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
  }
}
