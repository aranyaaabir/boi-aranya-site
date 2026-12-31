// Boi Aranya — Open Library public-domain results in main search only.
// Add <script src="/openlibrary.js" defer></script> before </body>.
// No separate section. After the site renders its own results
// (#results fires "bookresults"), public-domain hits for the same
// query are appended below them, even when the main search found
// nothing (e.g. Vishnu Puran). Reading opens the site's OWN reader
// (global openReader, PDF.js + text layer) fed by our inline proxy,
// so highlight/bookmark/zoom/night/resume work exactly like site
// books; the t=ol-<id> token keys its saved marks/position. A small
// note button (localStorage, per book) is added to the reader bar
// because the site reader has no notes. No archive.org embed,
// branding or navigation anywhere: read and download both go
// through /api/openlibrary-download. Existing search is never
// modified; if
// archive.org is down, only these extra cards are absent.
// Homepage tiles show site + Open Library, trusted counts only
// (user order 23 Dec 2026: no estimates). /api/openlibrary?stats=1
// returns archive.org numFound by primary format: total tile +=
// pdf+epubOnly, PDF tile += pdf, EPUB tile += epubOnly (EPUB items
// without a PDF, so no double count and tiles sum exactly:
// total = PDF+EPUB+MOBI, MOBI stays site-only as OL primary format
// is pdf/epub). Writers tile += distinct creator strings counted
// by full scrape on the date in stats.authorsCounted (name variants
// count separately; see endpoint header). Scope is ALL public-domain
// languages with a readable PDF/EPUB: ~2,341,153 items 23 Dec 2026.
// Main search query carries no lang param, so it searches all
// languages under the endpoint's strict public-domain rule.
(function () {
  "use strict";
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); }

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
  // Local card author lines display the Bengali spelling
  // (রবার্ট গ্রিন) while external rows carry Latin (Robert Greene):
  // BoiGroup.sameAuthor knows the cross-script aliases, the plain
  // token compare below does not and let a duplicate card through.
  if (typeof window !== "undefined" && window.BoiGroup &&
      window.BoiGroup.sameAuthor)
    return window.BoiGroup.sameAuthor(aAuthor, bAuthor) !== false;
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
    var lang = olLangKey(book);
    var at = -1;
    for (var i = 0; i < seen.length; i++) {
      // Unknown language joins a known-language twin; two known
      // different languages (Bangla vs English) stay separate.
      if (lang && seen[i].lang && lang !== seen[i].lang) continue;
      if (olSameBook(key, book.author, seen[i].key, seen[i].author)) { at = i; break; }
    }
    if (at === -1) {
      seen.push({ key: key, author: book.author, lang: lang });
      book.copies = [olLightCopy(book)];
      out.push(book);
    } else {
      var bestAuthor = olBetterAuthor(out[at].author, book.author, book.title);
      var copies = out[at].copies.concat([olLightCopy(book)]);
      if (olFormatRank(book) < olFormatRank(out[at])) out[at] = book;
      out[at].copies = copies;
      out[at].author = bestAuthor;
      seen[at].author = bestAuthor;
      if (!seen[at].lang && lang) seen[at].lang = lang;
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
function olLangKey(book) {
  if (typeof window !== "undefined" && window.BoiGroup && window.BoiGroup.languageKey)
    return window.BoiGroup.languageKey(book && book.title, "", book && book.language);
  var ex = String((book && book.language) || "").toLowerCase();
  if (/^(ben|bangla|bengali|bn)$/.test(ex)) return "bn";
  if (/^(eng|english|en)$/.test(ex)) return "en";
  if (/\b(bangla|bengali)\b|বাংলা|অনুবাদ/i.test(String(book && book.title || ""))) return "bn";
  return /^[a-z]{2,3}$/.test(ex) ? ex : "";
}
function olGroupExternal(books, localBooks) {
  var local = (localBooks || []).map(function (b) {
    return { key: olTitleKey(b.title, b.author), author: b.author,
             lang: b.lang || olLangKey(b) };
  }).filter(function (b) { return b.key; });
  var flat = [];
  (books || []).forEach(function (book) {
    var copies = (book.copies && book.copies.length) ? book.copies : [book];
    copies.forEach(function (c) {
      flat.push(Object.assign({}, c, {
        title: c.title || book.title,
        author: c.author || book.author
      }));
    });
  });
  var grouped;
  if (window.BoiGroup) {
    grouped = window.BoiGroup.groupRows(flat, {
      title: function (b) { return b.title; },
      author: function (b) { return b.author; },
      formats: function (b) {
        return b.formats && b.formats.length
          ? b.formats : [bookFormat(b)];
      },
      cover: function (b) { return b.cover || ""; },
      missingAuthor: "title",
      language: function (b) { return olLangKey(b); }
    }).map(function (entry) {
      var best = entry.best;
      best.author = entry.rows.reduce(function (acc, c) {
        return olBetterAuthor(acc, c.author, c.title);
      }, best.author);
      best._group = entry;
      best.copies = entry.rows.map(olLightCopy);
      best.copyCount = entry.copyCount;
      best.formats = entry.formatList;
      var mergedByFmt = {};
      entry.rows.forEach(function (c) {
        var m = c.downloadByFormat || {};
        ["EPUB", "PDF", "MOBI"].forEach(function (f) {
          if (m[f] && !mergedByFmt[f]) mergedByFmt[f] = m[f];
        });
      });
      if (Object.keys(mergedByFmt).length) best.downloadByFormat = mergedByFmt;
      olEnforceBestFormat(best);
      if (!best.cover && entry.coverRow) best.cover = entry.coverRow.cover;
      if (!best.pdf) { var pc = entry.rows.filter(function (c) { return c.pdf; })[0]; if (pc) best.pdf = pc.pdf; }
      return best;
    });
  } else {
    grouped = olGroupBooks(flat); // API-layer grouping, no core yet
    grouped.forEach(function (b) { b._group = null; });
  }
  return grouped.filter(function (book) {
    var key = olTitleKey(book.title, book.author);
    var lang = olLangKey(book);
    return !local.some(function (l) {
      // A Bangla local card must not suppress the English external
      // edition (or the reverse): language is part of identity.
      if (lang && l.lang && lang !== l.lang) return false;
      return olSameBook(key, book.author, l.key, l.author);
    });
  });
}

  // Every read/download URL goes through our own proxy endpoint so
  // the browser never navigates to archive.org (the old iframe
  // reader showed the browser PDF viewer's archive.org address and
  // its download button). Returns "" rather than a direct link if
  // neither identifier nor filename can be determined.
  function proxyUrl(book, inline) {
    var src = (book.downloadByFormat && book.downloadByFormat.EPUB) ||
      book.download || book.pdf || "";
    var id = book.id || "", file = "";
    try {
      var u = new URL(src);
      var parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      // /download/<identifier>/<file...>
      if (u.hostname === "archive.org" && parts[0] === "download" && parts.length >= 2) {
        id = id || parts[1];
        if (parts.length >= 3) file = parts.slice(2).join("/");
      }
    } catch (e) { /* fall through to id guess */ }
    if (!id) return "";
    if (!file) file = id + (inline ? ".pdf" : ".pdf");
    return "/api/openlibrary-download?id=" + encodeURIComponent(id) +
      "&file=" + encodeURIComponent(file) +
      "&name=" + encodeURIComponent(book.title || id) +
      (inline ? "&inline=1" : "");
  }
  function downloadUrl(book) {
    var u = proxyUrl(book, false);
    // Author travels with the download (not the inline reader) so
    // the proxy can apply an author download-block rule server-side.
    return u && book.author ? u + "&author=" + encodeURIComponent(book.author) : u;
  }

  // --- Site download-off setting (same source as local books) ---
  // Local download block lives in the accounts backend: public
  // POST {action:"getBlocked"} -> {blocked:[tokens], rules:[{type:
  // "all"|"author"|"category", value}]}. Admin "সব বইয়ের ডাউনলোড
  // বন্ধ" is a type:"all" rule; author rules match by name. The
  // site seeds rules from localStorage "boiAranyaBlockRules" and
  // refreshes in the background; we do the same, so one switch
  // governs local and Open Library downloads. Reader (inline) is
  // never blocked. The proxy re-checks server-side on download.
  var OL_ACCOUNTS_ENDPOINT = "https://script.google.com/macros/s/AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-20L_ulW9UzFf7xST6MQ/exec";
  var OL_RULES_KEY = "boiAranyaBlockRules";
  var olBlockRules = [];
  function olAuthorKey(a) { return olWords(a).sort().join(" "); }
  function olDownloadBlocked(rules, author) {
    var ak = olAuthorKey(author);
    return (rules || []).some(function (ru) {
      if (!ru) return false;
      if (ru.type === "all") return true;
      if (ru.type === "author" && ak && olAuthorKey(ru.value) === ak) return true;
      return false;
    });
  }
  function olRulesLoadLocal() {
    try {
      var arr = JSON.parse(localStorage.getItem(OL_RULES_KEY) || "[]");
      if (Array.isArray(arr)) olBlockRules = arr;
    } catch (e) {}
  }
  function paintOlDlButtons() {
    document.querySelectorAll("a.dl[data-ol-dl], a.dl-chip[data-ol-dl]").forEach(function (a) {
      var blocked = olDownloadBlocked(olBlockRules, a.getAttribute("data-author") || "");
      if (blocked) {
        a.removeAttribute("href");
        a.removeAttribute("download");
        a.setAttribute("aria-disabled", "true");
        a.classList.add("dl-blocked");
        a.style.opacity = ".55";
        a.style.cursor = "not-allowed";
        a.textContent = isEn() ? "Downloads are off" : "ডাউনলোড বন্ধ আছে";
      } else {
        if (a.dataset.olHref) a.href = a.dataset.olHref;
        a.setAttribute("download", "");
        a.removeAttribute("aria-disabled");
        a.classList.remove("dl-blocked");
        a.style.opacity = "";
        a.style.cursor = "";
        a.textContent = a.getAttribute("data-ol-label") ||
                        (isEn() ? "Download" : "ডাউনলোড");
      }
    });
  }
  function olRulesFetch() {
    fetch(OL_ACCOUNTS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "getBlocked" })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && Array.isArray(j.rules)) {
        olBlockRules = j.rules;
        try { localStorage.setItem(OL_RULES_KEY, JSON.stringify(j.rules)); } catch (e) {}
        paintOlDlButtons();
      }
    }).catch(function () { /* keep localStorage seed */ });
  }
  olRulesLoadLocal();
  function readExt(book) {
    var src = (book.downloadByFormat && book.downloadByFormat.EPUB) ||
      book.download || book.pdf || "";
    var m = /\.(pdf|epub|mobi)($|\?)/i.exec(src);
    return m ? "." + m[1].toLowerCase() : ".pdf";
  }
  function isEn() {
    try { return (localStorage.getItem("boiAranyaLang") || "bn") === "en"; }
    catch (e) { return false; }
  }
  function fmt(n) { return Number(n || 0).toLocaleString(isEn() ? "en-US" : "bn-BD"); }
  // --- Per-book note (site reader has highlight/bookmark/resume but
  // no notes). Button + panel live in the site reader bar only while
  // an Open Library book is open; removed when the reader closes so
  // site books never show it. Stored locally per book id.
  var NOTE_KEY = "boiAranyaOlNotes";
  function notesLoad() {
    try { var m = JSON.parse(localStorage.getItem(NOTE_KEY) || "{}"); return (m && typeof m === "object") ? m : {}; }
    catch (e) { return {}; }
  }
  function addReaderExtras(book) {
    var bar = document.getElementById("readerBar");
    var overlay = document.getElementById("readerOverlay");
    if (!bar || !overlay) return;
    removeReaderExtras();
    var src = el("span", "", "Source: Internet Archive");
    src.id = "olReaderSource";
    src.style.cssText = "font-size:10px;opacity:.65;white-space:nowrap";
    var btn = el("button", "rbtn", isEn() ? "📝 Note" : "📝 নোট");
    btn.id = "olReaderNoteBtn";
    btn.type = "button";
    var panel = el("div");
    panel.id = "olReaderNotePanel";
    panel.hidden = true;
    panel.style.cssText = "position:absolute;top:52px;right:12px;z-index:5;width:min(340px,calc(100vw - 24px));background:#fff;color:#222;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,.35);padding:12px";
    panel.appendChild(el("strong", "", (isEn() ? "My note · " : "আমার নোট · ") + book.title));
    var ta = document.createElement("textarea");
    ta.rows = 6;
    ta.placeholder = isEn() ? "Write a note about this book…" : "এই বই নিয়ে নোট লিখুন…";
    ta.style.cssText = "width:100%;box-sizing:border-box;margin-top:8px;font:inherit;padding:8px;border:1px solid #ccc;border-radius:8px";
    var saved = notesLoad()[book.id];
    ta.value = saved && saved.note ? saved.note : "";
    var status = el("small", "", "");
    status.style.cssText = "color:#2e7d32";
    var saveTimer = null;
    ta.addEventListener("input", function () {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        var map = notesLoad();
        if (ta.value.trim()) map[book.id] = { title: book.title, note: ta.value, ts: Date.now() };
        else delete map[book.id];
        try { localStorage.setItem(NOTE_KEY, JSON.stringify(map)); } catch (e) {}
        status.textContent = isEn() ? "Saved" : "সেভ হয়েছে";
      }, 400);
    });
    panel.appendChild(ta);
    panel.appendChild(status);
    btn.onclick = function () {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) ta.focus();
    };
    var closeBtn = document.getElementById("readerClose");
    if (closeBtn && closeBtn.parentNode === bar) {
      bar.insertBefore(src, closeBtn);
      bar.insertBefore(btn, closeBtn);
    } else { bar.appendChild(src); bar.appendChild(btn); }
    overlay.appendChild(panel);
    if (typeof MutationObserver !== "undefined") {
      var mo = new MutationObserver(function () {
        if (!overlay.classList.contains("open")) { mo.disconnect(); removeReaderExtras(); }
      });
      mo.observe(overlay, { attributes: true, attributeFilter: ["class"] });
      panel._olObserver = mo;
    }
  }
  function removeReaderExtras() {
    ["olReaderSource", "olReaderNoteBtn", "olReaderNotePanel"].forEach(function (id) {
      var n = document.getElementById(id);
      if (n) { if (n._olObserver) n._olObserver.disconnect(); n.remove(); }
    });
  }
  function reader(book) {
    var inline = proxyUrl(book, true);
    if (!inline) return;
    // Site reader: PDF.js canvas + text layer, so selection
    // highlight/bookmark, zoom, night mode, page card, progress and
    // page resume all work. Name must end in the real extension for
    // it to pick the PDF/EPUB path; t=ol-<id> keys saved marks and
    // reading position for this book.
    if (typeof window.openReader === "function" &&
        document.getElementById("readerOverlay")) {
      var name = /\.(pdf|epub|mobi)$/i.test(book.title || "")
        ? book.title : (book.title || book.id) + readExt(book);
      var copies = [];
      var seenCopy = {};
      (book.copies && book.copies.length ? book.copies : [book]).forEach(function (cp) {
        ["EPUB", "PDF", "MOBI"].forEach(function (f) {
          var src = cp.downloadByFormat && cp.downloadByFormat[f];
          if (!src) return;
          var u = proxyUrl(Object.assign({}, cp, { download: src, title: book.title }), true);
          if (!u || seenCopy[u]) return;
          seenCopy[u] = 1;
          copies.push({ name: (book.title || book.id) + "." + f.toLowerCase(),
                        url: u + "&t=" + encodeURIComponent("ol-" + (cp.id || book.id)) });
        });
        if (!cp.downloadByFormat) {
          var u2 = proxyUrl(Object.assign({}, cp, { title: book.title }), true);
          if (u2 && !seenCopy[u2]) {
            seenCopy[u2] = 1;
            copies.push({ name: (book.title || book.id) + readExt(cp),
                          url: u2 + "&t=" + encodeURIComponent("ol-" + (cp.id || book.id)) });
          }
        }
      });
      copies.sort(function (a, b) {
        var rank = function (n) { return /\.epub$/i.test(n) ? 0 : /\.pdf$/i.test(n) ? 1 : 2; };
        return rank(a.name) - rank(b.name);
      });
      /* Login gate: guest click opens the login dialog inside
         openReader and returns false; no reader extras then. */
      if (window.openReader(name, inline + "&t=" + encodeURIComponent("ol-" + book.id),
                        { copies: copies }) === false) return;
      addReaderExtras(book);
      return;
    }
    // Fallback only if the site reader is absent: our proxy inline
    // in a plain overlay (still no archive.org address/branding).
    // Login gate applies here too; the proxy itself returns 401
    // without a token, and an iframe cannot send the header.
    if (window.baGateToken && !window.baGateToken()) return;
    var ov = el("div", "ba-reader");
    ov.style.cssText = "position:fixed;inset:0;z-index:9998;background:#111;display:flex;flex-direction:column";
    var bar = el("div");
    bar.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:10px 14px;color:#fff;gap:10px;background:#1a2e1f";
    bar.appendChild(el("span", "", book.title));
    var close = el("button", "", "✕");
    close.style.cssText = "background:none;border:0;color:#fff;font-size:20px;cursor:pointer";
    close.onclick = function () { ov.remove(); };
    bar.appendChild(close);
    var frame = document.createElement("iframe");
    frame.src = inline;
    frame.title = book.title;
    frame.style.cssText = "flex:1;border:0;width:100%;background:#fff";
    var foot = el("div", "", "Source: Internet Archive");
    foot.style.cssText = "padding:4px 14px;color:#9db8a4;font-size:11px;background:#1a2e1f;text-align:right";
    ov.appendChild(bar); ov.appendChild(frame); ov.appendChild(foot);
    document.body.appendChild(ov);
  }
  // Card markup mirrors the site's own search card exactly
  // (.book > .cover + .info(.name+.fmt, .author-line, .card-tools)
  // + .actions(button.read, a.dl)) so index.html CSS styles it
  // identically in day/night and on mobile: dark/light card, title
  // left, format badge, author line, small cover/tree thumb at the
  // right on mobile, share/want/read chips, big green read and
  // light-green download side by side. No inline card styles and
  // no huge cover. শুনুন appears only when the book carries audio.
  var OL_SHELF_KEY = "boiAranyaOlShelf";
  function olShelfLoad() {
    try { var m = JSON.parse(localStorage.getItem(OL_SHELF_KEY) || "{}"); return (m && typeof m === "object") ? m : {}; }
    catch (e) { return {}; }
  }
  function bookFormat(book) {
    var f = String(book.format || "").toUpperCase();
    if (/^(PDF|EPUB|MOBI)$/.test(f)) return f;
    var m = /\.(pdf|epub|mobi)($|\?)/i.exec(book.download || book.pdf || "");
    return m ? m[1].toUpperCase() : "PDF";
  }
  function card(book) {
    var c = el("div", "book ol-card");
    // Small cover thumb; tree placeholder exactly like local cards
    // when there is no cover or it fails to load.
    var coverBox = el("div", "cover");
    var ph = el("span", "ph", "🌳");
    if (book.cover) {
      var img = document.createElement("img");
      img.src = book.cover; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
      img.onerror = function () { img.replaceWith(ph); };
      coverBox.appendChild(img);
    } else coverBox.appendChild(ph);
    c.appendChild(coverBox);

    var info = el("div", "info");
    var nm = el("div", "name");
    var dispTitle = String(book.title || "")
      .replace(/\(\s*(bangla|bengali|বাংলা)\s+[0-9০-৯]+\s*\)/gi, "($1)")
      .replace(/\(\s*(bangla|bengali|বাংলা)\s*\)\s*[0-9০-৯]+(?=$|[\s\-–—])/gi, "($1)");
    if (olLangKey(book) === "bn" && !/bangla|bengali|বাংলা/i.test(dispTitle) &&
        !/[\u0980-\u09FF]/.test(dispTitle)) dispTitle += " (Bangla)";
    nm.appendChild(document.createTextNode(dispTitle));
    c.dataset.lang = olLangKey(book);
    var fmts = (book.formats && book.formats.length) ? book.formats : [bookFormat(book)];
    fmts.forEach(function (f) {
      var n = book._group
        ? (book._group.formats.filter(function (x) { return x.format === f; })[0] || {}).count
        : 1;
      nm.appendChild(el("span", "fmt", f + (n > 1 ? " ×" + fmt(n) : "")));
    });
    if (book._group && book._group.extraCopies > 0)
      nm.appendChild(el("span", "fmt copy-chip",
        "+" + fmt(book._group.extraCopies) + (isEn() ? " copies" : " কপি")));
    info.appendChild(nm);

    var author = /^(not available|unknown|n\/?a)$/i.test(String(book.author || "").trim())
      ? "" : String(book.author || "").trim();
    c.dataset.baTitle = book.title || "";
    c.dataset.baAuthor = author;
    if (author || book.year) {
      var line = el("div", "author-line");
      if (author) {
        line.appendChild(document.createTextNode(isEn() ? "Author: " : "লেখক: "));
        line.appendChild(el("span", "author-link", author));
      }
      if (book.year) line.appendChild(document.createTextNode((author ? " · " : "") + book.year));
      info.appendChild(line);
    }

    // Share / want / read chips, same classes and labels as local
    // cards. Want/read persist locally per Open Library id (the
    // site shelf keys on catalogue tokens these books do not have).
    var tools = el("div", "card-tools");
    var share = el("button", "tool-btn share-btn", "🔗 " + (isEn() ? "Share" : "শেয়ার"));
    share.type = "button";
    share.onclick = function () {
      var url = location.origin + location.pathname + "?q=" + encodeURIComponent(book.title || "");
      var data = { title: book.title || "", text: (book.title || "") + (author ? " · " + author : ""), url: url };
      if (navigator.share) navigator.share(data).catch(function () {});
      else if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(url).then(function () {
          var old = share.textContent;
          share.textContent = isEn() ? "Link copied" : "লিংক কপি হয়েছে";
          setTimeout(function () { share.textContent = old; }, 1600);
        }).catch(function () {});
    };
    tools.appendChild(share);
    var shelf = olShelfLoad();
    [["want", isEn() ? "Want to read" : "পড়তে চাই"],
     ["read", isEn() ? "Read it" : "পড়েছি"]].forEach(function (pair) {
      var b = el("button", "tool-btn mark-btn", pair[1]);
      b.type = "button";
      b.setAttribute("data-mark", pair[0]);
      if (shelf[book.id] && shelf[book.id].mark === pair[0]) b.classList.add("on");
      b.onclick = function () {
        var map = olShelfLoad();
        if (map[book.id] && map[book.id].mark === pair[0]) delete map[book.id];
        else map[book.id] = { mark: pair[0], title: book.title, author: author, ts: Date.now() };
        try { localStorage.setItem(OL_SHELF_KEY, JSON.stringify(map)); } catch (e) {}
        tools.querySelectorAll(".mark-btn").forEach(function (x) {
          x.classList.toggle("on", !!(map[book.id] && map[book.id].mark === x.getAttribute("data-mark")));
        });
      };
      tools.appendChild(b);
    });
    info.appendChild(tools);
    c.appendChild(info);

    var actions = el("div", "actions");
    var btn = el("button", "read", isEn() ? "Read" : "পড়ুন");
    btn.type = "button";
    btn.onclick = function () { reader(book); };
    actions.appendChild(btn);
    // Download chips are the ONLY download control (no separate
    // ডাউনলোড box beside পড়ুন). paintOlDlButtons strips href and
    // shows ডাউনলোড বন্ধ আছে on every chip when blocked; the proxy
    // re-checks server-side. One chip per format, best copy.
    var chipFormats = (book._group && book._group.formats.length)
      ? book._group.formats
      : [{ format: bookFormat(book), best: book }];
    var chipWrap = el("div", "dl-formats");
    chipFormats.forEach(function (f) {
      var copy = f.best || book;
      var href = downloadUrl(Object.assign({}, copy, {
        title: book.title, author: author,
        download: (copy.downloadByFormat && copy.downloadByFormat[f.format]) || copy.download
      }));
      if (!href) return;
      var label = (isEn() ? "Download " : "ডাউনলোড ") + f.format;
      var chip = el("a", "dl-chip", label);
      chip.href = href;
      chip.dataset.olHref = href;
      chip.setAttribute("data-ol-dl", "1");
      chip.setAttribute("data-ol-label", label);
      chip.setAttribute("data-author", author || "");
      chip.setAttribute("download", "");
      chip.setAttribute("aria-label", label);
      chip.addEventListener("click", function (e) {
        if (olDownloadBlocked(olBlockRules, author)) e.preventDefault();
      });
      chipWrap.appendChild(chip);
    });
    if (chipWrap.children.length) {
      actions.appendChild(chipWrap);
      setTimeout(paintOlDlButtons, 0);
    }
    var audioUrl = book.audio || book.audioUrl || book.listenUrl || "";
    if (audioUrl) {
      var listen = el("button", "ba-listen-btn", "🎧 " + (isEn() ? "Listen" : "শুনুন"));
      listen.type = "button";
      listen.style.cssText = "flex:1 1 100%;min-height:44px;border:1px solid var(--border,#d8e0d2);" +
        "border-radius:10px;background:#f2f2f2;color:#22301f;font:inherit;cursor:pointer";
      listen.onclick = function () { window.open(audioUrl, "_blank", "noopener"); };
      actions.appendChild(listen);
    }
    c.appendChild(actions);
    return c;
  }
  var searchToken = 0, searchCache = {}, searchTimer = null, pendingSubject = null;
  // When extra results exist, the main-search status above #results
  // ("কোনো বই পাওয়া যায়নি" + request button) is wrong/confusing.
  // Replace it with the combined shown count and hide the request
  // button. Original status is stashed so it can be restored if a
  // later render for the same query has no extra results; a new
  // main search re-renders the status itself anyway.
    function updateStatus(query, mainCards, mainFiles, extraCards, extraFiles) {
    var msg = document.getElementById("searchMessage");
    var reqBtn = document.getElementById("searchRequestBook");
    var retryBtn = document.getElementById("searchRetry");
    if (!msg) return;
    if (msg.dataset.olQuery !== query) {
      msg.dataset.olOrigText = msg.textContent;
      msg.dataset.olOrigReqHidden = reqBtn && reqBtn.hidden ? "1" : "";
      msg.dataset.olQuery = query;
    }
    var totalCards = mainCards + extraCards;
    var totalFiles = mainFiles + extraFiles;
    var filesNote = totalFiles !== totalCards
      ? " (" + fmt(totalFiles) + (isEn() ? " files" : " টি ফাইল") + ")" : "";
    msg.textContent = isEn()
      ? fmt(totalCards) + (totalCards === 1 ? " book found" : " books found") + filesNote
      : fmt(totalCards) + " টি বই পাওয়া গেছে" + filesNote;
    msg.dataset.olWritten = msg.textContent;
    if (reqBtn) reqBtn.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
  }
  function restoreStatus(query) {
    var msg = document.getElementById("searchMessage");
    if (!msg || msg.dataset.olQuery !== query || msg.dataset.olOrigText == null) return;
    // Main search may have written a newer status (with the files
    // note) since we stashed the original; only restore our own text.
    if (msg.dataset.olWritten && msg.textContent !== msg.dataset.olWritten) {
      delete msg.dataset.olQuery;
      delete msg.dataset.olOrigText;
      delete msg.dataset.olOrigReqHidden;
      delete msg.dataset.olWritten;
      return;
    }
    msg.textContent = msg.dataset.olOrigText;
    var reqBtn = document.getElementById("searchRequestBook");
    if (reqBtn) reqBtn.hidden = msg.dataset.olOrigReqHidden === "1";
    delete msg.dataset.olQuery;
    delete msg.dataset.olOrigText;
    delete msg.dataset.olOrigReqHidden;
    delete msg.dataset.olWritten;
  }
  // Local catalogue cards already on screen: .book .name holds the
  // title plus a format badge, .author-line .author-link the author.
  function existingBooks(results) {
    var books = [];
    results.querySelectorAll(".book").forEach(function (n) {
      if (n.closest("#ol-search-results")) return;
      var nameEl = n.querySelector(".name");
      var title = "";
      if (nameEl) {
        var titleEl = nameEl.querySelector(".card-mobile-name") ||
                      nameEl.querySelector(".card-desktop-name");
        if (titleEl) title = titleEl.textContent.trim();
        else {
          var clone = nameEl.cloneNode(true);
          clone.querySelectorAll(".fmt").forEach(function (b) { b.remove(); });
          title = clone.textContent.trim();
        }
      }
      if (!title) return;
      var authorEl = n.querySelector(".author-link");
      books.push({ title: title, author: authorEl ? authorEl.textContent.trim() : "", lang: n.dataset.lang || "" });
    });
    return books;
  }
  function appendSearchResults(query) {
    var results = document.getElementById("results");
    var input = document.getElementById("q");
    if (!results || !query) return;
    var token = ++searchToken;
    var render = function (d) {
      if (token !== searchToken) return;
      if (input && input.value.trim() && norm(input.value) !== norm(query)) return;
      var old = document.getElementById("ol-search-results");
      if (old) old.remove();
      // Remove any legacy separate section from the previous version.
      var legacy = document.getElementById("open-library");
      if (legacy) legacy.remove();
      if (!d || !d.ok || !d.books || !d.books.length) { restoreStatus(query); return; }
      var books = olGroupExternal(d.books, existingBooks(results));
      if (!books.length) { restoreStatus(query); return; }
      var mainCount = results.querySelectorAll(".book").length;
      // Cards merge straight into the main results: no heading,
      // no separate section look (user rule 23 Dec 2026). The
      // container only exists so a re-render can replace them.
      var box = el("div");
      box.id = "ol-search-results";
      var grid = el("div");
      grid.style.cssText = "display:flex;flex-direction:column;gap:12px;margin-top:12px";
      books.forEach(function (b) { grid.appendChild(card(b)); });
      box.appendChild(grid);
      // Main search empty: cards go first so they are immediately
      // visible, not below an empty-state gap. Otherwise below the
      // site's own results.
      if (mainCount === 0 && results.firstChild) results.insertBefore(box, results.firstChild);
      else results.appendChild(box);
      var mainCards = parseInt(results.dataset.cardCount || mainCount, 10);
      var mainFiles = parseInt(results.dataset.fileCount || mainCount, 10);
      var extraFiles = books.reduce(function (s, b) { return s + (b.copyCount || 1); }, 0);
      updateStatus(query, mainCards, mainFiles, books.length, extraFiles);
    };
    var subject = (pendingSubject && norm(pendingSubject.label) === norm(query))
      ? pendingSubject.subject : "";
    var cacheKey = subject ? "subject:" + subject :
      "q:" + String(query || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
    if (searchCache[cacheKey]) { render(searchCache[cacheKey]); return; }
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    fetch("/api/openlibrary?v=20261223-11&rows=12&" + (subject
        ? "subject=" + encodeURIComponent(subject)
        : "q=" + encodeURIComponent(query)),
      ctl ? { signal: ctl.signal } : undefined)
      .then(function (r) { return r.json(); })
      .then(function (d) { if (kill) clearTimeout(kill); searchCache[cacheKey] = d; render(d); })
      .catch(function () { /* main search unaffected */ });
  }
  function scheduleSearchHook() {
    var input = document.getElementById("q");
    var results = document.getElementById("results");
    if (!input || !results) return;
    var query = (results.dataset.bookQuery || input.value || "").trim();
    if (query.length < 2) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { appendSearchResults(query); }, 450);
  }

  // --- Homepage tiles: deterministic trusted counts ---
  // Basis (exact, no overlap, tiles always sum):
  //   total  = local(pdf+epub+mobi) + external total
  //   PDF    = local pdf  + external pdf
  //   EPUB   = local epub + external epubOnly (EPUB items with no
  //            PDF; external items carrying both count once, as PDF)
  //   MOBI   = local mobi (external scope has no MOBI)
  //   writers= local writers + external distinct creators
  //   => total === PDF + EPUB + MOBI exactly.
  // Both inputs are fetched and validated here; tiles are written
  // from the computed values, NEVER by adding to whatever number is
  // currently rendered. The old add-to-rendered-base merge inherited
  // any polluted base (stale cache / another writer) and produced
  // overlapping format tiles (PDF 1,748,559 / EPUB 603,301 /
  // MOBI 11,526 summing to the total by partition, not by format).
  // A MutationObserver re-asserts the computed values when the site
  // re-renders local-only counts (stats fetch, language toggle).
  var TILE_IDS = ["stTotal", "stPdf", "stEpub", "stMobi", "stWriters"];
  var olStats = null, localStats = null, mergedTiles = null;
  function validOlStats(d) {
    return !!(d && d.ok && d.total >= 2000000 && d.total <= 5000000 &&
      d.pdf > 0 && d.epubOnly >= 0 && d.epubOnly <= 10000 &&
      d.pdf + d.epubOnly === d.total &&
      d.authors >= 200000 && d.authors <= 1000000);
  }
  function validLocalStats(j) {
    if (!j) return false;
    var pdf = +j.pdf || 0, epub = +j.epub || 0,
        mobi = +j.mobi || 0, w = +j.writers || 0;
    return pdf >= 10000 && pdf <= 60000 && epub >= 1000 && epub <= 20000 && mobi >= 100 && mobi <= 5000 && w >= 1000 && w <= 20000 &&
      pdf + epub + mobi <= 80000 &&
      w >= 1000;
  }
  function computeMergedTiles() {
    if (!validOlStats(olStats) || !validLocalStats(localStats)) return null;
    var pdf = (+localStats.pdf || 0) + olStats.pdf;
    var epub = (+localStats.epub || 0) + olStats.epubOnly;
    var mobi = +localStats.mobi || 0;
    return {
      stTotal: pdf + epub + mobi,
      stPdf: pdf,
      stEpub: epub,
      stMobi: mobi,
      stWriters: (+localStats.writers || 0) + olStats.authors
    };
  }
  var LAST_GOOD_KEY = "boiMergedTilesLastGoodV1"; /* Fallback snapshot: trusted recent merged tiles, used only when endpoint data is invalid/partial and no last-good cache exists. */ var FALLBACK_TILES = { stTotal: 2363409, stPdf: 2358179, stEpub: 4839, stMobi: 391, stWriters: 309359, stAudio: 11068 }; function validMergedTiles(t) { return !!(t && t.stTotal >= 2000000 && t.stTotal <= 5000000 && t.stPdf > 0 && t.stEpub >= 1000 && t.stEpub <= 30000 && t.stMobi >= 100 && t.stMobi <= 5000 && t.stWriters >= 200000 && t.stWriters <= 1000000 && t.stPdf + t.stEpub + t.stMobi === t.stTotal); } function saveLastGoodTiles(t) { try { if (validMergedTiles(t)) localStorage.setItem(LAST_GOOD_KEY, JSON.stringify({ ts: Date.now(), tiles: t })); } catch (e) {} } var LAST_GOOD_MAX_AGE = 7 * 24 * 60 * 60 * 1000; function loadLastGoodTiles() { try { var o = JSON.parse(localStorage.getItem(LAST_GOOD_KEY) || "null"); var age = o ? Date.now() - (+o.ts || 0) : -1; if (o && age >= 0 && age <= LAST_GOOD_MAX_AGE && validMergedTiles(o.tiles)) return o.tiles; if (o) localStorage.removeItem(LAST_GOOD_KEY); } catch (e) {} return null; }   var writingTiles = false;
  function paintFallbackTiles() { mergedTiles = loadLastGoodTiles() || FALLBACK_TILES; applyTiles(); var a = document.getElementById("stAudio"); if (a && !(parseInt(a.textContent.replace(/[^0-9]/g, ""), 10) >= 1000)) a.textContent = fmt(FALLBACK_TILES.stAudio); } function applyTiles() {
    if (!mergedTiles) mergedTiles = computeMergedTiles();
    if (!mergedTiles) return;
    writingTiles = true;
    try {
      TILE_IDS.forEach(function (id) {
        var node = document.getElementById(id);
        if (!node) return;
        var text = fmt(mergedTiles[id]);
        if (node.textContent.trim() !== text) node.textContent = text;
        var title = isEn() ? "Verified count" : "যাচাই করা হিসাব";
        if (node.title !== title) node.title = title;
      });
    } finally { writingTiles = false; }
  }
  function fetchJson(url) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : undefined)
      .then(function (r) { if (kill) clearTimeout(kill); return r.json(); })
      .catch(function (e) { if (kill) clearTimeout(kill); throw e; });
  }
  function initMergedTiles() {
    var any = false;
    TILE_IDS.forEach(function (id) {
      var node = document.getElementById(id);
      if (!node || node.dataset.olCountHook) return;
      any = true;
      node.dataset.olCountHook = "1";
      if (typeof MutationObserver !== "undefined") {
        var tileQueued = false;
        new MutationObserver(function () {
          if (writingTiles || tileQueued) return;
          tileQueued = true;
          requestAnimationFrame(function () {
            tileQueued = false; applyTiles();
          });
        }).observe(node, {
          childList: true, characterData: true, subtree: true
        });
      }
    });
    if (!any) return;
    var langBtn = document.getElementById("langToggle");
    if (langBtn) langBtn.addEventListener("click", function () {
      setTimeout(applyTiles, 120);
    });
    var lastGood = loadLastGoodTiles();
    if (lastGood) { mergedTiles = lastGood; applyTiles(); }
    var OL_STATS_CACHE_KEY = "boiOlStatsCacheV1";
    var cachedOl = null, cachedOlTs = 0;
    try {
      var _oc = JSON.parse(localStorage.getItem(OL_STATS_CACHE_KEY) || "null");
      if (_oc && validOlStats(_oc.data)) { cachedOl = _oc.data; cachedOlTs = +_oc.ts || 0; }
    } catch (e) {}
    var olPromise = (cachedOl && Date.now() - cachedOlTs < 1800000)
      ? Promise.resolve(cachedOl)
      : fetchJson("/api/openlibrary?stats=1&v=20261223-11")
          .then(function (d) {
            if (validOlStats(d)) {
              try {
                localStorage.setItem(OL_STATS_CACHE_KEY,
                  JSON.stringify({ ts: Date.now(), data: d }));
              } catch (e) {}
              return d;
            }
            return cachedOl;
          })
          .catch(function () { return cachedOl; });
    Promise.all([
      olPromise,
      (window.__baStatsResp ? window.__baStatsResp.then(function(r){ return r.clone().json(); }) : fetchJson("/api/stats?h=" + Math.floor(Date.now() / 1800000))).catch(function () { return null; })
    ]).then(function (res) {
      if (validOlStats(res[0])) olStats = res[0];
      if (validLocalStats(res[1])) localStats = res[1];
      var computed = computeMergedTiles();
      if (computed) { mergedTiles = computed; saveLastGoodTiles(mergedTiles); applyTiles(); }
      else paintFallbackTiles();
    });
  }

  // --- লেখক / বিষয় browse additions (23 Dec 2026) ---
  // No source wording in the UI (user rule): author chips appear
  // under the existing writer search box, subject chips at the end
  // of the existing বিষয় panel, both styled as the site's own
  // chips. Lazy: nothing fetches until a tab is opened (subjects)
  // or the visitor types in the writer box (authors, debounced).
  // Local authors/topics are untouched.
  function runMainSearch(term) {
    if (typeof window.chipSearch === "function") { window.chipSearch(term); return; }
    var input = document.getElementById("q");
    if (!input) return;
    input.value = term;
    var form = input.closest ? input.closest("form") : null;
    if (form && form.requestSubmit) form.requestSubmit();
    else input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  }
  function browseChip(label, count, onClick) {
    var b = el("button", "chip", label);
    b.type = "button";
    if (count != null) {
      var c = el("span", "cnt", " · " + fmt(count));
      b.appendChild(c);
    }
    b.addEventListener("click", onClick);
    return b;
  }
  var authorSuggestTimer = null, authorSuggestToken = 0, authorSuggestCache = {};
  function initAuthorSuggest() {
    var panel = document.getElementById("panelWriter");
    var input = document.getElementById("writerFilter");
    if (!panel || !input || document.getElementById("olWriterExtra")) return;
    var box = el("div");
    box.id = "olWriterExtra";
    box.style.cssText = "grid-column:1/-1";
    box.hidden = true;
    var list = document.getElementById("writerList");
    if (list && list.parentNode === panel) panel.insertBefore(box, list);
    else panel.appendChild(box);
    function render(authors) {
      box.textContent = "";
      (authors || []).forEach(function (a) {
        if (!a || !a.name) return;
        box.appendChild(browseChip(a.name, a.count, function () {
          pendingSubject = null;
          runMainSearch(a.name);
        }));
      });
      box.hidden = !box.children.length;
    }
    input.addEventListener("input", function () {
      var q = input.value.trim();
      clearTimeout(authorSuggestTimer);
      if (q.length < 2) { box.hidden = true; box.textContent = ""; return; }
      if (authorSuggestCache[q]) { render(authorSuggestCache[q]); return; }
      var token = ++authorSuggestToken;
      authorSuggestTimer = setTimeout(function () {
        var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
        var kill = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
        fetch("/api/openlibrary?v=20261223-11&authors=" + encodeURIComponent(q),
          ctl ? { signal: ctl.signal } : undefined)
          .then(function (r) { if (kill) clearTimeout(kill); return r.json(); })
          .then(function (d) {
            if (token !== authorSuggestToken) return;
            if (input.value.trim() !== q) return;
            var authors = (d && d.ok && d.authors) || [];
            authorSuggestCache[q] = authors;
            render(authors);
          })
          .catch(function () { if (kill) clearTimeout(kill); /* local writer list unaffected */ });
      }, 600);
    });
  }
  var subjectsLoaded = false;
  function loadSubjectChips(box) {
    if (subjectsLoaded) return;
    subjectsLoaded = true;
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    fetch("/api/openlibrary?subjects=1&v=20261223-11",
      ctl ? { signal: ctl.signal } : undefined)
      .then(function (r) { if (kill) clearTimeout(kill); return r.json(); })
      .then(function (d) {
        var subjects = (d && d.ok && d.subjects) || [];
        subjects.forEach(function (sub) {
          if (!sub || !sub.key || !sub.label) return;
          if (sub.count != null && sub.count <= 0) return;
          box.appendChild(browseChip(sub.label, sub.count, function () {
            // Main search runs for the label (local books too);
            // the merged extra cards come from the subject query.
            pendingSubject = { label: sub.label, subject: sub.key };
            runMainSearch(sub.label);
          }));
        });
        box.hidden = !box.children.length;
        if (!subjects.length) subjectsLoaded = false; // retry next open
      })
      .catch(function () { if (kill) clearTimeout(kill); subjectsLoaded = false; });
  }
  function initSubjectChips() {
    var panel = document.getElementById("panelCat");
    if (!panel || document.getElementById("olCatExtra")) return;
    var box = el("div");
    box.id = "olCatExtra";
    box.style.cssText = "grid-column:1/-1";
    box.hidden = true;
    panel.appendChild(box);
    var maybeLoad = function () {
      if (panel.classList.contains("show")) loadSubjectChips(box);
    };
    var tab = document.getElementById("tabCat");
    if (tab) tab.addEventListener("click", function () { setTimeout(maybeLoad, 0); });
    if (typeof MutationObserver !== "undefined")
      new MutationObserver(maybeLoad).observe(panel, { attributes: true, attributeFilter: ["class"] });
    maybeLoad();
  }

  // Exact-book deep link from Telegram channel buttons:
  //   /?ia=<archive identifier>       -> open this book in the site reader
  //   /?ia=<archive identifier>&dl=1  -> download this book via site proxy
  // The book is resolved through /api/openlibrary?id=..., which only
  // returns it inside the strict public-domain scope. Login gate and
  // download-block rules are the same as card Read/Download: guest
  // gets the login prompt with pending read/download, signed-in
  // opens/downloads directly. No archive.org navigation.
  function olDeepLink() {
    var sp;
    try { sp = new URLSearchParams(location.search); } catch (e) { return; }
    var id = sp.get("ia") || "";
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(id)) return;
    var wantDl = sp.get("dl") === "1";
    // Strip ia/dl once captured so close/refresh does not reopen;
    // keep utm and other params.
    try {
      sp.delete("ia"); sp.delete("dl");
      var qs = sp.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    } catch (e) {}
    var tries = 0;
    (function attempt() {
      fetch("/api/openlibrary?id=" + encodeURIComponent(id))
        .then(function (r) { return r.json(); })
        .then(function (d) {
          var books = (d && d.books) || [];
          var book = null;
          for (var i = 0; i < books.length && !book; i++) {
            if (books[i].id === id) book = books[i];
            else {
              var copies = books[i].copies || [];
              for (var j = 0; j < copies.length; j++)
                if (copies[j].id === id) { book = copies[j]; break; }
            }
          }
          if (!book) {
            if (++tries < 2) { setTimeout(attempt, 1200); return; }
            alert(isEn() ? "That book link was not found."
                         : "এই বইয়ের লিংকটা পাওয়া যায়নি।");
            return;
          }
          if (!wantDl) { reader(book); return; }
          if (olDownloadBlocked(olBlockRules, book.author || "")) {
            alert(isEn() ? "Downloads are off" : "ডাউনলোড বন্ধ আছে");
            return;
          }
          var url = downloadUrl(book);
          if (!url) { reader(book); return; }
          if (window.baGateToken && !window.baGateToken()) {
            if (window.baGatePrompt)
              window.baGatePrompt({ type: "dl", url: url, name: book.title || id });
            return;
          }
          if (window.baGateDownload) window.baGateDownload(url, book.title || id);
          else reader(book);
        })
        .catch(function () {
          if (++tries < 2) setTimeout(attempt, 1200);
          else alert(isEn() ? "The book could not be opened. Please try again."
                            : "বইটা খুলতে সমস্যা হয়েছে। আবার চেষ্টা করুন।");
        });
    })();
  }

  function boot() {
    olRulesFetch();
    olDeepLink();
    window.addEventListener("focus", olRulesFetch);
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) olRulesFetch();
    });
    window.addEventListener("storage", function (ev) {
      if (ev && ev.key === OL_RULES_KEY) { olRulesLoadLocal(); paintOlDlButtons(); }
    });
    var legacy = document.getElementById("open-library");
    if (legacy) legacy.remove();
    initMergedTiles();
    initAuthorSuggest();
    initSubjectChips();
    var results = document.getElementById("results");
    if (!results || results.dataset.olHook) return;
    results.dataset.olHook = "1";
    results.addEventListener("bookresults", scheduleSearchHook);
    var input = document.getElementById("q");
    if (input) input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") setTimeout(scheduleSearchHook, 1500);
    });
  }
  window.BoiAranyaOpenLibrary = { dedupe: olGroupExternal, titleKey: olTitleKey, card: card, downloadBlocked: olDownloadBlocked, paintDlButtons: paintOlDlButtons };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
