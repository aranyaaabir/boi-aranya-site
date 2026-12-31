// Boi Aranya — Open Library / Internet Archive public-domain module.
// Separate from existing search/books: if archive.org is down this
// endpoint returns ok:false and the rest of the site is untouched.
// Public domain only, ALL languages (user order 23 Dec 2026: "sob nao").
// Strict rule, every item must satisfy all of:
//   - mediatype:texts
//   - NOT access-restricted, NOT in lending/inlibrary collections
//     (no borrow/DRM items ever)
//   - NOT newspapers/periodicals/magazine_rack (books, not issues)
//   - AND either:
//     (a) published 1500-1929 (pre-1930 = public domain) AND
//         (explicit public-domain licence OR a South Asian / Arabic /
//         Persian language, where licence metadata is almost never
//         recorded on archive.org — e.g. Bengali licence-tagged items
//         are only ~148 of 14,201, the rest are Digital Library of
//         India scans; the 1929 date cap is the guard for those), OR
//     (b) published 1930+ AND explicit public-domain licence AND in
//         the curated government-documents collection, excluding
//         publicsafetycode (23 Dec 2026 expansion, user-approved), OR
//     (c) creator is on the trusted public-domain author whitelist
//         below (major Bangla/Indian authors who died in or before
//         1965, so life+60 copyright has expired; e.g. Rabindranath
//         Tagore d.1941, whose Sanchayita editions of 1931/1933/1946
//         the 1929 date cap wrongly excluded) AND the item is in a
//         South Asian / Arabic / Persian language, whatever its
//         publication date. The language limit keeps modern English
//         translations/editions by living translators out. Kazi
//         Nazrul Islam (d.1976) is deliberately NOT whitelisted.
//         Raw post-1929 licence metadata is NOT trusted alone:
//         spot-checks 23 Dec 2026 found modern copyrighted books
//         (Diary of a Wimpy Kid, The Handmaid's Tale, Percy Jackson,
//         The Summer I Turned Pretty) mislabelled CC0 by uploaders,
//         almost all outside government-documents; and
//         publicsafetycode holds copyrighted standards codes (ICC,
//         Indian Standards) also mislabelled. Government works are
//         public domain, so (b) adds ~1.42M verified items instead
//         of the ~1.79M a raw licence filter would pull.
// Date-only for all languages would pull ~9.65M items (newspapers,
// government/microfilm sets, misdated uploads); the licence clause
// keeps other languages to curated public-domain books.
// Trusted counts (user order 23 Dec 2026, no estimates): scope also
// requires a readable format, format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF") OR format:(EPUB),
// so every counted item is actually readable/downloadable and the
// homepage tiles reconcile exactly: total = pdf + epubOnly, where
// epubOnly = EPUB items without a Text PDF (primary-format counting,
// no double count). Live 23 Dec 2026 after gov-documents expansion: pdf 2,340,234 +
// epubOnly 905 = total 2,341,139 (Bangla 14,194, post-1930 Bangla 0) (index drift of a few between queries).
// After the PD-author whitelist branch (c) same day: pdf 2,341,525 +
// epubOnly 909 = total 2,342,434 (epub total 38,500), +1,295 items.
// OL_AUTHORS snapshot below predates branch (c) and is unchanged;
// the whitelist adds mostly already-counted authors, refresh the
// scrape before quoting a new author total. The ~98k
// items dropped by the format rule are mostly sheet music / image
// sets with no PDF/EPUB; only 11 Bengali items are affected.
// Authors: archive.org advancedsearch has no distinct-creator facet,
// so OL_AUTHORS below is a counted snapshot: distinct normalized
// creator strings scraped from every item in this exact scope via
// services/search/v1/scrape on 23 Dec 2026. It counts distinct
// creator strings (name variants count separately, items without a
// creator contribute none, overlap with site writers is possible);
// refresh by re-running the scrape. No estimate is used anywhere.
const FIELDS = ["identifier", "title", "creator", "date", "language", "downloads", "format"];
const OL_AUTHORS = 305298; // distinct creator strings, full scrape 23 Dec 2026: 2,341,159 unique items, 2,161,925 with creator
const OL_AUTHORS_COUNTED = "2026-12-23";
const SA_LANGS = "ben OR hin OR urd OR ara OR san OR tam OR tel OR mar OR guj OR pan OR kan OR mal OR ori OR asm OR nep OR sin OR pus OR per";
// Trusted public-domain authors (branch c): distinctive creator
// name word-groups only, death year in the comment, all <= 1965.
// archive.org rejects q over ~2048 chars, so this stays compact
// AND-groups instead of quoted phrase variants; BASE + the longest
// search/stats clause must stay under that limit.
const PD_AUTHORS =
  "(Rabindranath AND (Tagore OR Thakur))" + // d.1941
  " OR (Sarat AND (Chattopadhyay OR Chatterjee)) OR Saratchandra" + // d.1938
  " OR ((Bibhutibhushan OR Bibhutibhusan) AND (Bandyopadhyay OR Bandopadhyay))" + // d.1950, not Mukhopadhyay d.1987
  " OR (Manik AND (Bandyopadhyay OR Bandopadhyay))" + // d.1956
  " OR (Jibanananda AND Das)" + // d.1954
  " OR (Sukumar AND Ray)" + // d.1923; namesake musicologist guarded below
  " OR ((Upendrakishore OR Upendrakishor) AND Ray)" + // d.1915
  " OR (Bankim AND (Chattopadhyay OR Chatterjee))" + // d.1894
  " OR (Rokeya AND (Begum OR Sakhawat))" + // d.1932
  " OR (Madhusudan AND Dutt)" + // d.1873
  " OR (Vidyasagar AND Chandra)" + // d.1891
  " OR (Mosharraf AND Hossain)" + // d.1911
  " OR (Dwijendralal AND Ray)" + // d.1913
  " OR (Pramatha AND Chowdhury)" + // d.1946
  " OR (Abanindranath AND Tagore)" + // d.1951
  " OR (Satinath AND Bhaduri)" + // d.1965
  " OR Premchand" + // d.1936; wife Shivrani guarded below
  " OR (Jaishankar AND Prasad)" + // d.1937
  " OR (Tripathi AND Nirala)" + // d.1961
  " OR (Maithili AND Sharan)" + // d.1964
  " OR (Ramchandra AND Shukla)" + // d.1941
  " OR (Iqbal AND (Muhammad OR Mohammad OR Allama))" + // d.1938
  " OR (Manto AND Hasan)" + // d.1955
  " OR (Ghalib AND Mirza)" + // d.1869
  " OR (Altaf AND Hali)" + // d.1914
  " OR (Shibli AND Nomani)" + // d.1914
  " OR (Kalam AND Azad)" + // Abul Kalam Azad d.1958
  " OR ((Subramania AND Bharati) OR (Subramanya AND Bharathi))" + // d.1921
  " OR (Kalki AND Krishnamurthy)" + // d.1954; bare R. Krishnamurthy collides, excluded
  " OR (Vallathol AND Menon)" + // d.1958
  " OR (Kumaran AND Asan)" + // d.1924
  " OR (Fakir AND Senapati)"; // d.1918
