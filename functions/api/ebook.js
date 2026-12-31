// Paid ebook files on Cloudflare R2 (private bucket, free 10 GB).
// Replaces the Supabase Storage bucket: its upload policy failed with
// 403 "permission denied for table users", and Supabase free storage
// is only 1 GB. Supabase still holds books/orders/profiles only.
//
// Binding (wrangler.toml + Pages dashboard): PAID_EBOOKS -> paid-ebooks
// Keys: full/<slug>.pdf (private), preview/<slug>.pdf (public preview)
//
//   POST /api/ebook?action=upload&kind=full|preview&slug=<slug>
//        Authorization: Bearer <admin Supabase token>, body = PDF
//   GET  /api/ebook?action=preview&slug=<slug>   (public, first pages)
//   GET  /api/ebook?action=check&slug=<slug>     (public -> access,
//        allow_download; with token also entitled/can_read/can_download)
//   GET  /api/ebook?action=read&slug=<slug>      (signed-in; access
//        'account' = any account, 'paid' = verified paid order;
//        streamed inline for the canvas reader)
//   GET  /api/ebook?action=download&slug=<slug>  (only when the book's
//        ebook_allow_download toggle is ON and reader is entitled;
//        toggle OFF -> 403 for everyone)
const SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
const OWNER_EMAILS = ["itsmbillah@gmail.com", "aranyaaabir@gmail.com",
  "boiaranyabd@gmail.com"];
const MAX_BYTES = 100 * 1024 * 1024;
/* Reader speed: range reads make many small requests. Verified
   user + access state are cached per isolate briefly so each range
   does not repeat 2-4 sequential Supabase round trips. 60s access
   cache: a revoked entitlement stops within a minute. */
const userCache = new Map();   // token -> { user, until }
const accessCache = new Map(); // token|slug -> { state, until }

