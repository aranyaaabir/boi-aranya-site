// Boi Aranya bot protection (1 Jan 2027, owner order).
// Layers: per-IP and per-account rate limits on expensive endpoints,
// guest search/catalogue answers without book file tokens, private
// no-store for signed-in token answers, range reassembly guard, and
// Turnstile verification ready behind env vars. No paid service and
// no persistent store binding exists in this repo, so counters are
// best effort per isolate. Cloudflare edge cache still absorbs the
// repeat public searches. Normal readers get generous limits.
import { execUrl } from "../_shared.js";
import { isLoggedIn } from "../_authgate.js";

const PREVIEW = /^[a-z0-9-]+\.boi-aranya\.pages\.dev$/;
const PUBLIC = "https://boi-aranya.pages.dev";
const READS = new Set(["/api/search", "/api/cover", "/api/book", "/api/all", "/api/resolve"]);

// [requests per minute, requests per hour] per IP, generous for humans.
function limitFor(path, method, url) {
  if (path === "/api/search")
    return (url.searchParams.get("suggest") === "1" || url.searchParams.get("fast") === "1")
      ? [300, 6000] : [120, 3000];
  if (path === "/api/all") return [20, 300];
  if (path === "/api/book" || path === "/api/ebook" ||
      path === "/api/openlibrary-download") return [1500, 20000];
  if (path.startsWith("/api/auth")) return method === "GET" ? [120, 2000] : [20, 200];
  if (path === "/api/request" || path === "/api/contact" ||
      path === "/api/contribute" || path === "/api/reviews")
    return method === "GET" ? [120, 2000] : [15, 120];
  if (path.startsWith("/api/shop/")) return method === "GET" ? [180, 3000] : [40, 400];
  if (path === "/api/app-users") return [60, 600];
  if (path === "/api/chat") return [60, 1000];
  return [300, 6000];
}

const buckets = new Map(); // key -> {m: minuteCount, mw, h: hourCount, hw}
function hit(key, perMin, perHour) {
  const now = Date.now();
  const mw = Math.floor(now / 60000), hw = Math.floor(now / 3600000);
  let b = buckets.get(key);
  if (!b) { b = { m: 0, mw, h: 0, hw }; buckets.set(key, b); }
  if (b.mw !== mw) { b.mw = mw; b.m = 0; }
  if (b.hw !== hw) { b.hw = hw; b.h = 0; }
  b.m++; b.h++;
  if (buckets.size > 20000) buckets.clear();
  if (b.m > perMin) return 60 - Math.floor((now % 60000) / 1000);
  if (b.h > perHour) return 3600 - Math.floor((now % 3600000) / 1000);
  return 0;
}

function tooMany(retryAfter) {
  return new Response(JSON.stringify({
    ok: false, error: "rate_limited",
    message: "একটু ধীরে চেষ্টা করুন। কিছুক্ষণ পর আবার চেষ্টা করুন।"
  }), { status: 429, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Retry-After": String(Math.max(1, retryAfter))
  }});
}

// Range reassembly guard: a download-blocked or paid book must not be
// rebuilt chunk by chunk at machine speed. A human reader turning
// pages stays far below these caps; the local reader cache also
// cuts repeat ranges. Cap is per IP plus book, per hour.
const rangeUse = new Map(); // key -> {bytes, count, hw}
function rangeGuard(request, url, ip) {
  const range = request.headers.get("Range") || "";
  const m = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
  let bytes = 0;
  if (m) bytes = m[2] ? (Number(m[2]) - Number(m[1]) + 1) : 1024 * 1024;
  else if (range) bytes = 1024 * 1024;
  else return 0;
  if (!(bytes > 0)) bytes = 1024 * 1024;
  const book = url.searchParams.get("name") || url.searchParams.get("slug") ||
    (url.searchParams.get("t") || "").slice(0, 24) || url.pathname;
  const key = ip + "|range|" + book;
  const hw = Math.floor(Date.now() / 3600000);
  let u = rangeUse.get(key);
  if (!u || u.hw !== hw) { u = { bytes: 0, count: 0, hw }; rangeUse.set(key, u); }
  u.bytes += Math.min(bytes, 4 * 1024 * 1024);
  u.count++;
  if (rangeUse.size > 20000) rangeUse.clear();
  if (u.bytes > 400 * 1024 * 1024 || u.count > 4000)
    return 3600 - Math.floor((Date.now() % 3600000) / 1000);
  return 0;
}