const BASE = "mediatype:texts" +
  // Misdated upload excluded: Byomkesh Somogro (Saradindu, d.1970)
  // carries false year 1800 on archive.org, not public domain.
  " AND NOT identifier:ByomkeshSomogroSaradinduBandopadhyay1007Pages77MBAmarboi.com" +
  " AND NOT access-restricted-item:true" +
  " AND NOT collection:(inlibrary OR lendinglibrary OR newspapers OR periodicals OR magazine_rack)" +
  ' AND (format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF") OR format:(EPUB))' +
  " AND ((date:[1500 TO 1929] AND (licenseurl:(*publicdomain*) OR language:(" + SA_LANGS + ")))" +
  " OR (date:[1930 TO 9999] AND licenseurl:(*publicdomain*)" +
  " AND collection:government-documents AND NOT collection:publicsafetycode)" +
  " OR (creator:(" + PD_AUTHORS + ") AND language:(" + SA_LANGS + ")" +
  // Collision guards: musicologist Sukumar Ray (d.1991) titles and
  // Shivrani Premchand memoir are not the whitelisted authors.
  " AND NOT title:(Sangeet OR Sangeeter OR Barnamala OR Gandhi) AND NOT creator:(Shivrani)))";


// --- Duplicate suppression (user screenshot 23 Dec 2026: Pride and
// Prejudice shown as several same title/author cards). One card per
// normalized title+author, against the local catalogue (client) and
// within Open Library results (both layers, so a cached old API
// response is still deduped). Title cleaning strips a trailing
// "by <author>", edition segments ("Norton Critical Ed, 3e (edited
// by ...)", illustrated/revised/reprint editions) and file
// extensions, cautiously: a clearly different volume/part/book/
// khanda number stays in the key, so volumes never merge. Author
// matching tolerates word order and a missing first name
// ("Austen" vs "Jane Austen"); a missing author on either side
// matches on title alone. Best format wins: EPUB, then PDF, then
// MOBI; ties keep the earlier (more downloaded) result. Counts and
// the upstream query are untouched: dedupe only drops display cards.
function olWords(s) {
  return String(s || "").toLowerCase()
    .replace(/[০-৯]/g, function (c) { return "০১২৩৪৫৬৭৮৯".indexOf(c); })
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/_/g, " ")
    .split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
}

/* Strip a leading author prefix, ONLY when it matches this book's
   own author: "Jane Austen's Pride and Prejudice", "Austen's ...",
   "Jane Austen: ...", "Austen, Jane: ...", "Jane Austen - ...",
   "রবীন্দ্রনাথের গীতবিতান" key as the plain title. A non-author
   possessive ("Charlotte's Web", "Dickens's Pride..." under Jane
   Austen) and a bare first name ("Jane's Diary") never strip. */
