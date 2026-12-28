// Dynamic book pages: serves every /book/<slug>/ from one template.
import { bookBucket } from "../_lib/book-index.mjs";
// Data comes from /book-index/*.json, generated at build time from the live
// catalogue by scripts/generate-book-pages.mjs (same slug logic as the old
// per-book static pages, so existing book links keep working).
// No per-book HTML files are deployed, so the book count can grow past
// Cloudflare Pages' 20,000-file deployment limit.

const SITE = "https://boi-aranya.pages.dev";
const INDEX_TTL_MS = 10 * 60 * 1000;

const indexCache = new Map();

const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function loadIndex(context, slug) {
  const url = new URL("/book-index/" + bookBucket(slug) + ".json", context.request.url);
  const hit = indexCache.get(url.href);
  if (hit && Date.now() - hit.at < INDEX_TTL_MS) return hit.map;
  const res = await context.env.ASSETS.fetch(url.href);
  if (!res.ok) throw new Error("Book index unavailable");
  const rows = await res.json();
  const map = new Map(rows.map(row => [row[0], row]));
  indexCache.set(url.href, { at: Date.now(), map });
  if (indexCache.size > 4) indexCache.delete(indexCache.keys().next().value);
  return map;
}

function renderBook(row, slug, related = []) {
  const [, title, author, genre, lang, year, formats] = row;
  const url = `${SITE}/book/${encodeURIComponent(slug)}/`;
  const desc = `${title}${author ? ` — ${author}` : ""}। বই অরণ্যে বইটি খুঁজুন, অনলাইনে পড়ুন ও ডাউনলোড করুন (${formats})।`;
  const ld = {
    "@context": "https://schema.org", "@type": "Book", name: title,
    ...(author ? { author: { "@type": "Person", name: author } } : {}),
    inLanguage: lang || "bn", ...(genre ? { genre } : {}), url,
    isPartOf: { "@type": "WebSite", name: "বই অরণ্য — Boi Aranya", url: `${SITE}/` }
  };
  if (year) ld.datePublished = year;
  return `<!DOCTYPE html>\n<html lang="${esc(lang || "bn")}">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n<title>${esc(title)}${author ? ` — ${esc(author)}` : ""} | বই অরণ্য</title>\n<meta name="description" content="${esc(desc)}">\n<link rel="canonical" href="${url}">\n<meta property="og:type" content="book">\n<meta property="og:site_name" content="বই অরণ্য — Boi Aranya">\n<meta property="og:title" content="${esc(title)}${author ? ` — ${esc(author)}` : ""}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:url" content="${url}">\n<meta property="og:image" content="${SITE}/icon-512.png">\n<meta name="twitter:card" content="summary">\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c").replace(/</g, "\\u003c")}</script>\n<style>body{font-family:"Noto Sans Bengali",Georgia,serif;background:#f4f6f1;color:#22301f;margin:0;line-height:1.7}main{max-width:680px;margin:0 auto;padding:48px 22px}a{color:#2e5d33}h1{line-height:1.35}.card{background:#fff;border:1px solid #d8e0d2;border-radius:16px;padding:28px}.btn{display:inline-block;background:#2e5d33;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;margin-top:14px}</style>\n</head>\n<body>\n<main>\n<p><a href="/">বই অরণ্য — Boi Aranya</a></p>\n<div class="card">\n<h1>${esc(title)}</h1>\n${author ? `<p>লেখক: ${esc(author)}</p>\n` : ""}<p>${genre ? `ধরন: ${esc(genre)} · ` : ""}ফরম্যাট: ${esc(formats)}</p>\n<p>${esc(desc)}</p>\n<a class="btn" href="/?q=${encodeURIComponent(title)}">বই অরণ্যে পড়ুন</a>\n${related.length ? `<h2>আরো বই</h2>\n<ul>${related.map(r => `<li><a href="/book/${encodeURIComponent(r[0])}/">${esc(r[1])}${r[2] ? ` — ${esc(r[2])}` : ""}</a></li>`).join("")}</ul>\n` : ""}</div>\n</main>\n</body>\n</html>\n`;
}

function notFound() {
  const html = `<!DOCTYPE html>\n<html lang="bn">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0">\n<title>বইটি পাওয়া যায়নি | বই অরণ্য</title>\n<meta name="robots" content="noindex">\n<style>body{font-family:"Noto Sans Bengali",Georgia,serif;background:#f4f6f1;color:#22301f;margin:0;line-height:1.7}main{max-width:680px;margin:0 auto;padding:48px 22px}a{color:#2e5d33}.card{background:#fff;border:1px solid #d8e0d2;border-radius:16px;padding:28px}</style>\n</head>\n<body>\n<main>\n<p><a href="/">বই অরণ্য — Boi Aranya</a></p>\n<div class="card">\n<h1>বইটি পাওয়া যায়নি</h1>\n<p>এই লিংকের বইটি খুঁজে পাওয়া যাচ্ছে না। <a href="/">বই অরণ্যের হোমপেজে</a> গিয়ে বইটি খুঁজুন।</p>\n</div>\n</main>\n</body>\n</html>\n`;
  return new Response(html, {
    status: 404,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" }
  });
}

// Old pilot book pages committed as static files in the repo (latin slugs)
// must keep working even though they are not in the generated index.
async function staticFallback(context, slug) {
  try {
    const res = await context.env.ASSETS.fetch(context.request.url);
    if (!res.ok) return null;
    const text = await res.text();
    // The SPA fallback returns index.html with 200 for unknown paths;
    // only accept a real book page that references this slug.
    if (text.includes(`/book/${encodeURIComponent(slug)}/`) || text.includes(`/book/${slug}/`)) {
      return new Response(text, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=3600, s-maxage=86400" }
      });
    }
  } catch (_) { /* fall through to 404 */ }
  return null;
}

export async function onRequest(context) {
  const { request } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean); // ["book", "<slug>"]
  if (parts.length !== 2 || parts[0] !== "book") return notFound();

  let slug;
  try { slug = decodeURIComponent(parts[1]).normalize("NFC"); }
  catch (_) { return notFound(); }

  // Canonical form has a trailing slash, exactly like the old static links.
  if (!url.pathname.endsWith("/")) {
    url.pathname += "/";
    return Response.redirect(url.toString(), 301);
  }

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) return request.method === "HEAD" ? new Response(null, cached) : cached;

  let row = null, map = new Map();
  try {
    map = await loadIndex(context, slug);
    row = map.get(slug) || null;
  } catch (_) {
    // A transient asset error is not evidence that the book was removed.
    return (await staticFallback(context, slug)) || new Response("Try again later", {status:503});
  }
  if (!row) return (await staticFallback(context, slug)) || notFound();

  // Internal links help Google crawl between book pages instead of
  // relying on the sitemap alone: same author first, then same genre.
  const related = [...map.values()]
    .filter(r => r[0] !== slug && ((row[2] && r[2] === row[2]) || (row[3] && r[3] === row[3])))
    .sort((a, b) => Number(b[2] === row[2]) - Number(a[2] === row[2]))
    .slice(0, 8);
  const res = new Response(renderBook(row, slug, related), {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400"
    }
  });
  context.waitUntil(cache.put(cacheKey, res.clone()));
  return request.method === "HEAD" ? new Response(null, res) : res;
}