function json(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store" },
  });
}
function validSlug(s) { return /^[a-z0-9][a-z0-9-]{0,120}$/.test(s || ""); }
function bearer(request) {
  const h = request.headers.get("Authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}
async function supa(env, path, token, init) {
  const base = ((env && env.SUPABASE_URL) || SUPABASE_URL).replace(/\/$/, "");
  const key = (env && (env.SUPABASE_PUBLISHABLE_KEY ||
    env.SHOP_SUPABASE_PUBLISHABLE_KEY)) || PUBLISHABLE_KEY;
  return fetch(base + path, Object.assign({}, init, {
    headers: Object.assign({ apikey: key,
      Authorization: "Bearer " + (token || key) },
      (init && init.headers) || {}),
  }));
}
async function currentUser(env, token) {
  if (!token) return null;
  const hit = userCache.get(token);
  if (hit && hit.until > Date.now()) return hit.user;
  const r = await supa(env, "/auth/v1/user", token);
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  const user = u && u.id ? u : null;
  if (user) {
    if (userCache.size > 500) userCache.clear();
    userCache.set(token, { user, until: Date.now() + 5 * 60 * 1000 });
  }
  return user;
}
async function isAdmin(env, token, user) {
  if (OWNER_EMAILS.includes(String(user.email || "").toLowerCase())) return true;
  const r = await supa(env,
    "/rest/v1/profiles?select=role,is_super_admin&id=eq." +
    encodeURIComponent(user.id), token);
  if (!r.ok) return false;
  const rows = await r.json().catch(() => []);
  const row = Array.isArray(rows) && rows[0];
  return !!(row && (row.is_super_admin ||
    row.role === "admin" || row.role === "inventory"));
}
async function entitled(env, token, slug) {
  // SQL 27: security-definer RPC, own verified paid order only.
  const r = await supa(env, "/rest/v1/rpc/ba_ebook_entitled", token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_slug: slug }),
  });
  if (!r.ok) return false;
  return (await r.json().catch(() => false)) === true;
}
async function bookAccess(env, token, slug) {
  // Per-book toggles from public.books (SQL 28). Missing columns or
  // row -> safe defaults: paid access, download off.
  const r = await supa(env,
    "/rest/v1/books?select=ebook_access,ebook_allow_download,format" +
    "&slug=eq." + encodeURIComponent(slug), token || PUBLISHABLE_KEY);
  if (!r.ok) return { access: "paid", allowDownload: false };
  const rows = await r.json().catch(() => []);
  const row = Array.isArray(rows) && rows[0];
  if (!row) return { access: "paid", allowDownload: false };
  return {
    access: row.ebook_access === "account" ? "account" : "paid",
    allowDownload: row.ebook_allow_download === true,
  };
}
async function accessState(env, token, user, slug) {
  const cacheKey = token + "|" + slug;
  const hit = accessCache.get(cacheKey);
  if (hit && hit.until > Date.now()) return hit.state;
  /* Book toggles and paid entitlement in parallel, not sequential. */
  const pair = await Promise.all([
    bookAccess(env, token, slug),
    user ? entitled(env, token, slug) : Promise.resolve(false),
  ]);
  const cfg = pair[0];
  let entitledPaid = false;
  if (user) {
    entitledPaid = cfg.access === "account" ? true : pair[1];
    if (!entitledPaid && await isAdmin(env, token, user))
      entitledPaid = true;
  }
  const state = {
    access: cfg.access,
    allow_download: cfg.allowDownload,
    entitled: entitledPaid,
    can_read: !!user && entitledPaid,
    can_download: !!user && entitledPaid && cfg.allowDownload,
  };
  if (accessCache.size > 500) accessCache.clear();
  accessCache.set(cacheKey, { state, until: Date.now() + 60 * 1000 });
  return state;
}
function pdfResponse(obj, slug, disposition, cache, rangeInfo) {
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("Content-Type", "application/pdf");
  headers.set("Content-Disposition",
    disposition + '; filename="' + slug + '.pdf"');
  headers.set("Cache-Control", cache);
  headers.set("Accept-Ranges", "bytes");
  headers.set("X-Content-Type-Options", "nosniff");
  if (obj.httpEtag) headers.set("ETag", obj.httpEtag);
  if (rangeInfo) {
    headers.set("Content-Range",
      "bytes " + rangeInfo.start + "-" + rangeInfo.end + "/" + rangeInfo.total);
    headers.set("Content-Length", String(rangeInfo.end - rangeInfo.start + 1));
    return new Response(obj.body, { status: 206, headers });
  }
  if (obj.size) headers.set("Content-Length", String(obj.size));
  return new Response(obj.body, { headers });
}
function parseRange(header, total) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || "").trim());
  if (!m || (!m[1] && !m[2]) || !total) return null;
  let start, end;
  if (!m[1]) {
    const suffix = parseInt(m[2], 10);
    if (!(suffix > 0)) return null;
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] ? parseInt(m[2], 10) : total - 1;
  }
  if (!(start >= 0) || start >= total || end < start) return "unsatisfiable";
  end = Math.min(end, total - 1);
  /* Cap one slice at 1 MB, same as the main reader, so a read link
     can never pull the whole paid file in one response. */
  if (end - start + 1 > 1048576) end = start + 1048575;
  return { start, end, total };
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "";
  const slug = url.searchParams.get("slug") || "";
  if (!env || !env.PAID_EBOOKS)
    return json({ ok: false, error: "R2 binding PAID_EBOOKS set করা নেই। " +
      "Cloudflare Pages settings-এ R2 binding যোগ করুন।" }, 503);
  if (!validSlug(slug)) return json({ ok: false, error: "bad slug" }, 400);

  if (action === "preview" && request.method === "GET") {
    const obj = await env.PAID_EBOOKS.get("preview/" + slug + ".pdf");
    if (!obj) return json({ ok: false, error: "preview নেই" }, 404);
    return pdfResponse(obj, slug + "-preview", "inline",
      "public, max-age=86400");
  }

  const token = bearer(request);
  const user = await currentUser(env, token);
  if (action === "check" && request.method === "GET") {
    const st = await accessState(env, token, user, slug);
    return json(Object.assign({ ok: true, signed_in: !!user }, st));
  }
  if (!user) return json({ ok: false, error: "লগইন লাগবে" }, 401);

  if (action === "upload" && request.method === "POST") {
    if (!(await isAdmin(env, token, user)))
      return json({ ok: false, error: "অ্যাডমিন অনুমোদন নেই" }, 403);
    const kind = url.searchParams.get("kind") || "";
    if (kind !== "full" && kind !== "preview")
      return json({ ok: false, error: "bad kind" }, 400);
    const len = Number(request.headers.get("Content-Length") || 0);
    if (len > MAX_BYTES)
      return json({ ok: false, error: "PDF 100 MB-এর বেশি" }, 413);
    const buf = await request.arrayBuffer();
    if (!buf.byteLength || buf.byteLength > MAX_BYTES)
      return json({ ok: false, error: "PDF ফাঁকা বা 100 MB-এর বেশি" }, 413);
    const head = new TextDecoder().decode(buf.slice(0, 5));
    if (head !== "%PDF-")
      return json({ ok: false, error: "শুধু PDF দেওয়া যাবে" }, 400);
    const key = kind + "/" + slug + ".pdf";
    await env.PAID_EBOOKS.put(key, buf, {
      httpMetadata: { contentType: "application/pdf" },
    });
    return json({ ok: true, key, size: buf.byteLength });
  }

  if ((action === "read" || action === "download") &&
      request.method === "GET") {
    const st = await accessState(env, token, user, slug);
    if (!st.can_read)
      return json({ ok: false, error: st.access === "account"
        ? "অ্যাকাউন্টে লগইন করে পড়ুন"
        : "পেমেন্ট যাচাই হওয়া অর্ডারে এই বইটি নেই" }, 403);
    if (action === "download" && !st.can_download)
      return json({ ok: false, error:
        "ডাউনলোড বন্ধ। বইটি শুধু পড়া যাবে।" }, 403);
    const key = "full/" + slug + ".pdf";
    if (action === "read" && request.headers.get("Range")) {
      const head = await env.PAID_EBOOKS.head(key);
      if (!head) return json({ ok: false, error: "ফাইল পাওয়া যায়নি" }, 404);
      const range = parseRange(request.headers.get("Range"), head.size);
      if (range === "unsatisfiable")
        return new Response("Range not satisfiable", { status: 416,
          headers: { "Content-Range": "bytes */" + head.size,
                     "Cache-Control": "no-store" } });
      if (range) {
        const part = await env.PAID_EBOOKS.get(key, {
          range: { offset: range.start, length: range.end - range.start + 1 },
        });
        if (!part) return json({ ok: false, error: "ফাইল পাওয়া যায়নি" }, 404);
        return pdfResponse(part, slug, "inline", "private, no-store", range);
      }
    }
    const obj = await env.PAID_EBOOKS.get(key);
    if (!obj) return json({ ok: false, error: "ফাইল পাওয়া যায়নি" }, 404);
    return pdfResponse(obj, slug,
      action === "download" ? "attachment" : "inline",
      "private, no-store");
  }

  return json({ ok: false, error: "bad action" }, 400);
}
