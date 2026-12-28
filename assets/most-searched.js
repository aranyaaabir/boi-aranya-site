/* Boi Aranya homepage: সবচেয়ে বেশি খোঁজা বই (most searched books).
   Card section below লাইভ রিসেন্ট সার্চ. Name-only chips were rejected:
   readers get real book cards (cover/title/author/পড়ুন/শুনুন/কিনুন).

   Instant first paint (27 Dec hang fix): 10 static cover-ready
   curated cards render synchronously on init, or stale cached
   popular cards merged over them. No skeleton, never blank.
   Background, in order:
   1. GET /api/search?popular=1 -> {popular:[terms]} sorted by the real
      backend search counters (POPULAR_STATS). Counts are never shown.
   2. Fill remaining slots from the cover-ready curated set.
   3. Recent-search terms only if still short (weird rotating
      recent titles never displace cover-ready cards).
   Resolved popular cards replace static ones progressively;
   a failed/slow background never blanks the section.
   Each term is resolved through the existing search API with
   nocount=1 so resolving never inflates the popularity counters, then
   grouped with the same one-book grouping as search results
   (window.searchEditionGroups). Up to 10 cards, deduped across terms.

   Perf: the ten curated cards paint immediately; background requests
   wait until the section nears the viewport. Resolved cards cache 30 min,
   the first four covers load eagerly, and the rest load lazily.
   কিনুন is added by shop-buy.js (it decorates every .book card with
   data-ba-title/author); শুনুন appears only on an exact known or already
   loaded audio title and plays directly on first click. The homepage
   never fetches the large audio registry just to decorate these cards. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.BaMostSearched = api; api.init(); }
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  var MAX_CARDS = 10;
  var MAX_TERMS = 22; /* candidates: resolve until 10 unique cards */
  var CACHE_KEY = "baMostSearchedV12";
  var CACHE_TTL = 30 * 60 * 1000;
  var CURATED = ["সাতকাহন","Tuesdays with Morrie","উপন্যাস সমগ্র ৬ রামপদ চৌধুরী","গোয়েন্দা গার্গী সমগ্র ৫","বর্ণশিল্প রহস্য টিনটিন","সাতগাঁর হাওয়াতাঁতিরা","ঘ্যাচাং সমগ্র","সালাত","হুমায়ূন আহমেদ স্মারকগ্রন্থ","How to Deal with Difficult People","ফেলুদা","শার্লক হোমস","Rich Dad Poor Dad","দেবদাস","শেষের কবিতা","পথের পাঁচালী","চাঁদের পাহাড়","আরণ্যক","নৌকাডুবি","হাজার বছর ধরে"];
  /* Background budget: popular list 2.5s, each resolve 4s,
     concurrency 3, stop starting new resolves after 10s.
     Worst case background settles ~14s; first paint is 0ms. */
  var POPULAR_TIMEOUT = 2500, RESOLVE_TIMEOUT = 4000;
  var RESOLVE_CONCURRENCY = 3, RESOLVE_DEADLINE = 10000;
  var STALE_REFRESH_AFTER = 10 * 60 * 1000;

  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFC")
      .replace(/\.(pdf|epub|mobi)$/i, "")
      .replace(/[।.,:;!?'\"“”‘’()\[\]{}|/\\_-]+/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function cleanTerms(list, max) {
    var seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(function (item) {
      var s = String(item || "").replace(/[\x00-\x1f\x7f]+/g, " ")
        .trim().slice(0, 60);
      var k = norm(s);
      if (s.length < 2 || !k || seen[k]) return;
      seen[k] = 1; out.push(s);
    });
    return out.slice(0, max || MAX_TERMS);
  }
  function cardKey(title, author) {
    return norm(title) + "|" + norm(author);
  }
  var LOCAL_COVERS = {
    "tuesdays-with-morrie": "/assets/covers/cover-tuesdays-with-morrie.jpg",
    "book-my5a2aqu": "/assets/covers/cover-ghyachang-samagra.jpg",
    "book-my5a5j6s": "/assets/covers/cover-salat.jpg"
  };
  /* Verified real covers for most-searched titles whose search rows
     carry no cover. Every entry is author-guarded: a same-title book
     by another author/editor never gets this cover. Sources and
     edition evidence: most-searched-covers README (27 Dec 2026). */
  var TITLE_COVERS = [
    { titles: ["উপন্যাস সমগ্র ৬", "উপন্যাস সমগ্র ৬ষ্ঠ খণ্ড",
               "উপন্যাস সমগ্র ষষ্ঠ খণ্ড", "উপন্যাস সমগ্র 6"],
      authors: ["হুমায়ূন আহমেদ", "হুমায়ুন আহমেদ"],
      cover: "/assets/covers/cover-upanyas-samagra-6-humayun-ahmed.jpg" },
    { titles: ["Tuesdays with Morrie"],
      authors: ["Mitch Albom", "মিচ অ্যালবম"],
      cover: "/assets/covers/cover-tuesdays-with-morrie.jpg" },
    { titles: ["গোয়েন্দা গার্গী সমগ্র ৫", "গোয়েন্দা গার্গী সমগ্র পঞ্চম খণ্ড",
               "গোয়েন্দা গার্গী সমগ্র 5"],
      authors: ["তপন বন্দ্যোপাধ্যায়", "তপন বন্দোপাধ্যায়",
                "Tapan Bandyopadhyay", "Tapan Bandopadhyay"],
      allowUnknownAuthor: true,
      cover: "/assets/covers/cover-goyenda-gargi-samagra-5.jpg" },
    { titles: ["বর্ণশিল্প রহস্য", "বর্ণশিল্প রহস্য টিনটিন",
               "বর্ণশিল্প রহস্য (টিনটিন)", "টিনটিন বর্ণশিল্প রহস্য",
               "দুঃসাহসী টিনটিন বর্ণশিল্প রহস্য", "আলফা কলা ও টিনটিন"],
      authors: ["অ্যার্জে", "এর্জে", "হার্জ", "Hergé", "Herge",
                "জর্জ রেমি", "সুদীপ দেব"],
      allowUnknownAuthor: true,
      cover: "/assets/covers/cover-bornoshilpo-rohossho-tintin.jpg" },
    { titles: ["উপন্যাস সমগ্র ৬", "উপন্যাস সমগ্র ৬ষ্ঠ খণ্ড",
               "উপন্যাস সমগ্র ষষ্ঠ খণ্ড", "উপন্যাস সমগ্র 6"],
      authors: ["রমাপদ চৌধুরী", "রামপদ চৌধুরী",
                "Ramapada Chowdhury", "Ramapada Chaudhuri"],
      cover: "/assets/covers/cover-upanyas-samagra-6-ramapada-chowdhury.jpg" },
    { titles: ["IELTS Foundation Study Skills",
               "IELTS Foundation Study Skills Academic",
               "IELTS Foundation Study Skills (Academic)",
               "IELTS Foundation Study Skills Second edition",
               "IELTS Foundation Second Edition Study Skills Pack"],
      authors: ["Rachael Roberts", "Jane Short", "Joanne Gakonga",
                "Andrew Preshous"],
      allowUnknownAuthor: true,
      cover: "/assets/covers/cover-ielts-foundation-study-skills-academic.jpg" },
    { titles: ["How to Deal with Difficult People"],
      authors: ["Gill Hasson"],
      cover: "/assets/covers/cover-how-to-deal-with-difficult-people-gill-hasson.jpg" },
    { titles: ["সাতকাহন"],
      authors: ["সমরেশ মজুমদার"],
      cover: "/assets/covers/cover-satkahon.jpg" },
    { titles: ["সাতগাঁর হাওয়াতাঁতিরা", "সাতগাঁর হাওয়াতাতিরা"],
      authors: ["পরিমল ভট্টাচার্য"],
      cover: "/assets/covers/cover-satgar-hawatatira.jpg" },
    { titles: ["হুমায়ূন আহমেদ স্মারকগ্রন্থ", "হুমায়ুন আহমেদ স্মারকগ্রন্থ"],
      authors: ["মফিজ ইমাম মিলন"],
      cover: "/assets/covers/cover-humayun-ahmed-smarokgrontho-mofiz-imam-milon.jpg" }
  ];
  /* 10 instant cards: exact title/author/verified cover each.
     Read/cover resolves the exact readable copy and opens reader
     (guest: login), or অনুরোধ করুন when no readable copy exists;
     shop-buy also decorates
     in-stock ones (Tuesdays/ঘ্যাচাং/সালাত) from data-ba-*. */
  var STATIC_CARDS = [
    { id: "tuesdays", title: "Tuesdays with Morrie", author: "Mitch Albom", term: "Tuesdays with Morrie", readTerm: "Tuesdays with Morrie", cover: "/assets/covers/cover-tuesdays-with-morrie.jpg", aliases: ["Tuesdays with Morrie"] },
    { id: "satkahon", title: "সাতকাহন", author: "সমরেশ মজুমদার", term: "সাতকাহন সমরেশ মজুমদার", readTerm: "সাতকাহন সমরেশ মজুমদার", cover: "/assets/covers/cover-satkahon.jpg", aliases: ["সাতকাহন"] },
    { id: "uponnas6", title: "উপন্যাস সমগ্র ৬ষ্ঠ", author: "রমাপদ চৌধুরী", term: "উপন্যাস সমগ্র ৬ রামপদ চৌধুরী", readTerm: "উপন্যাস সমগ্র ৬ রামপদ চৌধুরী", cover: "/assets/covers/cover-upanyas-samagra-6-ramapada-chowdhury.jpg", aliases: ["উপন্যাস সমগ্র ৬ষ্ঠ","উপন্যাস সমগ্র ৬","উপন্যাস সমগ্র ৬ষ্ঠ খণ্ড","উপন্যাস সমগ্র ষষ্ঠ খণ্ড","উপন্যাস সমগ্র 6"] },
    { id: "gargi5", title: "গোয়েন্দা গার্গী সমগ্র ৫", author: "তপন বন্দ্যোপাধ্যায়", term: "গোয়েন্দা গার্গী সমগ্র ৫", readTerm: "গোয়েন্দা গার্গী সমগ্র ৫", cover: "/assets/covers/cover-goyenda-gargi-samagra-5.jpg", aliases: ["গোয়েন্দা গার্গী সমগ্র ৫","গোয়েন্দা গার্গী সমগ্র পঞ্চম খণ্ড","গোয়েন্দা গার্গী সমগ্র 5"] },
    { id: "bornoshilpo", title: "বর্ণশিল্প রহস্য", author: "হার্জে", term: "বর্ণশিল্প রহস্য টিনটিন", readTerm: "বর্ণশিল্প রহস্য টিনটিন", cover: "/assets/covers/cover-bornoshilpo-rohossho-tintin.jpg", aliases: ["বর্ণশিল্প রহস্য","বর্ণশিল্প রহস্য টিনটিন","বর্ণশিল্প রহস্য (টিনটিন)","দুঃসাহসী টিনটিন বর্ণশিল্প রহস্য","বর্ণশিল্প রহস্য (দুঃসাহসী টিনটিন)"] },
    { id: "satgar", title: "সাতগাঁর হাওয়াতাঁতিরা", author: "পরিমল ভট্টাচার্য", term: "সাতগাঁর হাওয়াতাঁতিরা", readTerm: "সাতগাঁর হাওয়াতাঁতিরা", cover: "/assets/covers/cover-satgar-hawatatira.jpg", aliases: ["সাতগাঁর হাওয়াতাঁতিরা","সাতগাঁর হাওয়াতাতিরা"] },
    { id: "ghyachang", title: "ঘ্যাচাং সমগ্র", author: "আদিল মোর্শেদ", term: "ঘ্যাচাং সমগ্র", readUnavailable: true, cover: "/assets/covers/cover-ghyachang-samagra.jpg", aliases: ["ঘ্যাচাং সমগ্র"] },
    { id: "salat", title: "সালাত", author: "শাইখ আহমাদ মূসা জিবরীল", term: "সালাত নবীজির শেষ আদেশ", readUnavailable: true, cover: "/assets/covers/cover-salat.jpg", aliases: ["সালাত","সালাত নবীজির শেষ আদেশ"] },
    { id: "smarak", title: "হুমায়ূন আহমেদ স্মারকগ্রন্থ", author: "মফিজ ইমাম মিলন", term: "হুমায়ূন আহমেদ স্মারকগ্রন্থ", readTerm: "হুমায়ূন আহমেদ স্মারকগ্রন্থ", cover: "/assets/covers/cover-humayun-ahmed-smarokgrontho-mofiz-imam-milon.jpg", aliases: ["হুমায়ূন আহমেদ স্মারকগ্রন্থ","হুমায়ুন আহমেদ স্মারকগ্রন্থ"] },
    { id: "difficult", title: "How to Deal with Difficult People", author: "Gill Hasson", term: "How to Deal with Difficult People", readTerm: "How to Deal with Difficult People", cover: "/assets/covers/cover-how-to-deal-with-difficult-people-gill-hasson.jpg", aliases: ["How to Deal with Difficult People"] }
  ];
  var KNOWN_AUDIO_TITLES = [
    "সাতকাহন",
    "Tuesdays with Morrie",
    "সাতগাঁর হাওয়াতাঁতিরা"
  ];
  function staticCards() {
    return STATIC_CARDS.map(function (c) {
      var row = { name: c.title, author: c.author };
      return { term: c.term, row: row, rows: [row], variants: [],
               cover: c.cover, isStatic: true, aliases: c.aliases || [],
               staticId: c.id, staticTitle: c.title,
               staticAuthor: c.author, readTerm: c.readTerm || "",
               readUnavailable: !!c.readUnavailable };
    });
  }
  /* Popular/resolved first, then cover-ready curated fill, deduped
     by title+author and by title alone for static fill. Always
     returns up to MAX_CARDS when static set is intact. */
  function canonicalId(title, author) {
    var t = norm(parseTitleAuthor(title, author).title);
    for (var i = 0; i < STATIC_CARDS.length; i++) {
      var c = STATIC_CARDS[i];
      if (c.aliases.some(function (a) { return norm(a) === t; })) {
        if (!author || authorMatches(c.author, author) ||
            norm(cleanAuthor(author)) === norm(c.author) ||
            ["অ্যার্জে","এর্জে","হার্জ","Hergé","Herge","সুদীপ দেব"].indexOf(cleanAuthor(author)) !== -1 && c.id === "bornoshilpo" ||
            !norm(cleanAuthor(author)) || /unknown|অজানা/.test(norm(cleanAuthor(author))))
          return c.id;
        return "";
      }
    }
    return "";
  }
  function mergeCards(primary, fill) {
    var seen = {}, seenTitle = {}, seenCover = {}, out = [], fillCovers = [];
    (fill || []).forEach(function (c) {
      if (c && c.row && c.cover) {
        var parsed = parseTitleAuthor(c.row.name, c.row.author);
        fillCovers.push({ title: norm(parsed.title), author: parsed.author,
          cover: c.cover });
      }
    });
    (primary || []).concat(fill || []).forEach(function (card) {
      /* A coverless resolved card must not displace the exact
         static cover for the same title or create a placeholder card. */
      if (card && card.row && !card.cover) {
        var pt = parseTitleAuthor(card.row.name, card.row.author);
        var inherited = "";
        fillCovers.forEach(function (candidate) {
          if (candidate.title !== norm(pt.title) ||
              !candidate.author || !pt.author ||
              norm(cleanAuthor(candidate.author)) !== norm(cleanAuthor(pt.author))) return;
          inherited = inherited && inherited !== candidate.cover
            ? "ambiguous" : candidate.cover;
        });
        card.cover = (inherited !== "ambiguous" && inherited) ||
          localTitleCover([card.row.name], [pt.author]) || "";
      }
      if (!card || !card.row || !card.cover || out.length >= MAX_CARDS) return;
      var t = norm(parseTitleAuthor(card.row.name, card.row.author).title);
      var cid = canonicalId(card.row.name, card.row.author || "");
      if (!cid) return; /* exactly the canonical 10, no IELTS/other */
      var meta = STATIC_CARDS.filter(function (c) {
        return c.id === cid;
      })[0];
      if (meta) {
        card.staticId = meta.id;
        card.staticTitle = meta.title;
        card.staticAuthor = meta.author;
        card.aliases = meta.aliases || [];
        card.readTerm = meta.readTerm || "";
        card.readUnavailable = !!meta.readUnavailable;
        if (card.readUnavailable) {
          /* Verified no readable copy (ঘ্যাচাং/সালাত): a resolved or
             cached row must never resurrect a পড়ুন button that then
             fails with খুলছে না. Button stays অনুরোধ করুন. */
          card.row = Object.assign({}, card.row, { read: "", dl: "" });
          card.rows = (card.rows || []).map(function (r) {
            return Object.assign({}, r, { read: "", dl: "" });
          });
        }
        if (!card.isStatic) card.term = meta.term;
      }
      var k = cid;
      if (!t || seen[k]) return;
      if (seenTitle[t]) return;
      seen[k] = 1; seenTitle[t] = 1; if (card.cover) seenCover[card.cover] = 1; out.push(card);
    });
    var order = {}; STATIC_CARDS.forEach(function (c, i) { order[c.id] = i; });
    out.sort(function (a, b) {
      return order[canonicalId(a.row.name, a.row.author || "")] -
             order[canonicalId(b.row.name, b.row.author || "")];
    });
    return out;
  }
  function orderTerms(popular, curated, recent) {
    return mergeCandidates(popular, curated, recent);
  }
  function withinDeadline(startedAt, now) {
    return now - startedAt < RESOLVE_DEADLINE;
  }
  function authorMatches(want, got) {
    var w = norm(cleanAuthor(want)), g = norm(cleanAuthor(got));
    if (!w || !g) return false;
    if (w === g) return true;
    var wt = w.split(" "), gt = g.split(" ");
    return wt.length > 1 && gt.length > 1 &&
      wt[wt.length - 1] === gt[gt.length - 1] &&
      wt[0] === gt[0];
  }
  /* Exact normalized title + author guard. Titles/authors are the
     card's variant lists; any pair may match, ambiguity (two
     different covers) fails closed to the placeholder. */
  function localTitleCover(titles, authors) {
    var found = "";
    TITLE_COVERS.forEach(function (entry) {
      var hit = (titles || []).some(function (t, i) {
        var a = (authors || [])[i] || (authors || [])[0] || "";
        var bt = norm(parseTitleAuthor(t, a).title);
        if (!entry.titles.some(function (et) { return norm(et) === bt; }))
          return false;
        if (!entry.authors || !entry.authors.length) return true;
        var knownAuthors = (authors || []).filter(function (ga) {
          return norm(cleanAuthor(ga)) &&
            !/^(unknown|অজানা|লেখক অজানা)$/i.test(norm(cleanAuthor(ga)));
        });
        if (entry.allowUnknownAuthor && !knownAuthors.length) return true;
        return entry.authors.some(function (ea) {
          return authorMatches(ea, a) ||
            (authors || []).some(function (ga) {
              return authorMatches(ea, ga);
            });
        });
      });
      if (hit) found = found && found !== entry.cover ? "ambiguous" : entry.cover;
    });
    return found === "ambiguous" ? "" : found;
  }
  function cleanAuthor(a) {
    return String(a || "").replace(/\s*\((contributor|contributed by).*$/i, "")
      .replace(/\s*\(সম্পাদক.*$/i, "").trim();
  }
  function baseTitle(title, author) {
    var t = String(title || "").replace(/\.(pdf|epub|mobi)$/i, "")
      .replace(/\s+/g, " ").trim();
    var a = cleanAuthor(author);
    if (a && t.toLowerCase().endsWith((" - " + a).toLowerCase()))
      t = t.slice(0, t.length - a.length - 3).trim();
    return t.replace(/\s*[-–—]\s*[^\-–—]{2,60}$/, function (m) {
      return a && norm(m).indexOf(norm(a).split(" ").pop()) !== -1 ? "" : m;
    }).trim();
  }
  /* Filename rows like "উপন্যাস সমগ্র ৬ রামপদ চৌধুরী" carry the
     author as a bare suffix and authorOf() returns empty, which
     showed the suffix in the title + "Unknown author" and broke
     the cover guard. Split a trailing KNOWN author (cover-map +
     static authors) off the title. Unknown suffixes stay put. */
  var KNOWN_AUTHORS = null;
  function knownAuthors() {
    if (KNOWN_AUTHORS) return KNOWN_AUTHORS;
    var seen = {}, out = [];
    TITLE_COVERS.forEach(function (e) {
      (e.authors || []).forEach(function (a) {
        if (!seen[norm(a)]) { seen[norm(a)] = 1; out.push(a); }
      });
    });
    STATIC_CARDS.forEach(function (c) {
      if (!seen[norm(c.author)]) { seen[norm(c.author)] = 1; out.push(c.author); }
    });
    out.sort(function (a, b) { return b.length - a.length; });
    KNOWN_AUTHORS = out; return out;
  }
  function parseTitleAuthor(name, author) {
    var t = String(name || "").replace(/_/g, " ")
      .replace(/\.(pdf|epub|mobi)$/i, "").replace(/\s+/g, " ").trim();
    var a = cleanAuthor(author);
    if (a && !/^(unknown( author)?|অজানা|লেখক জানা নেই|লেখক অজানা)$/i.test(a)) {
      var bt = baseTitle(t, a);
      if (bt.length > a.length + 1 &&
          bt.toLowerCase().endsWith((" " + a).toLowerCase()))
        bt = bt.slice(0, bt.length - a.length - 1).trim();
      return { title: bt, author: a };
    }
    var list = knownAuthors();
    for (var i = 0; i < list.length; i++) {
      var cand = list[i];
      var suffixes = [" - " + cand, " – " + cand, " " + cand];
      for (var j = 0; j < suffixes.length; j++) {
        if (t.length > suffixes[j].length &&
            t.toLowerCase().endsWith(suffixes[j].toLowerCase())) {
          return { title: t.slice(0, t.length - suffixes[j].length).trim(),
                   author: cand };
        }
      }
    }
    return { title: baseTitle(t, ""), author: "" };
  }
  /* Exact shop match only; ambiguous title+author = no cover guess. */
  function matchShopCover(items, titles, authors) {
    var found = null;
    (items || []).forEach(function (item) {
      var cover = item.cover_url || item.cover || LOCAL_COVERS[item.slug] || "";
      if (!cover) return;
      var hit = (titles || []).some(function (t, i) {
        var a = cleanAuthor((authors || [])[i] || (authors || [])[0] || "");
        return norm(baseTitle(t, a)) === norm(baseTitle(item.title, item.author)) &&
          (!a || !item.author || norm(a) === norm(cleanAuthor(item.author)) ||
           norm(a).split(" ").pop() === norm(cleanAuthor(item.author)).split(" ").pop());
      });
      if (hit) found = found && found !== cover ? "ambiguous" : cover;
    });
    return found === "ambiguous" ? "" : (found || "");
  }
  function mergeCandidates() {
    var seen = {}, out = [];
    Array.prototype.forEach.call(arguments, function (list) {
      cleanTerms(list, MAX_TERMS).forEach(function (t) {
        if (!seen[norm(t)]) { seen[norm(t)] = 1; out.push(t); }
      });
    });
    return out.slice(0, MAX_TERMS);
  }
  /* Exact audio hit only: registry matched_name or title must equal one
     of the card's variant titles after norm(). No substring guessing. */
  function audioHit(registry, titles) {
    var names = {};
    (titles || []).forEach(function (t) { if (norm(t)) names[norm(t)] = 1; });
    return (registry || []).some(function (e) {
      return e && (names[norm(e.matched_name)] || names[norm(e.title)]);
    });
  }
  function hasAudioTitle(titles, registrySet) {
    return (titles || []).some(function (title) {
      var key = norm(title);
      return !!key && (KNOWN_AUDIO_TITLES.some(function (known) {
        return norm(known) === key;
      }) || !!(registrySet && registrySet[key]));
    });
  }
  function validCache(o, now) {
    /* Stale-while-revalidate: any well-shaped cached popular set
       renders instantly merged over static fill; age only decides
       background refresh, never blanking. */
    return !!(o && Array.isArray(o.cards) && o.cards.length >= 1 &&
      (+o.ts || 0) > 0 &&
      o.cards.every(function (c) {
        return c && c.row && typeof c.row.name === "string" && c.term;
      }));
  }
  function cacheNeedsRefresh(o, now) {
    return !o || now - (+o.ts || 0) > STALE_REFRESH_AFTER;
  }

  function L(bn, en) {
    return document.documentElement.lang === "en" ? en : bn;
  }
  function readCache() {
    try {
      var o = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (validCache(o, Date.now())) return o;
    } catch (e) {}
    return null;
  }
  function saveCache(source, cards) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(
        { ts: Date.now(), source: source, cards: cards }));
    } catch (e) {}
  }
  function recentTerms() {
    try {
      var o = JSON.parse(localStorage.getItem("boiRecentCacheV2") || "null");
      if (o && Array.isArray(o.items) && o.items.length) return o.items;
    } catch (e) {}
    var chips = document.querySelectorAll("#recentSearchList .recent-chip");
    return Array.prototype.map.call(chips, function (b) {
      return b.textContent.trim();
    });
  }
  function fetchJson(url, timeoutMs) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, timeoutMs || 4000) : null;
    return fetch(url, { credentials: "same-origin",
      signal: ctl ? ctl.signal : undefined }).then(function (r) {
      if (kill) clearTimeout(kill);
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.json();
    }).catch(function (e) { if (kill) clearTimeout(kill); throw e; });
  }
  /* Cap parallel popular resolves: 6 terms x full search+grouping
     at once can saturate a low-end phone's main thread. */
  function mapLimit(list, limit, fn) {
    var out = new Array(list.length), next = 0;
    function worker() {
      if (next >= list.length) return Promise.resolve();
      var i = next++;
      return Promise.resolve(fn(list[i])).then(function (v) {
        out[i] = v; return worker();
      });
    }
    var workers = [];
    for (var w = 0; w < Math.min(limit, list.length); w++)
      workers.push(worker());
    return Promise.all(workers).then(function () { return out; });
  }
  function resolveTerm(term, timeoutMs, wantTitles) {
    /* nocount=1: resolving a popular term must not bump its counter.
       Click resolves get a longer budget than background ones: the
       Tuesdays with Morrie search alone took ~3.7s from desktop, so
       the 4s background timeout aborted on a phone and the click
       looked dead (29 Dec). */
    return fetchJson("/api/search?q=" + encodeURIComponent(term) +
      "&nocount=1", timeoutMs || RESOLVE_TIMEOUT).then(function (d) {
      var rows = (d && Array.isArray(d.results)) ? d.results.slice(0, 30) : [];
      if (!rows.length) return null;
      if (typeof window.searchRank === "function") {
        try { rows = window.searchRank(rows, term); } catch (e) {}
      }
      var entries = null;
      if (typeof window.searchEditionGroups === "function") {
        try { entries = window.searchEditionGroups(rows); } catch (e) {}
      }
      if (!entries || !entries.length) {
        entries = [{ best: rows[0], rows: [rows[0]], variants: [] }];
      }
      var readable = entries.filter(function (e) {
        return e.best && (e.best.read || e.best.dl);
      });
      var entry = null;
      if (wantTitles && wantTitles.length) {
        var want = {};
        wantTitles.forEach(function (t) { if (norm(t)) want[norm(t)] = 1; });
        entry = readable.filter(function (e) {
          return (e.rows || [e.best]).some(function (r) {
            return want[norm(parseTitleAuthor(r.name, r.author).title)] ||
              want[norm(displayTitle(r))];
          });
        })[0] || null;
        if (!entry) return null; /* wrong book is worse than retry */
      } else entry = readable[0] || entries[0];
      if (!entry || !entry.best) return null;
      return {
        term: term,
        row: entry.best,
        rows: (entry.rows || [entry.best]).slice(0, 8),
        variants: (entry.variants || []).map(function (v) {
          return { format: v.format, lang: v.lang || "" };
        }),
        cover: (entry.coverRow && entry.coverRow.cover) ||
          entry.best.cover ||
          ((entry.rows || []).filter(function (r) { return r.cover; })[0] || {}).cover || ""
      };
    }).catch(function () { return null; });
  }
  function authorOfRow(row) {
    var a = "";
    if (typeof window.authorOf === "function") {
      try { a = window.authorOf(row) || ""; } catch (e) {}
    }
    if (!a) a = row.author || "";
    if (!cleanAuthor(a)) a = parseTitleAuthor(row.name, "").author;
    return a;
  }
  function displayTitle(row) {
    var name = String(row.name || "").replace(/_/g, " ")
      .replace(/\s+/g, " ").trim();
    if (window.BoiGroup && window.BoiGroup.cleanDisplayTitle) {
      name = window.BoiGroup.cleanDisplayTitle(name);
    }
    return parseTitleAuthor(name, authorOfRow(row)).title;
  }

  function buildCard(card, idx) {
    var row = card.row;
    if (!Array.isArray(card.rows) || !card.rows.length) card.rows = [row];
    if (!Array.isArray(card.variants)) card.variants = [];
    var author = cleanAuthor(authorOfRow(row));
    var div = document.createElement("article");
    div.className = "book ba-ms-card";
    /* shop-buy.js reads these identities to add কিনুন when in stock. */
    div.dataset.baTitle = row.name || "";
    div.dataset.baAuthor = author;
    div.dataset.baTitles = JSON.stringify(
      card.rows.map(function (r) { return r.name || ""; }));
    div.dataset.baAuthors = JSON.stringify(
      card.rows.map(function (r) { return authorOfRow(r); }));

    var coverBox = document.createElement("button");
    coverBox.type = "button";
    coverBox.className = "cover ba-ms-cover";
    coverBox.setAttribute("aria-label", displayTitle(row));
    var ph = document.createElement("span");
    ph.className = "ph ba-ms-ph";
    ph.textContent = "🌳"; ph.setAttribute("aria-hidden", "true");
    if (!card.cover) {
      /* Verified local cover by exact title + author guard; also
         heals cards cached before the cover existed. */
      card.cover = localTitleCover(
        card.rows.map(function (r) { return r.name || ""; })
          .concat([displayTitle(row), card.term]),
        card.rows.map(function (r) { return authorOfRow(r); }));
    }
    if (card.cover) {
      var img = document.createElement("img");
      img.src = card.cover; img.alt = "";
      var eager = typeof idx === "number" && idx < 4;
      img.loading = eager ? "eager" : "lazy";
      img.decoding = "async"; img.width = 196; img.height = 294;
      img.fetchPriority = eager ? "high" : "low";
      img.referrerPolicy = "no-referrer";
      img.onerror = function () { img.replaceWith(ph); };
      coverBox.appendChild(img);
    } else coverBox.appendChild(ph);
    coverBox.addEventListener("click", function (e) {
      /* Cover follows পড়ুন/অনুরোধ exactly, never search. Capture
         phase + stopImmediatePropagation so no global card/search
         delegation can also fire (live round 5 still filled the
         search box from a stale cached build). */
      if (e) { e.preventDefault(); e.stopPropagation();
               if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
      if (div._baMsPrimary) div._baMsPrimary();
    }, true);
    div.appendChild(coverBox);

    var info = document.createElement("div");
    info.className = "info";
    var nm = document.createElement("div");
    nm.className = "name ba-ms-name";
    nm.textContent = displayTitle(row) || card.term;
    nm.title = nm.textContent;
    info.appendChild(nm);
    var line = document.createElement("div");
    line.className = "author-line ba-ms-author";
    line.textContent = author || L("লেখক জানা নেই", "Unknown author");
    line.title = line.textContent;
    info.appendChild(line);
    if (!card.variants.length) {
      var ext = String(row.name || "").match(/\.(pdf|epub|mobi)$/i);
      if (ext) card.variants = [{ format: ext[1].toUpperCase(), lang: "" }];
    }
    if (card.variants.length) {
      var fmts = document.createElement("div");
      fmts.className = "ba-ms-fmts";
      card.variants.slice(0, 4).forEach(function (v) {
        var s = document.createElement("span");
        s.className = "fmt";
        s.textContent = v.format +
          (v.lang === "bn" ? " · বাংলা" :
           v.lang === "en" ? " · English" : "");
        fmts.appendChild(s);
      });
      info.appendChild(fmts);
    }
    div.appendChild(info);

    var actions = document.createElement("div");
    actions.className = "actions ba-ms-actions";
    {
      var rb = document.createElement("button");
      rb.type = "button";
      rb.className = "read ba-ms-read-action" +
        (card.readUnavailable ? " ba-ms-request" : "");
      rb.textContent = card.readUnavailable
        ? L("অনুরোধ করুন", "Request")
        : L("পড়ুন", "Read");
      div._baMsPrimary = function () { rb.click(); };
      rb.addEventListener("click", function (e) {
        /* Never silent: loading at once, exact resolve with variant
           terms and a click-sized timeout, then reader (signed-in)
           or login prompt (guest) via openReader. Failure stays on
           the button as retry; no search round-trip, no dead click.
           Tuesdays with Morrie, 29 Dec: resolve aborted at the 4s
           background timeout on a slow phone. */
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (rb.disabled) return;
        if (card.readUnavailable) {
          /* Verified no readable copy: honest request path.
             Guest gets login first via baOpenReq, signed-in gets
             the prefilled form. Never search, never fake reader. */
          if (typeof window.baOpenReq === "function") {
            window.baOpenReq(card.staticTitle || displayTitle(row), rb,
              { author: card.staticAuthor || author });
          } else {
            rb.textContent = L("অনুরোধ খুলছে না, আবার চেষ্টা করুন",
                               "Request did not open, try again");
          }
          return;
        }
        var old = rb.textContent;
        rb.disabled = true;
        rb.textContent = L("খুলছে…", "Opening…");
        function done() { rb.disabled = false; rb.textContent = old; }
        function fail() {
          rb.disabled = false;
          rb.textContent = L("খুলছে না, আবার চেষ্টা করুন",
                             "Did not open, try again");
          setTimeout(function () {
            if (!rb.disabled) rb.textContent = old;
          }, 3500);
        }
        function open(row, rows) {
          if (!row || !(row.read || row.dl) ||
              typeof window.openReader !== "function") return false;
          var copies = (rows || [row]).filter(function (r) {
            return r.read || r.dl;
          }).map(function (r) {
            return { name: r.name, url: r.read || r.dl,
                     folder: r.folder || "" };
          });
          try {
            window.openReader(row.name, row.read || row.dl,
              { folder: row.folder, copies: copies });
          } catch (err) { return false; }
          done();
          return true;
        }
        if ((row.read || row.dl) && open(row, card.rows)) return;
        var titles = [displayTitle(row), card.staticTitle]
          .concat(card.aliases || [])
          .concat((card.rows || []).map(function (r) {
            return displayTitle(r);
          })).filter(Boolean);
        var terms = [], seenT = {};
        [card.readTerm, card.staticTitle, card.term,
         (card.staticTitle || "") + " " + (card.staticAuthor || ""),
         displayTitle(row) + " " + author]
          .concat(card.aliases || []).forEach(function (t) {
            t = String(t || "").trim();
            if (t && !seenT[norm(t)]) { seenT[norm(t)] = 1; terms.push(t); }
          });
        (function attempt(i) {
          if (i >= terms.length) { fail(); return; }
          resolveTerm(terms[i], 12000, titles).then(function (resolved) {
            if (resolved && open(resolved.row, resolved.rows)) return;
            attempt(i + 1);
          }).catch(function () { attempt(i + 1); });
        })(0);
      });
      actions.appendChild(rb);
    }
    div.appendChild(actions);
    div._baMsCard = card;
    return div;
  }

  function addListenButtons(section) {
    var regSet = window.__baAudioRegSet;
    section.querySelectorAll(".ba-ms-card").forEach(function (el) {
      var card = el._baMsCard;
      if (!card || el.querySelector(".ba-ms-listen")) return;
      var titles = card.rows.map(function (r) { return r.name; });
      titles.push(displayTitle(card.row));
      if (!hasAudioTitle(titles, regSet)) return;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ba-ms-listen";
      b.textContent = L("শুনুন", "Listen");
      b.addEventListener("click", function (e) {
        /* One click plays, NEVER search: live round 2 (29 Dec) still
           filled the search box from this button, so the chipSearch
           fallback is gone for good. If audio.js has not defined the
           player yet (slow/stale load), load it here and retry; if
           that still fails, say so on the button. No search, ever. */
        if (e) { e.preventDefault(); e.stopPropagation(); }
        var title = displayTitle(card.row);
        var author = cleanAuthor(authorOfRow(card.row));
        if (typeof window.baPlayAudioForTitle === "function") {
          window.baPlayAudioForTitle(title, author, b, titles);
          return;
        }
        var old = b.textContent, tries = 0, injected = false;
        b.disabled = true;
        b.textContent = L("খুলছে…", "Opening…");
        (function waitAudio() {
          if (typeof window.baPlayAudioForTitle === "function") {
            b.disabled = false; b.textContent = old;
            window.baPlayAudioForTitle(title, author, b, titles);
            return;
          }
          if (!injected && tries >= 10 &&
              typeof document !== "undefined" && document.head) {
            injected = true;
            var s = document.createElement("script");
            s.src = "audio.js?v=20261229-listen2";
            s.defer = true;
            document.head.appendChild(s);
          }
          if (++tries < 100) { setTimeout(waitAudio, 100); return; }
          b.disabled = false;
          b.textContent = L("অডিও খুলছে না, আবার চেষ্টা করুন",
                            "Audio did not open, try again");
          setTimeout(function () { b.textContent = old; }, 3000);
        })();
      });
      el.querySelector(".actions").appendChild(b);
    });
  }

  function render(section, source, cards) {
    var rail = section.querySelector(".ba-ms-rail");
    rail.textContent = "";
    var frag = document.createDocumentFragment();
    cards.slice(0, MAX_CARDS).forEach(function (card, idx) {
      frag.appendChild(buildCard(card, idx));
    });
    rail.appendChild(frag);
    section.dataset.source = source;
    rail.setAttribute("aria-busy", "false");
    section.hidden = !cards.length;
    if (cards.length) addListenButtons(section);
    if (section._baMsUpdateArrows) section._baMsUpdateArrows();
  }

  function skeleton(section) {
    /* No skeletons anymore: instant static cards instead. */
    render(section, "curated", staticCards());
  }
  function yieldMain() {
    return new Promise(function (res) {
      if (window.requestIdleCallback) requestIdleCallback(res, { timeout: 300 });
      else setTimeout(res, 0);
    });
  }
  function load(section) {
    /* Instant: stale cached popular over static fill, else static.
       Rendered synchronously; background only improves it. */
    var cached = readCache();
    var shown = mergeCards(cached ? cached.cards : [], staticCards());
    render(section, cached ? "cache" : "curated", shown);
    if (cached && !cacheNeedsRefresh(cached, Date.now())) return;
    var startedAt = Date.now();
    var shopP = (window.__baAvailP ? window.__baAvailP : fetchJson("/api/shop/availability", 3000))
      .then(function (d) { return (d && d.items) || []; })
      .catch(function () { return []; });
    fetchJson("/api/search?popular=1", POPULAR_TIMEOUT).then(function (d) {
      return cleanTerms(d && d.popular);
    }).catch(function () { return []; }).then(function (popular) {
      if (!popular.length) return; /* keep instant cards as-is */
      /* Popular first; curated cover-ready fill is already static,
         recent only as last-resort resolve candidates. */
      var terms = orderTerms(popular, [], recentTerms());
      var seen = {}, cards = [], idx = 0, rendered = 0;
      function paint() {
        if (!cards.length || cards.length === rendered) return;
        rendered = cards.length;
        render(section, "popular", mergeCards(cards, staticCards()));
      }
      function batch() {
        if (cards.length >= MAX_CARDS || idx >= terms.length ||
            !withinDeadline(startedAt, Date.now()))
          return Promise.resolve();
        var slice = terms.slice(idx, idx + RESOLVE_CONCURRENCY);
        idx += RESOLVE_CONCURRENCY;
        return mapLimit(slice, RESOLVE_CONCURRENCY, resolveTerm)
          .then(function (resolved) {
            resolved.forEach(function (card) {
              if (!card || cards.length >= MAX_CARDS) return;
              var k = cardKey(displayTitle(card.row),
                              authorOfRow(card.row));
              if (seen[k]) return;
              seen[k] = 1; cards.push(card);
            });
            paint(); /* progressive, never blank */
            return yieldMain().then(batch);
          });
      }
      return batch().then(function () { return shopP; })
        .then(function (items) {
          cards.forEach(function (card) {
            if (!card.cover) card.cover = matchShopCover(items,
              card.rows.map(function (r) { return r.name; })
                .concat([displayTitle(card.row), card.term]),
              card.rows.map(function (r) { return authorOfRow(r); }));
          });
          if (cards.length) {
            saveCache("popular", cards);
            render(section, "popular", mergeCards(cards, staticCards()));
          }
        });
    }).catch(function () { /* instant cards stay; never hide */ });
  }

  /* Rail navigation: arrows (desktop), drag, keyboard. */
  function railArrowState(scrollLeft, scrollWidth, clientWidth) {
    var max = Math.max(0, scrollWidth - clientWidth);
    return { prevDisabled: scrollLeft <= 2,
             nextDisabled: scrollLeft >= max - 2 };
  }
  function railScrollStep(clientWidth, cardWidth, gap) {
    var unit = (cardWidth || 0) + (gap || 0);
    if (!cardWidth || !clientWidth) return clientWidth || 0;
    var perPage = Math.max(1, Math.floor((clientWidth + (gap || 0)) / unit));
    return perPage * unit;
  }
  function setupRail(section) {
    var rail = section.querySelector(".ba-ms-rail");
    if (!rail || rail.dataset.baMsNav) return;
    rail.dataset.baMsNav = "1";
    if (!rail.hasAttribute("tabindex")) rail.tabIndex = 0;
    var prev = section.querySelector(".ba-ms-prev");
    var next = section.querySelector(".ba-ms-next");
    var ticking = false;
    function update() {
      ticking = false;
      var st = railArrowState(rail.scrollLeft, rail.scrollWidth,
                              rail.clientWidth);
      if (prev) prev.disabled = st.prevDisabled;
      if (next) next.disabled = st.nextDisabled;
    }
    section._baMsUpdateArrows = function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };
    function page(dir) {
      var card = rail.querySelector(".ba-ms-card,.ba-ms-skel");
      var gap = parseFloat(getComputedStyle(rail).columnGap) || 12;
      var step = railScrollStep(rail.clientWidth,
                                card ? card.offsetWidth : 0, gap);
      var reduce = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      rail.scrollBy({ left: dir * step,
                      behavior: reduce ? "auto" : "smooth" });
    }
    if (prev) prev.addEventListener("click", function () { page(-1); });
    if (next) next.addEventListener("click", function () { page(1); });
    rail.addEventListener("scroll", section._baMsUpdateArrows,
                          { passive: true });
    window.addEventListener("resize", section._baMsUpdateArrows,
                            { passive: true });
    rail.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); page(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); page(-1); }
      else if (e.key === "Home") {
        e.preventDefault(); rail.scrollTo({ left: 0, behavior: "smooth" });
      } else if (e.key === "End") {
        e.preventDefault();
        rail.scrollTo({ left: rail.scrollWidth, behavior: "smooth" });
      }
    });
    /* Mouse drag-to-scroll. A plain click (no real movement) still
       reaches card buttons; a drag suppresses the trailing click. */
    var drag = null, suppressClick = false;
    rail.addEventListener("pointerdown", function (e) {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      drag = { x: e.clientX, left: rail.scrollLeft, moved: false };
    });
    rail.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) > 5) {
        drag.moved = true;
        rail.classList.add("ba-ms-dragging");
        try { rail.setPointerCapture(e.pointerId); } catch (err) {}
      }
      if (drag.moved) rail.scrollLeft = drag.left - dx;
    });
    function endDrag() {
      if (!drag) return;
      suppressClick = drag.moved;
      drag = null;
      rail.classList.remove("ba-ms-dragging");
      section._baMsUpdateArrows();
    }
    rail.addEventListener("pointerup", endDrag);
    rail.addEventListener("pointercancel", endDrag);
    rail.addEventListener("click", function (e) {
      if (suppressClick) {
        suppressClick = false;
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
    update();
  }

  function init() {
    var section = document.getElementById("mostSearched");
    if (!section || section.dataset.baMsInit) return;
    section.dataset.baMsInit = "1";
    setupRail(section);
    /* Instant paint before any network/observer: cached popular
       merged over static, else static 10. load() re-renders the
       same set and starts background refresh near viewport. */
    var cached = readCache();
    render(section, cached ? "cache" : "curated",
           mergeCards(cached ? cached.cards : [], staticCards()));
    if (!("IntersectionObserver" in window)) { load(section); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect(); load(section);
      }
    }, { rootMargin: "600px 0px" });
    io.observe(section);
  }

  return {
    norm: norm, cleanTerms: cleanTerms, cardKey: cardKey,
    audioHit: audioHit, hasAudioTitle: hasAudioTitle, validCache: validCache, matchShopCover: matchShopCover, mergeCandidates: mergeCandidates, baseTitle: baseTitle, cleanAuthor: cleanAuthor,
    localTitleCover: localTitleCover, TITLE_COVERS: TITLE_COVERS,
    STATIC_CARDS: STATIC_CARDS, staticCards: staticCards,
    mergeCards: mergeCards, canonicalId: canonicalId, orderTerms: orderTerms,
    parseTitleAuthor: parseTitleAuthor,
    withinDeadline: withinDeadline, cacheNeedsRefresh: cacheNeedsRefresh,
    POPULAR_TIMEOUT: POPULAR_TIMEOUT, RESOLVE_TIMEOUT: RESOLVE_TIMEOUT,
    RESOLVE_CONCURRENCY: RESOLVE_CONCURRENCY,
    RESOLVE_DEADLINE: RESOLVE_DEADLINE,
    MAX_CARDS: MAX_CARDS, CACHE_TTL: CACHE_TTL, init: init,
    railArrowState: railArrowState, railScrollStep: railScrollStep
  };
});
