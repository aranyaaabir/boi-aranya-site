// Shop shell for /shop/ and /shop/<slug>/.
// Static OG/meta + skeleton render before JS so crawlers and slow
// connections never see only "লোড হচ্ছে…". Sale state still comes
// from /api/shop/availability; checkout logic lives in assets/shop.js.
const KNOWN = {
  "rich-dad-poor-dad": { title: "Rich Dad Poor Dad", author: "Robert T. Kiyosaki", image: "/assets/covers/cover-rich-dad.jpg" },
  "mith-puran-o-jyotish-bijnan": { title: "মিথ-পুরাণ ও জ্যোতিষ বিজ্ঞান", author: "আর কে ভূঁইয়া", image: "/assets/covers/cover-mith-puran.jpg" },
  "mein-kampf-bangla": { title: "মাইন ক্যাম্ফ", author: "অ্যাডলফ হিটলার", image: "/assets/covers/cover-mein-kampf.jpg" },
  "book-my5a2aqu": { title: "ঘ্যাচাং সমগ্র", author: "আদিল মোর্শেদ", image: "/assets/covers/cover-ghyachang-samagra.jpg" },
  "book-my5a5j6s": { title: "সালাত", author: "শাইখ আহমাদ মূসা জিবরীল", image: "/assets/covers/cover-salat.jpg" },
};
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
export async function onRequestGet({ params }) {
  const slug = Array.isArray(params.slug) ? params.slug.join("/") : (params.slug || "");
  if (slug && !/^[a-z0-9][a-z0-9-]{0,120}$/.test(slug)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const known = KNOWN[slug];
  const title = known ? `${known.title} | বই অরণ্য` : "বই অরণ্য";
  const description = known
    ? `${known.title} — ${known.author}। বই অরণ্য থেকে ছাপা বই অর্ডার করুন। ক্যাশ অন ডেলিভারি ও Bangla QR পেমেন্ট।`
    : "বই অরণ্য থেকে নতুন ও পুরান ছাপা বই। বইয়ের এক সবুজ বন। ক্যাশ অন ডেলিভারি ও Bangla QR পেমেন্ট।";
  const canonical = "https://boi-aranya.pages.dev/shop/" + (slug ? slug + "/" : "");
  const image = "https://boi-aranya.pages.dev" + (known ? known.image : "/assets/logo.webp");
  const skeletonCard = '<div class="ba-shop-skeleton" aria-hidden="true"><div class="ba-shop-skel cover"></div><div class="ba-shop-skel line"></div><div class="ba-shop-skel line short"></div><div class="ba-shop-skel btn"></div></div>';
  const html = `<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="${known ? "book" : "website"}">
<meta property="og:site_name" content="বই অরণ্য — Boi Aranya">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2e5d33">
<link rel="icon" type="image/webp" href="/assets/logo.webp">
<link rel="apple-touch-icon" href="/assets/logo.webp">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&amp;family=Noto+Sans+Bengali:wght@400;600;700;800&amp;display=swap" rel="stylesheet">
<script>try{if(localStorage.getItem("boiAranyaNight")==="1")document.documentElement.setAttribute("data-night","1");}catch(e){}</script>
<script>try{if(/BoiAranyaApp\//.test(navigator.userAgent||"")||window.AndroidApp)document.documentElement.classList.add("ba-native-app");}catch(e){}</script><style>html.ba-native-app #baHeaderCart,html.ba-native-app #baProfileBtn,html.ba-native-app #baStickyCart{display:none!important}html.ba-native-app #baCordWrap{display:none!important}@media(max-width:760px){html.ba-native-app .ba-shop-top{min-height:64px;padding:6px 10px 24px}html.ba-native-app .ba-shop-brand small{top:44px}html.ba-native-app .ba-cord-wrap{flex-basis:30px;width:30px;height:38px}}</style>
<link rel="stylesheet" href="/assets/shop.css?v=20261229-buground1">
</head>
<body>
<header class="ba-shop-top"><button type="button" class="ba-menu-btn" id="baMenuBtn" aria-label="মেনু খুলুন" aria-expanded="false"><span></span><span></span><span></span></button><a class="ba-shop-brand" href="/shop/" aria-label="বই অরণ্য শপ হোম"><img class="ba-shop-logo" src="/assets/logo.webp" alt="" width="44" height="44" decoding="async"><span class="ba-shop-brand-text">বই অরণ্য<small>বইয়ের এক সবুজ বন থেকে বেছে নিন আপনার পছন্দের বই।</small></span></a><div class="ba-shop-head-search" id="baHeadSearch"></div><span class="ba-shop-top-actions"><span class="ba-cord-wrap" id="baCordWrap"><canvas id="baCordCanvas" width="180" height="180" aria-hidden="true"></canvas><button type="button" class="ba-bulb-btn" id="baBulbBtn" aria-label="টান দিন, রাত/দিন বদলান" aria-pressed="false" title="টান দিন, রাত/দিন বদলান"><svg viewBox="0 0 28 42" width="28" height="42" aria-hidden="true"><circle class="ba-bulb-glow" cx="14" cy="27" r="13"/><rect class="ba-bulb-socket" x="9" y="0" width="10" height="8" rx="2"/><path class="ba-bulb-glass" d="M10 8h8c0 3.2 5 5.2 5 11a9 9 0 1 1-18 0c0-5.8 5-7.8 5-11z"/><path class="ba-bulb-filament" fill="none" d="M11.6 25l1.2-3.2 1.2 3.2 1.2-3.2 1.2 3.2"/></svg></button></span><button type="button" class="ba-shop-cart-btn" id="baHeaderCart" aria-label="কার্ট"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.5a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg><span class="ba-shop-count" id="baCartCount" hidden></span></button><button type="button" class="ba-shop-profile-btn" id="baProfileBtn" aria-label="আমার প্রোফাইল"><span class="ba-shop-avatar" id="baAvatar"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg></span><span class="ba-shop-profile-name" id="baProfileName">প্রোফাইল</span></button></span><button type="button" id="profileBtn" tabindex="-1" aria-hidden="true"></button></header>
<main id="baShop" class="ba-shop-wrap" data-slug="${slug}">
  <div id="baShopStatus" role="status" aria-label="বই আসছে"><div class="ba-shop-skeleton-grid">${skeletonCard.repeat(5)}</div></div>
  <div id="baShopApp"></div>
</main>
<script src="/assets/shop.js?v=20261229-buground1" defer></script>
</body>
</html>`;
  return new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-cache",
    "X-Content-Type-Options": "nosniff",
  }});
}