function olAuthorPrefixOk(prefixWords, author, bengali) {
  var authWords = olAuthorWords(author);
  if (!authWords.length || !prefixWords.length || prefixWords.length > 5) return false;
  var matched = prefixWords.filter(function (w) { return authWords.indexOf(w) !== -1; });
  if (!matched.length) return false;
  if (!prefixWords.every(function (w) {
    return authWords.indexOf(w) !== -1 || w.length === 1;
  })) {
    var surname = authWords[authWords.length - 1];
    if (!(prefixWords.length > authWords.length &&
          prefixWords[prefixWords.length - 1] === surname &&
          matched.indexOf(surname) !== -1)) return false;
  }
  if (bengali) return true;
  return matched.indexOf(authWords[authWords.length - 1]) !== -1 ||
         authWords.every(function (w) { return matched.indexOf(w) !== -1; });
}
function olStripAuthorPrefix(t, author) {
  if (!olAuthorWords(author).length) return t;
  var s = String(t || "").replace(/[’‘`]/g, "'");
  var trimmed = s.trim(), re = /('s|s'|')\s+/g, mm;
  while ((mm = re.exec(trimmed)) !== null) {
    var prefix = trimmed.slice(0, mm.index);
    if (prefix.length >= 2 && prefix.length <= 60 &&
        olAuthorPrefixOk(olWords(prefix.replace(/^by\s+/i, "")), author,
                         /[\u0980-\u09FF]/.test(prefix)))
      return trimmed.slice(mm.index + mm[0].length);
    re.lastIndex = mm.index + 1;
  }
  var m;
  var toks = s.trim().split(/\s+/);
  for (var n = Math.min(4, toks.length - 1); n >= 1; n--) {
    var cand = toks.slice(0, n);
    if (cand[0] === "লেখক" && n > 1) cand = cand.slice(1);
    var last = olWords(cand[cand.length - 1])[0] || "";
    var bare = last.replace(/(\u09c7র|এর|র)$/, "");
    if (bare === last || !bare) continue;
    var candWords = olWords(cand.slice(0, -1).join(" ")).concat([bare]);
    if (olAuthorPrefixOk(candWords, author, true))
      return toks.slice(n).join(" ");
  }
  m = /^(.{2,60}?)\s*[:：]\s+(.+)$/.exec(s.trim()) ||
      /^(.{2,60}?)\s+[-–—]\s+(.+)$/.exec(s.trim());
  if (m && olAuthorPrefixOk(olWords(m[1].replace(/^by\s+/i, "")), author,
                            /[\u0980-\u09FF]/.test(m[1])))
    return m[2];
  return t;
}
function olTitleKey(title, author) {
  var t = String(title || "").replace(/\.(pdf|epub|mobi)\s*$/i, "")
    .replace(/\b(z-?lib(\.org)?|oceanofpdf(\.com)?|pdfdrive(\.com)?|dokumen\.pub|annas?-?archive)\b/gi, " ");
  // Hyphenated slugs key like spaced titles (mirrors index.html):
  // "The-Laws-of-Human-Nature-by-Robert-Greene" = spaced form.
  // Only unspaced hyphens expand; "Title - Author" stays a segment.
  for (var hy = 0; hy < 8; hy++) {
    var expanded = t.replace(/([^\s\-–—])[-–—]([^\s\-–—])/g, "$1 $2");
    if (expanded === t) break;
    t = expanded;
  }
  t = olStripAuthorPrefix(t, author);
  var vol = "";
  var vm = /(?:vol(?:ume)?|part|book|খণ্ড|খন্ড|পর্ব|ভাগ)\s*[-:.]?\s*([0-9০-৯]+|[ivxlcdm]+)/i.exec(t);
  if (vm) vol = olWords(vm[1]).join("");
  // Drop bracketed edition/editor notes, keep bracketed volumes.
  t = t.replace(/[\(\[][^)\]]*[\)\]]/g, function (seg) {
    return /(vol|volume|part|book|খণ্ড|খন্ড|পর্ব|ভাগ)/i.test(seg) ? " " : " ";
  });
  // Drop a trailing edition segment after , ; : or a dash:
  // "Pride and Prejudice, Norton Critical Ed, 3e" -> first segment.
  var slash = t.split("/");
  if (slash.length > 1 && slash[0].trim().length >= 3 &&
      /[\u0980-\u09FF]/.test(slash[0]) !== /[\u0980-\u09FF]/.test(slash.slice(1).join("/")))
    t = slash[0];
  // Subtitle/year/publisher segments are edition matter, not a
  // different book (mirrors BoiGroup.titleKey in index.html).
  var parts = t.split(/(\s*[,;:]\s*|\s+[-–—]\s+)/);
  var kept = [parts[0]];
  for (var i = 2; i < parts.length; i += 2) {
    var seg = parts[i], delim = parts[i - 1] || "";
    if (/\b(edition|ed\.?|edited|editor|illustrated|revised|reprint|norton|critical|unabridged|abridged|press|publishing|publishers?|publications?|penguin|viking|harpercollins|macmillan|hachette|scholastic|random\s+house)\b/i.test(seg) ||
        /^\(?\s*(1[5-9]\d\d|20\d\d)\s*\)?$/.test(seg.trim())) break;
    var segWords = olWords(seg), authWords = olWords(author);
    if (/^(a )?(novel|story|tale)( in (one|two|three|four|five|six|\d+) volumes?)?$/.test(segWords.join(" "))) continue;
    if (/^in (one|two|three|four|five|six|\d+) volumes?$/.test(segWords.join(" "))) continue;
    if (authWords.length && segWords.length &&
        segWords.every(function (w) { return authWords.indexOf(w) !== -1; })) continue;
    if (/\b(graphic\s+novel|workbook|companion|study\s+guide|summary|summarised|summarized|abridged|condensed)\b/i.test(seg)) { kept.push(seg); continue; }
    if (delim.indexOf(",") !== -1 && segWords.length <= 3) kept.push(seg);
  }
  t = kept.join(" ");
  var words = olWords(t);
  words = words.filter(function (w, j) {
    if (j === 0 && (w === "the" || w === "a" || w === "an")) return false;
    if (/^[0-9]+(st|nd|rd|th)$/.test(w)) return false;
    return ["edition","ed","edited","illustrated","revised","reprint"].indexOf(w) === -1;
  });
  // Trailing author / by-author / year / source / publisher, any
  // order, repeated (mirrors BoiGroup.titleKey): "... Robert
  // Greene (2018)", "... by Robert Greene z-lib.org", "...
  // Robert Greene 2018" are one book. Author tail strips only
  // words matching this book's author field, never the whole title.
  var aw = olAuthorWords(author);
  var SOURCE_TAILS = [["z","lib","org"],["z","lib"],["oceanofpdf","com"],
    ["oceanofpdf"],["pdfdrive","com"],["pdfdrive"],["annas","archive"],
    ["anna","archive"],["dokumen","pub"]];
  var PUBLISHER_TAIL = ["penguin","viking","harpercollins","macmillan",
    "hachette","scholastic","press","publishing","publisher","publishers",
    "publication","publications"];
  for (var round = 0; round < 8 && words.length > 1; round++) {
    var before = words.length;
    for (var si = 0; si < SOURCE_TAILS.length; si++) {
      var st = SOURCE_TAILS[si];
      if (words.length > st.length &&
          st.every(function (w, j) { return words[words.length - st.length + j] === w; })) {
        words = words.slice(0, words.length - st.length); break;
      }
    }
    while (words.length > 2 && /^(1[5-9]\d\d|20\d\d)$/.test(words[words.length - 1]))
      words = words.slice(0, -1);
    while (words.length > 3 && PUBLISHER_TAIL.indexOf(words[words.length - 1]) !== -1)
      words = words.slice(0, -1);
    if (words.length > 4 && words[words.length - 1] === "books" &&
        ["penguin","profile","random"].indexOf(words[words.length - 2]) !== -1)
      words = words.slice(0, -2);
    var byAt = words.lastIndexOf("by");
    if (byAt > 0 && words.length - byAt <= 7) {
      var tail = words.slice(byAt + 1);
      if ((!aw.length && tail.length >= 2) ||
          tail.every(function (w) { return aw.indexOf(w) !== -1 ||
            /^(1[5-9]\d\d|20\d\d)$/.test(w); }) ||
          tail.some(function (w) { return aw.indexOf(w) !== -1; }))
        words = words.slice(0, byAt);
    }
    if (aw.length && words.length > 1) {
      var strip = 0;
      while (strip < 4 && words.length - strip > 1 &&
             aw.indexOf(words[words.length - 1 - strip]) !== -1) strip++;
      if (strip && words.length - strip >= 1)
        words = words.slice(0, words.length - strip);
    }
    if (words.length === before) break;
  }
  // Volume words/number live in the vol suffix, not the title body.
  if (vol) {
    var vi = words.findIndex(function (w) {
      return ["vol","volume","part","book","খণ্ড","খন্ড","পর্ব","ভাগ"].indexOf(w) !== -1;
    });
    if (vi !== -1) words = words.slice(0, vi).concat(words.slice(vi + 2));
  }
  return words.join(" ") + (vol ? "|v=" + vol : "");
}
function olAuthorWords(author) {
  if (/^(not available|unknown|n\/?a)$/i.test(String(author || "").trim())) return [];
  return olWords(author).filter(function (w) {
    return w.length > 1 && ["dr","sir","sri","shri","prof","professor"].indexOf(w) === -1;
  });
}
function olSameBook(aTitle, aAuthor, bTitle, bAuthor) {
  if (!aTitle || aTitle !== bTitle) return false;
  var a = olAuthorWords(aAuthor), b = olAuthorWords(bAuthor);
  if (!a.length || !b.length) return true;
  var small = a.length <= b.length ? a : b, big = a.length <= b.length ? b : a;
  return small.every(function (w) { return big.indexOf(w) !== -1; });
}

// Author trust: archive.org creator arrays / duplicate editions can
// carry a wrong or publisher name first (live bug 23 Dec 2026:
// "Sanchayita Ed. 6th" shown with Kazi Nazrul Islam; the book is
// Rabindranath Tagore's, Nazrul's similar title is Sanchita).
// Prefer a whitelisted PD author / a creator named in the title
// over creator[0], and never let a dedupe merge downgrade a known
// author to a missing/conflicting one.
var OL_PD_AUTHOR_WORDS = ["rabindranath","tagore","thakur","saratchandra","bibhutibhushan","bibhutibhusan","manik","jibanananda","sukumar","upendrakishore","upendrakishor","bankim","rokeya","madhusudan","vidyasagar","mosharraf","dwijendralal","pramatha","abanindranath","satinath","premchand","jaishankar","nirala","iqbal","manto","ghalib","shibli","bharati","bharathi","vallathol","kumaran"];
function olAuthorScore(author, title) {
  var words = olAuthorWords(author);
  if (!words.length) return -10;
  var score = 0, tw = olWords(title);
  words.forEach(function (w) {
    if (OL_PD_AUTHOR_WORDS.indexOf(w) !== -1) score += 10;
    if (tw.indexOf(w) !== -1) score += 5;
  });
  if (/\b(press|publishing|publisher|classics|library|university)\b/i.test(author)) score -= 8;
  return score;
}
function olBetterAuthor(a, b, title) {
  if (!olAuthorWords(a).length) return b || a || "";
  if (!olAuthorWords(b).length) return a;
  return olAuthorScore(b, title) > olAuthorScore(a, title) ? b : a;
}
// Known Bengali title -> canonical author, applied only on a
// missing/conflicting author so a same-titled work by another
// author in another language (Sanchayita by Dinkar, Hindi) is
// untouched when its own creator is present and non-conflicting
// in the API layer (language check there).
var OL_KNOWN_TITLE_AUTHOR = { "sanchayita": "Rabindranath Tagore" };
function olFixKnownAuthor(book) {
  var want = OL_KNOWN_TITLE_AUTHOR[olTitleKey(book.title, "")];
  if (!want) return book;
  var words = olAuthorWords(book.author);
  var conflict = /nazrul|নজরুল/i.test(String(book.author || ""));
  if (!words.length || conflict) book.author = want;
  return book;
}
function olFormatRank(book) {
  // Best format a copy carries, EPUB > PDF > MOBI. A copy whose
  // primary field says pdf but whose formats list includes EPUB
  // (one Archive item, several files) still ranks as EPUB.
  var fmts = (book.formats && book.formats.length)
    ? book.formats.join(" ").toLowerCase()
    : String(book.format || book.download || book.pdf || "").toLowerCase();
  if (fmts.indexOf("epub") !== -1) return 0;
  if (fmts.indexOf("pdf") !== -1) return 1;
  if (fmts.indexOf("mobi") !== -1) return 2;
  return 3;
}
function olEnforceBestFormat(book) {
  // Grouped best must open/download its best format: EPUB first.
  var fmts = book.formats || [];
  var byFmt = book.downloadByFormat || {};
  if (fmts.indexOf("EPUB") !== -1 && byFmt.EPUB) {
    book.format = "epub"; book.download = byFmt.EPUB;
  } else if (fmts.indexOf("PDF") !== -1 && byFmt.PDF) {
    book.format = "pdf"; book.download = byFmt.PDF;
  }
  return book;
}
// localBooks: [{title, author}] already shown by the site search.
// Returns OL books with local duplicates removed and one card per
// title+author, best format kept at the first-seen position.
function olLightCopy(book) {
  // Plain copy without self-reference: book.copies=[book] made
  // JSON.stringify throw (circular), so every search returned
  // "openlibrary unavailable" and সঞ্চয়িতা vanished.
  var c = {};
  ["id","title","author","year","language","format","formats",
   "downloadByFormat","downloads","cover","pdf","download","source"]
    .forEach(function (k) { if (book[k] !== undefined) c[k] = book[k]; });
  return c;
}
function olGroupBooks(books) {
  var out = [], seen = [];
  (books || []).forEach(function (book) {
    olFixKnownAuthor(book);
    var key = olTitleKey(book.title, book.author);
    if (!key) return;
    var at = -1;
    for (var i = 0; i < seen.length; i++) {
      if (olSameBook(key, book.author, seen[i].key, seen[i].author)) { at = i; break; }
    }
    if (at === -1) {
      seen.push({ key: key, author: book.author });
      book.copies = [olLightCopy(book)];
      out.push(book);
    } else {
      var bestAuthor = olBetterAuthor(out[at].author, book.author, book.title);
      var copies = out[at].copies.concat([olLightCopy(book)]);
      if (olFormatRank(book) < olFormatRank(out[at])) out[at] = book;
      out[at].copies = copies;
      out[at].author = bestAuthor;
      seen[at].author = bestAuthor;
    }
  });
  out.forEach(function (book) {
    book.copyCount = book.copies.length;
    var fmts = [];
    book.copies.forEach(function (c) {
      (c.formats || [String(c.format || "pdf").toUpperCase()]).forEach(function (f) {
        if (fmts.indexOf(f) === -1) fmts.push(f);
      });
    });
    book.formats = ["EPUB", "PDF", "MOBI"].filter(function (f) { return fmts.indexOf(f) !== -1; });
    // downloadByFormat may live only on a non-best copy; merge it so
    // the EPUB chip/download exists whenever any copy carries EPUB.
    var mergedByFmt = {};
    book.copies.forEach(function (c) {
      var m = c.downloadByFormat || {};
      ["EPUB", "PDF", "MOBI"].forEach(function (f) {
        if (m[f] && !mergedByFmt[f]) mergedByFmt[f] = m[f];
      });
    });
    if (Object.keys(mergedByFmt).length) book.downloadByFormat = mergedByFmt;
    olEnforceBestFormat(book);
    if (!book.cover) {
      var withCover = book.copies.filter(function (c) { return c.cover; })[0];
      if (withCover) book.cover = withCover.cover;
    }
  });
  return out;
}


// Pick the trusted creator from the array (not blindly [0]),
// normalize "Tagore, Rabindranath" -> "Rabindranath Tagore", and
// correct the known Sanchayita/Nazrul conflict for Bengali items.
function olPickCreator(d) {
  var creators = (Array.isArray(d.creator) ? d.creator : [d.creator])
    .map(function (c) { return clean(c, 120); }).filter(Boolean);
  var best = "";
  creators.forEach(function (c) { best = olBetterAuthor(best, c, d.title); });
  var m = /^([^,]{2,60}),\s*(.+)$/.exec(best);
  if (m && !/\d{4}/.test(best)) best = (m[2] + " " + m[1]).trim();
  var book = { title: d.title, author: best };
  var lang = String(Array.isArray(d.language) ? d.language[0] : d.language || "").toLowerCase();
  if (lang === "ben" || lang === "bengali" || /nazrul|নজরুল/i.test(best)) olFixKnownAuthor(book);
  return book.author;
}
function clean(s, n) {
  return String(s == null ? "" : s).replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, n || 200);
}


// --- Authors / subjects browse (23 Dec 2026) ---
// Same BASE public scope only. Author suggest: creator search,
// variants deduped by sorted name words (years dropped), then an
// exact rows=0 numFound per shown author (creator word AND query),
// so chip counts are exact for that name in scope, never estimated.
// Subjects: fixed major-subject list, exact rows=0 numFound each,
// edge-cached a day by the response header. Subject book search
// reuses the normal book response below via ?subject=<key>.
const OL_SUBJECTS = [
  ["fiction","Fiction"],["history","History"],["science","Science"],
  ["religion","Religion"],["poetry","Poetry"],["biography","Biography"],
  ["philosophy","Philosophy"],["islam","Islam"],["mathematics","Mathematics"],
  ["medicine","Medicine"],["law","Law"],["education","Education"],
  ["travel","Travel"],["art","Art"],["music","Music"],
  ["engineering","Engineering"],["politics","Politics"],["economics","Economics"],
  ["drama","Drama"],["folklore","Folklore"],["astronomy","Astronomy"],
  ["agriculture","Agriculture"],["bengali","Bengali"],["children","Children"]
];
async function olUpstream(query, rows, fields) {
  const api = new URL("https://archive.org/advancedsearch.php");
  api.searchParams.set("q", query);
  (fields || []).forEach((f) => api.searchParams.append("fl[]", f));
  api.searchParams.set("rows", String(rows));
  api.searchParams.append("sort[]", "downloads desc");
  api.searchParams.set("output", "json");
  const up = await fetch(api.toString(), {
    headers: { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" },
    signal: AbortSignal.timeout(15000),
  });
  if (!up.ok) throw new Error("archive " + up.status);
  const data = await up.json();
  return (data && data.response) || {};
}
function olCreatorWords(name) {
  return olWords(name).filter((w) => w.length > 1 && !/^\d+$/.test(w) &&
    ["author","editor","classics","press","publishing","publisher"].indexOf(w) === -1);
}
function olCreatorDisplay(raw) {
  var name = clean(raw, 120);
  // Drop publisher tail: "JANE AUSTEN - GUNSTON CLASSICS".
  name = name.replace(/\s+[-–—]\s+.*\b(classics|press|publishing|publisher)\b.*$/i, "");
  // Drop life years and anything after them: "Austen, Jane,
  // 1775-1817 Emma. 1877" -> "Austen, Jane".
  name = name.replace(/[,\s]+\d{3,4}\s*[-–—]\s*\d{0,4}.*$/, "");
  name = name.replace(/[,\s]+(author|editor)\.?$/i, "");
  return name.replace(/[,\s]+$/, "").trim();
}
async function olAuthors(q) {
  const safe = q.replace(/[()"]/g, " ").trim();
  const resp = await olUpstream(BASE + " AND creator:(" + safe + ")", 48, ["creator", "downloads"]);
  const qWords = olCreatorWords(safe);
  const byKey = new Map();
  for (const d of resp.docs || []) {
    const creators = Array.isArray(d.creator) ? d.creator : [d.creator];
    for (const raw of creators) {
      const name = olCreatorDisplay(raw);
      if (!name || /^(not available|unknown|n\/?a)$/i.test(name)) continue;
      const words = olCreatorWords(name);
      if (!words.length) continue;
      // Keep only creators actually matching every query word, so
      // title-side noise never becomes an author chip.
      if (qWords.length && !qWords.every((w) => words.includes(w))) continue;
      const key = words.slice().sort().join(" ");
      const cur = byKey.get(key);
      const score = Number(d.downloads) || 0;
      if (!cur) byKey.set(key, { name, words, sample: 1, score });
      else {
        cur.sample++; cur.score = Math.max(cur.score, score);
        // Prefer display form without comma/year: "Rabindranath
        // Tagore" over "Tagore, Rabindranath, 1861-1941".
        if (!/[,]|\d{4}/.test(name) && /[,]|\d{4}/.test(cur.name)) cur.name = name;
      }
    }
  }
  const top = [...byKey.values()]
    .sort((a, b) => b.score - a.score || b.sample - a.sample).slice(0, 8);
  await Promise.all(top.map(async (a) => {
    try {
      const r = await olUpstream(
        BASE + " AND creator:(" + a.words.join(" AND ") + ")", 0, []);
      a.count = Number(r.numFound) || 0;
    } catch (e) { a.count = null; }
  }));
  return top.filter((a) => a.count === null || a.count > 0)
    .map((a) => ({ name: a.name, count: a.count }));
}
async function olSubjects() {
  return Promise.all(OL_SUBJECTS.map(async ([key, label]) => {
    try {
      const r = await olUpstream(BASE + " AND subject:(" + label + ")", 0, []);
      return { key, label, count: Number(r.numFound) || 0 };
    } catch (e) { return { key, label, count: null }; }
  }));
}

// --- Bengali-script query aliases (23 Dec 2026) ---
// archive.org metadata for Bangla books is mostly romanized, so a
// Bengali-script search (সঞ্চয়িতা) found nothing even when the book
// was in scope as "Sanchayita". Known Bengali titles/authors expand
// to their romanized forms as extra OR clauses; the original query
// still runs, so Bengali-script metadata keeps matching too.
// [bengali, romanized, field] — longest Bengali key wins first.
const BN_ALIASES = [
  // Titles
  ["সঞ্চয়িতা", "Sanchayita", "title"], ["গীতবিতান", "Gitabitan", "title"],
  ["গল্পগুচ্ছ", "(Galpaguccha) OR (Galpoguccha)", "title"],
  ["চোখের বালি", "Chokher Bali", "title"],
  ["শেষের কবিতা", "Shesher Kabita", "title"],
  ["ঘরে বাইরে", "Ghare Baire", "title"], ["নৌকাডুবি", "Noukadubi", "title"],
  ["দেবদাস", "Devdas", "title"], ["পথের দাবী", "Pather Dabi", "title"],
  ["চরিত্রহীন", "Charitrahin", "title"], ["পরিণীতা", "Parinita", "title"],
  ["শ্রীকান্ত", "Srikanta", "title"], ["গৃহদাহ", "Grihadaha", "title"],
  ["পথের পাঁচালী", "Pather Panchali", "title"],
  ["অপরাজিত", "Aparajito", "title"], ["আরণ্যক", "Aranyak", "title"],
  ["আদর্শ হিন্দু হোটেল", "Adarsha Hindu Hotel", "title"],
  ["পদ্মা নদীর মাঝি", "(Padma Nadir Majhi) OR (Padmanadir Majhi)", "title"],
  ["পুতুল নাচের ইতিকথা", "Putul Nacher Itikatha", "title"],
  ["বনলতা সেন", "Banalata Sen", "title"],
  ["রূপসী বাংলা", "Rupasi Bangla", "title"],
  ["আবোল তাবোল", "(Abol Tabol) OR Aboltabol", "title"], ["হযবরল", "Hajabarala", "title"],
  ["টুনটুনির বই", "Tuntunir Boi", "title"],
  ["আনন্দমঠ", "Anandamath", "title"],
  ["দেবী চৌধুরানী", "Devi Chaudhurani", "title"],
  ["কপালকুণ্ডলা", "Kapalkundala", "title"],
  ["বিষবৃক্ষ", "Bishabriksha", "title"],
  ["সুলতানার স্বপ্ন", "Sultana Swapna", "title"],
  ["চাঁদের পাহাড়", "Chander Pahar", "title"],
  // Authors (full name first, then short forms)
  ["রবীন্দ্রনাথ ঠাকুর", "Rabindranath Tagore", "creator"],
  ["শরৎচন্দ্র চট্টোপাধ্যায়", "Sarat Chandra Chattopadhyay", "creator"],
  ["বিভূতিভূষণ বন্দ্যোপাধ্যায়", "Bibhutibhushan Bandyopadhyay", "creator"],
  ["মানিক বন্দ্যোপাধ্যায়", "Manik Bandyopadhyay", "creator"],
  ["জীবনানন্দ দাশ", "Jibanananda Das", "creator"],
  ["সুকুমার রায়", "Sukumar Ray", "creator"],
  ["উপেন্দ্রকিশোর রায়চৌধুরী", "Upendrakishore Ray Chowdhury", "creator"],
  ["বঙ্কিমচন্দ্র চট্টোপাধ্যায়", "Bankim Chandra Chattopadhyay", "creator"],
  ["বেগম রোকেয়া", "Begum Rokeya", "creator"],
  ["মাইকেল মধুসূদন দত্ত", "Michael Madhusudan Dutt", "creator"],
  ["ঈশ্বরচন্দ্র বিদ্যাসাগর", "Ishwar Chandra Vidyasagar", "creator"],
  ["মীর মশাররফ হোসেন", "Mir Mosharraf Hossain", "creator"],
  ["দ্বিজেন্দ্রলাল রায়", "Dwijendralal Ray", "creator"],
  ["অবনীন্দ্রনাথ ঠাকুর", "Abanindranath Tagore", "creator"],
  ["সতীনাথ ভাদুড়ী", "Satinath Bhaduri", "creator"],
  ["রবীন্দ্রনাথ", "Rabindranath Tagore", "creator"],
  ["শরৎচন্দ্র", "Sarat Chandra Chattopadhyay", "creator"],
  ["বিভূতিভূষণ", "Bibhutibhushan Bandyopadhyay", "creator"],
  ["জীবনানন্দ", "Jibanananda Das", "creator"],
  ["বঙ্কিমচন্দ্র", "Bankim Chandra Chattopadhyay", "creator"],
].sort((a, b) => b[0].length - a[0].length);
// Extra OR clauses for a user query, "" when no alias matches.
function bnAliasClauses(q) {
  const clauses = [];
  let rest = String(q || "");
  for (const [bn, roman, field] of BN_ALIASES) {
    if (rest.includes(bn)) {
      clauses.push(field + ":(" + roman + ")");
      rest = rest.split(bn).join(" ");
    }
  }
  return clauses.length ? " OR " + clauses.join(" OR ") : "";
}
// Romanized author name for a Bengali author query (লেখক tab),
// or "" when the query is not a known Bengali author.
function bnAuthorAlias(q) {
  for (const [bn, roman, field] of BN_ALIASES)
    if (field === "creator" && String(q || "").includes(bn)) return roman;
  return "";
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600",
  };
  const q = clean(url.searchParams.get("q") || "", 80);
  if (url.searchParams.get("stats") === "1") {
    // Verified tile counts: three rows=0 numFound queries in
    // parallel, edge-cached a day. total is DERIVED as pdf+epubOnly
    // so homepage tiles always sum exactly, even if the live index
    // drifts by a few items between the upstream queries.
    const count = async (extra) => {
      const u = new URL("https://archive.org/advancedsearch.php");
      u.searchParams.set("q", BASE + extra);
      u.searchParams.set("rows", "0");
      u.searchParams.set("output", "json");
      const r = await fetch(u.toString(), {
        headers: { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" },
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw new Error("archive " + r.status);
      const d = await r.json();
      return Number(d && d.response && d.response.numFound) || 0;
    };
    try {
      const [pdf, epub, epubOnly] = await Promise.all([
        count(' AND format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF")'),
        count(" AND format:(EPUB)"),
        count(' AND format:(EPUB) AND NOT format:("Text PDF" OR "Image Container PDF" OR "Additional Text PDF")'),
      ]);
      return new Response(JSON.stringify({
        ok: true, total: pdf + epubOnly, pdf, epub, epubOnly,
        authors: OL_AUTHORS, authorsCounted: OL_AUTHORS_COUNTED,
        method: "archive.org numFound, primary format pdf/epubOnly; authors = distinct creator strings counted " + OL_AUTHORS_COUNTED,
        source: "Internet Archive",
      }), { status: 200, headers: { ...headers, "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: "openlibrary stats unavailable" }),
        { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
    }
  }
  if (url.searchParams.get("subjects") === "1") {
    try {
      const subjects = await olSubjects();
      return new Response(JSON.stringify({ ok: true, subjects }),
        { status: 200, headers: { ...headers, "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400" } });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, subjects: [] }),
        { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
    }
  }
  const authorsQ = clean(url.searchParams.get("authors") || "", 60);
  if (authorsQ) {
    if (authorsQ.length < 2)
      return new Response(JSON.stringify({ ok: true, authors: [] }), { status: 200, headers });
    try {
      const authors = await olAuthors(bnAuthorAlias(authorsQ) || authorsQ);
      return new Response(JSON.stringify({ ok: true, authors }), { status: 200, headers });
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, authors: [] }),
        { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
    }
  }
  const page = Math.min(500, Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1));
  const rows = Math.min(48, Math.max(1, parseInt(url.searchParams.get("rows") || "24", 10) || 24));
  // Default: all languages. Optional lang=<2-3 letter code> narrows to
  // one language under the same strict public-domain rule.
  const langRaw = (url.searchParams.get("lang") || "").toLowerCase();
  const lang = /^[a-z]{2,3}$/.test(langRaw) ? langRaw : "";
  let query = BASE;
  // Exact-book deep link (Telegram Read/Download buttons):
  // ?id=<archive identifier> returns that one book only, still
  // inside the same strict public-domain BASE scope above, so a
  // copyrighted/restricted identifier can never be opened this way.
  const exactIdRaw = url.searchParams.get("id") || "";
  const exactId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(exactIdRaw) ? exactIdRaw : "";
  if (exactId) query += " AND identifier:(" + exactId + ")";
  else if (lang) query += " AND language:" + lang;
  const subjectKey = (url.searchParams.get("subject") || "").toLowerCase();
  const subject = OL_SUBJECTS.find(([k]) => k === subjectKey);
  if (!exactId && subject) query += " AND subject:(" + subject[1] + ")";
  else if (!exactId && q) query += " AND (title:(" + q.replace(/[()"]/g, " ") + ") OR creator:(" + q.replace(/[()"]/g, " ") + ")" + bnAliasClauses(q) + ")";
  const api = new URL("https://archive.org/advancedsearch.php");
  api.searchParams.set("q", query);
  FIELDS.forEach((f) => api.searchParams.append("fl[]", f));
  const fetchRows = page === 1 ? Math.min(48, rows * 3) : rows;
  api.searchParams.set("rows", String(fetchRows));
  api.searchParams.set("page", String(page));
  api.searchParams.append("sort[]", "downloads desc");
  api.searchParams.set("output", "json");
  try {
    const up = await fetch(api.toString(), { headers: { "User-Agent": "BoiAranya/1.0 (+https://boi-aranya.pages.dev/)" }, signal: AbortSignal.timeout(8000) });
    if (!up.ok) throw new Error("archive " + up.status);
    const data = await up.json();
    const resp = data && data.response ? data.response : {};
    const docs = Array.isArray(resp.docs) ? resp.docs : [];
    const seen = new Set();
    const books = [];
    for (const d of docs) {
      const id = clean(d.identifier, 120);
      const title = clean(d.title, 200);
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      const formats = (Array.isArray(d.format) ? d.format : [d.format]).map((f) => String(f || ""));
      // Best format first (EPUB opens fast, then PDF); the download
      // proxy resolves the exact filename from item metadata on
      // click, so search needs no per-book metadata fan-out (fast).
      const avail = [];
      if (formats.some((f) => /^EPUB$/i.test(f))) avail.push("EPUB");
      if (formats.some((f) => /^(Text PDF|Image Container PDF|Additional Text PDF)$/i.test(f))) avail.push("PDF");
      if (!avail.length) avail.push("PDF");
      const dlFor = (ext) => "https://archive.org/download/" +
        encodeURIComponent(id) + "/" + encodeURIComponent(id) + ext;
      const downloadByFormat = {};
      avail.forEach((f) => { downloadByFormat[f] = dlFor("." + f.toLowerCase()); });
      const bestExt = avail.indexOf("EPUB") !== -1 ? ".epub" : ".pdf";
      books.push({
        id, title, author: olPickCreator(d),
        year: clean(d.date, 4),
        language: clean(Array.isArray(d.language) ? d.language[0] : d.language, 10),
        format: bestExt.slice(1), formats: avail, downloadByFormat,
        downloads: Number(d.downloads) || 0,
        cover: "https://archive.org/services/img/" + encodeURIComponent(id),
        pdf: downloadByFormat.PDF || "",
        download: dlFor(bestExt),
        source: "Internet Archive",
      });
    }
    // One card per title+author (see olDedupe); total stays the
    // trusted upstream numFound, only display cards are deduped.
    const deduped = olGroupBooks(books).slice(0, rows);
    deduped.forEach((b) => { if (/\.pdf$/.test(b.download)) b.pdf = b.download; });
    return new Response(
      JSON.stringify({ ok: true, total: resp.numFound || 0, page, rows, books: deduped, source: "Internet Archive" }),
      { status: 200, headers }
    );
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: "openlibrary unavailable", books: [], total: 0 }),
      { status: 502, headers: { ...headers, "Cache-Control": "no-store" } });
  }
}
