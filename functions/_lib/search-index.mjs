// Shared by the catalogue build and Pages Functions. No request/crypto dependencies.
export const SEARCH_INDEX_VERSION = 1;
export const SEARCH_SHARDS = 96;
export const MAX_SHARD_BYTES = 2 * 1024 * 1024;
export const SEARCH_LIMIT = 80;
export const SUGGEST_LIMIT = 6;
const TITLE_ALIASES = [
  ["সাতকাহন", "satkahon", "shatkahon"], ["টিনটিন", "tintin"],
  ["ফেলুদা", "feluda"], ["শার্লক হোমস", "sherlock holmes"]
];
const NON_WRITER = new Set(["উপন্যাস","ছোটগল্প","কবিতা","গোয়েন্দা","গোয়েন্দা ও থ্রিলার","শিশু ও কিশোর","জীবনী","প্রবন্ধ ও নন-ফিকশন","নন-ফিকশন","আত্মউন্নয়ন","ইতিহাস","ধর্ম","Islamic","Novel","Short Story","Poetry","Mystery & Thriller","Children & Young Adult","Biography","Non-fiction","Self-development","History","Religion","IELTS","BCS","EPUB","Others","সংকলন","সিরিজ","কাগজপত্র"]);
const VOLUME = /^(খণ্ড|খন্ড|পর্ব|ভাগ|Part|Vol\.?|Volume)([\s,–-]|$).*?[০-৯0-9IVX]/i;
export function normalizeSearch(value) {
  return String(value || "").normalize("NFKC").toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, "").replace(/[০-৯]/g, n => String(n.charCodeAt(0) - 2534))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}
export function shardFor(term) {
  const [a, b] = Array.from(term);
  if (!b) return -1;
  return (a.codePointAt(0) * 31 + b.codePointAt(0)) % SEARCH_SHARDS;
}
function authorKey(value) {
  return normalizeSearch(value).replace(/ /g, "");
}
function queryTerms(q) {
  return normalizeSearch(q).split(" ").filter(Boolean);
}
export function searchBucket(query) {
  const terms = queryTerms(query);
  // Start with the most discriminating available token; it always has a
  // posting when every term matched, including a short initial such as J. K.
  let lead = "";
  for (const term of terms) if (term.length > lead.length) lead = term;
  return shardFor(lead);
}
function upTo(value, n) { return typeof value === "string" ? value.trim().slice(0, n) : ""; }
function opaqueLink(value, endpoint) {
  if (typeof value !== "string" || value.length > 1600 || !value.startsWith(endpoint + "?")) return "";
  const url = new URL(value, "https://boi-aranya.pages.dev");
  return url.pathname === endpoint && url.searchParams.get("t") ? value : "";
}
function describe(row, authors) {
  const name = upTo(row?.name, 500);
  if (!/\.(pdf|epub|mobi)$/i.test(name) || /telegra\.ph/i.test(name)) return null;
  const folder = upTo(row.folder, 650);
  const read = opaqueLink(row.read, "/api/book");
  const download = opaqueLink(row.dl, "/api/book");
  if (!read || !download) return null; // invalid links remain live-search only
  const cover = opaqueLink(row.cover, "/api/cover");
  const filename = name.replace(/\.[^.]+$/, "").replace(/_/g, " ");
  const pieces = filename.split(/\s+[-–—]\s+/);
  const title = pieces[0].replace(/\s*\([০-৯0-9]{4}\)\s*$/, "").trim();
  while (pieces.length > 1 && VOLUME.test(pieces[pieces.length - 1])) pieces.pop();
  let author = pieces.length > 1 ? pieces[pieces.length - 1].replace(/\([০-৯0-9]{4}\)\s*$/, "").replace(/\s+boimate\s+com\s*$/i, "").trim() : "";
  if (!author || author.length > 60 || NON_WRITER.has(author)) {
    const folders = folder.split("/");
    const writer = (folders[3] || folders[2] || "").trim();
    const segments = writer.split(/\s+[-–—]\s+/);
    while (segments.length > 1 && VOLUME.test(segments[segments.length - 1])) segments.pop();
    author = NON_WRITER.has(writer) ? "" : segments[segments.length - 1].trim();
  }
  const names = authors.get(authorKey(author)) || [author];
  const titleKey = normalizeSearch(title);
  const t = [titleKey];
  for (const [bn, ...aliases] of TITLE_ALIASES) {
    const native = normalizeSearch(bn);
    if (titleKey === native || titleKey.startsWith(native + " ") || titleKey.includes(" " + native)) {
      for (const alias of aliases) t.push(titleKey.replace(native, alias));
    }
  }
  const a = [...new Set(names.map(normalizeSearch).filter(Boolean))];
  const aux = normalizeSearch(filename);
  // The usual read/download URLs share an encoded filename. Elide repeated
  // pieces only when exact round-trip equality preserves the existing links.
  const suffix = "&name=" + encodeURIComponent(name);
  const readBase = read.endsWith(suffix) ? read.slice(0, -suffix.length) : read;
  const packedRead = readBase !== read ? [readBase] : read;
  const usualDownload = readBase + "&dl=1" + suffix;
  const packedDownload = readBase !== read && download === usualDownload ? "" : download;
  return [name, folder, packedRead, packedDownload, cover, title, names[0] || "", t, a, aux];
}

