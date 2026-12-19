// Secretless Pages previews build their index from the public catalog.
// The opaque URLs in that index belong to the public site. Only that site
// can serve them or enforce the current download policy. Keep autocomplete
// and fast search local so previews exercise their own build artifacts.
import { execUrl } from "../_shared.js";

const PREVIEW = /^[a-z0-9-]+\.boi-aranya\.pages\.dev$/;
const PUBLIC = "https://boi-aranya.pages.dev";
const READS = new Set(["/api/search", "/api/cover", "/api/book", "/api/all", "/api/resolve"]);

export async function onRequest(context) {
  const {request, env} = context;
  const url = new URL(request.url);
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
