/* Boi Aranya homepage: সবচেয়ে বেশি খোঁজা বই (most searched books).
   Card section below লাইভ রিসেন্ট সার্চ. Name-only chips were rejected:
   readers get real book cards (cover/title/author/পড়ুন/শুনুন/কিনুন).

   Data, in order:
   1. GET /api/search?popular=1 -> {popular:[terms]} sorted by the real
      backend search counters (POPULAR_STATS). Counts are never shown.
   2. Fallback: live recent-search terms (local cache / chips), then a
      small curated set. No fake counts anywhere.
   Each term is resolved through the existing search API with
   nocount=1 so resolving never inflates the popularity counters, then
   grouped with the same one-book grouping as search results
   (window.searchEditionGroups). Max 6 cards, deduped across terms.

   Perf: nothing loads until the section nears the viewport
   (IntersectionObserver), resolved cards cache 30 min in localStorage,
   covers lazy-load, skeleton reserves the final height (no jump).
   কিনুন is added by shop-buy.js (it decorates every .book card with
   data-ba-title/author); শুনুন appears only on an exact audio.json
   title/matched_name hit and opens the one-book search card, where
   the Bangla/English listen choices already live. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else { root.BaMostSearched = api; api.init(); }
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  var MAX_CARDS = 10;
  var MAX_TERMS = 22; /* candidates: resolve until 6 unique cards */
  var CACHE_KEY = "baMostSearchedV7";
  var CACHE_TTL = 30 * 60 * 1000;
  var CURATED = ["সাতকাহন","টিনটিন","ফেলুদা","শার্লক হোমস","হুমায়ূন আহমেদ","Rich Dad Poor Dad","Tuesdays with Morrie","দেবদাস","শেষের কবিতা","পথের পাঁচালী","চাঁদের পাহাড়","আরণ্যক","নৌকাডুবি","হাজার বছর ধরে","মাসুদ রানা","তিন গোয়েন্দা"];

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
        var bt = norm(baseTitle(t, a));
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
  function validCache(o, now) {
    /* A 1-card cache (screenshot bug) must not stick for 30 min. */
    return !!(o && Array.isArray(o.cards) && o.cards.length >= 8 &&
      now - (+o.ts || 0) < CACHE_TTL &&
      o.cards.every(function (c) {
        return c && c.row && typeof c.row.name === "string" && c.term;
      }));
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
  function resolveTerm(term) {
    /* nocount=1: resolving a popular term must not bump its counter. */
    return fetchJson("/api/search?q=" + encodeURIComponent(term) +
      "&nocount=1", 9000).then(function (d) {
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
      var entry = entries.filter(function (e) {
        return e.best && (e.best.read || e.best.dl);
      })[0] || entries[0];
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
    if (typeof window.authorOf === "function") {
      try { return window.authorOf(row) || ""; } catch (e) {}
    }
    return row.author || "";
  }
  function displayTitle(row) {
    var name = String(row.name || "").replace(/_/g, " ")
      .replace(/\s+/g, " ").trim();
    if (window.BoiGroup && window.BoiGroup.cleanDisplayTitle) {
      name = window.BoiGroup.cleanDisplayTitle(name);
    }
    return baseTitle(name, authorOfRow(row));
  }

  function buildCard(card) {
    var row = card.row;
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
      img.loading = "lazy"; img.decoding = "async"; img.width = 196; img.height = 294; img.fetchPriority = "low"; img.referrerPolicy = "no-referrer";
      img.onerror = function () { img.replaceWith(ph); };
      coverBox.appendChild(img);
    } else coverBox.appendChild(ph);
    coverBox.addEventListener("click", function () {
      if (typeof window.chipSearch === "function") {
        window.chipSearch(card.term);
      }
    });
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
      rb.type = "button"; rb.className = "read";
      rb.textContent = L("পড়ুন", "Read");
      rb.addEventListener("click", function () {
        if (typeof window.openReader === "function") {
          window.openReader(row.name, row.read || row.dl,
            { folder: row.folder });
        } else if (typeof window.chipSearch === "function") {
          window.chipSearch(card.term);
        }
      });
      actions.appendChild(rb);
    }
    div.appendChild(actions);
    div._baMsCard = card;
    return div;
  }

  function addListenButtons(section, cards) {
    /* audio.json is big: only after cards render, force-cache, exact
       title hits only. শুনুন opens the one-book search card so the
       Bangla/English choice and player stay in one place. */
    var start = function () { fetchJson("audio.json?v=20261218a", 6000)
      .then(function (d) {
        var registry = (d && d.books) || [];
        if (!registry.length) return;
        var regSet = {};
        registry.forEach(function (e) {
          if (e && norm(e.matched_name)) regSet[norm(e.matched_name)] = 1;
          if (e && norm(e.title)) regSet[norm(e.title)] = 1;
        });
        section.querySelectorAll(".ba-ms-card").forEach(function (el) {
          var card = el._baMsCard;
          if (!card || el.querySelector(".ba-ms-listen")) return;
          var titles = card.rows.map(function (r) { return r.name; });
          titles.push(displayTitle(card.row));
          if (!titles.some(function (t) { return regSet[norm(t)]; })) return;
          var b = document.createElement("button");
          b.type = "button";
          b.className = "ba-ms-listen";
          b.textContent = L("শুনুন", "Listen");
          b.addEventListener("click", function () {
            if (typeof window.chipSearch === "function") {
              window.chipSearch(displayTitle(card.row));
            }
          });
          el.querySelector(".actions").appendChild(b);
        });
      }).catch(function () {}); };
    if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 2500 });
    else setTimeout(start, 1200);
  }

  function render(section, source, cards) {
    var rail = section.querySelector(".ba-ms-rail");
    rail.textContent = "";
    var frag = document.createDocumentFragment();
    cards.slice(0, MAX_CARDS).forEach(function (card) {
      frag.appendChild(buildCard(card));
    });
    rail.appendChild(frag);
    section.dataset.source = source;
    rail.setAttribute("aria-busy", "false");
    section.hidden = !cards.length;
    if (cards.length) addListenButtons(section, cards);
  }

  function skeleton(section) {
    var rail = section.querySelector(".ba-ms-rail");
    if (!rail) return; rail.innerHTML="";
    rail.setAttribute("aria-busy", "true");
    var frag = document.createDocumentFragment();
    for (var i = 0; i < MAX_CARDS; i++) {
      var d = document.createElement("div");
      d.className = "ba-ms-skel"; d.innerHTML = "<i></i><i></i><i></i>";
      frag.appendChild(d);
    }
    rail.appendChild(frag);
  }
  function yieldMain() {
    return new Promise(function (res) {
      if (window.requestIdleCallback) requestIdleCallback(res, { timeout: 300 });
      else setTimeout(res, 0);
    });
  }
  function load(section) {
    var cached = readCache();
    if (cached) { render(section, cached.source || "cache", cached.cards); return; }
    skeleton(section);
    var shopP = fetchJson("/api/shop/availability", 3000)
      .then(function (d) { return (d && d.items) || []; })
      .catch(function () { return []; });
    fetchJson("/api/search?popular=1", 4000).then(function (d) {
      return cleanTerms(d && d.popular);
    }).catch(function () { return []; }).then(function (popular) {
      /* Fill to 6: popular first, then recent, then curated. A short
         popular list must not leave a single lonely card. */
      var terms = mergeCandidates(popular, recentTerms(), CURATED);
      var source = popular.length ? "popular" : "fallback";
      var seen = {}, cards = [], idx = 0;
      function batch() {
        if (cards.length >= MAX_CARDS || idx >= terms.length)
          return Promise.resolve();
        var slice = terms.slice(idx, idx + 2); idx += 2;
        return mapLimit(slice, 2, resolveTerm).then(function (resolved) {
          resolved.forEach(function (card) {
            if (!card || cards.length >= MAX_CARDS) return;
            var k = cardKey(displayTitle(card.row), authorOfRow(card.row));
            if (seen[k]) return;
            seen[k] = 1; cards.push(card);
          });
          return yieldMain().then(batch);
        });
      }
      return batch().then(function () { return shopP; }).then(function (items) {
        cards.forEach(function (card) {
          if (!card.cover) card.cover = matchShopCover(items,
            card.rows.map(function (r) { return r.name; })
              .concat([displayTitle(card.row), card.term]),
            card.rows.map(function (r) { return authorOfRow(r); }));
        });
        if (cards.length >= 8) saveCache(source, cards);
        render(section, source, cards);
      });
    }).catch(function () { section.hidden = true; });
  }

  function init() {
    var section = document.getElementById("mostSearched");
    if (!section || section.dataset.baMsInit) return;
    section.dataset.baMsInit = "1";
    if (!("IntersectionObserver" in window)) { load(section); return; }
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect(); load(section);
      }
    }, { rootMargin: "320px 0px" });
    io.observe(section);
  }

  return {
    norm: norm, cleanTerms: cleanTerms, cardKey: cardKey,
    audioHit: audioHit, validCache: validCache, matchShopCover: matchShopCover, mergeCandidates: mergeCandidates, baseTitle: baseTitle, cleanAuthor: cleanAuthor,
    localTitleCover: localTitleCover, TITLE_COVERS: TITLE_COVERS,
    MAX_CARDS: MAX_CARDS, CACHE_TTL: CACHE_TTL, init: init
  };
});
