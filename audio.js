/* Boi Aranya audiobook phase 1.
   Embeds the original owner's YouTube player. Nothing is hosted here.
   Lazy: registry loads on first search interaction, iframe only on click. */
(function () {
  "use strict";
  var registry = null, loading = null, current = null;

  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[।.,:;!?'"“”‘’()\[\]{}|/\\_-]+/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  function track(name, params) {
    try { if (window.gtag) gtag("event", name, params || {}); } catch (e) {}
  }
  function loadRegistry() {
    if (registry) return Promise.resolve(registry);
    if (!loading) {
      loading = fetch("audio.json", { cache: "force-cache" })
        .then(function (r) { return r.ok ? r.json() : { books: [] }; })
        .then(function (d) { registry = (d && d.books) || []; return registry; })
        .catch(function () { registry = []; return registry; });
    }
    return loading;
  }

  /* ---------- পরে শুনব (listen later, localStorage) ---------- */
  function laterList() {
    try { return JSON.parse(localStorage.getItem("baListenLater") || "[]"); }
    catch (e) { return []; }
  }
  function toggleLater(entry, btn) {
    var list = laterList(), key = entry.youtube_id;
    var i = list.findIndex(function (x) { return x.youtube_id === key; });
    if (i >= 0) { list.splice(i, 1); btn.textContent = "পরে শুনব"; }
    else {
      list.push({ title: entry.title, author: entry.author, youtube_id: key, channel: entry.channel });
      btn.textContent = "পরে শুনব ✓";
      track("listen_later", { book_name: entry.title });
    }
    try { localStorage.setItem("baListenLater", JSON.stringify(list)); } catch (e) {}
  }
  function isLater(entry) {
    return laterList().some(function (x) { return x.youtube_id === entry.youtube_id; });
  }

  /* ---------- Listen count (শোনার সংখ্যা) ----------
     Same BookCounts backend as read/download/share. Matched books log
     against the book token from the card; audio-only titles log against
     a stable "audio:<youtube_id>" key. At most once per book per day
     per browser, same localStorage flag shape as index.html. */
  var countsCache = null, countsLoading = null;
  function bnNum(n) {
    return String(n).replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; });
  }
  function listenKey(entry, token) {
    if (token) return token;
    if (entry.youtube_id) return "audio:" + entry.youtube_id;
    return "audio:" + norm(entry.title);
  }
  function loadCounts() {
    if (countsCache) return Promise.resolve(countsCache);
    if (!countsLoading) {
      countsLoading = fetch("/api/counts")
        .then(function (r) { return r.json(); })
        .then(function (j) {
          countsCache = (j && j.ok && j.counts) ? j.counts : {};
          return countsCache;
        })
        .catch(function () { countsCache = {}; return countsCache; });
    }
    return countsLoading;
  }
  function paintListenCount(infoEl, entry, token) {
    if (!infoEl) return;
    var key = listenKey(entry, token);
    loadCounts().then(function (counts) {
      var c = counts[key];
      var n = c ? (c.l || 0) : 0;
      var old = infoEl.querySelector(":scope > .ba-listen-count");
      if (old) old.remove();
      if (n > 1) {
        var div = document.createElement("div");
        div.className = "boi-counts ba-listen-count";
        div.textContent = "🎧 " + bnNum(n) + " বার শোনা হয়েছে";
        infoEl.appendChild(div);
      }
    });
  }
  function logListen(entry, token) {
    var key = listenKey(entry, token);
    if (token && typeof window.boiLogEvent === "function") {
      window.boiLogEvent(token, "listen");
      return;
    }
    var day = new Date().toISOString().slice(0, 10);
    var flag = day + "|listen|" + key;
    try {
      var seen = JSON.parse(localStorage.getItem("boiAranyaCounted") || "{}");
      if (seen[flag]) return;
      seen[flag] = 1;
      var pruned = {};
      Object.keys(seen).forEach(function (k) {
        if (k.indexOf(day + "|") === 0) pruned[k] = 1;
      });
      localStorage.setItem("boiAranyaCounted", JSON.stringify(pruned));
    } catch (e) {}
    fetch("/api/count", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "count", token: key, kind: "listen" })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.ok && j.counts) {
        if (!countsCache) countsCache = {};
        countsCache[key] = j.counts;
      }
    }).catch(function () {});
  }

  /* ---------- Player sheet ---------- */
  var sheet, frameWrap, titleEl, metaEl, toggleBtn, mode = "video";
  function buildSheet() {
    if (sheet) return;
    var style = document.createElement("style");
    style.textContent =
      "#baAudioSheet{position:fixed;inset:0;z-index:120;display:none;align-items:flex-end;justify-content:center;background:rgba(10,18,10,.55)}" +
      "#baAudioSheet.show{display:flex}" +
      ".ba-audio-box{background:var(--card,#fff);color:var(--ink,#22301f);width:min(96vw,640px);max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:18px 18px 26px}" +
      "@media(min-width:700px){#baAudioSheet{align-items:center}.ba-audio-box{border-radius:18px}}" +
      ".ba-audio-box h3{margin:0 0 4px;font-size:1.15rem}" +
      ".ba-audio-meta{color:var(--muted,#5c6b58);font-size:.92rem;margin-bottom:12px}" +
      ".ba-audio-frame{position:relative;width:100%;aspect-ratio:16/9;background:#000;border-radius:12px;overflow:hidden}" +
      ".ba-audio-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}" +
      ".ba-audio-frame.audio-only{aspect-ratio:auto;height:120px;background:var(--bg,#f4f6f1);display:flex;align-items:center;justify-content:center}" +
      ".ba-audio-frame.audio-only iframe{opacity:0;pointer-events:none}" +
      ".ba-audio-note{font-size:.95rem;padding:10px;text-align:center}" +
      ".ba-audio-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}" +
      ".ba-audio-actions button,.ba-audio-actions a{border:1.5px solid var(--accent,#2e7d32);background:transparent;color:var(--accent,#2e7d32);border-radius:10px;padding:9px 16px;font:inherit;cursor:pointer;text-decoration:none}" +
      ".ba-audio-actions .primary{background:var(--accent,#2e7d32);color:#fff}" +
      ".ba-listen-btn{border:1.5px solid var(--accent,#2e7d32);background:transparent;color:var(--accent,#2e7d32);border-radius:10px;padding:12px 18px;font:inherit;cursor:pointer;line-height:1.2}" +
      ".book .actions{align-items:stretch}" +
      ".book .actions>*{display:inline-flex;align-items:center;justify-content:center;min-height:54px;line-height:1.2;text-align:center}" +
      ".ba-audio-badge{display:inline-block;background:var(--accent,#2e7d32);color:#fff;border-radius:999px;padding:2px 10px;font-size:.8rem;margin-left:8px;vertical-align:middle}";
    document.head.appendChild(style);

    sheet = document.createElement("div");
    sheet.id = "baAudioSheet";
    sheet.innerHTML =
      '<div class="ba-audio-box" role="dialog" aria-label="অডিওবুক প্লেয়ার">' +
      "<h3></h3><div class='ba-audio-meta'></div>" +
      '<div class="ba-audio-frame"></div>' +
      '<div class="ba-audio-actions">' +
      '<button type="button" class="ba-mode primary">শুধু শুনুন</button>' +
      '<button type="button" class="ba-later">পরে শুনব</button>' +
      '<a class="ba-original" target="_blank" rel="noopener">আসল ভিডিও</a>' +
      '<a class="ba-download" target="_blank" rel="noopener" download style="display:none">ডাউনলোড</a>' +
      '<button type="button" class="ba-close">বন্ধ করুন</button>' +
      "</div></div>";
    document.body.appendChild(sheet);
    titleEl = sheet.querySelector("h3");
    metaEl = sheet.querySelector(".ba-audio-meta");
    frameWrap = sheet.querySelector(".ba-audio-frame");
    toggleBtn = sheet.querySelector(".ba-mode");
    toggleBtn.addEventListener("click", function () {
      mode = mode === "video" ? "audio" : "video";
      applyMode();
    });
    sheet.querySelector(".ba-close").addEventListener("click", closePlayer);
    sheet.addEventListener("click", function (e) { if (e.target === sheet) closePlayer(); });
    sheet.querySelector(".ba-later").addEventListener("click", function () {
      if (current) toggleLater(current, this);
    });
  }
  function applyMode() {
    var audio = mode === "audio";
    frameWrap.classList.toggle("audio-only", audio);
    var note = frameWrap.querySelector(".ba-audio-note");
    if (audio && !note) {
      note = document.createElement("div");
      note.className = "ba-audio-note";
      note.textContent = "🎧 শুধু শোনা চলছে। ফোন লক করলে চলা ব্রাউজার আর YouTube এর উপর নির্ভর করে।";
      frameWrap.appendChild(note);
    }
    if (!audio && note) note.remove();
    toggleBtn.textContent = audio ? "ভিডিও দেখুন" : "শুধু শুনুন";
  }
  function openPlayer(entry, token) {
    buildSheet();
    current = entry;
    mode = "video";
    titleEl.textContent = entry.title;
    metaEl.textContent = entry.author + " · কণ্ঠ ও পরিবেশনা: " + entry.channel;
    sheet.querySelector(".ba-original").href = entry.original_url ||
      ("https://www.youtube.com/watch?v=" + entry.youtube_id);
    var dl = sheet.querySelector(".ba-download");
    if (entry.rights === "public-domain" && entry.download_url) {
      dl.href = entry.download_url; dl.style.display = "";
    } else { dl.style.display = "none"; }
    var laterBtn = sheet.querySelector(".ba-later");
    laterBtn.textContent = isLater(entry) ? "পরে শুনব ✓" : "পরে শুনব";
    frameWrap.innerHTML = "";
    if (!entry.youtube_id && entry.download_url) {
      var audio = document.createElement("audio");
      audio.controls = true; audio.src = entry.download_url;
      audio.style.width = "100%";
      frameWrap.appendChild(audio);
      mode = "audio"; applyMode();
      sheet.classList.add("show");
      track("listen_book", { book_name: entry.title });
      logListen(entry, token);
      return;
    }
    var iframe = document.createElement("iframe");
    iframe.src = "https://www.youtube-nocookie.com/embed/" + entry.youtube_id +
      "?autoplay=1&rel=0&playsinline=1";
    iframe.title = entry.title;
    iframe.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
    iframe.allowFullscreen = true;
    frameWrap.appendChild(iframe);
    applyMode();
    sheet.classList.add("show");
    track("listen_book", { book_name: entry.title });
    logListen(entry, token);
    try {
      if ("mediaSession" in navigator && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: entry.title,
          artist: entry.author,
          album: "বই অরণ্য অডিওবুক",
          artwork: [{ src: "https://i.ytimg.com/vi/" + entry.youtube_id + "/hqdefault.jpg", sizes: "480x360", type: "image/jpeg" }]
        });
      }
    } catch (e) {}
  }
  function closePlayer() {
    if (!sheet) return;
    sheet.classList.remove("show");
    frameWrap.innerHTML = "";
    current = null;
  }

  /* ---------- Matching ---------- */
  function findForBookName(name) {
    var n = norm(name);
    if (!registry) return null;
    for (var i = 0; i < registry.length; i++) {
      var e = registry[i];
      if (e.matched_name && norm(e.matched_name) === n) return e;
    }
    for (var j = 0; j < registry.length; j++) {
      var b = registry[j];
      if (b.title && n.indexOf(norm(b.title)) === 0) return b;
    }
    return null;
  }
  function listenButton(entry, token) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ba-listen-btn";
    btn.textContent = "🎧 শুনুন";
    btn.addEventListener("click", function () { openPlayer(entry, token); });
    return btn;
  }
  function decorateResults() {
    if (!registry) return;
    var results = document.getElementById("results");
    if (!results) return;
    results.querySelectorAll(".book").forEach(function (card) {
      if (card.querySelector(".ba-listen-btn")) return;
      var nameEl = card.querySelector(".name");
      if (!nameEl) return;
      var entry = findForBookName(nameEl.textContent);
      if (!entry) return;
      var actions = card.querySelector(".actions");
      if (!actions) {
        actions = document.createElement("div");
        actions.className = "actions";
        card.appendChild(actions);
      }
      var info = card.querySelector("[data-boi-counts-for]");
      var token = info ? info.getAttribute("data-boi-counts-for") : null;
      if (!token) {
        var dl = card.querySelector("a.dl[data-token]");
        if (dl) token = dl.getAttribute("data-token");
      }
      actions.appendChild(listenButton(entry, token));
    });
    injectAudioOnly(results);
  }
  function injectAudioOnly(results) {
    var q = document.getElementById("q");
    var query = norm(q && q.value);
    if (!query || query.length < 2) return;
    var existing = norm(results.textContent);
    registry.forEach(function (entry) {
      if (entry.matched_name) return;
      var t = norm(entry.title), a = norm(entry.author);
      if (t.indexOf(query) < 0 && a.indexOf(query) < 0 && query.indexOf(t) < 0) return;
      if (results.querySelector('[data-ba-audio="' + entry.youtube_id + '"]')) return;
      var div = document.createElement("div");
      div.className = "book";
      div.setAttribute("data-ba-audio", entry.youtube_id);
      var cover = document.createElement("div");
      cover.className = "cover";
      var img = document.createElement("img");
      img.src = "https://i.ytimg.com/vi/" + entry.youtube_id + "/hqdefault.jpg";
      img.alt = ""; img.loading = "lazy";
      cover.appendChild(img);
      var info = document.createElement("div");
      info.className = "info";
      var nm = document.createElement("div");
      nm.className = "name";
      nm.textContent = entry.title;
      var badge = document.createElement("span");
      badge.className = "ba-audio-badge";
      badge.textContent = "অডিও";
      nm.appendChild(badge);
      var pt = document.createElement("div");
      pt.className = "path";
      pt.textContent = entry.author + " · " + entry.channel;
      info.appendChild(nm); info.appendChild(pt);
      paintListenCount(info, entry, null);
      var actions = document.createElement("div");
      actions.className = "actions";
      actions.appendChild(listenButton(entry));
      var later = document.createElement("button");
      later.type = "button";
      later.className = "ba-listen-btn";
      later.textContent = isLater(entry) ? "পরে শুনব ✓" : "পরে শুনব";
      later.addEventListener("click", function () { toggleLater(entry, later); });
      actions.appendChild(later);
      div.appendChild(cover); div.appendChild(info); div.appendChild(actions);
      results.appendChild(div);
      var status = document.getElementById("status");
      if (status && /কোনো বই পাওয়া যায়নি/.test(status.textContent)) {
        status.textContent = "অডিওবুক পাওয়া গেছে";
      }
    });
  }

  function openFromDeepLink() {
    try {
      var key = new URLSearchParams(window.location.search).get("audio");
      if (!key || !registry) return;
      var n = norm(key);
      for (var i = 0; i < registry.length; i++) {
        var e = registry[i];
        if (e.youtube_id === key || norm(e.title) === n) {
          openPlayer(e);
          return;
        }
      }
    } catch (err) { /* unknown title: do nothing, site unaffected */ }
  }
  function init() {
    var results = document.getElementById("results");
    var q = document.getElementById("q");
    if (!results) return;
    var started = false;
    function start() {
      if (started) return;
      started = true;
      loadRegistry().then(function () {
        decorateResults();
        openFromDeepLink();
        var obs = new MutationObserver(function () { decorateResults(); });
        obs.observe(results, { childList: true });
        setInterval(decorateResults, 1000);
      });
    }
    if (q) q.addEventListener("input", start, { once: true });
    results.addEventListener("click", start, { once: true });
    /* Also start when results appear without typing (browse/share link). */
    var boot = new MutationObserver(function () {
      if (results.children.length) { boot.disconnect(); start(); }
    });
    boot.observe(results, { childList: true });
    try {
      if (new URLSearchParams(window.location.search).get("audio")) start();
    } catch (e) {}
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else { init(); }
})();
