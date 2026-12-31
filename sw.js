// Boi Aranya service worker — installable app shell + offline fallback,
// without ever serving stale code or data to returning visitors.
//
// Strategy (v2, fixes stale audio.js / audio.json / index from v1):
// - Navigations (HTML): network-first, cache only as offline fallback.
// - Same-origin code/data (.html .js .json .css .webmanifest):
//   network-first, so every deploy applies on the next load; the cached
//   copy is used only when the network fails.
// - Images, fonts, media and book files (.pdf .epub .mobi): cache-first.
// - Live data (/api/*) and non-GET: network only, never cached.
// - On activate, book/media entries cached by the old v1 worker are
//   migrated into the static cache before old caches are deleted, so
//   offline reading of already-cached books keeps working.
const CACHE = "boi-aranya-v10";
const STATIC_CACHE = "boi-aranya-static-v1";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png"
];

// Extensions that must always be fresh when online.
const FRESH_RE = /\.(?:html?|js|json|css|webmanifest)$/i;
// Extensions that are safe to serve cache-first (immutable-ish assets
// and book files a reader may want offline).
const STATIC_RE = /\.(?:png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf|mp3|m4a|ogg|wav|mp4|webm|pdf|epub|mobi)$/i;

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const keep = new Set([CACHE, STATIC_CACHE]);
    // Preserve already-cached books/media from old caches (e.g. v1)
    // before deleting them, so offline reading does not break.
    const staticCache = await caches.open(STATIC_CACHE);
    for (const key of keys) {
      if (keep.has(key)) continue;
      const old = await caches.open(key);
      for (const req of await old.keys()) {
        const path = new URL(req.url).pathname;
        if (!STATIC_RE.test(path)) continue; // drop stale code/data
        if (await staticCache.match(req)) continue;
        const res = await old.match(req);
        if (res) await staticCache.put(req, res);
      }
      await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

function networkFirst(e, cacheKey) {
  return fetch(e.request, { cache: "no-cache" })
    .then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        e.waitUntil(
          caches.open(CACHE).then((c) => c.put(cacheKey || e.request, copy))
        );
      }
      return res;
    })
    .catch(async () => {
      const hit = await caches.match(cacheKey || e.request);
      if (hit) return hit;
      if (e.request.mode === "navigate" && new URL(e.request.url).pathname === "/") {
        const shell = await caches.match("/");
        if (shell) return shell;
      }
      throw new Error("offline and not cached: " + e.request.url);
    });
}

function cacheFirst(e) {
  return caches.match(e.request).then((hit) => {
    if (hit) return hit;
    return fetch(e.request, { cache: "no-cache" }).then((res) => {
      // Cache same-origin OK responses and cross-origin opaque ones
      // (book files / covers served from Drive or CDNs).
      if (res && (res.ok || res.type === "opaque")) {
        const copy = res.clone();
        e.waitUntil(
          caches.open(STATIC_CACHE).then((c) => c.put(e.request, copy))
        );
      }
      return res;
    });
  });
}

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (sameOrigin && url.pathname.startsWith("/api/")) return; // live data, incl. /api/shop/*

  // Private/admin and shop routes must never overwrite or reuse the
  // homepage shell cache. Admin is network-only/no-store; shop is
  // network-only so stock and sale flag changes apply immediately.
  if (sameOrigin && (url.pathname === "/admin" || url.pathname.startsWith("/admin/") ||
      url.pathname.startsWith("/assets/admin"))) return;
  if (sameOrigin && (url.pathname === "/shop" || url.pathname.startsWith("/shop/"))) return;

  if (e.request.mode === "navigate") {
    // Only the root navigation is the homepage shell. Other navigations
    // cache under their own URL and never fall back to the homepage.
    e.respondWith(url.pathname === "/" ? networkFirst(e, "/") : networkFirst(e));
    return;
  }

  // Donation QR images are replaced in place to update them, so they must
  // never be cache-first: a stale QR would keep taking money to the old
  // account. Network-first, cached copy only as offline fallback.
  if (sameOrigin && url.pathname.startsWith("/assets/donation-qr")) {
    e.respondWith(networkFirst(e));
    return;
  }

  if (sameOrigin && FRESH_RE.test(url.pathname)) {
    // audio.js, audio.json, app code, styles: fresh online, cache offline.
    e.respondWith(networkFirst(e));
    return;
  }

  // Reader libraries from cdnjs (pdf.js + worker ~1.4 MB, JSZip):
  // immutable versioned URLs, cache-first so repeat book opens do
  // not re-download them. Book files themselves (/api/*) stay
  // network-only here; the reader's per-account cache handles those.
  if (url.origin === "https://cdnjs.cloudflare.com" &&
      /^\/ajax\/libs\/(?:pdf\.js|jszip)\//.test(url.pathname)) {
    e.respondWith(cacheFirst(e));
    return;
  }

  if (STATIC_RE.test(url.pathname)) {
    e.respondWith(cacheFirst(e));
    return;
  }

  if (sameOrigin) {
    // Anything else same-origin: prefer fresh, fall back to cache.
    e.respondWith(networkFirst(e));
  }
  // Other cross-origin requests (embeds, analytics): network, untouched.
});
