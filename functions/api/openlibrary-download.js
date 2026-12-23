// Boi Aranya — Open Library download proxy.
// Streams a public-domain file from Internet Archive through our own
// domain so ডাউনলোড never navigates to archive.org. Allowlist: only
// archive.org/download/<identifier>/<file> constructed here from a
// validated identifier + filename; no arbitrary URL proxying.
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;
const EXT_RE = /\.(pdf|epub|mobi)$/i;

function bad(msg, status) {
  return new Response(msg, { status: status || 400, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

function safeFilename(name, file) {
  const ext = (file.match(EXT_RE) || [".pdf"])[0].toLowerCase();
  let base = String(name || "")
    .replace(/[\x00-\x1f\x7f\\/:*?"<>|]+/g, " ")
    .replace(/\.(pdf|epub|mobi)$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (!base) base = file.split("/").pop().replace(EXT_RE, "") || "book";
  return base + ext;
}

export async function onRequest(context) {
  const req = context.request;
  if (req.method !== "GET" && req.method !== "HEAD") return bad("Method not allowed", 405);
  const url = new URL(req.url);
  const id = url.searchParams.get("id") || "";
  const file = url.searchParams.get("file") || "";
  if (!ID_RE.test(id)) return bad("Invalid book id");
  const segments = file.split("/").filter(Boolean);
  if (!segments.length || segments.some((s) => s === "." || s === ".." || /[\x00-\x1f\x7f\\]/.test(s))) {
    return bad("Invalid file");
  }
  if (!EXT_RE.test(segments[segments.length - 1])) return bad("Unsupported file type");

  const upstreamUrl = "https://archive.org/download/" + encodeURIComponent(id) +
    "/" + segments.map(encodeURIComponent).join("/");
  const headers = { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" };
  const range = req.headers.get("Range");
  if (range) headers["Range"] = range;

  let up;
  try {
    up = await fetch(upstreamUrl, { method: req.method, headers, redirect: "follow" });
  } catch (e) {
    return bad("Download temporarily unavailable", 502);
  }
  if (!up.ok && up.status !== 206) return bad("Download temporarily unavailable", 502);

  const filename = safeFilename(url.searchParams.get("name"), segments[segments.length - 1]);
  const out = new Headers();
  out.set("Content-Type", up.headers.get("Content-Type") || "application/octet-stream");
  out.set("Content-Disposition",
    "attachment; filename=\"" + filename.replace(/[^\x20-\x7e]+/g, "_").replace(/"/g, "") +
    "\"; filename*=UTF-8''" + encodeURIComponent(filename));
  for (const h of ["Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
    const v = up.headers.get(h);
    if (v) out.set(h, v);
  }
  out.set("Cache-Control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400");
  return new Response(req.method === "HEAD" ? null : up.body, { status: up.status, headers: out });
}
