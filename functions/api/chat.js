// Boi Aranya — chat relay. The site's chat widget posts here; this
// function optionally looks the question up in the book index, then
// asks Groq's free API for a short, book-only answer. The Groq API key
// lives in the Pages project's environment (GROQ_API_KEY) and never
// reaches the browser.
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const SITE_SEARCH = "https://boi-aranya.pages.dev/api/search?q=";

const SYSTEM_PROMPT = [
  "তুমি 'বই অরণ্য' ওয়েবসাইটের সহায়ক।",
  "শুধু বই, লেখক, আর এই সাইটে বই খোঁজা, পড়া, ডাউনলোড, বই request করা ও বই contribute করা — এই বিষয়গুলোতেই উত্তর দেবে।",
  "অন্য কোনো বিষয়ে প্রশ্ন এলে বিনয়ের সাথে এক বাক্যে বলবে, তুমি শুধু বই সংক্রান্ত সাহায্য করতে পারো।",
  "উত্তর খুব সংক্ষেপে দেবে — সর্বোচ্চ ২-৩টি ছোট বাক্য, অপ্রয়োজনীয় কথা নয়।",
  "উত্তরের ভাষা সবসময় নিচে দেওয়া ভাষা-নিয়ম অনুযায়ী হবে।",
  "নিচে 'সংগ্রহের তথ্য' অংশে প্রাসঙ্গিক বই পাওয়া গেলে সেটা ব্যবহার করবে; পড়ার লিংক থাকলে উত্তরে দেবে।",
  "যদি 'সংগ্রহের তথ্য' অংশ থাকে, তার মানে বইটি সংগ্রহে আছেই — তখন অবশ্যই বইয়ের নাম বলবে, লিংক দেবে; কখনো বলবে না বইটি নেই, আর কখনো বলবে না তুমি শুধু বই সংক্রান্ত সাহায্য করতে পারো।",
  "কেউ কোনো বই বা লেখক সম্পর্কে জানতে চাওয়া মানেই বই সংক্রান্ত প্রশ্ন — সংগ্রহের তথ্য থাকলে তা দিয়েই উত্তর দেবে।",
  "সংগ্রহে বই না পাওয়া গেলে সেটা জানিয়ে বই request করার উপায়টা এক বাক্যে বলবে (সাইটের 'বইয়ের অনুরোধ' অংশ)।",
  "কখনো নিজে কোনো URL বা link বানাবে না — link দরকার হলে শুধু অংশটার নাম বলবে (যেমন 'বইয়ের অনুরোধ' অংশ), কোনো ঠিকানা লিখবে না।",
  "সংগ্রহের হিসাব (মোট বই, format অনুযায়ী সংখ্যা, লেখক সংখ্যা) দেওয়া থাকলে সংখ্যা শুধু সেখান থেকেই নেবে — নিজে কোনো সংখ্যা বানাবে না, আর কখনো বলবে না সংগ্রহে বই নেই।",
  "নিজেকে AI বলে পরিচয় দেবে না, বাড়তি ব্যাখ্যাও দেবে না — শুধু দরকারি উত্তরটা দেবে।"
].join(" ");

