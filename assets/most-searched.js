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
  var MAX_CARDS = 6;
  var MAX_TERMS = 8;
  var CACHE_KEY = "baMostSearchedV1";
  var CACHE_TTL = 30 * 60 * 1000;
  var CURATED = ["সাতকাহন", "টিনটিন", "ফেলুদা", "শার্লক হোমস",
    "হুমায়ূন আহমেদ", "Rich Dad Poor Dad"];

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
    return !!(o && Array.isArray(o.cards) && o.cards.length &&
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
  function fetchJson(url) {
    return fetch(url, { credentials: "same-origin" }).then(function (r) {
      if (!r.ok) throw new Error(url + " " + r.status);
      return r.json();
    });
  }
  function resolveTerm(term) {
    /* nocount=1: resolving a popular term must not bump its counter. */
    return fetchJson("/api/search?q=" + encodeURIComponent(term) +
      "&nocount=1").then(function (d) {
      var rows = (d && Array.isArray(d.results)) ? d.results : [];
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
          entry.best.cover || ""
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
    return name.replace(/\.(pdf|epub|mobi)$/i, "");
  }

  function buildCard(card) {
    var row = card.row;
    var author = authorOfRow(row);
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
    ph.className = "ph"; ph.textContent = "🌳";
    if (card.cover) {
      var img = document.createElement("img");
      img.src = card.cover; img.alt = "";
      img.loading = "lazy"; img.decoding = "async";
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
    nm.textContent = displayTitle(row);
    nm.title = nm.textContent;
    info.appendChild(nm);
    if (author) {
      var line = document.createElement("div");
      line.className = "author-line ba-ms-author";
      line.textContent = author;
      line.title = author;
      info.appendChild(line);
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
    if (row.read || row.dl) {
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
    fetch("audio.json?v=20261218a", { cache: "force-cache" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var registry = (d && d.books) || [];
        if (!registry.length) return;
        section.querySelectorAll(".ba-ms-card").forEach(function (el) {
          var card = el._baMsCard;
          if (!card || el.querySelector(".ba-ms-listen")) return;
          var titles = card.rows.map(function (r) { return r.name; });
          titles.push(displayTitle(card.row));
          if (!audioHit(registry, titles)) return;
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
      }).catch(function () {});
  }

  function render(section, source, cards) {
    var rail = section.querySelector(".ba-ms-rail");
    rail.textContent = "";
    cards.slice(0, MAX_CARDS).forEach(function (card) {
      rail.appendChild(buildCard(card));
    });
    section.dataset.source = source;
    rail.setAttribute("aria-busy", "false");
    section.hidden = !cards.length;
    if (cards.length) addListenButtons(section, cards);
  }

  function load(section) {
    var cached = readCache();
    if (cached) { render(section, cached.source || "cache", cached.cards); return; }
    fetchJson("/api/search?popular=1").then(function (d) {
      var terms = cleanTerms(d && d.popular);
      if (terms.length) return { source: "popular", terms: terms };
      throw new Error("no popular terms");
    }).catch(function () {
      var terms = cleanTerms(recentTerms());
      if (terms.length) return { source: "recent", terms: terms };
      return { source: "curated", terms: cleanTerms(CURATED) };
    }).then(function (picked) {
      return Promise.all(picked.terms.map(resolveTerm))
        .then(function (resolved) {
          var seen = {}, cards = [];
          resolved.forEach(function (card) {
            if (!card || cards.length >= MAX_CARDS) return;
            var k = cardKey(displayTitle(card.row),
              authorOfRow(card.row));
            if (seen[k]) return;
            seen[k] = 1; cards.push(card);
          });
          if (cards.length) saveCache(picked.source, cards);
          render(section, picked.source, cards);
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
    audioHit: audioHit, validCache: validCache,
    MAX_CARDS: MAX_CARDS, CACHE_TTL: CACHE_TTL, init: init
  };
});