export function buildSearchShards(rows, authorPairs) {
  const canonical = new Map();
  for (const [primary, alias] of authorPairs) {
    if (!canonical.has(primary)) canonical.set(primary, new Set([primary]));
    canonical.get(primary).add(alias);
  }
  const aliases = new Map();
  for (const values of canonical.values()) {
    const arr = [...values];
    for (const value of values) aliases.set(authorKey(value), arr);
  }
  const shards = Array.from({length: SEARCH_SHARDS}, () => []);
  let count = 0;
  for (const row of rows) {
    const entry = describe(row, aliases);
    if (!entry) continue;
    const [, , , , , , , titles, names, aux] = entry;
    const buckets = new Set([...titles, ...names, aux].flatMap(queryTerms).map(shardFor));
    buckets.delete(-1);
    if (!buckets.size) continue;
    count++;
    for (const bucket of buckets) shards[bucket].push(entry);
  }
  return {count, shards};
}

function scoreFields(fields, query, tokens, points) {
  let score = 0;
  for (const field of fields) {
    const withSpaces = " " + field;
    if (field === query) score = Math.max(score, points + 40);
    else if (field.startsWith(query + " ")) score = Math.max(score, points + 25);
    else if (field.startsWith(query)) score = Math.max(score, points + 20);
    else if (withSpaces.includes(" " + query + " ") || withSpaces.endsWith(" " + query)) score = Math.max(score, points + 12);
    else if (withSpaces.includes(" " + query)) score = Math.max(score, points + 8);
    else if (tokens.every(token => withSpaces.includes(" " + token))) score = Math.max(score, points);
  }
  return score;
}
export function searchShard(rows, query, suggest = false, candidates = false) {
  const normalized = normalizeSearch(query);
  const tokens = queryTerms(normalized);
  if (!tokens.length) return [];
  const scored = [];
  for (let i = 0; i < rows.length; i++) {
    const [, , , , , title, author, titles, names, aux] = rows[i];
    const titleScore = scoreFields(titles, normalized, tokens, 115);
    const authorScore = scoreFields(names, normalized, tokens, 105);
    if (!suggest) {
      const score = Math.max(titleScore, authorScore, scoreFields([aux], normalized, tokens, 20));
      if (score) scored.push({score, i});
    } else {
      if (titleScore && title) scored.push({score: titleScore, i, text: title, detail: author, kind: "title"});
      // Author suggestions are distinct from titles and search the full author name.
      if (authorScore && author) scored.push({score: authorScore, i, text: author, detail: "", kind: "author"});
    }
  }
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  const seen = new Set();
  const out = [];
  for (const match of scored) {
    const [name, folder, packedRead, packedDownload, cover] = rows[match.i];
    const key = suggest ? match.kind + "|" + normalizeSearch(match.text) : name + "\n" + folder;
    if (seen.has(key)) continue;
    seen.add(key);
    if (candidates) out.push(rows[match.i]);
    else if (suggest) out.push({ text: match.text, detail: match.detail, kind: match.kind });
    else {
      const suffix = Array.isArray(packedRead) ? "&name=" + encodeURIComponent(name) : "";
      const read = Array.isArray(packedRead) ? packedRead[0] + suffix : packedRead;
      const dl = packedDownload || packedRead[0] + "&dl=1" + suffix;
      out.push({ name, folder, read, dl, cover });
    }
    if (out.length === (suggest ? SUGGEST_LIMIT : SEARCH_LIMIT)) break;
  }
  return out;
}