// Turnstile: activates only when both env vars are set in Cloudflare
// Pages settings, TURNSTILE_SECRET and TURNSTILE_ENFORCE=1, after the
// frontend widget sends the token. Until then nothing changes, so
// login, request and order keep working exactly as now.
const TURNSTILE_PATHS = ["/api/request", "/api/contact", "/api/reviews",
  "/api/shop/order", "/api/shop/cart-order"];
async function turnstileOk(context, url) {
  const env = context.env || {};
  if (!env.TURNSTILE_SECRET || env.TURNSTILE_ENFORCE !== "1") return true;
  if (context.request.method !== "POST") return true;
  if (!TURNSTILE_PATHS.includes(url.pathname) &&
      !url.pathname.startsWith("/api/auth")) return true;
  // Session refresh and logout are not forms. The exemption is tied to
  // the exact path, so adding ?grant_type=refresh_token to signup or
  // order cannot skip the check.
  if (url.pathname === "/api/auth/logout") return true;
  if (url.pathname === "/api/auth/token" &&
      url.searchParams.getAll("grant_type").join() === "refresh_token") return true;
  let token = context.request.headers.get("x-turnstile-token") || "";
  if (!token) {
    try {
      const body = await context.request.clone().json();
      token = body["cf-turnstile-response"] || body.turnstileToken || "";
    } catch (e) {}
  }
  if (!token) return "no_token";
  try {
    const form = new FormData();
    form.append("secret", env.TURNSTILE_SECRET);
    form.append("response", token);
    const ip = context.request.headers.get("cf-connecting-ip");
    if (ip) form.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: form });
    const data = await r.json().catch(() => null);
    if (data && data.success) return true;
    return (data && (data["error-codes"] || []).join(",")) || "verify_failed";
  } catch (e) {
    // Verification service down: do not lock real readers out.
    return true;
  }
}

// Guest answers keep the card shape the site already renders, but the
// file link carries no token. After login the page resolves the real
// link by exact book name through signed-in search.
function stripTokens(value) {
  if (Array.isArray(value)) { value.forEach(stripTokens); return; }
  if (!value || typeof value !== "object") return;
  const name = typeof value.name === "string" ? value.name : "";
  for (const key of ["read", "dl"]) {
    const v = value[key];
    if (typeof v === "string" && v.includes("/api/book?t=")) {
      value[key] = "/api/book?" + (key === "dl" ? "dl=1&" : "") +
        "name=" + encodeURIComponent(name || "book.pdf");
    }
  }
  for (const k of Object.keys(value)) stripTokens(value[k]);
}

