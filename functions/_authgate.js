// Boi Aranya — login gate for book files (2026-12-29, owner order).
// Guest search/preview/shop stay public; opening a PDF/EPUB/MOBI to
// read or downloading one requires the shared Supabase account.
// The browser sends the session access token as a Bearer header;
// it is verified against Supabase Auth here, server-side, so a
// pasted /api/book or /api/openlibrary-download link without a
// login gets 401 instead of the file. Verified tokens are cached
// per isolate for 15 minutes so PDF range reads do not call
// Supabase on every chunk.
const SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
// Publishable key (public by design, same one shipped in the site JS).
const PUBLISHABLE = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
const cache = new Map(); // token -> verified-until ms

export function loginRequired() {
  return new Response(
    JSON.stringify({ ok: false, error: "login_required",
      message: "বইটি পড়তে বা ডাউনলোড করতে লগইন করুন।" }),
    { status: 401,
      headers: { "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "WWW-Authenticate": "Bearer" } });
}

export async function isLoggedIn(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  if (!m) return false;
  const token = m[1].trim();
  if (!token || token.length > 4096) return false;
  const until = cache.get(token) || 0;
  if (until > Date.now()) return true;
  try {
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const kill = ctl ? setTimeout(() => ctl.abort(), 4000) : null;
    const r = await fetch(SUPABASE_URL + "/auth/v1/user", {
      signal: ctl ? ctl.signal : undefined,
      headers: {
        apikey: (env && env.SHOP_SUPABASE_PUBLISHABLE_KEY) || PUBLISHABLE,
        Authorization: "Bearer " + token,
      },
    });
    if (kill) clearTimeout(kill);
    if (!r.ok) { cache.delete(token); return false; }
    const u = await r.json().catch(() => null);
    if (!u || !u.email) return false;
    if (cache.size > 500) cache.clear();
    cache.set(token, Date.now() + 15 * 60 * 1000);
    return true;
  } catch (e) {
    // Supabase unreachable: fail closed for files (spam gate), the
    // public site/search/shop are unaffected.
    return false;
  }
}
