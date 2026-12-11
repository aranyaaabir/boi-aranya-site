// Full SEO rollout generator. Run at Cloudflare Pages build time:
//   node scripts/generate-book-pages.mjs
// Fetches the live catalogue, writes one lightweight static page per unique
// book under book/<slug>/ plus a sitemap index with chunked sitemaps.
// Fallback: any error -> exit 0, existing files untouched, deploy never fails.
// Homepage is not modified or loaded with anything extra.
import { writeFileSync, mkdirSync } from "node:fs";

const SITE = "https://boi-aranya.pages.dev";
const CHUNK = 1000;
try {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);
  const res = await fetch(`${SITE}/api/all`, { signal: ctrl.signal });
  clearTimeout(timer);
  if (!res.ok) throw new Error(`catalogue HTTP ${res.status}`);
  const data = await res.json();
  const rows = Array.isArray(data.results) ? data.results : [];
  if (rows.length < 100) throw new Error(`catalogue too small: ${rows.length}`);

  const esc = s => String(s).replace(/[&<>\"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const langMap = { Bangla: "bn", English: "en", Sanskrit: "sa", Urdu: "ur", "হিন্দি": "hi" };

  // Merge formats of the same book (title + author), skip non-book files.
  const books = new Map();
  for (const r of rows) {
    const m = String(r.name || "").match(/^(.*)\.(pdf|epub|mobi)$/i);
    if (!m) continue;
    const parts = String(r.folder || "").split("/").filter(Boolean);
    const author = (parts[parts.length - 1] === "EPUB" ? parts[parts.length - 2] : parts[parts.length - 1]) || "";
    const genre = parts[2] || "";
    const lang = langMap[parts[0]] || "bn";
    let title = m[1].trim();
    const yearM = title.match(/\((\d{4})\)\s*$/);
    const year = yearM ? yearM[1] : "";
    if (yearM) title = title.slice(0, yearM.index).trim();
    if (author && title.endsWith(`- ${author}`)) title = title.slice(0, -author.length - 2).trim();
    else if (title.includes(" - ")) title = title.split(" - ").slice(0, -1).join(" - ").trim() || title;
    if (!title) continue;
    const key = `${title.toLowerCase()}|${author.toLowerCase()}`;
    const fmt = m[2].toUpperCase();
    if (books.has(key)) { books.get(key).formats.add(fmt); continue; }
    books.set(key, { title, author, genre, lang, year, formats: new Set([fmt]) });
  }

  // Slugs: keep Bengali/unicode letters, dedupe with numeric suffix.
  const slugify = s => s.toLowerCase().normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "book";
  const used = new Set();
  const list = [...books.values()].sort((a, b) => a.title.localeCompare(b.title, "bn"));
  for (const b of list) {
    let slug = slugify(b.author ? `${b.title}-${b.author}` : b.title);
    if (used.has(slug)) { let i = 2; while (used.has(`${slug}-${i}`)) i++; slug = `${slug}-${i}`; }
    used.add(slug); b.slug = slug;
  }

  for (const b of list) {
    const url = `${SITE}/book/${encodeURIComponent(b.slug)}/`;
    const fmts = [...b.formats].join(", ");
    const desc = `${b.title}${b.author ? ` — ${b.author}` : ""}। বই অরণ্যে বইটি খুঁজুন, অনলাইনে পড়ুন ও ডাউনলোড করুন (${fmts})।`;
    const ld = { "@context": "https://schema.org", "@type": "Book", name: b.title,
      ...(b.author ? { author: { "@type": "Person", name: b.author } } : {}),
      inLanguage: b.lang, ...(b.genre ? { genre: b.genre } : {}), url,
      isPartOf: { "@type": "WebSite", name: "বই অরণ্য — Boi Aranya", url: `${SITE}/` } };
    if (b.year) ld.datePublished = b.year;
    const html = `<!DOCTYPE html>\n<html lang="${b.lang}">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;600;700&display=swap" rel="stylesheet">\n<title>${esc(b.title)}${b.author ? ` — ${esc(b.author)}` : ""} | বই অরণ্য</title>\n<meta name="description" content="${esc(desc)}">\n<link rel="canonical" href="${url}">\n<meta property="og:type" content="book">\n<meta property="og:site_name" content="বই অরণ্য — Boi Aranya">\n<meta property="og:title" content="${esc(b.title)}${b.author ? ` — ${esc(b.author)}` : ""}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:url" content="${url}">\n<meta property="og:image" content="${SITE}/icon-512.png">\n<meta name="twitter:card" content="summary">\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n<style>body{font-family:"Hind Siliguri","Noto Sans Bengali",Georgia,serif;background:#10160f;color:#e4edde;margin:0;line-height:1.7}main{max-width:680px;margin:0 auto;padding:48px 22px}a{color:#6aa84f}h1{color:#6aa84f}h1{line-height:1.35}.card{background:#1a231a;border:1px solid #33402f;border-radius:16px;padding:28px}.btn{display:inline-block;background:#6aa84f;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;margin-top:14px}</style>\n</head>\n<body>\n<main>\n<p><a href="/">বই অরণ্য — Boi Aranya</a></p>\n<div class="card">\n<h1>${esc(b.title)}</h1>\n${b.author ? `<p>লেখক: ${esc(b.author)}</p>\n` : ""}<p>${b.genre ? `ধরন: ${esc(b.genre)} · ` : ""}ফরম্যাট: ${fmts}</p>\n<p>${esc(desc)}</p>\n<a class="btn" href="/?q=${encodeURIComponent(b.title)}">বই অরণ্যে পড়ুন</a>\n</div>\n</main>\n</body>\n</html>\n`;
    mkdirSync(`book/${b.slug}`, { recursive: true });
    writeFileSync(`book/${b.slug}/index.html`, html);
  }

  // Sitemap index + chunks (homepage first in chunk 1).
  const urls = [`${SITE}/`, ...list.map(b => `${SITE}/book/${encodeURIComponent(b.slug)}/`)];
  const chunks = [];
  for (let i = 0; i < urls.length; i += CHUNK) chunks.push(urls.slice(i, i + CHUNK));
  chunks.forEach((c, i) => {
    const sm = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      c.map(u => `  <url><loc>${u}</loc></url>`).join("\n") + `\n</urlset>\n`;
    writeFileSync(`sitemap-${i + 1}.xml`, sm);
  });
  const idx = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    chunks.map((_, i) => `  <sitemap><loc>${SITE}/sitemap-${i + 1}.xml</loc></sitemap>`).join("\n") +
    `\n</sitemapindex>\n`;
  writeFileSync("sitemap.xml", idx);
  console.log(`generated ${list.length} book pages, ${urls.length} urls, ${chunks.length} sitemap chunks`);
} catch (e) {
  console.error("SEO generation skipped, keeping existing files:", e.message);
  process.exit(0); // fallback: never fail the deploy
}
