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
  /* Audio registry titles carry format metadata the book card does
     not: "... | বাংলা অডিওবুক", "... | Full Bangla Audio Book",
     "... Bangla Audiobook | Episode 1", or the Bangla-script
     transliteration রিচ ড্যাড পুওর ড্যাড. Strip the metadata and
     compare consonant skeletons (volume included) so a duplicate
     audio card never gets its own কিনুন beside the book card. */
  function cleanAudioTitle(title) {
    var t = String(title || "").replace(/\s+/g, " ").trim()
      .replace(/^\s*[\[\(\{]?\s*(audio ?book|e-?book|book)\s*[\]\)\}]\s*/i, "")
      .replace(/\s*(…|\.\.\.)\s*$/, "");
    if (t.indexOf("|") !== -1) {
      var META = { full: 1, bangla: 1, bengali: 1, english: 1,
        audio: 1, book: 1, audiobook: 1, episode: 1, ep: 1,
        chapter: 1, in: 1, telugu: 1, tamil: 1, malayalam: 1,
        kannada: 1, marathi: 1, gujarati: 1, punjabi: 1, hindi: 1,
        urdu: 1, arabic: 1, "বাংলা": 1, "ইংরেজি": 1, "অডিওবুক": 1,
        "অডিও": 1, "পর্ব": 1 };
      var kept = t.split("|").map(function (x) { return x.trim(); })
        .filter(Boolean).filter(function (seg) {
          var ws = seg.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
          return !(ws.length && ws.every(function (w) {
            return META[w] || /^[0-9০-৯]+$/.test(w);
          }) && ws.some(function (w) {
            return ["audio","audiobook","অডিওবুক","অডিও","episode",
                    "ep","chapter","পর্ব"].indexOf(w) !== -1;
          }));
        });
      if (kept.length) t = kept.join(" - ");
    }
    for (var i = 0; i < 4; i++) {
      var before = t;
      t = t.replace(/,\s*with\b[^,]*\b(voice|audio|hd|clear)\b.*$/i, "")
           .replace(/[\s\-–—|,:]+(with\s+)?(crystal\s+clear\s+)?(hd\s+|clear\s+|human\s+|ai\s+)?voice\b.*$/i, "")
           .replace(/[\s\-–—|,:]+no\s+ads!?\s*$/i, "")
           .replace(/[\s\-–—|,:]+(episode|ep|chapter|পর্ব)\s*[-#:]?\s*[0-9০-৯]+\s*$/i, "")
           .replace(/[\s\-–—|,:]+(full\s+)?(bangla|bengali|english|বাংলা|ইংরেজি)?\s*(audio\s*book|audiobook|অডিওবুক|অডিও)(\s+(full|bangla|bengali|english|বাংলা|ইংরেজি))?\s*$/i, "")
           .replace(/[\s\-–—|,:]+(full\s+)?(audio\s*book|audiobook|book|e-?book)?\s*in\s+(telugu|tamil|malayalam|kannada|marathi|gujarati|punjabi|hindi|urdu|arabic|english|bangla|bengali)\s*$/i, "")
           .replace(/[\s\-–—|,:]+(full\s+)?(audio\s*book|audiobook)\s+in\s*$/i, "")
           .replace(/\s*(…|\.\.\.)\s*$/, "")
           .trim();
      if (t === before || !t) { t = before; break; }
    }
    return t;
  }
  function skeletonOf(title, author) {
    var G = typeof window !== "undefined" && window.BoiGroup;
    if (!G || !G.titleKey || !G.titleSkeleton) return "";
    var k = G.titleKey(cleanAudioTitle(title), author);
    if (!k) return "";
    var vol = (k.match(/\|v=(\d+)$/) || [])[1] || "";
    var skel = G.titleSkeleton(k)
      .replace(/chh/g, "ch").replace(/bh/g, "b").replace(/dh/g, "d")
      .replace(/th/g, "t").replace(/ph/g, "f").replace(/sh/g, "s")
      .replace(/([bcdfgjklmnpqrstvwxz])y(?=[bcdfgjklmnpqrstvwxz]|$)/g, "$1");
    return skel ? skel + "|v=" + vol : "";
  }

  function authorNear(a, b) {
    function toks(x) {
      return String(x || "").toLowerCase()
        .replace(/[^a-z\u0980-\u09FF ]+/g, " ").split(/\s+/)
        .filter(function (w) { return w.length > 1; });
    }
    var A = toks(a), B = toks(b);
    if (A.length < 2 || B.length < 2) return false;
    if (A[A.length - 1] !== B[B.length - 1]) return false;
    var x = A[0], y = B[0];
    if (x === y) return true;
    if (Math.abs(x.length - y.length) > 2) return false;
    var prev = [], i, j;
    for (j = 0; j <= y.length; j++) prev[j] = j;
    for (i = 1; i <= x.length; i++) {
      var cur = [i];
      for (j = 1; j <= y.length; j++)
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
          prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[y.length] <= 2;
  }
  function identitiesMatch(a, b) {
    var G = typeof window !== "undefined" && window.BoiGroup;
    if (!G || !G.titleKey) return key(a.title, a.author) &&
      key(a.title, a.author) === key(b.title, b.author);
    if (G.editionKey && G.editionKey(a.title) !== G.editionKey(b.title)) return false;
    /* Title carries the book author as bare prefix / by-tail while
       the audio card author is channel junk: same book, no কিনুন. */
    if (b.author) {
      var cleanA = cleanAudioTitle(a.title);
      var kb = G.titleKey(cleanAudioTitle(b.title), b.author);
      var carried = [b.author,
        b.author.replace(/\b[A-Za-z]\.?\s+/g, "").trim()]
        .some(function (v) {
          if (!v || v.length < 4) return false;
          var esc = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
            .replace(/\s+/g, "\\s+");
          return (new RegExp("^" + esc + "\\b", "i").test(cleanA) ||
            new RegExp("\\bby\\s+" + esc + "$", "i").test(cleanA)) &&
            G.titleKey(cleanA, v) === kb;
        });
      if (carried) return true;
    }
    if (a.author && b.author && G.sameAuthor(a.author, b.author) === false && !authorNear(a.author, b.author)) return false;
    var ka = G.titleKey(cleanAudioTitle(a.title), a.author);
    if (ka && (ka === G.titleKey(cleanAudioTitle(b.title), b.author) ||
               ka === G.titleKey(cleanAudioTitle(b.title), a.author) ||
               ka === G.titleKey(cleanAudioTitle(b.title), ""))) return true;
    var sa = skeletonOf(a.title, a.author);
    return !!sa && sa.length >= 5 &&
      (sa === skeletonOf(b.title, b.author) ||
       sa === skeletonOf(b.title, a.author) ||
       sa === skeletonOf(b.title, ""));
  }
  /* An injected audio card duplicating a book card must not get its
     own কিনুন (live Rich Dad: main card + audio card both had one).
     A lone audio-only card keeps কিনুন. */
  function isDuplicateAudioCard(card, root, precomputedOthers) {
    if (!card.getAttribute || !card.getAttribute("data-ba-audio")) return false;
    var mine = cardIdentities(card);
    var othersList = precomputedOthers;
    if (!othersList) {
      var others = (root || document)
        .querySelectorAll(".book:not([data-ba-audio]),.all-row:not([data-ba-audio])");
      othersList = [];
      for (var oi = 0; oi < others.length; oi++) {
        othersList.push({ el: others[oi], ids: cardIdentities(others[oi]) });
      }
    }
    for (var i = 0; i < othersList.length; i++) {
      if (othersList[i].el === card) continue;
      var theirs = othersList[i].ids;
      for (var j = 0; j < mine.length; j++)
        for (var k = 0; k < theirs.length; k++)
          if (identitiesMatch(mine[j], theirs[k])) return true;
    }
    return false;
  }
  var decorateBusy = false;
  function decorate(root) {
    if (decorateBusy) return;
    decorateBusy = true;
    try {
    var scope = root || document;
    var allCards = [];
    if (scope.nodeType === 1 && scope.matches &&
        scope.matches(".book,.all-row")) allCards.push(scope);
    Array.prototype.push.apply(allCards,
      scope.querySelectorAll(".book,.all-row"));
    var nonAudioIds = null;
    allCards.forEach(function (card) {
      if (card.querySelector(":scope .actions > .ba-buy-btn")) return;
      /* Hang guard: a non-matching card was rescanned (duplicate
         check O(cards^2) + fuzzy findItem) on EVERY body mutation,
         forever. Check each card once per availability load. */
      if (card.dataset && card.dataset.baBuyChecked === "1") return;
      if (card.dataset) card.dataset.baBuyChecked = "1";
      if (card.getAttribute && card.getAttribute("data-ba-audio")) {
        if (!nonAudioIds) {
          nonAudioIds = [];
          allCards.forEach(function (o) {
            if (!o.getAttribute || !o.getAttribute("data-ba-audio"))
              nonAudioIds.push({ el: o, ids: cardIdentities(o) });
          });
        }
        if (isDuplicateAudioCard(card, scope, nonAudioIds)) return;
      }
      var item = findItem(card);
      if (!item) return;
      var actions = card.querySelector(":scope .actions") || card.querySelector(".actions");
      if (!actions) {
        /* PDF/download removed later: কিনুন must remain on the card. */
        actions = document.createElement("div");
        actions.className = "actions";
        card.appendChild(actions);
      }
      if (item.format === "ebook" || item.format === "ebook_bundle") {
        /* Paid ebook: read/download/listen off, only kinun stays. */
        actions.querySelectorAll(":scope > .read,:scope > .dl-formats,:scope > .ba-listen-btn,:scope > .dl-btn,:scope > .download")
          .forEach(function (el) { el.remove(); });
      }
      var a = document.createElement("a");
      a.className = "ba-buy-btn";
      a.href = "/shop/" + encodeURIComponent(item.slug) + "/";
      var sale = item.discount_price || item.price;
      a.textContent = (document.documentElement.lang === "en" ? "🛒 Buy" : "🛒 কিনুন") +
        (sale ? " ৳ " + bnNum(sale) : "");
      a.setAttribute("aria-label", a.textContent + ": " + (item.title || ""));
      var read = actions.querySelector(":scope > .read");
      var before = actions.querySelector(":scope > .dl-formats,:scope > .ba-listen-btn");
      if (read && read.nextSibling) actions.insertBefore(a, read.nextSibling);
      else if (before) actions.insertBefore(a, before);
      else actions.appendChild(a);
    });
    } finally { decorateBusy = false; }
  }

  function bnNum(n){return String(Math.round(+n||0)).replace(/\B(?=(\d{3})+(?!\d))/g,",")
    .replace(/[0-9]/g,function(d){return "০১২৩৪৫৬৭৮৯"[d];});}
  /* Homepage popular print books: same availability payload, no
     extra fetch. Cover-ready first, biggest discount first. */
  function popularItems(list){
    return (list||[]).filter(function(i){return i&&i.cover_url&&i.title;})
      .slice().sort(function(a,b){
        var da=a.price&&a.discount_price?(a.price-a.discount_price)/a.price:0;
        var db=b.price&&b.discount_price?(b.price-b.discount_price)/b.price:0;
        return db-da||String(a.title).localeCompare(String(b.title),"bn");
      }).slice(0,10);
  }
  function renderPopular(list){
    var sec=document.getElementById("baPopShop"),rail=document.getElementById("baPopRail");
    if(!sec||!rail||rail.children.length)return;
    var top=popularItems(list); if(!top.length)return;
    var en=document.documentElement.lang==="en";
    var frag=document.createDocumentFragment();
    top.forEach(function(item){
      var card=document.createElement("article");card.className="ba-pop-card";
      var link=document.createElement("a");link.className="ba-pop-link";
      link.href="/shop/"+encodeURIComponent(item.slug)+"/";
      var img=document.createElement("img");img.src=item.cover_url;img.alt="";
      img.loading="lazy";img.decoding="async";img.width=160;img.height=240;
      img.referrerPolicy="no-referrer";
      img.onerror=function(){card.remove();};
      var t=document.createElement("span");t.className="ba-pop-title";t.textContent=item.title;
      var au=document.createElement("span");au.className="ba-pop-author";au.textContent=item.author||"";
      link.append(img,t,au);card.appendChild(link);
      var row=document.createElement("div");row.className="ba-pop-row";
      if(item.price){
        var pr=document.createElement("span");pr.className="ba-pop-price";
        var saleText="৳ "+bnNum(item.discount_price||item.price);
        /* Long prices (e.g. ৳ ১২,০০০) shrink to autofit the locked
           card; struck price sits on its own line above the sale. */
        if(saleText.length>6)pr.classList.add("ba-pop-price-long");
        if(item.discount_price){
          var del=document.createElement("del");del.textContent="৳ "+bnNum(item.price);
          pr.appendChild(del);
        }
        var saleEl=document.createElement("span");saleEl.className="ba-pop-sale";
        saleEl.textContent=saleText;pr.appendChild(saleEl);
        row.appendChild(pr);
      }
      var buy=document.createElement("a");buy.className="ba-pop-buy";
      buy.href=link.href;buy.textContent=en?"🛒 Buy":"🛒 কিনুন";
      buy.setAttribute("aria-label",buy.textContent+": "+item.title);
      row.appendChild(buy);card.appendChild(row);frag.appendChild(card);
    });
    rail.appendChild(frag);sec.hidden=false;
  }
  function start() {
    if (started) return;
    started = true;
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, 6000) : null;
    (window.__baAvailP || (window.__baAvailP = fetch("/api/shop/availability", { credentials: "same-origin" }).then(function(r){return r.json();}))).then(function(data){return {ok:true,json:function(){return Promise.resolve(data);}};})
      .then(function (r) { if (!r.ok) throw new Error("availability"); return r.json(); })
      .then(function (data) {
        if (kill) clearTimeout(kill);
        if (!data || data.enabled !== true || !Array.isArray(data.items) || !data.items.length) return;
        indexItems(data.items);
        renderPopular(data.items);
        decorate(document);
        var timer = null, queued = false, pendingRoots = [];
        function queueDecorate(root) {
          if (pendingRoots.some(function (pending) {
            return pending === root || (pending.contains && pending.contains(root));
          })) return;
          pendingRoots = pendingRoots.filter(function (pending) {
            return !(root.contains && root.contains(pending));
          });
          pendingRoots.push(root);
          if (queued) return;
          queued = true;
          requestAnimationFrame(function () {
            queued = false;
            clearTimeout(timer);
            timer = setTimeout(function () {
              var roots = pendingRoots;
              pendingRoots = [];
              roots.forEach(function (node) { decorate(node); });
            }, 80);
          });
        }
        /* Only new book cards can need কিনুন. Ignoring every other
           mutation (counts, ticker, shelf, reader) stops the
           observer -> decorate -> mutation feedback loop. */
        new MutationObserver(function (muts) {
          for (var i = 0; i < muts.length; i++) {
            var added = muts[i].addedNodes;
            for (var j = 0; j < added.length; j++) {
              var n = added[j];
              if (n.nodeType !== 1) continue;
              if ((n.classList && (n.classList.contains("book") ||
                    n.classList.contains("all-row")) &&
                    (!n.dataset || n.dataset.baBuyChecked !== "1")) ||
                  (n.querySelector && n.querySelector('.book:not([data-ba-buy-checked="1"]),.all-row:not([data-ba-buy-checked="1"])'))) {
                queueDecorate(n);
              }
            }
          }
        }).observe(document.body, { childList: true, subtree: true });
      })
      .catch(function () { /* fail closed */ });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
  window.BAShopBuy = { decorate: decorate, _normalize: normalize, _key: key,
    _matchItem: matchItem, _indexItems: indexItems,
    _identitiesMatch: identitiesMatch, _cleanAudioTitle: cleanAudioTitle,
    _isDuplicateAudioCard: isDuplicateAudioCard,
    _popularItems: popularItems, _bnNum: bnNum };
})();