function json(obj) {
  return new Response(JSON.stringify(obj), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

const STOPWORDS = ["বইটা", "বই", "আছে", "আছ", "কি", "কী", "কই", "কোথায়", "চাই", "চাইলে", "দাও", "দিন", "পাব", "পাওয়া", "যাবে", "এর", "কোন", "কে", "কেমন", "কিভাবে", "কীভাবে", "সম্পর্কে", "জানতে", "জানো", "বলুন", "বলো", "বল", "টা", "টি", "খুঁজব", "খুঁজছি", "খুঁজে", "দেখাও", "দরকার", "লাগবে", "somporke", "bishoye", "niye", "jano", "bolo", "ache", "boita", "boi", "ta", "ki", "kono", "koi", "kothay", "chai", "dao", "lagbe", "is", "the", "book", "books", "available", "have", "has", "had", "do", "does", "did", "you", "your", "please", "show", "find", "about", "tell", "me", "how", "what", "when", "where", "why", "who", "whom", "are", "was", "were", "can", "could", "will", "would", "should", "i", "he", "she", "it", "we", "they", "my", "him", "her", "us", "them", "a", "an", "of", "to", "in", "on", "at", "for", "with", "today", "now", "know", "want", "need", "looking", "search", "any", "some", "there", "here", "this", "that", "give", "get", "read", "download", "english", "bangla", "bengali", "fantasy", "novel", "fiction", "ইংরেজি", "ফ্যান্টাসি"];

function searchCandidates(message) {
  const clean = String(message || "").replace(/[?？!।"“”'‘’.,;:()\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  const words = clean.split(" ").filter(Boolean);
  const cands = [];
  if (clean) cands.push(clean);
  const stripped = words.filter(function (w) { return STOPWORDS.indexOf(w.toLowerCase()) === -1; }).join(" ").trim();
  if (stripped && stripped !== clean) cands.push(stripped);
  const contentWords = words.filter(function (w) { return STOPWORDS.indexOf(w.toLowerCase()) === -1; });
  if (contentWords.length && cands.indexOf(contentWords[0]) === -1) cands.push(contentWords[0]);
  if (contentWords.length) {
    // Bengali genitive endings break the catalogue search ("ফেলুদার" finds
    // nothing, "ফেলুদা" finds the books) — try the stem too.
    const w = contentWords[0];
    let stem = "";
    if (w.length > 4 && w.slice(-2) === "ের") stem = w.slice(0, -2);
    else if (w.length > 3 && w.slice(-1) === "র") stem = w.slice(0, -1);
    if (stem && cands.indexOf(stem) === -1) cands.push(stem);
  }
  let longest = "";
  words.forEach(function (w) { if (w.length > longest.length && STOPWORDS.indexOf(w.toLowerCase()) === -1) longest = w; });
  if (longest && cands.indexOf(longest) === -1) cands.push(longest);
  return cands.filter(function (c) { return c.length >= 2; }).slice(0, 5);
}

function isRelevant(candidate, message, book, totalResults) {
  const cleanName = String(book.name || "").replace(/[_✪★]/g, " ").replace(/\.(pdf|epub|mobi)$/i, "");
  const nameWords = cleanName.split(/[\s\-\(\)]+/).filter(function (w) { return w.length >= 3; });
  const msgWords = String(message || "").replace(/[?？!।"“”'‘’.,;:()\[\]{}]/g, " ").split(/\s+/).filter(function (w) { return w.length >= 3; });
  for (let a = 0; a < nameWords.length; a++) {
    for (let b = 0; b < msgWords.length; b++) {
      if (msgWords[b].indexOf(nameWords[a]) !== -1 || nameWords[a].indexOf(msgWords[b]) !== -1) return true;
    }
  }
  // Romanized single-word query (e.g. "satkahon", "tintin") — the catalogue
  // search only returns it when books genuinely match, so any focused word
  // counts. Short common words ("how", "the") never count — they match by
  // accident.
  if (/^[a-zA-Z]+$/.test(candidate) && candidate.length >= 4 && STOPWORDS.indexOf(candidate.toLowerCase()) === -1) return true;
  return false;
}

async function tryCandidate(cand, message) {
  try {
    const r = await fetch(SITE_SEARCH + encodeURIComponent(cand) + "&nocount=1", {
      headers: { "User-Agent": "Mozilla/5.0 BoiAranyaChat/1.0" },
      signal: AbortSignal.timeout(6000)
    });
    if (!r.ok) return null;
    const j = await r.json();
    const results = (j && j.results) || [];
    if (!results.length) return null;
    const relevant = results.filter(function (b) { return isRelevant(cand, message, b, results.length); });
    if (!relevant.length) return null;
    const lines = relevant.slice(0, 3).map(function (b) {
      const name = b.name || b.n || "";
      const path = b.folder || b.path || b.p || "";
      const read = b.read ? ("https://boi-aranya.pages.dev" + b.read) : "";
      return "- " + name + (path ? " (" + path + ")" : "") + (read ? " — পড়ুন: " + read : "");
    });
    const top = relevant[0] || {};
    return {
      text: "সংগ্রহের তথ্য (এই প্রশ্নের সাথে মিলিয়ে আমাদের লাইব্রেরিতে পাওয়া বই):\n" + lines.join("\n"),
      topName: top.name || "",
      topRead: top.read ? ("https://boi-aranya.pages.dev" + top.read) : "",
      results: relevant.slice(0, 3).map(function (b) {
        return { name: b.name || "", read: b.read ? ("https://boi-aranya.pages.dev" + b.read) : "" };
      })
    };
  } catch (e) { return null; }
}

async function searchContext(message) {
  const cands = searchCandidates(message);
  // Candidates run in parallel pairs: the common case (first or second
  // candidate hits) now costs ONE search round-trip instead of two
  // sequential ones, which was the bot's biggest delay.
  for (let i = 0; i < cands.length; i += 2) {
    const pair = cands.slice(i, i + 2);
    const found = await Promise.all(pair.map(function (c) { return tryCandidate(c, message); }));
    for (let k = 0; k < found.length; k++) {
      if (found[k]) return found[k];
    }
  }
  return { text: "", topName: "", topRead: "", results: [] };
}

// --- Facet questions ("english fantasy আছে?", "বাংলা উপন্যাস আছে?") ------
// Language and category words are NOT title words. A book only counts as a
// match when its catalogue FOLDER PATH sits in the asked language tree and
// category — never because the file NAME happens to contain the word
// "English" (the old bug: "english" alone matched any file whose name
// contained that substring, e.g. "...DobelliEnglishbangla...epub").
// Genre words with no folder of their own (fantasy, sci-fi, horror,
// romance) get an honest answer: no such category, plus the closest real
// category with real examples from it.
const LANG_FACETS = [
  { words: ["english", "ইংরেজি", "ingreji"], tree: "English", bn: "English", en: "English" },
  { words: ["bangla", "bengali", "বাংলা"], tree: "Bangla", bn: "বাংলা", en: "Bangla" }
];

const CAT_FACETS = [
  { id: "fantasy", words: ["fantasy", "ফ্যান্টাসি", "sci-fi", "science fiction", "সায়েন্স ফিকশন", "রূপকথা"], segs: [], genreOnly: true, closest: "novel", bn: "fantasy", en: "fantasy" },
  { id: "horror", words: ["horror", "ভৌতিক", "ভূতের"], segs: [], genreOnly: true, closest: "thriller", bn: "ভৌতিক", en: "horror" },
  { id: "romance", words: ["romance", "romantic", "রোমান্টিক", "প্রেমের"], segs: [], genreOnly: true, closest: "novel", bn: "রোমান্টিক", en: "romantic" },
  { id: "novel", words: ["উপন্যাস", "novel", "fiction"], segs: ["উপন্যাস", "Novel"], bn: "উপন্যাস", en: "novels" },
  { id: "stories", words: ["ছোটগল্প", "short stories", "short story"], segs: ["ছোটগল্প", "Short Stories"], bn: "ছোটগল্প", en: "short stories" },
  { id: "poetry", words: ["কবিতা", "poetry", "poem", "poems"], segs: ["কবিতা", "Poetry"], bn: "কবিতা", en: "poetry" },
  { id: "thriller", words: ["গোয়েন্দা", "থ্রিলার", "detective", "thriller", "mystery", "রহস্য"], segs: ["গোয়েন্দা ও থ্রিলার", "Detective & Thriller"], bn: "গোয়েন্দা ও থ্রিলার", en: "detective & thriller" },
  { id: "history", words: ["ইতিহাস", "history"], segs: ["ইতিহাস", "History"], bn: "ইতিহাস", en: "history" },
  { id: "islamic", words: ["ইসলামিক", "ইসলাম", "islamic"], segs: ["Islamic"], bn: "ইসলামিক", en: "Islamic" },
  { id: "children", words: ["শিশু", "কিশোর", "children", "kids", "শিশুতোষ"], segs: ["শিশু ও কিশোর", "Children & Young Adult"], bn: "শিশু ও কিশোর", en: "children & young-adult" },
  { id: "biography", words: ["জীবনী", "biography", "biographies"], segs: ["জীবনী", "Biography"], bn: "জীবনী", en: "biographies" },
  { id: "selfdev", words: ["আত্মউন্নয়ন", "self-development", "self development", "self-help", "self help"], segs: ["আত্মউন্নয়ন", "Self-development"], bn: "আত্মউন্নয়ন", en: "self-development" },
  { id: "nonfiction", words: ["প্রবন্ধ", "নন-ফিকশন", "non-fiction", "nonfiction", "non fiction"], segs: ["প্রবন্ধ ও নন-ফিকশন", "Non-fiction"], bn: "প্রবন্ধ ও নন-ফিকশন", en: "non-fiction" }
];

function facetById(id) {
  for (let i = 0; i < CAT_FACETS.length; i++) if (CAT_FACETS[i].id === id) return CAT_FACETS[i];
  return null;
}

// Curated title/author patterns for genre-only facets. A genre has no folder
// of its own, so the only honest way to surface genre books is to recognise
// the well-known genre titles/authors actually present in the catalogue —
// never random examples from the closest category (the old behaviour showed
// "demons.pdf" and "3.10 am.pdf" as the face of "english fantasy" while the
// real fantasy book, Martin's A Song of Ice & Fire, sat unshown).
const GENRE_PATTERNS = {
  fantasy: [/song of ice/i, /george r\.? ?r\.? ?martin/i, /tolkien/i, /hobbit/i, /lord of the rings/i, /rowling/i, /harry potter/i, /narnia/i, /eragon/i, /percy jackson/i, /tripathi/i, /meluha/i, /nagas/i, /vayuputras/i, /ready player one/i, /alice/i, /fantasy/i, /mistborn/i, /sanderson/i, /wheel of time/i],
  horror: [/dracula/i, /frankenstein/i, /stephen king/i, /lovecraft/i, /horror/i],
  romance: [/nicholas sparks/i, /the notebook/i, /pride and prejudice/i, /jane austen/i, /romance/i]
};

// Real books of a genre-only facet. When a language was asked, a FILED book
// must sit in that tree; an unfiled book (no folder yet) still counts — it is
// a real collection item. Duplicates (same title, other format) collapse.
function genreHits(all, facetId, langFacet) {
  const pats = GENRE_PATTERNS[facetId];
  if (!pats || !all || !all.length) return [];
  const seen = {};
  const out = [];
  for (let i = 0; i < all.length; i++) {
    const b = all[i];
    const name = String(b.name || "");
    if (!pats.some(function (p) { return p.test(name); })) continue;
    if (langFacet && b.folder) {
      const tree = String(b.folder).split("/")[0];
      if (tree !== langFacet.tree) continue;
    }
    const key = name.toLowerCase().replace(/\.(pdf|epub|mobi)$/i, "").trim();
    if (seen[key]) continue;
    seen[key] = 1;
    out.push(b);
  }
  return out;
}

// Returns { lang, cat, rest } or null when the message carries no
// language/category facet at all. `rest` = the remaining title/author words.
function parseFacets(message) {
  const raw = String(message || "").replace(/[?？!।"“”'‘’.,;:()\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  const tokens = raw.split(" ").filter(Boolean);
  const lower = raw.toLowerCase();
  const consumed = {};
  let lang = null;
  for (let i = 0; i < LANG_FACETS.length; i++) {
    const f = LANG_FACETS[i];
    for (let w = 0; w < f.words.length; w++) {
      if (lower.indexOf(f.words[w]) !== -1) {
        lang = f;
        tokens.forEach(function (t) { if (t.toLowerCase().indexOf(f.words[w]) !== -1) consumed[t] = true; });
        break;
      }
    }
    if (lang) break;
  }
  let cat = null;
  for (let i = 0; i < CAT_FACETS.length; i++) {
    const f = CAT_FACETS[i];
    for (let w = 0; w < f.words.length; w++) {
      if (lower.indexOf(f.words[w]) !== -1) {
        cat = f;
        tokens.forEach(function (t) { if (t.toLowerCase().indexOf(f.words[w]) !== -1) consumed[t] = true; });
        break;
      }
    }
    if (cat) break;
  }
  if (!lang && !cat) return null;
  const rest = tokens.filter(function (t) {
    return !consumed[t] && STOPWORDS.indexOf(t.toLowerCase()) === -1;
  });
  return { lang: lang, cat: cat, rest: rest };
}

function pathSegs(book) {
  return String(book.folder || book.path || "").split("/").filter(Boolean);
}

function bookInTree(book, tree) {
  const s = pathSegs(book);
  return s.length > 0 && s[0] === tree;
}

function bookInCat(book, facet) {
  if (!facet || !facet.segs.length) return true;
  const s = pathSegs(book);
  return facet.segs.some(function (seg) { return s.indexOf(seg) !== -1; });
}

function nameMatchesRest(book, rest) {
  if (!rest.length) return true;
  const name = String(book.name || "").replace(/[_✪★]/g, " ").replace(/\.(pdf|epub|mobi)$/i, "").toLowerCase();
  return rest.some(function (w) { return w.length >= 3 && name.indexOf(w.toLowerCase()) !== -1; });
}

async function fetchPool(terms) {
  const seen = {};
  const out = [];
  for (let i = 0; i < terms.length; i++) {
    try {
      const r = await fetch(SITE_SEARCH + encodeURIComponent(terms[i]) + "&nocount=1", {
        headers: { "User-Agent": "Mozilla/5.0 BoiAranyaChat/1.0" },
        signal: AbortSignal.timeout(6000)
      });
      if (!r.ok) continue;
      const j = await r.json();
      const results = (j && j.results) || [];
      for (let k = 0; k < results.length; k++) {
        const key = results[k].name || "";
        if (key && !seen[key]) { seen[key] = true; out.push(results[k]); }
      }
    } catch (e) { /* next term */ }
  }
  return out;
}

// The whole catalogue (names + folder paths + read links), cached in the
// function instance for 10 minutes like the stats. Facet questions are
// filtered from THIS list, exactly — the search endpoint caps at 20
// results and ranks name matches first, so filed books under a Bengali
// category (whose names rarely contain the category word) never surfaced.
const SITE_ALL = "https://boi-aranya.pages.dev/api/all";
let allCache = { at: 0, items: null };

async function fetchAllBooks() {
  if (allCache.items && (Date.now() - allCache.at) < 10 * 60 * 1000) return allCache.items;
  try {
    const r = await fetch(SITE_ALL, {
      headers: { "User-Agent": "Mozilla/5.0 BoiAranyaChat/1.0" },
      signal: AbortSignal.timeout(10000)
    });
    if (!r.ok) return allCache.items;
    const j = await r.json();
    const items = (j && j.results) || [];
    if (!items.length) return allCache.items;
    allCache = { at: Date.now(), items: items };
    return items;
  } catch (e) { return allCache.items; }
}

// Prefer presentable example names (skip raw dump-site filenames when a
// cleaner title from the same shelf exists).
function pickExamples(list, n) {
  const scored = list.slice().sort(function (a, b) {
    const ax = /^(ilide\.info|www\.|http)/i.test(a.name || "") ? 1 : 0;
    const bx = /^(ilide\.info|www\.|http)/i.test(b.name || "") ? 1 : 0;
    if (ax !== bx) return ax - bx;
    return String(a.name || "").length - String(b.name || "").length;
  });
  return scored.slice(0, n);
}

function facetBookLine(b) {
  const read = b.read ? ("https://boi-aranya.pages.dev" + b.read) : "";
  return "- " + (b.name || "") + (read ? " — পড়ুন: " + read : "");
}

function facetLabel(f, lang) {
  const parts = [];
  if (f.lang) parts.push(lang === "en" ? f.lang.en : f.lang.bn);
  if (f.cat) parts.push(lang === "en" ? f.cat.en : f.cat.bn);
  return parts.join(" ");
}

// Segment counts in the live stats are per-tree already (the Bangla tree's
// novel folder is "উপন্যাস", the English tree's is "Novel"), so a facet's
// count for one language is just that tree's segment.
function facetCount(facet, langFacet, stats) {
  if (!stats || !stats.categories || !facet || !facet.segs.length) return 0;
  let segs = facet.segs;
  if (langFacet && langFacet.tree === "English") segs = facet.segs.filter(function (s) { return /[A-Za-z]/.test(s); });
  if (langFacet && langFacet.tree === "Bangla") segs = facet.segs.filter(function (s) { return !/[A-Za-z]/.test(s) || s === "Islamic"; });
  let sum = 0;
  segs.forEach(function (s) { sum += Number(stats.categories[s]) || 0; });
  return sum;
}

// Handles a facet question end to end, filtering the full catalogue by
// folder path. Returns a reply string, or null when the message has no
// facet (the normal flow then takes over).
async function facetReply(message, lang, stats) {
  const f = parseFacets(message);
  if (!f) return null;
  const en = lang === "en";
  const label = facetLabel(f, lang);
  const effCat = f.cat && f.cat.genreOnly ? facetById(f.cat.closest) : f.cat;
  const all = (await fetchAllBooks()) || [];
  const langOk = function (b) { return !f.lang || bookInTree(b, f.lang.tree); };
  const num = function (n) { return fmtNum(n, lang); };

  // Genre-only words never produce a direct "yes": there is no such folder.
  if (!(f.cat && f.cat.genreOnly)) {
    const strict = all.filter(function (b) {
      return langOk(b) && bookInCat(b, f.cat) && nameMatchesRest(b, f.rest);
    });
    if (strict.length) {
      const head = f.rest.length
        ? (en ? "Yes, it's in the collection:" : "হ্যাঁ, সংগ্রহে আছে:")
        : (en
          ? "Yes — there are " + num(strict.length) + " " + label + " books in the collection, for example:"
          : "হ্যাঁ — সংগ্রহে " + label + " বই আছে " + num(strict.length) + "টি, যেমন:");
      return head + "\n" + pickExamples(strict, 3).map(facetBookLine).join("\n");
    }
    // A specific title/author was asked: a genuine name match still counts
    // as found, even if the book is not filed under the asked facet yet.
    if (f.rest.length) {
      const loose = all.filter(function (b) { return nameMatchesRest(b, f.rest); });
      if (loose.length) {
        return (en ? "Yes, it's in the collection:" : "হ্যাঁ, সংগ্রহে আছে:") + "\n"
          + pickExamples(loose, 3).map(facetBookLine).join("\n");
      }
    }
  }

  // Genre-only ask (fantasy, horror, romance): no folder exists, but the
  // collection may still hold books OF that genre. Surface the real genre
  // matches before falling back to the closest category.
  if (f.cat && f.cat.genreOnly) {
    const hits = genreHits(all, f.cat.id, f.lang);
    if (hits.length) {
      const head = en
        ? "There's no separate " + label + " category, but the collection does have books of this kind — for example:"
        : "আলাদা করে " + label + " category নেই, তবে এই ধরনের বই সংগ্রহে আছে — যেমন:";
      return head + "\n" + pickExamples(hits, 3).map(facetBookLine).join("\n");
    }
  }

  // Honest miss — say plainly what is not there, then offer the closest
  // REAL category with real examples from the catalogue.
  const closestFacet = effCat || null;
  let examples = [];
  let otherTreeNote = "";
  if (closestFacet) {
    examples = pickExamples(all.filter(function (b) { return langOk(b) && bookInCat(b, closestFacet); }), 3);
    if (!examples.length && f.lang) {
      const other = all.filter(function (b) { return bookInCat(b, closestFacet); });
      if (other.length) {
        examples = pickExamples(other, 3);
        otherTreeNote = f.lang.tree === "English" ? (en ? "Bangla" : "বাংলা") : "English";
      }
    }
  }
  const cnt = closestFacet
    ? (all.length
      ? all.filter(function (b) { return langOk(b) && bookInCat(b, closestFacet); }).length
      : facetCount(closestFacet, f.lang, stats))
    : 0;
  const closestName = closestFacet
    ? ((f.lang && !otherTreeNote ? (en ? f.lang.en : f.lang.bn) + " " : "") + (en ? closestFacet.en : closestFacet.bn))
    : "";
  let msg;
  if (otherTreeNote && examples.length) {
    return en
      ? "There are no " + label + " books in the collection yet. In the " + otherTreeNote + " section there are " + closestName + " books, for example:\n" + examples.map(facetBookLine).join("\n")
      : label + " বই আপাতত সংগ্রহে নেই। তবে " + otherTreeNote + " অংশে " + closestName + " বই আছে, যেমন:\n" + examples.map(facetBookLine).join("\n");
  }
  if (f.cat && f.cat.genreOnly) {
    msg = en
      ? "There's no separate " + label + " category in the collection."
      : "আমাদের সংগ্রহে আলাদা করে " + label + " category নেই।";
  } else if (f.rest.length) {
    msg = en
      ? "I couldn't find that book in the collection" + (label ? " (" + label + ")" : "") + "."
      : "সংগ্রহে " + (label ? "(" + label + ") " : "") + "এই বইটা পাইনি।";
  } else {
    msg = en
      ? "There are no " + label + " books in the collection yet."
      : label + " বই আপাতত সংগ্রহে নেই।";
  }
  if (closestFacet && examples.length) {
    msg += en
      ? " The closest is " + closestName + (cnt ? " (" + num(cnt) + " books)" : "") + " — for example:\n" + examples.map(facetBookLine).join("\n")
      : " কাছাকাছি " + closestName + (cnt ? " category-তে " + num(cnt) + "টি বই আছে" : "") + " — যেমন:\n" + examples.map(facetBookLine).join("\n");
  } else if (closestFacet && cnt > 0) {
    msg += en
      ? " The closest category, " + closestName + ", has " + num(cnt) + " books — try searching a title from it, or request a book in the 'Book Request' section."
      : " কাছাকাছি " + closestName + " category-তে " + num(cnt) + "টি বই আছে — search-এ নাম লিখে খুঁজুন, অথবা 'বইয়ের অনুরোধ' অংশে বইটা request করুন।";
  } else {
    msg += en
      ? " You can request it in the 'Book Request' section and we'll try to add it."
      : " চাইলে 'বইয়ের অনুরোধ' অংশে বইটা request করতে পারেন — আমরা যোগ করার চেষ্টা করব।";
  }
  return msg;
}

// When the catalogue finds the book, the FUNCTION writes the reply with
// the exact sealed links — the model must never copy the long tokens
// itself, because it garbles them and the links land on "Book unavailable".
function catalogueReply(ctx, lang) {
  const items = (ctx.results || []).filter(function (r) { return r.name; });
  if (!items.length) return "";
  if (lang === "en") {
    if (items.length === 1) return "Yes, it's in the collection — " + items[0].name + "." + (items[0].read ? " Read: " + items[0].read : "");
    return "Yes, these are in the collection:\n" + items.map(function (r) { return "- " + r.name + (r.read ? " — Read: " + r.read : ""); }).join("\n");
  }
  if (items.length === 1) return "হ্যাঁ, সংগ্রহে আছে — " + items[0].name + "।" + (items[0].read ? " পড়ুন: " + items[0].read : "");
  return "হ্যাঁ, সংগ্রহে আছে:\n" + items.map(function (r) { return "- " + r.name + (r.read ? " — পড়ুন: " + r.read : ""); }).join("\n");
}

function composedAnswer(ctx, lang) {
  if (!ctx.topName) return "";
  if (lang === "en") {
    return "Yes, it's in the collection — " + ctx.topName + "." + (ctx.topRead ? " Read: " + ctx.topRead : "");
  }
  return "হ্যাঁ, সংগ্রহে আছে — " + ctx.topName + "।" + (ctx.topRead ? " পড়ুন: " + ctx.topRead : "");
}

// --- Live collection stats: counts questions ("মোট কয়টা বই আছে?") are
// answered by the FUNCTION from the same live stats the site's Totals tab
// shows — the model never invents numbers.
const SITE_STATS = "https://boi-aranya.pages.dev/api/stats";

// Stats are cached in the function instance for 10 minutes: the figures
// barely change within a day, and re-fetching them from the backend on
// every chat message was pure delay.
let statsCache = { at: 0, data: null };

async function fetchStats() {
  if (statsCache.data && (Date.now() - statsCache.at) < 10 * 60 * 1000) return statsCache.data;
  try {
    const r = await fetch(SITE_STATS, {
      headers: { "User-Agent": "Mozilla/5.0 BoiAranyaChat/1.0" },
      signal: AbortSignal.timeout(6000)
    });
    if (!r.ok) return statsCache.data;
    const j = await r.json();
    if (!j || j.total == null) return statsCache.data;
    statsCache = { at: Date.now(), data: j };
    return j;
  } catch (e) { return statsCache.data; }
}

function fmtNum(n, lang) {
  const v = Number(n) || 0;
  try { return v.toLocaleString(lang === "bn" ? "bn-BD" : "en-US"); }
  catch (e) { return String(v); }
}

function isStatsQuestion(message) {
  const m = String(message || "");
  if (/how many/i.test(m)) return true;
  if (/total (books|number|collection)/i.test(m)) return true;
  if (/number of (books|authors|writers)/i.test(m)) return true;
  const countWord = /(কয়টা|কতগুলো|কতটা|কয়টি|কতটি|কয়খানা|কতখানা)/.test(m);
  const thingWord = /(বই|লেখক|pdf|epub|mobi|সংগ্রহ|কালেকশন|উপন্যাস|ছোটগল্প|কবিতা|গোয়েন্দা|ইতিহাস|জীবনী|শিশু|ইসলাম|novel|poetry|history|islamic)/i.test(m);
  if (countWord && thingWord) return true;
  if (/মোট (কয়|কত|সংখ্যা)/.test(m)) return true;
  if (/(কয়জন|কতজন)/.test(m) && /(লেখক|মানুষ)/.test(m)) return true;
  if (/(কয়টা|কতগুলো|কতটা) (pdf|epub|mobi)/i.test(m)) return true;
  return false;
}

const CAT_PAIRS = [
  { words: ["উপন্যাস", "novel"], keys: ["উপন্যাস", "Novel"], bn: "উপন্যাস", en: "novels" },
  { words: ["ছোটগল্প", "short stor"], keys: ["ছোটগল্প", "Short Stories"], bn: "ছোটগল্প", en: "short-story books" },
  { words: ["কবিতা", "poetry", "poem"], keys: ["কবিতা", "Poetry"], bn: "কবিতার বই", en: "poetry books" },
  { words: ["গোয়েন্দা", "থ্রিলার", "detective", "thriller"], keys: ["গোয়েন্দা ও থ্রিলার", "Detective & Thriller"], bn: "গোয়েন্দা ও থ্রিলার বই", en: "detective & thriller books" },
  { words: ["ইতিহাস", "history"], keys: ["ইতিহাস", "History"], bn: "ইতিহাসের বই", en: "history books" },
  { words: ["ইসলাম", "islamic"], keys: ["Islamic"], bn: "ইসলামিক বই", en: "Islamic books" },
  { words: ["শিশু", "কিশোর", "children"], keys: ["শিশু ও কিশোর", "Children & Young Adult"], bn: "শিশু ও কিশোর বই", en: "children & young-adult books" },
  { words: ["জীবনী", "biograph"], keys: ["জীবনী", "Biography"], bn: "জীবনী বই", en: "biographies" }
];

function statsReply(message, stats, lang) {
  const m = String(message || "");
  const cats = stats.categories || {};
  for (let i = 0; i < CAT_PAIRS.length; i++) {
    const c = CAT_PAIRS[i];
    const hit = c.words.some(function (w) { return m.toLowerCase().indexOf(w) !== -1; });
    if (hit) {
      let sum = 0;
      c.keys.forEach(function (k) { sum += Number(cats[k]) || 0; });
      if (sum > 0) {
        return lang === "en"
          ? "There are " + fmtNum(sum, lang) + " " + c.en + " in the collection (total books: " + fmtNum(stats.total, lang) + ")."
          : "সংগ্রহে " + c.bn + " আছে " + fmtNum(sum, lang) + "টি (সব মিলিয়ে মোট বই " + fmtNum(stats.total, lang) + "টি)।";
      }
    }
  }
  const writerFocus = /(লেখক|writers?|authors?)/i.test(m) && /(কয়জন|কতজন|কয়টা|কতগুলো|how many|number of)/i.test(m);
  if (writerFocus) {
    return lang === "en"
      ? "Books by " + fmtNum(stats.writers, lang) + " writers are in the collection — " + fmtNum(stats.total, lang) + " books in total."
      : "মোট " + fmtNum(stats.writers, lang) + " জন লেখকের বই আছে আমাদের সংগ্রহে — সব মিলিয়ে " + fmtNum(stats.total, lang) + "টি বই।";
  }
  if (lang === "en") {
    return "The collection has " + fmtNum(stats.total, lang) + " books in total — "
      + fmtNum(stats.pdf, lang) + " PDF, " + fmtNum(stats.epub, lang) + " EPUB, " + fmtNum(stats.mobi, lang) + " MOBI — by "
      + fmtNum(stats.writers, lang) + " writers.";
  }
  return "আমাদের সংগ্রহে মোট " + fmtNum(stats.total, lang) + "টি বই আছে — PDF "
    + fmtNum(stats.pdf, lang) + "টি, EPUB " + fmtNum(stats.epub, lang) + "টি, MOBI "
    + fmtNum(stats.mobi, lang) + "টি। মোট লেখক " + fmtNum(stats.writers, lang) + " জন।";
}

// --- Site FAQ: how-to questions get short factual answers written by the
// function, so they are right every time.
function faqReply(message, lang) {
  const m = String(message || "");
  const how = /(কীভাবে|কিভাবে|কেমনে|how to|how do|how can)/i.test(m);
  if (!how) return "";
  const en = lang === "en";
  if (/(ডাউনলোড|download)/i.test(m)) {
    return en
      ? "Find the book with the search box, then press the 'Download' button on its card — the file will download right away."
      : "Search করে বইটা খুঁজুন, তারপর বইয়ের card-এ 'ডাউনলোড' button চাপ দিলেই file-টা নেমে আসবে।";
  }
  if (/(পড়ব|পড়তে|পড়া|read)/i.test(m)) {
    return en
      ? "Press 'Read' on a book's card and it opens inside the site — PDFs and EPUBs can be read right here; MOBI files need downloading first."
      : "বইয়ের card-এ 'পড়ুন' button চাপ দিলেই বইটা site-এর ভেতরেই খুলবে — PDF আর EPUB এখানেই পড়া যায়, MOBI ডাউনলোড করে পড়তে হয়।";
  }
  if (/(অনুরোধ|request)/i.test(m)) {
    return en
      ? "Use the 'Book Request' section on this page — write the book's name and the author's name and send; we will try to add it."
      : "এই page-এর 'বইয়ের অনুরোধ' অংশে বইয়ের নাম আর লেখকের নাম লিখে পাঠালেই হবে — আমরা খুঁজে যোগ করার চেষ্টা করব।";
  }
  if (/(contribute|পাঠাব|পাঠাতে|জমা দ|দিতে চাই|upload|আপলোড)/i.test(m)) {
    return en
      ? "Use the 'Contribute a book' section on this page — give the book's name, the author, and the file (PDF, EPUB or MOBI) and it will be submitted."
      : "এই page-এর 'বই contribute করুন' অংশ থেকে বই পাঠাতে পারেন — বইয়ের নাম, লেখক আর file (PDF/EPUB/MOBI) দিলেই জমা পড়বে।";
  }
  if (/(খুঁজব|খুঁজতে|খোঁজ|search|find)/i.test(m)) {
    return en
      ? "Type the book's or author's name in the search box at the top — Bengali names can also be typed in English letters."
      : "উপরের search box-এ বই বা লেখকের নাম লিখুন — বাংলা নাম ইংরেজি শব্দে লিখলেও চলবে।";
  }
  if (/(install|ইনস্টল|অ্যাপ|app)/i.test(m)) {
    return en
      ? "You can install Boi Aranya like an app — use the install button on the page, or your browser menu's 'Add to Home Screen'."
      : "বই অরণ্যকে অ্যাপের মতো বসিয়ে নিতে পারেন — page-এর install button, অথবা browser menu-র 'Add to Home Screen' দিয়ে।";
  }
  return "";
}

function statsLine(stats, lang) {
  if (!stats) return "";
  if (lang === "en") {
    return "Collection figures (live): total books " + fmtNum(stats.total, lang) + " (PDF " + fmtNum(stats.pdf, lang)
      + ", EPUB " + fmtNum(stats.epub, lang) + ", MOBI " + fmtNum(stats.mobi, lang) + "), writers " + fmtNum(stats.writers, lang) + ".";
  }
  return "সংগ্রহের হিসাব (live): মোট বই " + fmtNum(stats.total, lang) + "টি (PDF " + fmtNum(stats.pdf, lang)
    + ", EPUB " + fmtNum(stats.epub, lang) + ", MOBI " + fmtNum(stats.mobi, lang) + "), মোট লেখক " + fmtNum(stats.writers, lang) + " জন।";
}

export async function onRequestPost(context) {
  const env = context.env || {};
  const keys = [env.GROQ_API_KEY, env.GROQ_API_KEY_2, env.GROQ_API_KEY_3].filter(Boolean);
  // Only the site's own chat widget may use this endpoint — a request
  // without the site's header gets a polite reply WITHOUT spending any
  // backend or AI quota, so scripted floods burn nothing.
  if (context.request.headers.get("x-boi-client") !== "site-v1") {
    return json({ reply: "দুঃখিত, সহায়ক শুধু site-এর chat থেকেই ব্যবহার করা যায়। / Sorry, the assistant only works from the site's own chat." });
  }
  let body;
  try {
    const raw = await context.request.text();
    if (raw.length > 16 * 1024) return json({ reply: "বার্তাটা অনেক বড় — ছোট করে লিখুন।" });
    body = JSON.parse(raw);
  } catch (e) {
    return json({ reply: "বার্তাটা ঠিকমতো পাইনি — আবার লিখুন।" });
  }
  const message = String(body.message || "").trim().slice(0, 1000);
  // The site's selected language rules the reply language; when the site
  // did not send one, fall back to the question's own script.
  let lang = (body.lang === "en" || body.lang === "bn") ? body.lang : "";
  if (!lang) lang = /[\u0980-\u09FF]/.test(message) ? "bn" : "en";
  if (!keys.length) {
    return json({ reply: lang === "en"
      ? "Sorry, the assistant is unavailable right now. You can send a message through the contact form below."
      : "দুঃখিত, সহায়ক এখন available নেই। নিচের যোগাযোগ form-এ বার্তা পাঠাতে পারেন।" });
  }
  if (!message) return json({ reply: lang === "en" ? "Type something — I'll help you with books." : "কিছু লিখে পাঠান — বইয়ের ব্যাপারে সাহায্য করছি।" });
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

  // Stats and the catalogue search now run CONCURRENTLY (they used to be
  // sequential, so every reply paid both round-trips one after another).
  const statsPromise = fetchStats();
  // Counts questions are answered straight from the live stats.
  if (isStatsQuestion(message)) {
    const s = await statsPromise;
    if (s) return json({ reply: statsReply(message, s, lang) });
  }
  // How-to questions get the fixed factual answers.
  const faq = faqReply(message, lang);
  if (faq) return json({ reply: faq });

  // Language/category questions are answered from the catalogue's folder
  // paths by the facet handler — strictly, and honestly when there is no
  // genuine match.
  const facetStats = await statsPromise;
  const facet = await facetReply(message, lang, facetStats);
  if (facet) return json({ reply: facet });

  const both = await Promise.all([statsPromise, searchContext(message)]);
  const stats = both[0];
  const ctx = both[1];
  // Catalogue hit: answer directly with the exact links, no model involved.
  const directHit = catalogueReply(ctx, lang);
  if (directHit) return json({ reply: directHit });
  const langRule = lang === "en"
    ? "\n\nIMPORTANT: The site is in English mode. Answer ONLY in English, no matter which language the question or the catalogue info is in."
    : "\n\nগুরুত্বপূর্ণ: সাইটটি বাংলা mode-এ আছে। প্রশ্ন বা সংগ্রহের তথ্য যে ভাষাতেই থাকুক, উত্তর শুধু বাংলাতেই দেবে।";
  const messages = [{ role: "system", content: SYSTEM_PROMPT + langRule + (ctx.text ? "\n\n" + ctx.text : "") + (stats ? "\n\n" + statsLine(stats, lang) : "") }];
  for (const h of history) {
    if (h && (h.role === "user" || h.role === "assistant") && h.content) {
      messages.push({ role: h.role, content: String(h.content).slice(0, 500) });
    }
  }
  messages.push({ role: "user", content: message });

  // Try each API key in turn: if one hits its rate limit (429) or a
  // server error, the next key takes over automatically.
  for (let i = 0; i < keys.length; i++) {
    try {
      const r = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + keys[i]
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          messages: messages,
          max_tokens: 300,
          temperature: 0.4,
          reasoning_effort: "low"
        })
      });
      if (r.status === 429 || r.status >= 500) continue;
      if (!r.ok) break;
      const j = await r.json();
      const reply = j && j.choices && j.choices[0] && j.choices[0].message
        ? String(j.choices[0].message.content || "").trim()
        : "";
      // If the model wrongly refuses or claims the book is absent while the
      // catalogue search DID find it, trust the catalogue, not the model.
      const lowReply = reply.toLowerCase();
      const wrongRefusal = reply.indexOf("শুধু বই সংক্রান্ত") !== -1
        || (reply.indexOf("নেই") !== -1 && reply.indexOf("সংগ্রহে") !== -1)
        || lowReply.indexOf("only help") !== -1
        || lowReply.indexOf("don't have") !== -1
        || lowReply.indexOf("do not have") !== -1
        || lowReply.indexOf("not in the collection") !== -1
        || lowReply.indexOf("not available in") !== -1;
      if (ctx.topName && (!reply || wrongRefusal)) {
        return json({ reply: composedAnswer(ctx, lang) });
      }
      return json({ reply: reply || composedAnswer(ctx, lang) || (lang === "en" ? "Sorry, the answer didn't come through — please ask again." : "দুঃখিত, উত্তরটা তৈরি হয়নি — আবার জিজ্ঞেস করুন।") });
    } catch (e) {
      continue;
    }
  }
  // Groq unreachable or rate-limited: if the catalogue found the book,
  // answer straight from the catalogue instead of failing.
  const direct = composedAnswer(ctx, lang);
  if (direct) return json({ reply: direct });
  return json({ reply: lang === "en"
    ? "Sorry, I can't answer right now. Please try again in a little while, or send a message through the contact form."
    : "দুঃখিত, এখন উত্তর দিতে পারছি না। একটু পরে আবার চেষ্টা করুন, অথবা যোগাযোগ form-এ বার্তা পাঠান।" });
}