async function protectCatalogue(context, url) {
  const signedIn = await isLoggedIn(context.request, context.env);
  const response = await context.next();
  const type = response.headers.get("Content-Type") || "";
  if (!response.ok || !type.includes("application/json")) return response;
  const headers = new Headers(response.headers);
  if (signedIn) {
    // Token answers are private. Never let a shared cache serve one
    // reader's file links to the next visitor.
    headers.set("Cache-Control", "private, no-store");
    return new Response(response.body, { status: response.status, headers });
  }
  let data;
  try { data = await response.clone().json(); }
  catch (e) { return response; }
  stripTokens(data);
  // A partial answer (live backend missed its deadline) must not be
  // edge-cached as a complete one for 10 minutes; an empty partial
  // once hid real books until the cache expired.
  headers.set("Cache-Control", data.partial
    ? "public, max-age=30, s-maxage=60, stale-while-revalidate=300"
    : "public, max-age=60, s-maxage=600, stale-while-revalidate=86400");
  headers.delete("Content-Length");
  return new Response(JSON.stringify(data),
    { status: response.status, headers });
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const ip = request.headers.get("cf-connecting-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "unknown";
  const [perMin, perHour] = limitFor(url.pathname, request.method, url);
  let wait = hit(ip + "|" + url.pathname.split("/").slice(0, 3).join("/"),
    perMin, perHour);
  if (wait) return tooMany(wait);
  const auth = request.headers.get("Authorization") || "";
  if (auth.startsWith("Bearer ") && auth.length > 20) {
    // Per-account bucket keyed by a short token fingerprint, never the
    // token itself. Account limit is double the IP limit so a family
    // sharing one account on a few phones stays comfortable.
    wait = hit("acct|" + auth.slice(-24) + "|" + url.pathname,
      perMin * 2, perHour * 2);
    if (wait) return tooMany(wait);
  }
  if (url.pathname === "/api/book" || url.pathname === "/api/ebook" ||
      url.pathname === "/api/openlibrary-download") {
    wait = rangeGuard(request, url, ip);
    if (wait) return tooMany(wait);
  }
  const human = await turnstileOk(context, url);
  if (human !== true) {
    return new Response(JSON.stringify({
      ok: false, error: "captcha_required", reason: human,
      message: "আপনি মানুষ কিনা যাচাই করে আবার চেষ্টা করুন।"
    }), { status: 403, headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store" }});
  }
  if ((url.pathname === "/api/search" || url.pathname === "/api/all") &&
      request.method === "GET" && !PREVIEW.test(url.host)) {
    return protectCatalogue(context, url);
  }

  // Secretless Pages previews build their index from the public catalog.
  // The opaque URLs in that index belong to the public site. Only that site
  // can serve them or enforce the current download policy. Keep autocomplete
  // and fast search local so previews exercise their own build artifacts.
  if (request.method !== "GET" || url.protocol !== "https:" || !PREVIEW.test(url.host) ||
      !READS.has(url.pathname) || execUrl(env) || env.BOI_TOKEN_KEY) return context.next();

  const params = url.searchParams;
  const dest = new URL(PUBLIC + url.pathname);
  const headers = new Headers();
  if (url.pathname === "/api/search") {
    if (params.has("q") && (params.get("fast") === "1" || params.get("suggest") === "1")) {
      return context.next();
    }
    if (params.has("q")) {
      const query = params.get("q").trim();
      if (!query || query.length > 500) return new Response("Invalid query", {status:400});
      dest.searchParams.set("q", query);
      // Do not update the production recent-search list or popularity counts.
      dest.searchParams.set("nocount", "1");
    } else if (params.has("popular")) dest.searchParams.set("popular", "1");
    else if (params.has("recent")) dest.searchParams.set("recent", "1");
    else return context.next();
  } else if (url.pathname !== "/api/all") {
    const token = params.get("t") || "";
    if (!/^[A-Za-z0-9_-]{1,1024}$/.test(token)) return new Response("Invalid token", {status:400});
    dest.searchParams.set("t", token);
    if (url.pathname === "/api/book") {
      const name = params.get("name") || "";
      if (!name || name.length > 1024) return new Response("Invalid book name", {status:400});
      dest.searchParams.set("name", name);
      // Never convert a download or navigation into a reader request.
      if (params.has("dl") || request.headers.get("Sec-Fetch-Dest") === "document") {
        dest.searchParams.set("dl", "1");
      } else if (/\.pdf$/i.test(name) && /^bytes=\d+-\d+$/.test(request.headers.get("Range") || "")) {
        headers.set("Range", request.headers.get("Range"));
      } else if (/\.(epub|mobi)$/i.test(name) && request.headers.get("X-Boi-Reader") === "1") {
        headers.set("X-Boi-Reader", "1");
      } else return new Response("Reader request required", {status:403});
    }
  }

  // Construct a fresh GET. Never forward cookies, authorization or arbitrary
  // query parameters. Stream bytes and preserve denials without following redirects.
  try {
    const response = await fetch(dest.href, {method:"GET", headers, redirect:"manual"});
    if (response.status >= 300 && response.status < 400) throw new Error("Unexpected redirect");
    const out = new Headers({"X-Content-Type-Options":"nosniff"});
    for (const key of ["Content-Type", "Content-Range", "Accept-Ranges", "Content-Disposition", "Cache-Control"]) {
      if (response.headers.has(key)) out.set(key, response.headers.get(key));
    }
    if (url.pathname === "/api/book" || !response.ok) out.set("Cache-Control", "private, no-store");
    return new Response(response.body, {status:response.status, headers:out});
  } catch {
    return new Response("Public catalog unavailable", {status:502,headers:{"Cache-Control":"no-store"}});
  }
}
