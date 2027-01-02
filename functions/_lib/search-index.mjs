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
// Same Bangla->Latin map as the Apps Script backend, so a live row can be
// re-checked here with the transliteration the backend used to find it.
const BN_ROMAN = {"অ":"o","আ":"a","ই":"i","ঈ":"i","উ":"u","ঊ":"u","ঋ":"ri","এ":"e","ঐ":"oi","ও":"o","ঔ":"ou","ক":"k","খ":"kh","গ":"g","ঘ":"gh","ঙ":"ng","চ":"ch","ছ":"chh","জ":"j","ঝ":"jh","ঞ":"n","ট":"t","ঠ":"th","ড":"d","ঢ":"dh","ণ":"n","ত":"t","থ":"th","দ":"d","ধ":"dh","ন":"n","প":"p","ফ":"ph","ব":"b","ভ":"bh","ম":"m","য":"j","র":"r","ল":"l","শ":"sh","ষ":"sh","স":"s","হ":"h","ড়":"r","ঢ়":"rh","য়":"y","ৎ":"t","ং":"ng","ঃ":"h","ঁ":"n","া":"a","ি":"i","ী":"i","ু":"u","ূ":"u","ৃ":"ri","ে":"e","ৈ":"oi","ো":"o","ৌ":"ou","্":"","০":"0","১":"1","২":"2","৩":"3","৪":"4","৫":"5","৬":"6","৭":"7","৮":"8","৯":"9"};
export function romanizeSearch(value) {
  let out = "";
  for (const c of String(value || "")) {
    if (BN_ROMAN[c] !== undefined) out += BN_ROMAN[c];
    else if (/[a-zA-Z0-9]/.test(c)) out += c.toLowerCase();
    else out += " ";
  }
  return out.replace(/\s+/g, " ").trim();
}
function skeletonOf(roman) { return roman.replace(/[aeiou\s]/g, ""); }
// Verified real covers already on the site for titles whose search rows
// carry no cover (backend cover field is empty). Author-guarded, mirroring
// assets/most-searched.js TITLE_COVERS: a same-title book by another author
// never gets the cover. Ambiguity fails closed to the placeholder.
const LOCAL_COVERS = [
  { titles: ["উপন্যাস সমগ্র ৬","উপন্যাস সমগ্র ৬ষ্ঠ খণ্ড","উপন্যাস সমগ্র ষষ্ঠ খণ্ড","উপন্যাস সমগ্র 6"],
    authors: ["হুমায়ূন আহমেদ","হুমায়ুন আহমেদ"],
    cover: "/assets/covers/cover-upanyas-samagra-6-humayun-ahmed.jpg" },
  { titles: ["Tuesdays with Morrie"], authors: ["Mitch Albom","মিচ অ্যালবম"],
    cover: "/assets/covers/cover-tuesdays-with-morrie.jpg" },
  { titles: ["গোয়েন্দা গার্গী সমগ্র ৫","গোয়েন্দা গার্গী সমগ্র পঞ্চম খণ্ড","গোয়েন্দা গার্গী সমগ্র 5"],
    authors: ["তপন বন্দ্যোপাধ্যায়","তপন বন্দোপাধ্যায়","Tapan Bandyopadhyay","Tapan Bandopadhyay"],
    allowUnknownAuthor: true,
    cover: "/assets/covers/cover-goyenda-gargi-samagra-5.jpg" },
  { titles: ["বর্ণশিল্প রহস্য","বর্ণশিল্প রহস্য টিনটিন","বর্ণশিল্প রহস্য (টিনটিন)","টিনটিন বর্ণশিল্প রহস্য","দুঃসাহসী টিনটিন বর্ণশিল্প রহস্য","আলফা কলা ও টিনটিন"],
    authors: ["অ্যার্জে","এর্জে","হার্জ","Hergé","Herge","জর্জ রেমি","সুদীপ দেব"],
    allowUnknownAuthor: true,
    cover: "/assets/covers/cover-bornoshilpo-rohossho-tintin.jpg" },
  { titles: ["উপন্যাস সমগ্র ৬","উপন্যাস সমগ্র ৬ষ্ঠ খণ্ড","উপন্যাস সমগ্র ষষ্ঠ খণ্ড","উপন্যাস সমগ্র 6"],
    authors: ["রমাপদ চৌধুরী","রামপদ চৌধুরী","Ramapada Chowdhury","Ramapada Chaudhuri"],
    cover: "/assets/covers/cover-upanyas-samagra-6-ramapada-chowdhury.jpg" },
  { titles: ["IELTS Foundation Study Skills","IELTS Foundation Study Skills Academic","IELTS Foundation Study Skills (Academic)","IELTS Foundation Study Skills Second edition","IELTS Foundation Second Edition Study Skills Pack"],
    authors: ["Rachael Roberts","Jane Short","Joanne Gakonga","Andrew Preshous"],
    allowUnknownAuthor: true,
    cover: "/assets/covers/cover-ielts-foundation-study-skills-academic.jpg" },
  { titles: ["How to Deal with Difficult People"], authors: ["Gill Hasson"],
    cover: "/assets/covers/cover-how-to-deal-with-difficult-people-gill-hasson.jpg" },
  { titles: ["সাতকাহন"], authors: ["সমরেশ মজুমদার"],
    cover: "/assets/covers/cover-satkahon.jpg" },
  { titles: ["সাতগাঁর হাওয়াতাঁতিরা","সাতগাঁর হাওয়াতাতিরা"], authors: ["পরিমল ভট্টাচার্য"],
    cover: "/assets/covers/cover-satgar-hawatatira.jpg" },
  { titles: ["হুমায়ূন আহমেদ স্মারকগ্রন্থ","হুমায়ুন আহমেদ স্মারকগ্রন্থ"], authors: ["মফিজ ইমাম মিলন"],
    cover: "/assets/covers/cover-humayun-ahmed-smarokgrontho-mofiz-imam-milon.jpg" }
];
function rowTitleAuthor(name, folder) {
  const filename = String(name || "").replace(/\.[^.]+$/, "").replace(/_/g, " ");
  const pieces = filename.split(/\s+[-–—]\s+/);
  const title = pieces[0]
    .replace(/\s*\([০-৯0-9]{4}\)\s*$/, "")
    .replace(/\s*\((?:খণ্ড|খন্ড|পর্ব|ভাগ|Part|Vol\.?|Volume)\s*[০-৯0-9]+\)\s*$/i, "")
    .trim();
  while (pieces.length > 1 && VOLUME.test(pieces[pieces.length - 1])) pieces.pop();
  let author = pieces.length > 1
    ? pieces[pieces.length - 1].replace(/\([০-৯0-9]{4}\)\s*$/, "").trim() : "";
  if (!author || author.length > 60 || NON_WRITER.has(author)) {
    const folders = String(folder || "").split("/");
    author = (folders[folders.length - 1] || "").trim();
    if (NON_WRITER.has(author)) author = "";
  }
  return { title, author, filename };
}
function authorMatches(want, got) {
  const w = normalizeSearch(want), g = normalizeSearch(got);
  if (!w || !g) return false;
  if (w === g) return true;
  const wt = w.split(" "), gt = g.split(" ");
  return wt.length > 1 && gt.length > 1 &&
    wt[0] === gt[0] && wt[wt.length - 1] === gt[gt.length - 1];
}
export function localCoverFor(name, folder) {
  const { title, author } = rowTitleAuthor(name, folder);
  const titleKey = normalizeSearch(title);
  if (!titleKey) return "";
  let found = "";
  for (const entry of LOCAL_COVERS) {
    if (!entry.titles.some(t => normalizeSearch(t) === titleKey)) continue;
    const known = author && !/^(unknown|অজানা)$/i.test(author.trim());
    if (known && !entry.authors.some(a => authorMatches(a, author))) continue;
    if (!known && !entry.allowUnknownAuthor) continue;
    if (found && found !== entry.cover) return ""; // ambiguous: placeholder
    found = entry.cover;
  }
  return found;
}
export function fillCover(row) {
  if (row && !row.cover) {
    const cover = localCoverFor(row.name, row.folder);
    if (cover) row.cover = cover;
  }
  return row;
}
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
// Bot protection (1 Jan 2027) strips file tokens from guest catalogue
// answers, and the Pages build fetches that guest catalogue. Accept the
// guest-safe name-only link too, or every row is dropped and the search
// shards deploy empty. The name link carries no token; reading still
// resolves the real link after login.
function bookLink(value, name) {
  const token = opaqueLink(value, "/api/book");
  if (token) return token;
  if (typeof value !== "string" || value.length > 1600) return "";
  const url = new URL(value, "https://boi-aranya.pages.dev");
  if (url.pathname !== "/api/book" || url.searchParams.get("t")) return "";
  return url.searchParams.get("name") === name ? value : "";
}
function describe(row, authors) {
  const name = upTo(row?.name, 500);
  if (!/\.(pdf|epub|mobi)$/i.test(name) || /telegra\.ph/i.test(name)) return null;
  const folder = upTo(row.folder, 650);
  const read = bookLink(row.read, name);
  const download = bookLink(row.dl, name);
  if (!read || !download) return null; // invalid links remain live-search only
  const cover = opaqueLink(row.cover, "/api/cover") || localCoverFor(name, folder);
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
  const nameOnlyDownload = "/api/book?dl=1" + suffix;
  const packedDownload =
    (readBase !== read && download === usualDownload) ||
    (read === "/api/book?name=" + encodeURIComponent(name) &&
      download === nameOnlyDownload) ? "" : download;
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
      const dl = packedDownload || (Array.isArray(packedRead)
        ? packedRead[0] + "&dl=1" + suffix
        : "/api/book?dl=1&name=" + encodeURIComponent(name));
      // Shards built before a local cover existed carry cover:"";
      // fill at serve time so existing indexes heal without a rebuild.
      out.push(fillCover({ name, folder, read, dl, cover }));
    }
    if (out.length === (suggest ? SUGGEST_LIMIT : SEARCH_LIMIT)) break;
  }
  return out;
}

