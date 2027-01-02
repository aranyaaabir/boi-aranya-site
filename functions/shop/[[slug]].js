// Shop shell for /shop/ and /shop/<slug>/.
// Static OG/meta + skeleton render before JS so crawlers and slow
// connections never see only "লোড হচ্ছে…". Sale state still comes
// from /api/shop/availability; checkout logic lives in assets/shop.js.
const KNOWN = {
  "rich-dad-poor-dad": { title: "Rich Dad Poor Dad", author: "Robert T. Kiyosaki", image: "/assets/covers/cover-rich-dad.jpg" },
  "mith-puran-o-jyotish-bijnan": { title: "মিথ-পুরাণ ও জ্যোতিষ বিজ্ঞান", author: "আর কে ভূঁইয়া", image: "/assets/covers/cover-mith-puran.jpg" },
  "mein-kampf-bangla": { title: "মাইন ক্যাম্ফ", author: "অ্যাডলফ হিটলার", image: "/assets/covers/cover-mein-kampf.jpg" },
  "ghyachang-somogr": { title: "ঘ্যাচাং সমগ্র", author: "আদিল মোর্শেদ", image: "/assets/covers/cover-ghyachang-samagra.jpg" },
  "salat": { title: "সালাত", author: "শাইখ আহমাদ মূসা জিবরীল", image: "/assets/covers/cover-salat.jpg" },
};
const OLD_SLUG_REDIRECTS = {
  "wanted-40": "a-gateway-to-english-literature",
  "wanted-56": "beyond-the-syllabus",
  "wanted-11": "carpe-diem-roman-urdu",
  "wanted-27": "computer-techniques-programming-with-fortran",
  "wanted-44": "textbook-talaash-talaash",
  "wanted-13": "the-courage-to-be-disliked",
  "wanted-58": "the-girl-on-the-train",
  "wanted-28": "the-trial",
  "wanted-34": "onamika-chup",
  "book-my5ogav3": "opeksha",
  "book-my5oeq8y": "aji-hote-hajar-bochhor-age",
  "shibir-22": "adorsh-kibhabe-prochar-korte-hobe",
  "wanted-18": "antorjatik-somporker-muloniti",
  "shibir-39": "amra-sei-se-jati-3-khond",
  "wanted-36": "amar-priyo-duar-day-eri",
  "shibir-6": "al-kuraner-charoti-moulik-poribhasha",
  "shibir-27": "ashabe-rasuler-jibonkotha-prothom-khond",
  "shibir-21": "ikamate-din",
  "shibir-7": "islam-o-jaheliat",
  "shibir-3": "islam-porichiti",
  "shibir-4": "islami-akida",
  "shibir-17": "islami-andolon-o-songothon",
  "shibir-23": "islami-andoloner-kormider-parosporik-sompork",
  "shibir-15": "islami-andoloner-noitik-bhitti",
  "shibir-16": "islami-andoloner-safolyer-shortaboli",
  "shibir-24": "islami-rashtr-kibhabe-protishthit-hoy",
  "shibir-12": "islami-rashtrobyabostha",
  "shibir-14": "islame-manobadhikar",
  "shibir-11": "islamer-sornojuge-samajik-nyay-niti",
  "shibir-1": "imaner-hakikot",
  "ms-uponnas": "uponyas-somogr-6shth",
  "wanted-51": "ekdin-danamela-pakhi-hobo",
  "wanted-31": "ekhan-theke-shuru",
  "shibir-31": "entekhabe-hadis",
  "wanted-21": "emon-nidaner-dine",
  "shibir-38": "eso-alor-pothe",
  "wanted-10": "oyaj-khutoba-o-boyan-bishwokosh-1-16-khond",
  "wanted-39": "osman-hadi-bolchhi-shohid-osman-hadi-roh-er-biplobi-bhashon-somogr",
  "shibir-18": "kormopoddhati",
  "wanted-22": "kamruzzaman-kamruzzaman",
  "shibir-44": "karagare-ratodin",
  "wanted-9": "kaloghoda",
  "wanted-35": "cafe-revolution",
  "book-my5t65qi": "goyenda-gargi-somogr-5",
  "ghyachang-somogr": "ghyachang-somogr",
  "wanted-26": "charumoti",
  "wanted-48": "jannate-dekha-hobe-inoshaallah",
  "wanted-20": "jochhonar-chhaya",
  "wanted-46": "jhinuk-nirobe-soho",
  "wanted-12": "talking-with-psychopath-and-savages",
  "book-my5oe0up": "decemberer-shohore",
  "shibir-2": "taohid-risalat-o-akhirat",
  "wanted-5": "the-art-ob-seduction",
  "wanted-17": "the-buk-ob-rumi",
  "wanted-37": "nobi-jiboner-surobhit-path",
  "shibir-30": "nobider-songrami-jibon",
  "shibir-8": "namaj-rojar-hakikot",
  "book-my5od7x4": "nilokonthi",
  "wanted-49": "poro-series-khond-2-5",
  "wanted-25": "podotole-chomokaj-mati",
  "book-my5oc6lt": "porijan",
  "shibir-10": "pordar-asol-rup",
  "wanted-54": "pakdondi",
  "wanted-1": "pandorar-baks",
  "book-my5ofkfm": "paradoxical-sajid",
  "shibir-41": "preronar-michhil",
  "book-my5t75en": "bornoshilpo-rohosyo",
  "wanted-45": "bishwabyabosthar-jukti-the-logic-of-world-order",
  "shibir-37": "bishoy-bhittik-ayat-o-hadis-songkolon",
  "wanted-8": "bank-loner-dharona",
  "wanted-7": "banking-jijnasa",
  "wanted-16": "mon-o-manosikota",
  "shibir-43": "montake-kaj-din",
  "wanted-33": "malaysia-jaoyar-bhasha-gaid",
  "wanted-57": "mishkatul-masabih-bangla-onubad-1-9-khond",
  "shibir-42": "muktir-poygam",
  "wanted-4": "muler-mul-roots-of-peace",
  "shibir-5": "mrityu-jobonikar-opare",
  "shibir-9": "jakater-hakikot",
  "wanted-24": "je-rohosyer-somadhan-hoyni",
  "wanted-47": "rabbatul-bait",
  "shibir-25": "rasulullahor-sa-biplobi-jibon",
  "shibir-33": "riyadus-salehin-1-2-khond",
  "wanted-38": "labhay-laloshak-puber-akash",
  "shibir-13": "shikshabyabosthar-islami-ruporekha",
  "wanted-59": "shonit-upakhyan-triloji",
  "shibir-20": "sotyer-sakkho",
  "shibir-19": "songbidhan",
  "wanted-41": "somoresh-bosu-rochonaboli-1-8-khond",
  "book-my5oh25l": "satkahon",
  "book-my5t85jd": "satgar-haoyatatira",
  "salat": "salat",
  "shibir-40": "sahosi-manusher-golpo-1-5-khond",
  "wanted-19": "smritikonj",
  "shibir-36": "hadis-sharif-prothom-khond",
  "wanted-52": "habluder-jonno-programming",
  "book-my5t9336": "humayun-ahomed-smarokgrontho",
  "wanted-50": "hridoy-er-sathe-hridoy-er-kotha",
};
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
export async function onRequestGet({ params }) {
  const slug = Array.isArray(params.slug) ? params.slug.join("/") : (params.slug || "");
  if (slug && !/^[a-z0-9][a-z0-9-]{0,120}$/.test(slug)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (OLD_SLUG_REDIRECTS[slug]) {
    return Response.redirect("https://boi-aranya.pages.dev/shop/" + OLD_SLUG_REDIRECTS[slug] + "/", 301);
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
<link rel="stylesheet" href="/assets/shop.css?v=20261229-round7">
<script src="/assets/turnstile-gate.js?v=20270102-gate3"></script>
</head>
<body>
<header class="ba-shop-top"><button type="button" class="ba-menu-btn" id="baMenuBtn" aria-label="মেনু খুলুন" aria-expanded="false"><span></span><span></span><span></span></button><a class="ba-shop-brand" href="/shop/" aria-label="বই অরণ্য শপ হোম"><img class="ba-shop-logo" src="/assets/logo.webp" alt="" width="44" height="44" decoding="async"><span class="ba-shop-brand-text">বই অরণ্য<small>বইয়ের এক সবুজ বন থেকে বেছে নিন আপনার পছন্দের বই।</small></span></a><div class="ba-shop-head-search" id="baHeadSearch"></div><span class="ba-shop-top-actions"><span class="ba-cord-wrap" id="baCordWrap"><canvas id="baCordCanvas" width="180" height="180" aria-hidden="true"></canvas><button type="button" class="ba-bulb-btn" id="baBulbBtn" aria-label="টান দিন, রাত/দিন বদলান" aria-pressed="false" title="টান দিন, রাত/দিন বদলান"><svg viewBox="0 0 28 42" width="28" height="42" aria-hidden="true"><circle class="ba-bulb-glow" cx="14" cy="27" r="13"/><rect class="ba-bulb-socket" x="9" y="0" width="10" height="8" rx="2"/><path class="ba-bulb-glass" d="M10 8h8c0 3.2 5 5.2 5 11a9 9 0 1 1-18 0c0-5.8 5-7.8 5-11z"/><path class="ba-bulb-filament" fill="none" d="M11.6 25l1.2-3.2 1.2 3.2 1.2-3.2 1.2 3.2"/></svg></button></span><button type="button" class="ba-shop-cart-btn" id="baHeaderCart" aria-label="কার্ট"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.5a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg><span class="ba-shop-count" id="baCartCount" hidden></span></button><button type="button" class="ba-shop-profile-btn" id="baProfileBtn" aria-label="আমার প্রোফাইল"><span class="ba-shop-avatar" id="baAvatar"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg></span><span class="ba-shop-profile-name" id="baProfileName">প্রোফাইল</span></button></span><button type="button" id="profileBtn" tabindex="-1" aria-hidden="true"></button></header>
<main id="baShop" class="ba-shop-wrap" data-slug="${slug}">
  <div id="baShopStatus" role="status" aria-label="বই আসছে"><div class="ba-shop-skeleton-grid">${skeletonCard.repeat(5)}</div></div>
  <div id="baShopApp"></div>
</main>
<script src="/assets/shop.js?v=20270102-signup1" defer></script>
</body>
</html>`;
  return new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-cache",
    "X-Content-Type-Options": "nosniff",
  }});
}
