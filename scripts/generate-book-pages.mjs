import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

try {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const books = JSON.parse(readFileSync(join(root, "pilot-books.json"), "utf8"));
  const site = "https://boi-aranya.pages.dev";
  const css = 'body{font-family:"Noto Sans Bengali",Georgia,serif;background:#f4f6f1;color:#22301f;margin:0;line-height:1.7}main{max-width:680px;margin:0 auto;padding:48px 22px}a{color:#2e5d33}h1{line-height:1.35}.card{background:#fff;border:1px solid #d8e0d2;border-radius:16px;padding:28px}.btn{display:inline-block;background:#2e5d33;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;margin-top:14px}';
  const esc = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const pages = books.map((book) => {
    const formats = book.formats.join(", ");
    const url = `${site}/book/${book.slug}/`;
    const description = `${book.title} — ${book.author}। বই অরণ্যে উপন্যাসটি খুঁজুন, অনলাইনে পড়ুন ও ডাউনলোড করুন (${formats})।`;
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Book",
      name: book.title,
      author: { "@type": "Person", name: book.author },
      inLanguage: "bn",
      genre: "উপন্যাস",
      url,
      isPartOf: { "@type": "WebSite", name: "বই অরণ্য — Boi Aranya", url: `${site}/` },
    };
    if (book.year) jsonLd.datePublished = String(book.year);
    const html = `<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(book.title)} — ${esc(book.author)} | বই অরণ্য</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="book">
<meta property="og:site_name" content="বই অরণ্য — Boi Aranya">
<meta property="og:title" content="${esc(book.title)} — ${esc(book.author)} | বই অরণ্য">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${site}/icon-512.png">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<style>${css}</style>
</head>
<body>
<main>
<p><a href="/">বই অরণ্য</a></p>
<div class="card">
<h1>${esc(book.title)}</h1>
<p>লেখক: ${esc(book.author)}</p>
<p>ধরন: উপন্যাস · ফরম্যাট: ${esc(formats)}</p>
<p>${esc(description)}</p>
<a class="btn" href="/?q=${encodeURIComponent(book.title)}">বই অরণ্যে পড়ুন</a>
</div>
</main>
</body>
</html>
`;
    return { slug: book.slug, html };
  });

  const urls = [
    { loc: `${site}/`, changefreq: "daily", priority: "1.0" },
    ...books.map((book) => ({
      loc: `${site}/book/${book.slug}/`,
      changefreq: "monthly",
      priority: "0.8",
    })),
  ];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((entry) => `  <url>\n    <loc>${entry.loc}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`).join("\n")}\n</urlset>\n`;

  for (const page of pages) {
    const dir = join(root, "book", page.slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), page.html);
  }
  writeFileSync(join(root, "sitemap.xml"), sitemap);
} catch (error) {
  console.error(error);
  process.exit(0);
}