// --- Live-result relevance -------------------------------------------------
// The Apps Script backend matches a consonant skeleton across the whole
// name+folder string, so সাতকাহন (skeleton stkhn) also matched
// মিস মার্পেল সমগ্র - আগাথা ক্রিস্টি - খণ্ড ২ (…kriSTi KHND… crosses a word
// boundary). A row is relevant only when every query token matches inside
// one field token: literally, by known alias, by romanization, or by a
// skeleton contained in that single token (পথের পাঁচালী ~ pather panchali).
function queryVariants(query) {
  const normalized = normalizeSearch(query);
  const variants = new Set([normalized]);
  for (const [bn, ...aliases] of TITLE_ALIASES) {
    const native = normalizeSearch(bn);
    for (const alias of aliases) {
      if (normalized === alias) variants.add(native);
      else if (normalized.startsWith(alias + " ") || normalized.endsWith(" " + alias))
        variants.add(normalized.replace(alias, native));
      if (normalized === native) variants.add(alias);
      else if (normalized.startsWith(native + " ") || normalized.endsWith(" " + native))
        variants.add(normalized.replace(native, alias));
    }
  }
  return [...variants].filter(Boolean).map(v => {
    const tokens = v.split(" ").filter(Boolean);
    // Short particles/initials (এর, J, K) must not veto an otherwise
    // exact match; volume digits stay because খণ্ড ২ ≠ খণ্ড ১.
    const strong = tokens.filter(t => t.length >= 3 || /^\d+$/.test(t));
    return strong.length ? strong : tokens;
  });
}
function tokenMatches(queryToken, fieldToken) {
  if (!queryToken || !fieldToken) return false;
  if (fieldToken === queryToken) return true;
  if (queryToken.length >= 3 &&
      (fieldToken.startsWith(queryToken) || fieldToken.includes(queryToken) ||
       (fieldToken.length >= 3 && queryToken.startsWith(fieldToken)))) return true;
  const qRom = romanizeSearch(queryToken), fRom = romanizeSearch(fieldToken);
  if (qRom.length >= 3 && fRom &&
      (fRom === qRom || fRom.startsWith(qRom) || fRom.includes(qRom) ||
       (fRom.length >= 3 && qRom.startsWith(fRom)))) return true;
  const qSkel = skeletonOf(qRom), fSkel = skeletonOf(fRom);
  return qSkel.length >= 3 && fSkel.length >= 3 &&
    (fSkel === qSkel || fSkel.startsWith(qSkel) || fSkel.includes(qSkel));
}
function allTokensMatch(queryTokens, fieldTokens) {
  return queryTokens.length > 0 &&
    queryTokens.every(qt => fieldTokens.some(ft => tokenMatches(qt, ft)));
}
export function relevanceScore(row, query) {
  const variants = queryVariants(query);
  if (!variants.length || !row) return 0;
  const { title, author, filename } = rowTitleAuthor(row.name, row.folder);
  const titleKey = normalizeSearch(title);
  const authorKey = normalizeSearch(author);
  const titleTokens = queryTerms(titleKey);
  const authorTokens = queryTerms(authorKey);
  const fileTokens = queryTerms(normalizeSearch(filename));
  const folderTokens = queryTerms(normalizeSearch(row.folder));
  let best = 0;
  for (const tokens of variants) {
    const phrase = tokens.join(" ");
    if (titleKey === phrase) best = Math.max(best, 1000);
    else if (titleKey.startsWith(phrase + " ")) best = Math.max(best, 920);
    else if ((" " + titleKey + " ").includes(" " + phrase + " ")) best = Math.max(best, 860);
    else if (titleKey.startsWith(phrase)) best = Math.max(best, 820);
    else if (allTokensMatch(tokens, titleTokens)) best = Math.max(best, 760);
    else if (authorKey === phrase) best = Math.max(best, 700);
    else if (allTokensMatch(tokens, authorTokens)) best = Math.max(best, 640);
    else if (allTokensMatch(tokens, fileTokens)) best = Math.max(best, 560);
    else if (allTokensMatch(tokens, folderTokens)) best = Math.max(best, 460);
    else if (allTokensMatch(tokens, [...fileTokens, ...folderTokens]))
      best = Math.max(best, 380);
  }
  return best;
}
export function isRelevantRow(row, query) {
  return relevanceScore(row, query) > 0;
}
// Exact title first, then the relevance tiers above; input order is the
// tie-break so the index/backend ordering survives inside a tier.
export function rankSearchRows(rows, query) {
  return (rows || []).map((row, i) => ({ row, i, score: relevanceScore(row, query) }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(entry => entry.row);
}
// One response, one count: live rows win on overlap (freshest links) but
// never lose a cover the indexed copy had; skeleton-only live rows drop.
export function mergeSearchRows(live, indexed, query) {
  const byKey = new Map();
  const key = row => JSON.stringify([row.folder || "", row.name || ""]);
  for (const row of indexed || []) byKey.set(key(row), fillCover({ ...row }));
  for (const row of live || []) {
    if (!isRelevantRow(row, query)) continue;
    const k = key(row);
    const prior = byKey.get(k);
    const merged = { ...row };
    if (!merged.cover && prior && prior.cover) merged.cover = prior.cover;
    fillCover(merged);
    byKey.set(k, merged);
  }
  return rankSearchRows([...byKey.values()], query);
}
