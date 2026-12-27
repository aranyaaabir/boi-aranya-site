// Shop shell for /shop/ and /shop/<slug>/.
// Public sale is controlled by SHOP_ENABLED through the availability/order
// APIs. This shell may render on a preview branch, but checkout stays
// disabled while the flag is off or the order backend is not ready.
export async function onRequestGet({ params }) {
  const slug = Array.isArray(params.slug) ? params.slug.join("/") : (params.slug || "");
  if (slug && !/^[a-z0-9][a-z0-9-]{0,120}$/.test(slug)) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const html = `<!doctype html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Shop | বই অরণ্য</title>
<meta name="description" content="বই অরণ্য Shop">
<link rel="canonical" href="https://boi-aranya.pages.dev/shop/${slug ? slug + "/" : ""}">
<meta property="og:title" content="Shop | বই অরণ্য">
<meta property="og:description" content="বই অরণ্য থেকে ছাপা বই অর্ডার করুন।">
<meta property="og:url" content="https://boi-aranya.pages.dev/shop/${slug ? slug + "/" : ""}">
<meta property="og:image" content="https://boi-aranya.pages.dev/icon-512.png">
<link rel="stylesheet" href="/assets/shop.css?v=20261227-live4">
</head>
<body>
<header class="ba-shop-top"><a href="/">বই অরণ্য</a></header>
<main id="baShop" class="ba-shop-wrap" data-slug="${slug}">
  <p class="ba-shop-note" id="baShopStatus">লোড হচ্ছে…</p>
  <div id="baShopApp"></div>
</main>
<script src="/assets/shop.js?v=20261227-onebook1" defer></script>
</body>
</html>`;
  return new Response(html, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "private, no-cache",
    "X-Content-Type-Options": "nosniff",
  }});
}
