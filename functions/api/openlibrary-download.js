// Boi Aranya — Open Library download proxy.
// Streams a public-domain file from Internet Archive through our own
// domain so ডাউনলোড never navigates to archive.org. Allowlist: only
// archive.org/download/<identifier>/<file> constructed here from a
// validated identifier + filename; no arbitrary URL proxying.
import { isLoggedIn, loginRequired } from "../_authgate.js";

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

// Site download-off setting, same source as local books: accounts
// backend public POST {action:"getBlocked"} -> {blocked, rules}.
// Admin "সব বইয়ের ডাউনলোড বন্ধ" is a {type:"all"} rule; author
// rules match the author name the card sends. Attachment downloads
// are refused server-side when blocked; inline reader (?inline=1)
// is never blocked, exactly like local books.
const ACCOUNTS_ENDPOINT = "https://script.google.com/macros/s/AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-20L_ulW9UzFf7xST6MQ/exec";
let rulesCache = null; // {rules, at} per isolate, 60s
function authorKey(a) {
  return String(a || "").toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).sort().join(" ");
}
export function downloadBlocked(rules, author) {
  const ak = authorKey(author);
  return (rules || []).some((ru) => {
    if (!ru) return false;
    if (ru.type === "all") return true;
    if (ru.type === "author" && ak && authorKey(ru.value) === ak) return true;
    return false;
  });
}
async function fetchBlockRules() {
  if (rulesCache && Date.now() - rulesCache.at < 60000) return rulesCache.rules;
  try {
    const ctl = new AbortController();
    const kill = setTimeout(() => ctl.abort(), 4000);
    const r = await fetch(ACCOUNTS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "getBlocked" }),
      signal: ctl.signal,
    });
    clearTimeout(kill);
    const j = await r.json();
    if (j && j.ok && Array.isArray(j.rules)) {
      rulesCache = { rules: j.rules, at: Date.now() };
      return j.rules;
    }
  } catch (e) { /* fall through to stale cache */ }
  // State unreadable: use last known rules if any, else allow
  // (reader/downloads must not break site-wide on backend hiccup;
  // a known block is never dropped by a failed refresh).
  return rulesCache ? rulesCache.rules : [];
}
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
  // Login gate (2026-12-29): inline reading and downloads of
  // external books require the shared account, same as own books.
  if (!(await isLoggedIn(req, context.env))) return loginRequired();
  const url = new URL(req.url);
  const id = url.searchParams.get("id") || "";
  const file = url.searchParams.get("file") || "";
  if (!ID_RE.test(id)) return bad("Invalid book id");
  const segments = file.split("/").filter(Boolean);
  if (!segments.length || segments.some((s) => s === "." || s === ".." || /[\x00-\x1f\x7f\\]/.test(s))) {
    return bad("Invalid file");
  }
  if (!EXT_RE.test(segments[segments.length - 1])) return bad("Unsupported file type");

  // Download-off check before any upstream fetch. Inline reader
  // requests skip it so reading keeps working while downloads off.
  // inline=1 counts only for the site's own reader, which sends a byte
  // range (PDF) or X-Boi-Reader (EPUB/MOBI). A pasted link sends neither.
  const readerRequest = url.searchParams.get("inline") === "1" &&
    (/^bytes=\d+-\d*$/.test(req.headers.get("Range") || "") || req.headers.get("X-Boi-Reader") === "1");
  if (!readerRequest) {
    const rules = await fetchBlockRules();
    if (downloadBlocked(rules, url.searchParams.get("author") || "")) {
      return bad("ডাউনলোড বন্ধ আছে", 403);
    }
  }

  const headers = { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" };
  const range = req.headers.get("Range");
  if (range) headers["Range"] = range;
  const fileUrl = (segs) => "https://archive.org/download/" + encodeURIComponent(id) +
    "/" + segs.map(encodeURIComponent).join("/");
  async function tryFetch(segs) {
    // archive.org 302s to ia*.us/eu.archive.org; follow it. Retry once
    // on transient 429/502/503 (their download nodes flap), and if a
    // HEAD is refused, fall back to GET.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch(fileUrl(segs), { method: req.method, headers, redirect: "follow" });
        if (r.ok || r.status === 206) return r;
        if (req.method === "HEAD" && (r.status === 403 || r.status === 405)) {
          const g = await fetch(fileUrl(segs), { method: "GET", headers, redirect: "follow" });
          if (g.ok || g.status === 206) return g;
        }
        if (![429, 502, 503].includes(r.status) || attempt === 1) return r;
      } catch (e) {
        if (attempt === 1) return null;
      }
    }
    return null;
  }
  let up = await tryFetch(segments);
  if (!up || (!up.ok && up.status !== 206)) {
    // Guessed/stale filename (e.g. <id>.pdf when the real file is
    // named differently): resolve the actual file from metadata.
    try {
      const m = await fetch("https://archive.org/metadata/" + encodeURIComponent(id), { headers });
      if (m.ok) {
        const md = await m.json();
        const ext = (segments[segments.length - 1].match(EXT_RE) || [".pdf"])[0].toLowerCase();
        const files = (md.files || []).map((f) => f.name || "")
          .filter((n) => n.toLowerCase().endsWith(ext));
        const pick = files.find((n) => !/_text\.pdf$/i.test(n)) || files[0];
        if (pick && pick !== segments.join("/")) {
          const retry = await tryFetch(pick.split("/"));
          if (retry && (retry.ok || retry.status === 206)) up = retry;
        }
      }
    } catch (e) { /* fall through to error below */ }
  }
  if (!up || (!up.ok && up.status !== 206)) return bad("Download temporarily unavailable", 502);

  const filename = safeFilename(url.searchParams.get("name"), segments[segments.length - 1]);
  // ?inline=1 serves the file for the site's own reader (PDF.js range
  // fetches) instead of as a download; same allowlist either way.
  const inline = url.searchParams.get("inline") === "1";
  const ext = filename.split(".").pop().toLowerCase();
  const mime = { pdf: "application/pdf", epub: "application/epub+zip", mobi: "application/x-mobipocket-ebook" }[ext];
  const out = new Headers();
  out.set("Content-Type", mime || up.headers.get("Content-Type") || "application/octet-stream");
  out.set("Content-Disposition",
    (inline ? "inline" : "attachment") + "; filename=\"" +
    filename.replace(/[^\x20-\x7e]+/g, "_").replace(/"/g, "") +
    "\"; filename*=UTF-8''" + encodeURIComponent(filename));
  for (const h of ["Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
    const v = up.headers.get(h);
    if (v) out.set(h, v);
  }
  if (!out.has("Accept-Ranges")) out.set("Accept-Ranges", "bytes");
  out.set("Cache-Control", "private, max-age=86400");
  return new Response(req.method === "HEAD" ? null : up.body, { status: up.status, headers: out });
}
