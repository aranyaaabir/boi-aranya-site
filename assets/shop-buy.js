/* Boi Aranya Buy decorator.
   Fail closed: disabled flag, fetch failure, empty data, missing author or
   ambiguous title/author match means no Buy button is rendered. */
(function () {
  "use strict";
  var started = false;
  var byKey = Object.create(null);
  var ambiguous = Object.create(null);
  var items = [];

  function normalize(value) {
    return String(value || "").normalize("NFKC").toLowerCase()
      .replace(/\.(pdf|epub|mobi)$/i, "")
      .replace(/[\u200b-\u200d\ufeff]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
  }
  function key(title, author) {
    var t = normalize(title), a = normalize(author);
    return t && a ? t + "::" + a : "";
  }
  function cleanTitle(value) {
    var s = String(value || "").trim();
    // Catalogue names often look like "Title - Author.pdf". Only strip the
    // final author segment when a separate author is known by the caller.
    return s.replace(/\.(pdf|epub|mobi)$/i, "").trim();
  }
  function titleVariants(title, author) {
    var raw = cleanTitle(title);
    var out = [raw];
    var a = String(author || "").trim();
    if (a && raw.toLowerCase().endsWith((" - " + a).toLowerCase())) {
      out.push(raw.slice(0, raw.length - a.length - 3).trim());
    }
    return out;
  }
  function indexItems(list) {
    items = (list || []).filter(function (item) {
      return item && /^[a-z0-9][a-z0-9-]{0,120}$/.test(item.slug || "") &&
        (item.has_new || item.has_used || item.has_affiliate);
    });
    items.forEach(function (item) {
      if (!item || !/^[a-z0-9][a-z0-9-]{0,120}$/.test(item.slug || "")) return;
      if (!item.has_new && !item.has_used && !item.has_affiliate) return;
      var pairs = [{ title: item.title, author: item.author }]
        .concat(Array.isArray(item.aliases) ? item.aliases : []);
      pairs.forEach(function (pair) {
        titleVariants(pair.title, pair.author).forEach(function (title) {
          var k = key(title, pair.author);
          if (!k) return;
          if (byKey[k] && byKey[k].slug !== item.slug) ambiguous[k] = true;
          else byKey[k] = item;
        });
      });
    });
  }
  function cardIdentity(card) {
    var title = card.getAttribute("data-ba-title") || "";
    var author = card.getAttribute("data-ba-author") || "";
    if (!title) {
      var name = card.querySelector(".name .card-desktop-name,.name");
      title = name ? name.textContent : "";
      // Remove format/copy badges that may be inside .name text.
      title = title.replace(/\b(PDF|EPUB|MOBI)\b.*$/i, "").replace(/\+\s*\d+\s*(কপি|copies).*$/i, "").trim();
    }
    if (!author) {
      var line = card.querySelector(".author-line .author-link,.author-line");
      author = line ? line.textContent.replace(/^(লেখক|Author)\s*:\s*/i, "").split("·")[0].trim() : "";
    }
    return { title: title, author: author };
  }
  function matchItem(list, title, author) {
    /* Canonical match: BoiGroup.titleKey drops "(Bangla)"/edition
       brackets and a leading/trailing author; sameAuthor knows
       রবার্ট টি. কিয়োসাকি = Robert T. Kiyosaki. Two different shop
       slugs matching one card = ambiguous = no button (fail closed). */
    var G = typeof window !== "undefined" && window.BoiGroup;
    var found = null;
    (list || []).forEach(function (item) {
      var pairs = [{ title: item.title, author: item.author }]
        .concat(Array.isArray(item.aliases) ? item.aliases : []);
      var hit = pairs.some(function (pair) {
        if (G && G.titleKey && G.sameAuthor) {
          return G.titleKey(title, author) &&
            G.titleKey(title, author) === G.titleKey(pair.title, pair.author) &&
            G.sameAuthor(author, pair.author) !== false;
        }
        return key(title, author) && key(title, author) === key(pair.title, pair.author);
      });
      if (hit) found = found && found.slug !== item.slug ? "ambiguous" : item;
    });
    return found === "ambiguous" ? null : found;
  }
  function cardIdentities(card) {
    var out = [cardIdentity(card)];
    try {
      var titles = JSON.parse(card.getAttribute("data-ba-titles") || "[]");
      var authors = JSON.parse(card.getAttribute("data-ba-authors") || "[]");
      titles.forEach(function (title, i) {
        out.push({ title: title, author: authors[i] || out[0].author });
      });
    } catch (e) { /* best-row identity above still applies */ }
    return out;
  }
  function findItem(card) {
    var identities = cardIdentities(card);
    for (var j = 0; j < identities.length; j++) {
      var id = identities[j];
      var variants = titleVariants(id.title, id.author);
      for (var i = 0; i < variants.length; i++) {
        var k = key(variants[i], id.author);
        if (k && byKey[k] && !ambiguous[k]) return byKey[k];
      }
      var item = matchItem(items, id.title, id.author);
      if (item) return item;
    }
    return null;
  }
  function identitiesMatch(a, b) {
    var G = typeof window !== "undefined" && window.BoiGroup;
    if (!G || !G.titleKey) return key(a.title, a.author) &&
      key(a.title, a.author) === key(b.title, b.author);
    if (G.editionKey && G.editionKey(a.title) !== G.editionKey(b.title)) return false;
    if (a.author && b.author && G.sameAuthor(a.author, b.author) === false) return false;
    var ka = G.titleKey(a.title, a.author);
    return !!ka && (ka === G.titleKey(b.title, b.author) ||
                    ka === G.titleKey(b.title, a.author) ||
                    ka === G.titleKey(b.title, ""));
  }
  /* An injected audio card duplicating a book card must not get its
     own কিনুন (live Rich Dad: main card + audio card both had one).
     A lone audio-only card keeps কিনুন. */
  function isDuplicateAudioCard(card, root) {
    if (!card.getAttribute || !card.getAttribute("data-ba-audio")) return false;
    var mine = cardIdentities(card);
    var others = (root || document)
      .querySelectorAll(".book:not([data-ba-audio]),.all-row:not([data-ba-audio])");
    for (var i = 0; i < others.length; i++) {
      if (others[i] === card) continue;
      var theirs = cardIdentities(others[i]);
      for (var j = 0; j < mine.length; j++)
        for (var k = 0; k < theirs.length; k++)
          if (identitiesMatch(mine[j], theirs[k])) return true;
    }
    return false;
  }
  function decorate(root) {
    (root || document).querySelectorAll(".book,.all-row").forEach(function (card) {
      if (card.querySelector(":scope .actions > .ba-buy-btn")) return;
      if (isDuplicateAudioCard(card, root || document)) return;
      var item = findItem(card);
      if (!item) return;
      var actions = card.querySelector(":scope .actions") || card.querySelector(".actions");
      if (!actions) {
        /* PDF/download removed later: কিনুন must remain on the card. */
        actions = document.createElement("div");
        actions.className = "actions";
        card.appendChild(actions);
      }
      var a = document.createElement("a");
      a.className = "ba-buy-btn";
      a.href = "/shop/" + encodeURIComponent(item.slug) + "/";
      a.textContent = document.documentElement.lang === "en" ? "Buy" : "কিনুন";
      a.setAttribute("aria-label", a.textContent + ": " + (item.title || ""));
      var read = actions.querySelector(":scope > .read");
      var before = actions.querySelector(":scope > .dl-formats,:scope > .ba-listen-btn");
      if (read && read.nextSibling) actions.insertBefore(a, read.nextSibling);
      else if (before) actions.insertBefore(a, before);
      else actions.appendChild(a);
    });
  }
  function start() {
    if (started) return;
    started = true;
    fetch("/api/shop/availability", { credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw new Error("availability"); return r.json(); })
      .then(function (data) {
        if (!data || data.enabled !== true || !Array.isArray(data.items) || !data.items.length) return;
        indexItems(data.items);
        if (!document.querySelector(".ba-shop-nav-link")) {
          var link = document.createElement("a");
          link.className = "ba-shop-nav-link";
          link.href = "/shop/";
          link.textContent = "ছাপা বই";
          link.style.cssText = "font-weight:700;text-decoration:none;margin-left:12px;white-space:nowrap";
          var nav = document.querySelector("header nav") || document.querySelector("nav") || document.querySelector("header"); if (nav) nav.appendChild(link);
        }
        decorate(document);
        var timer = null;
        new MutationObserver(function () {
          clearTimeout(timer);
          timer = setTimeout(function () { decorate(document); }, 80);
        }).observe(document.body, { childList: true, subtree: true });
      })
      .catch(function () { /* fail closed */ });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  window.BAShopBuy = { decorate: decorate, _normalize: normalize, _key: key,
    _matchItem: matchItem, _indexItems: indexItems,
    _identitiesMatch: identitiesMatch,
    _isDuplicateAudioCard: isDuplicateAudioCard };
})();
