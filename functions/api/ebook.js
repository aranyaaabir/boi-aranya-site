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
//   GET  /api/ebook?action=check&slug=<slug>     (buyer token -> entitled?)
//   GET  /api/ebook?action=download&slug=<slug>  (buyer token, verified
//        paid order containing the volume or its series bundle)
const SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
const OWNER_EMAILS = ["itsmbillah@gmail.com", "aranyaaabir@gmail.com",
  "boiaranyabd@gmail.com"];
const MAX_BYTES = 100 * 1024 * 1024;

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
  const r = await supa(env, "/auth/v1/user", token);
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u && u.id ? u : null;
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
function pdfResponse(obj, slug, disposition, cache) {
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("Content-Type", "application/pdf");
  headers.set("Content-Disposition",
    disposition + '; filename="' + slug + '.pdf"');
  headers.set("Cache-Control", cache);
  headers.set("X-Content-Type-Options", "nosniff");
  if (obj.httpEtag) headers.set("ETag", obj.httpEtag);
  return new Response(obj.body, { headers });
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

  if (action === "check" && request.method === "GET") {
    return json({ ok: true, entitled: await entitled(env, token, slug) });
  }

  if (action === "download" && request.method === "GET") {
    if (!(await entitled(env, token, slug)))
      return json({ ok: false, error:
        "পেমেন্ট যাচাই হওয়া অর্ডারে এই বইটি নেই" }, 403);
    const obj = await env.PAID_EBOOKS.get("full/" + slug + ".pdf");
    if (!obj) return json({ ok: false, error: "ফাইল পাওয়া যায়নি" }, 404);
    return pdfResponse(obj, slug, "attachment", "private, no-store");
  }

  return json({ ok: false, error: "bad action" }, 400);
}
