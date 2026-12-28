/* Boi Aranya audiobook phase 1.
   Embeds the original owner's player (YouTube/Archive/podcast). Nothing is hosted here.
   Lazy: registry loads on first search interaction, iframe only on click. */
(function () {
  "use strict";
  var registry = null, fullRegistry = null, loading = null;
  var searchLoading = null, searchIndex = null, current = null;

  function norm(s) {
    return String(s || "").toLowerCase()
      .replace(/[।.,:;!?'"“”‘’()\[\]{}|/\\_-]+/g, " ")
      .replace(/\s+/g, " ").trim();
  }
  /* Whole-token containment on norm()ed text. A short title like তা
     must not match inside a longer word: সঞ্চয়িতা ends with তা, and
     the old query.indexOf(t) reverse-substring test injected the
     unrelated audio তা by বুদ্ধদেব গুহ into সঞ্চয়িতা searches. */
  function hasToken(hay, needle) {
    return !!needle && (" " + hay + " ").indexOf(" " + needle + " ") >= 0;
  }
  /* Does an audio entry (normed title t, author a) match a normed
     search query? Rules:
     - exact title/author always matches;
     - reverse match (title inside a longer query, e.g. "তা বুদ্ধদেব
       গুহ") only when the title is whole token(s) in the query, so
       1-2 character titles never match inside another word;
     - a short query (<3 chars, e.g. তা, মা) only matches a whole
       token of the title/author, not a substring of a longer word;
     - longer queries keep the old substring behaviour. */
  function audioQueryMatch(t, a, query) {
    if (!query) return false;
    if (t === query || a === query) return true;
    if (hasToken(query, t)) return true;
    if (query.length < 3) return hasToken(t, query) || hasToken(a, query);
    return t.indexOf(query) >= 0 || a.indexOf(query) >= 0;
  }
  function entryKey(e){ return e._baKey || e.youtube_id || e.embed_url || e.stream_url || e.original_url || norm(e.title); }
  function coverUrl(e){ return e.cover_url || (e.youtube_id ? "https://i.ytimg.com/vi/"+e.youtube_id+"/hqdefault.jpg" : ""); }
  function track(name, params) {
    try { if (window.gtag) gtag("event", name, params || {}); } catch (e) {}
  }
  function publishRegistrySet(list) {
    if (typeof window === "undefined" || window.__baAudioRegSet) return;
    var regSet = Object.create(null);
    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      if (!entry) continue;
      if (entry.matched_name) regSet[norm(entry.matched_name)] = 1;
      if (entry.title) regSet[norm(entry.title)] = 1;
    }
    window.__baAudioRegSet = regSet;
  }
  function decodeSearchIndex(data) {
    if (!data || data.version !== 1 || !Array.isArray(data.books) ||
        !Array.isArray(data.keys)) throw new Error("Invalid audio search index");
    var positions = {};
    data.keys.forEach(function (key, i) { positions[key] = i; });
    return data.books.map(function (row) {
      var e = {};
      data.keys.forEach(function (key, i) {
        var value = row[i];
        if (value !== "" && value != null && value !== 0) e[key] = value;
      });
      e._baKey = row[positions.search_key] || norm(e.title);
      e._baIndex = parseInt(e._baKey.slice(1), 10);
      delete e.search_key;
      e._partsCount = row[positions.parts] || 0;
      e._baSearchIndex = true;
      return e;
    });
  }
  function loadSearchRegistry() {
    if (registry) return Promise.resolve(registry);
    if (!searchLoading) {
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var kill = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : null;
      searchLoading = fetch("audio-search.json?v=round2", {
        cache: "force-cache", signal: ctl ? ctl.signal : undefined
      }).then(function (r) {
        if (kill) clearTimeout(kill);
        if (!r.ok) throw new Error("audio-search.json " + r.status);
        return r.json();
      }).then(function (data) {
        registry = decodeSearchIndex(data);
        publishRegistrySet(registry);
        buildAudioSearchIndex(registry);
        return registry;
      }).catch(function (error) {
        if (kill) clearTimeout(kill);
        searchLoading = null;
        throw error;
      });
    }
    return searchLoading;
  }
  function loadRegistry() {
    if (fullRegistry) return Promise.resolve(fullRegistry);
    if (!loading) {
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var kill = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : null;
      loading = fetch("audio.json?v=round2", { cache: "force-cache",
        signal: ctl ? ctl.signal : undefined })
        .then(function (r) { if (kill) clearTimeout(kill); if (!r.ok) throw new Error("audio.json " + r.status); return r.json(); })
        .then(function (d) {
          fullRegistry = (d && d.books) || [];
          registry = fullRegistry;
          publishRegistrySet(registry);
          if (!searchIndex) buildAudioSearchIndex(registry);
          return fullRegistry;
        })
        .catch(function (error) {
          if (kill) clearTimeout(kill);
          loading = null;
          throw error;
        });
    }
    return loading;
  }
  function loadFullEntry(entry) {
    if (!entry || !entry._baSearchIndex) return Promise.resolve(entry);
    return loadRegistry().then(function (list) {
      var key = entryKey(entry);
      var found = Number.isInteger(entry._baIndex) && list[entry._baIndex];
      if (found && (found.title || "") !== (entry.title || "")) found = null;
      if (!found) found = list.find(function (item) {
        return entryKey(item) === key ||
          ((item.title || "") === (entry.title || "") &&
           (item.youtube_id || "") === (entry.youtube_id || ""));
      });
      if (!found && entry.matched_book_id) {
        found = list.find(function (item) {
          return String(item.matched_book_id || "") ===
            String(entry.matched_book_id);
        });
      }
      if (!found) throw new Error("Audio item is missing from the full registry");
      return found;
    });
  }

  /* ---------- পরে শুনব (listen later, localStorage) ---------- */
  function laterList() {
    try {
      var v = JSON.parse(localStorage.getItem("baListenLater") || "[]");
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function laterKey(x) { return x && (x.key || x.youtube_id); }
  function isLater(entry) {
    return laterList().some(function (x) { return laterKey(x) === entryKey(entry); });
  }
  function paintLaterButtons() {
    document.querySelectorAll("[data-ba-later-key]").forEach(function (b) {
      var on = laterList().some(function (x) {
        return laterKey(x) === b.getAttribute("data-ba-later-key");
      });
      b.textContent = on ? L("পরে শুনব ✓","Listen later ✓") : L("পরে শুনব","Listen later");
    });
  }
  function toggleLater(entry, btn) {
    var list = laterList(), key = entryKey(entry);
    var i = list.findIndex(function (x) { return laterKey(x) === key; });
    if (i >= 0) { list.splice(i, 1); }
    else {
      /* Store every playable field, not just the title: the shelf
         row must open the player even before audio.json loads.
         Previously only title/author/id were kept and nothing
         anywhere rendered the list, so পরে শুনব looked broken:
         it saved silently and never showed in আমার তাক. */
      list.push({ title: entry.title, author: entry.author,
        youtube_id: entry.youtube_id || "", key: key,
        channel: entry.channel, embed_url: entry.embed_url || "",
        stream_url: entry.stream_url || "",
        original_url: entry.original_url || "",
        drive_file_id: entry.drive_file_id || "",
        download_url: entry.download_url || "",
        rights: entry.rights || "", cover_url: entry.cover_url || "",
        matched_name: entry.matched_name || "",
        parts: entry.parts || null, added: Date.now() });
      track("listen_later", { book_name: entry.title });
    }
    try { localStorage.setItem("baListenLater", JSON.stringify(list)); } catch (e) {}
    if (btn) btn.setAttribute("data-ba-later-key", key);
    paintLaterButtons();
    renderLaterShelf();
  }
  function laterButton(entry) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "ba-listen-btn";
    b.setAttribute("data-ba-later-key", entryKey(entry));
    b.textContent = isLater(entry) ? L("পরে শুনব ✓","Listen later ✓") : L("পরে শুনব","Listen later");
    b.addEventListener("click", function () { toggleLater(entry, b); });
    return b;
  }
  /* 🎧 পরে শুনব section inside আমার তাক, injected by audio.js so
     index.html needs no shelf markup change. */
  function renderLaterShelf() {
    var view = document.getElementById("shelfView");
    if (!view) return;
    var sec = document.getElementById("shelfSecLater");
    if (!sec) {
      sec = document.createElement("div");
      sec.id = "shelfSecLater";
      sec.className = "shelf-sec";
      var marks = document.getElementById("shelfSecMarks");
      if (marks) view.insertBefore(sec, marks); else view.appendChild(sec);
    }
    var list = laterList();
    sec.innerHTML = "";
    var h = document.createElement("h4");
    h.className = "shelf-group";
    h.textContent = L("🎧 পরে শুনব","🎧 Listen later") + (list.length ? " (" + bnFmt(list.length) + ")" : "");
    sec.appendChild(h);
    if (!list.length) {
      var em = document.createElement("p");
      em.className = "shelf-empty";
      em.textContent = L("এখনো কোনো অডিও বই পরে শুনব তে রাখা হয়নি","No audio books saved for later yet");
      sec.appendChild(em);
      return;
    }
    list.slice().reverse().forEach(function (item) {
      var row = document.createElement("div");
      row.className = "shelf-cont-row";
      row.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:space-between";
      var info = document.createElement("div");
      var t = document.createElement("span");
      t.className = "ci-title"; t.textContent = item.title || "";
      var a = document.createElement("span");
      a.className = "ci-page";
      a.textContent = [item.author, item.channel].filter(Boolean).join(" · ");
      info.appendChild(t); info.appendChild(a);
      var play = document.createElement("button");
      play.type = "button"; play.className = "ba-listen-btn";
      play.textContent = L("🎧 শুনুন","🎧 Listen");
      play.addEventListener("click", function () {
        play.disabled = true;
        play.textContent = L("খুলছে…","Opening…");
        loadFullEntry(item).then(function (full) {
          openPlayer(full || item);
        }).catch(function () {
          openPlayer(item);
        }).then(function () {
          play.disabled = false;
          play.textContent = L("🎧 শুনুন","🎧 Listen");
        });
      });
      var del = document.createElement("button");
      del.type = "button"; del.className = "ba-listen-btn";
      del.textContent = L("সরান","Remove");
      del.addEventListener("click", function () { toggleLater(item, null); });
      row.appendChild(info); row.appendChild(play); row.appendChild(del);
      sec.appendChild(row);
    });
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
    return "audio:" + entryKey(entry);
  }
  function loadCounts() {
    if (countsCache) return Promise.resolve(countsCache);
    if (!countsLoading) {
      if (!window.__baCountsResp) {
        window.__baCountsResp = fetch("/api/counts")
          .then(function (r) { return r.json(); });
      }
      countsLoading = window.__baCountsResp
        .then(function (j) {
          if (j && j.ok && j.counts) { countsCache = j.counts; return countsCache; }
          countsLoading = null; return {};
        })
        .catch(function () {
          countsLoading = null; window.__baCountsResp = null; return {};
        });
    }
    return countsLoading;
  }
  function paintListenCount(infoEl, entry, token, always) {
    if (!infoEl) return;
    var key = listenKey(entry, token);
    loadCounts().then(function (counts) {
      var c = counts[key];
      var n = c ? (c.l || 0) : 0;
      var old = infoEl.querySelector(":scope > .ba-listen-count");
      if (old) old.remove();
      /* Player (always): opening it logs this listen, so the total
         is at least 1; show it like a watch count. Cards keep the
         site-wide rule of showing counts only above 1. */
      if (always) n = Math.max(n, 1);
      if (n > 1 || always) {
        var div = document.createElement("div");
        div.className = "boi-counts ba-listen-count";
        div.textContent = curLangIsEn()
          ? "🎧 Listened " + n + (n === 1 ? " time" : " times")
          : "🎧 " + bnNum(n) + " বার শোনা হয়েছে";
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

  /* ---------- Resume playback (আগের জায়গা থেকে) ----------
     Position per youtube_id in localStorage baAudioPos:
     { id: { t: seconds, d: duration, at: timestamp } }.
     Updated from the YouTube iframe API postMessage stream
     (enablejsapi=1, infoDelivery), no external script loaded.
     Reopening starts at the saved second when it is past 30s and
     not within the last minute; finishing clears the position. */
  var POS_KEY = "baAudioPos", POS_MAX = 200;
  var currentIframe = null, lastTime = 0, lastDuration = 0, lastSaveAt = 0;
  function posAll() {
    try {
      var v = JSON.parse(localStorage.getItem(POS_KEY) || "{}");
      return (v && typeof v === "object" && !Array.isArray(v)) ? v : {};
    } catch (e) { return {}; }
  }
  function posWrite(all) {
    try { localStorage.setItem(POS_KEY, JSON.stringify(all)); } catch (e) {}
  }
  function savePos(id, t, d) {
    if (!id || !(t > 5)) return;
    if (d > 0 && d - t <= 60) { clearPos(id); return; }
    var all = posAll();
    all[id] = { t: Math.floor(t), d: d > 0 ? Math.floor(d) : 0, at: Date.now() };
    var keys = Object.keys(all);
    if (keys.length > POS_MAX) {
      keys.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); });
      keys.slice(0, keys.length - POS_MAX).forEach(function (k) { delete all[k]; });
    }
    posWrite(all);
    pushPos(id, false);
  }
  function clearPos(id) {
    if (!id) return;
    var all = posAll();
    if (all[id]) { delete all[id]; posWrite(all); }
    pushPos(id, true);
  }
  function resumeStart(id) {
    var p = posAll()[id];
    if (!p || !(p.t > 5)) return 0;
    if (p.d > 0 && p.d - p.t <= 60) { clearPos(id); return 0; }
    return Math.floor(p.t);
  }
  function fmtClock(sec) {
    sec = Math.floor(sec);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    var mm = (h && m < 10 ? "0" : "") + m, ss = (s < 10 ? "0" : "") + s;
    return (h ? h + ":" : "") + mm + ":" + ss;
  }
  function posKey(entry) {
    if (!entry) return "";
    return entryKey(entry);
  }
  function saveCurrentPos() {
    var key = posKey(current);
    if (key && lastTime > 5) savePos(key, lastTime, lastDuration);
    if (currentParts && currentParts.length > 1) saveSeries(false);
  }
  function flushCurrentPos() {
    saveCurrentPos();
    pushPos(posKey(current), true);
    if (currentParts && currentParts.length > 1) saveSeries(true);
  }
  /* YouTube iframe API messages: onReady + periodic infoDelivery
     carrying currentTime / duration / playerState
     (1 playing, 2 paused, 0 ended). */
  function onYtMessage(e) {
    if (!current || !current.youtube_id || !currentIframe) return;
    if (e.source !== currentIframe.contentWindow) return;
    if (!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(e.origin || "")) return;
    var data = e.data;
    if (typeof data === "string") {
      try { data = JSON.parse(data); } catch (err) { return; }
    }
    if (!data) return;
    if (data.event === "onReady") { markPlayerAlive(); ytHandshake(); return; }
    if (data.event !== "infoDelivery" || !data.info) return;
    markPlayerAlive();
    var info = data.info;
    if (typeof info.currentTime === "number") lastTime = info.currentTime;
    if (typeof info.duration === "number" && info.duration > 0) lastDuration = info.duration;
    var st = info.playerState;
    if (st === 0) { clearPos(current.youtube_id); lastTime = 0; advancePart(); return; }
    var now = Date.now();
    if (st === 2 || now - lastSaveAt >= 5000) {
      lastSaveAt = now;
      saveCurrentPos();
      if (st === 2) pushPos(posKey(current), true);
    }
  }
  function ytHandshake() {
    try {
      if (currentIframe && currentIframe.contentWindow) {
        currentIframe.contentWindow.postMessage(JSON.stringify({
          event: "listening", id: current ? current.youtube_id : "", channel: "widget"
        }), "https://www.youtube-nocookie.com");
      }
    } catch (e) {}
  }
  try {
    window.addEventListener("message", onYtMessage);
    window.addEventListener("pagehide", flushCurrentPos);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushCurrentPos();
    });
  } catch (e) {}
  /* Exposed for tests only. */
  try {
    window.__baAudioPos = { savePos: savePos, clearPos: clearPos, resumeStart: resumeStart, posAll: posAll, syncId: syncId };
  } catch (e) {}


  /* ---------- Multi-part series (পর্ব) ----------
     Parts come from, in order:
       1. entry.parts in audio.json: [{part, youtube_id|stream_url|
          embed_url, title}] for series harvested as one entry
          (e.g. কোথাও কেউ নেই 1/16 .. 16/16 on one channel).
       2. Sibling registry entries: same channel, same base title
          once the part marker is stripped, distinct part numbers
          (পর্ব/খণ্ড/part/episode N, N/M, Bengali digits included).
     Series resume: baAudioSeries { seriesKey: {i, k, at} } where
     i = part index, k = that part's position key. The second
     inside the part stays in baAudioPos under the part's own id,
     so reopening the book jumps to the exact part + timestamp.
     Logged-in sync reuses saveAudioPos with audioId "s:<key>" and
     position {t: partIndex, d: partCount, at}; the part's own
     position syncs under its own id as before. */
  var SERIES_KEY = "baAudioSeries";
  var currentParts = null, currentPartIdx = 0, currentBase = null, currentToken = null;
  var seriesFinished = false;
  function bnToEnDigits(str) {
    return String(str || "").replace(/[০-৯]/g, function (d) {
      return "০১২৩৪৫৬৭৮৯".indexOf(d);
    });
  }
  function parsePart(title) {
    var t = bnToEnDigits(title);
    var m = /(\d{1,3})\s*\/\s*(\d{1,3})/.exec(t);
    if (m) return { n: +m[1], total: +m[2] };
    m = /(?:পর্ব|খণ্ড|অধ্যায়|part|episode|ep\.?|vol\.?|volume)\s*[-:#]?\s*(\d{1,3})/i.exec(t);
    if (m) return { n: +m[1], total: 0 };
    m = /[-–]\s*(\d{1,3})\s*$/.exec(t.trim());
    if (m) return { n: +m[1], total: 0 };
    return null;
  }
  function baseTitle(title) {
    var t = bnToEnDigits(title);
    t = t.replace(/\d{1,3}\s*\/\s*\d{1,3}/g, " ");
    t = t.replace(/(?:পর্ব|খণ্ড|অধ্যায়|part|episode|ep\.?|vol\.?|volume)\s*[-:#]?\s*\d{1,3}/gi, " ");
    t = t.replace(/[-–]\s*\d{1,3}\s*$/, " ");
    return norm(t);
  }
  function partEntry(base, part) {
    var e = {};
    Object.keys(base).forEach(function (k) { e[k] = base[k]; });
    delete e.parts;
    e.youtube_id = part.youtube_id || "";
    e.stream_url = part.stream_url || "";
    e.embed_url = part.embed_url || "";
    if (part.original_url) e.original_url = part.original_url;
    else if (part.youtube_id) e.original_url = "https://www.youtube.com/watch?v=" + part.youtube_id;
    else delete e.original_url;
    e.download_url = part.download_url || base.download_url || "";
    e.drive_file_id = part.drive_file_id || "";
    if (part.title) e.title = part.title;
    e._part = part.part || 0;
    return e;
  }
  function partsFor(entry) {
    if (entry.parts && entry.parts.length > 1) {
      return entry.parts.slice().sort(function (a, b) {
        return (a.part || 0) - (b.part || 0);
      }).map(function (pt) { return partEntry(entry, pt); });
    }
    if (!registry) return null;
    var base = baseTitle(entry.title), chan = norm(entry.channel);
    if (!base) return null;
    var seen = {}, found = [];
    registry.forEach(function (e) {
      if (norm(e.channel) !== chan) return;
      if (baseTitle(e.title) !== base) return;
      var pp = parsePart(e.title);
      if (!pp || seen[pp.n]) return;
      seen[pp.n] = 1;
      var c = {};
      Object.keys(e).forEach(function (k) { c[k] = e[k]; });
      c._part = pp.n;
      found.push(c);
    });
    if (found.length < 2) return null;
    /* Only treat as a series when this entry is one of the parts
       or shares the matched book, so a plain entry never hijacks
       an unrelated same-title series. */
    var selfKey = entryKey(entry);
    var isPart = found.some(function (e) { return entryKey(e) === selfKey; });
    if (!isPart && !entry.matched_book_id) return null;
    found.sort(function (a, b) { return a._part - b._part; });
    return found;
  }
  function seriesKeyFor(entry, parts) {
    return entryKey(parts && parts.length ? parts[0] : entry);
  }
  function seriesAll() {
    try {
      var v = JSON.parse(localStorage.getItem(SERIES_KEY) || "{}");
      return (v && typeof v === "object" && !Array.isArray(v)) ? v : {};
    } catch (e) { return {}; }
  }
  function saveSeries(immediate) {
    if (seriesFinished) return;
    if (!currentParts || currentParts.length < 2 || !currentBase) return;
    var key = seriesKeyFor(currentBase, currentParts);
    var all = seriesAll();
    all[key] = { i: currentPartIdx, k: posKey(current), at: Date.now() };
    try { localStorage.setItem(SERIES_KEY, JSON.stringify(all)); } catch (e) {}
    pushSeries(key, immediate);
  }
  function clearSeries() {
    if (!currentBase) return;
    var key = seriesKeyFor(currentBase, currentParts);
    var all = seriesAll();
    if (all[key]) {
      delete all[key];
      try { localStorage.setItem(SERIES_KEY, JSON.stringify(all)); } catch (e) {}
    }
    pushSeries(key, true, true);
  }
  function seriesResume(entry, parts) {
    var rec = seriesAll()[seriesKeyFor(entry, parts)];
    if (!rec || !(rec.i >= 0) || rec.i >= parts.length) return null;
    return rec;
  }
  function pushSeries(key, immediate, cleared) {
    if (!signedIn() || serverPosDead || !key) return;
    var rec = cleared ? null : seriesAll()[key];
    var pos = rec
      ? { t: rec.i, d: currentParts ? currentParts.length : 0, at: rec.at }
      : { t: 0, d: 0, at: Date.now() };
    /* t=0 also means part index 0; d>0 tells a real record apart
       from a cleared tombstone (d=0). */
    syncPending["s:" + key] = pos;
    scheduleSync(immediate);
  }
  function mergeServerSeries(id, sv) {
    var key = id.slice(2), all = seriesAll(), l = all[key];
    if (!sv || !(sv.d > 0)) {
      if (sv && sv.at && l && sv.at > (l.at || 0)) {
        delete all[key];
        try { localStorage.setItem(SERIES_KEY, JSON.stringify(all)); } catch (e) {}
      }
      return;
    }
    if (!l || (sv.at || 0) > (l.at || 0)) {
      all[key] = { i: Math.floor(sv.t || 0), k: "", at: sv.at || Date.now() };
      try { localStorage.setItem(SERIES_KEY, JSON.stringify(all)); } catch (e) {}
    }
  }
  try {
    window.__baAudioParts = { parsePart: parsePart, baseTitle: baseTitle,
      partsFor: partsFor, seriesAll: seriesAll,
      setRegistry: function (r) { registry = r; } };
  } catch (e) {}

  /* ---------- Account sync (logged-in resume across devices) ----------
     Guest: localStorage only. Signed in: positions also sync to the
     account through the existing Accounts backend (window.baAcctApi,
     same Google sign-in as shelf/positions/marks) with actions
     saveAudioPos + getState.data.audioPos. Until that backend patch
     is deployed (see AUDIO-RESUME-BACKEND.md) every call fails soft
     and local resume keeps working. Merge: latest timestamp wins.
     Push throttle: at most every 30s while playing, immediate on
     pause / close / pagehide. */
  var serverPosLoaded = false, serverPosLoading = null, serverPosDead = false;
  var syncTimer = null, syncPending = {};
  function signedIn() {
    try {
      return !!(window.baAcctState && window.baAcctApi && baAcctState().user);
    } catch (e) { return false; }
  }
  function mergeServerPos(server) {
    if (!server || typeof server !== "object") return;
    var all = posAll(), changed = false;
    Object.keys(server).forEach(function (rawId) {
      var id = unsyncId(rawId);
      if (id.indexOf("s:") === 0) { mergeServerSeries(id, server[rawId]); return; }
      var s = server[rawId], l = all[id];
      if (!s || !(s.t > 0)) {
        if (s && s.at && l && s.at > (l.at || 0)) { delete all[id]; changed = true; }
        return;
      }
      if (!l || (s.at || 0) > (l.at || 0)) {
        all[id] = { t: Math.floor(s.t), d: Math.floor(s.d || 0), at: s.at || Date.now() };
        changed = true;
      }
    });
    if (changed) posWrite(all);
  }
  function pullServerPos() {
    if (!signedIn() || serverPosDead) return Promise.resolve(false);
    if (serverPosLoaded) return Promise.resolve(true);
    if (!serverPosLoading) {
      serverPosLoading = baAcctApi({ action: "getState" }).then(function (j) {
        serverPosLoading = null;
        if (j && j.ok && j.data && j.data.audioPos) {
          var before = posAll();
          mergeServerPos(j.data.audioPos);
          serverPosLoaded = true;
          /* Local entries newer than the server copy go up. */
          Object.keys(before).forEach(function (id) {
            var s = j.data.audioPos[id] || j.data.audioPos[syncId(id)];
            if (!s || (before[id].at || 0) > (s.at || 0)) pushPos(id, false);
          });
          var localSeries = seriesAll();
          Object.keys(localSeries).forEach(function (key) {
            var sv = j.data.audioPos["s:" + key] ||
                     j.data.audioPos["s:" + syncId(key)];
            if (!sv || (localSeries[key].at || 0) > (sv.at || 0)) {
              syncPending["s:" + key] = { t: localSeries[key].i, d: 1, at: localSeries[key].at };
              scheduleSync(false);
            }
          });
          return true;
        }
        /* Backend patch not live yet: stay local, do not retry loop. */
        serverPosDead = true;
        return false;
      }).catch(function () {
        serverPosLoading = null; serverPosDead = true; return false;
      });
    }
    return serverPosLoading;
  }
  function syncId(id) {
    id = String(id || "");
    if (id.length <= 76) return id;
    var h1 = 5381, h2 = 52711, i, c;
    for (i = 0; i < id.length; i++) {
      c = id.charCodeAt(i);
      h1 = ((h1 * 33) ^ c) >>> 0;
      h2 = ((h2 * 31) + c) >>> 0;
    }
    return "h:" + h1.toString(36) + "-" + h2.toString(36) + "-" + id.length;
  }
  function unsyncId(id) {
    if (id.indexOf("h:") !== 0 && id.indexOf("s:h:") !== 0) return id;
    if (!registry) return id;
    var series = id.indexOf("s:") === 0;
    var want = series ? id.slice(2) : id, found = null;
    registry.forEach(function (e) {
      if (found) return;
      var keys = [entryKey(e)];
      (e.parts || []).forEach(function (pt) {
        keys.push(pt.youtube_id || pt.embed_url || pt.stream_url || "");
      });
      for (var i = 0; i < keys.length; i++) {
        if (keys[i] && syncId(keys[i]) === want) {
          found = series ? "s:" + keys[i] : keys[i];
          return;
        }
      }
    });
    return found || id;
  }
  function scheduleSync(immediate) {
    function flush() {
      syncTimer = null;
      var pending = syncPending;
      syncPending = {};
      var all = posAll();
      Object.keys(pending).forEach(function (k) {
        var explicit = pending[k] && typeof pending[k] === "object" ? pending[k] : null;
        var p = explicit || all[k];
        baAcctApi({
          action: "saveAudioPos",
          audioId: (k.indexOf("s:") === 0 ? "s:" + syncId(k.slice(2)) : syncId(k)),
          position: p ? { t: p.t, d: p.d, at: p.at } : { t: 0, d: 0, at: Date.now() }
        }).then(function (j) {
          if (!j || !j.ok) serverPosDead = true;
        }).catch(function () { serverPosDead = true; });
      });
    }
    if (immediate) {
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
      flush();
    } else if (!syncTimer) {
      syncTimer = setTimeout(flush, 30000);
    }
  }
  function pushPos(id, immediate) {
    if (!signedIn() || serverPosDead || !id) return;
    if (!syncPending[id] || typeof syncPending[id] !== "object") syncPending[id] = true;
    scheduleSync(immediate);
  }

  /* ---------- Player sheet ---------- */
  var sheet, frameWrap, titleEl, metaEl, toggleBtn, mode = "video";
  var playerWatchdog = null, playerAlive = false;
  /* Cover + title behind the iframe: a slow, blocked or blank
     embed used to show a pure black rectangle with no clue what
     was playing. The fallback stays visible until the real
     player proves it is alive, and returns with a retry if it
     never does. In audio-only mode it is the visual card. */
  function makePlayerFallback(entry) {
    var fb = document.createElement("div");
    fb.className = "ba-player-fallback";
    var cov = coverUrl(entry);
    if (cov) {
      var img = document.createElement("img");
      img.src = cov; img.alt = "";
      img.onerror = function () {
        var icon = document.createElement("div");
        icon.className = "ba-fb-icon"; icon.textContent = "🎧";
        if (img.parentNode) img.parentNode.replaceChild(icon, img);
      };
      fb.appendChild(img);
    } else {
      var icon2 = document.createElement("div");
      icon2.className = "ba-fb-icon"; icon2.textContent = "🎧";
      fb.appendChild(icon2);
    }
    var text = document.createElement("div");
    text.className = "ba-fb-text";
    var t = document.createElement("div");
    t.className = "ba-fb-title";
    t.textContent = curLangIsEn() ? (entry.title || "") : bnNum(entry.title || "");
    var a = document.createElement("div");
    a.className = "ba-fb-author";
    a.textContent = curLangIsEn() ? (entry.author || "") : bnNum(entry.author || "");
    var st = document.createElement("div");
    st.className = "ba-fb-status"; st.setAttribute("role", "status");
    st.textContent = L("🎧 অডিও খুলছে…", "🎧 Opening audio…");
    text.appendChild(t); text.appendChild(a); text.appendChild(st);
    fb.appendChild(text);
    return fb;
  }
  function markPlayerAlive() {
    playerAlive = true;
    if (playerWatchdog) { clearTimeout(playerWatchdog); playerWatchdog = null; }
    if (!frameWrap) return;
    var st = frameWrap.querySelector(".ba-fb-status");
    if (st) st.textContent = L("🎧 চলছে", "🎧 Playing");
    var retry = frameWrap.querySelector(".ba-fb-retry");
    if (retry) retry.remove();
  }
  function armPlayerWatchdog(entry, iframe) {
    playerAlive = false;
    if (playerWatchdog) clearTimeout(playerWatchdog);
    playerWatchdog = setTimeout(function () {
      playerWatchdog = null;
      if (playerAlive || current !== entry || !frameWrap) return;
      var fb = frameWrap.querySelector(".ba-player-fallback");
      if (!fb) return;
      /* Bring the cover card back over the blank frame with a
         retry; controls below the frame stay usable either way. */
      fb.style.zIndex = "3";
      var st = fb.querySelector(".ba-fb-status");
      if (st) st.textContent = L("অডিও খুলতে দেরি হচ্ছে। নেট দেখে আবার চেষ্টা করুন।",
        "Audio is taking long to open. Check your connection and retry.");
      if (!fb.querySelector(".ba-fb-retry")) {
        var btn = document.createElement("button");
        btn.type = "button"; btn.className = "ba-fb-retry";
        btn.textContent = L("আবার চেষ্টা করুন", "Try again");
        btn.addEventListener("click", function () {
          fb.style.zIndex = "1";
          if (st) st.textContent = L("🎧 অডিও খুলছে…", "🎧 Opening audio…");
          btn.remove();
          if (iframe && iframe.parentNode) {
            var src = iframe.src; iframe.src = "about:blank";
            setTimeout(function () { iframe.src = src; }, 60);
          }
          armPlayerWatchdog(entry, iframe);
        });
        fb.querySelector(".ba-fb-text").appendChild(btn);
      }
    }, 10000);
  }
  function buildSheet() {
    if (sheet) return;
    var style = document.createElement("style");
    style.textContent =
      "#baAudioSheet{position:fixed;inset:0;z-index:300;display:none;align-items:flex-end;justify-content:center;background:rgba(10,18,10,.55);padding-bottom:54px;box-sizing:border-box}" +
      "#baAudioSheet.show{display:flex}" +
      ".ba-audio-box{background:var(--card,#fff);color:var(--ink,#22301f);width:min(96vw,640px);max-height:calc(100dvh - 70px);overflow:auto;border-radius:18px;padding:14px 16px 18px;box-sizing:border-box}" +
      "@media(min-width:700px){#baAudioSheet{align-items:center}.ba-audio-box{border-radius:18px}}" +
      ".ba-audio-head{position:sticky;top:-14px;z-index:2;display:flex;align-items:flex-start;gap:10px;background:var(--card,#fff);padding:14px 0 6px;margin:-14px 0 0}" +
      ".ba-audio-head h3{flex:1;min-width:0;margin:0;font-size:1.12rem;line-height:1.35}" +
      ".ba-close-x{flex:0 0 auto;width:38px;height:38px;border:1.5px solid var(--accent,#2e7d32);background:var(--accent,#2e7d32);color:#fff;border-radius:50%;font:inherit;font-size:1rem;line-height:1;cursor:pointer}" +
      ".ba-audio-meta{color:var(--muted,#5c6b58);font-size:.92rem;margin-bottom:4px}" +
      ".ba-player-count{color:var(--muted,#5c6b58);font-size:.88rem;margin-bottom:10px;min-height:1.2em}" +
      ".ba-player-count .ba-listen-count{margin:0}" +
      ".ba-resume-note{color:var(--accent,#2e7d32);font-size:.9rem;font-weight:600;margin:0 0 10px;display:none}" +
      ".ba-resume-note.show{display:block}" +
      ".ba-audio-frame{position:relative;width:100%;aspect-ratio:16/9;background:linear-gradient(150deg,#2e5d33,#17351d);border-radius:12px;overflow:hidden}" +
      ".ba-audio-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0;z-index:2;background:transparent}" +
      ".ba-player-fallback{position:absolute;inset:0;z-index:1;display:flex;align-items:center;gap:14px;padding:16px;box-sizing:border-box;color:#fff}" +
      ".ba-player-fallback img{width:92px;height:128px;object-fit:cover;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.35);flex:0 0 auto;background:#24492a}" +
      ".ba-player-fallback .ba-fb-icon{width:92px;height:128px;border-radius:10px;background:rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center;font-size:2.6rem;flex:0 0 auto}" +
      ".ba-player-fallback .ba-fb-text{min-width:0}" +
      ".ba-player-fallback .ba-fb-title{font-weight:800;font-size:1.05rem;line-height:1.35;margin-bottom:4px}" +
      ".ba-player-fallback .ba-fb-author{opacity:.85;font-size:.92rem;margin-bottom:8px}" +
      ".ba-player-fallback .ba-fb-status{font-size:.92rem;font-weight:700}" +
      ".ba-player-fallback .ba-fb-retry{margin-top:10px;border:1.5px solid #fff;background:transparent;color:#fff;border-radius:10px;padding:8px 14px;font:inherit;font-weight:700;cursor:pointer}" +
      ".ba-audio-frame.audio-only .ba-player-fallback{position:static;width:100%;color:var(--ink,#22301f)}" +
      ".ba-audio-frame.audio-only .ba-player-fallback img{width:64px;height:90px}" +
      ".ba-audio-frame.audio-only .ba-player-fallback .ba-fb-icon{width:64px;height:90px;font-size:2rem;background:rgba(46,93,51,.12)}" +
      ".ba-audio-frame.audio-only .ba-player-fallback .ba-fb-retry{border-color:var(--accent,#2e7d32);color:var(--accent,#2e7d32)}" +
      ".ba-audio-frame.audio-only{aspect-ratio:auto;height:auto;min-height:0;background:var(--bg,#f4f6f1);display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:8px;padding:12px;box-sizing:border-box}" +
      ".ba-audio-frame.audio-only iframe{opacity:0;pointer-events:none}" +
      ".ba-audio-frame audio{width:100%;display:block}" +
      ".ba-play-big{border:0;background:var(--accent,#2e7d32);color:#fff;border-radius:12px;padding:14px 18px;font:inherit;font-weight:700;cursor:pointer;width:100%}" +
      ".ba-audio-note{font-size:.9rem;padding:2px 6px;text-align:center}" +
      ".ba-audio-actions{display:flex;gap:8px;flex-wrap:nowrap;overflow-x:auto;margin-top:12px;padding-bottom:2px}" +
      /* One row only: prev | part dropdown (shows পর্ব ১ / ৬) | next.
         The old label + dropdown + chip list said the same thing
         three times and wrapped onto three rows on phones. */
      ".ba-part-nav{display:none;gap:8px;align-items:center;flex-wrap:nowrap;margin:0 0 10px}" +
      ".ba-part-nav.show{display:flex!important}" +
      ".ba-part-nav button,.ba-part-nav select{border:1.5px solid var(--accent,#2e7d32);background:transparent;color:var(--accent,#2e7d32);border-radius:10px;padding:9px 12px;font:inherit;cursor:pointer;white-space:nowrap}" +
      ".ba-part-nav button{flex:0 0 auto}" +
      ".ba-part-nav select{flex:1 1 auto;min-width:0;text-align:center;font-weight:700}" +
      ".ba-part-nav button:disabled{opacity:.4;cursor:default}" +
      ".ba-audio-actions button,.ba-audio-actions a{flex:1 0 auto;border:1.5px solid var(--accent,#2e7d32);background:transparent;color:var(--accent,#2e7d32);border-radius:10px;padding:9px 12px;font:inherit;cursor:pointer;text-decoration:none;text-align:center;white-space:nowrap}" +
      ".ba-audio-actions .primary{background:var(--accent,#2e7d32);color:#fff}" +
      ".ba-listen-btn{border:1.5px solid var(--accent,#2e7d32);background:transparent;color:var(--accent,#2e7d32);border-radius:10px;padding:12px 18px;font:inherit;cursor:pointer;line-height:1.2}" +
      ".book .actions{align-items:stretch}" +
      ".book .actions>.read,.book .actions>.dl{display:inline-flex;align-items:center;justify-content:center;min-height:44px;height:44px;line-height:1.2;text-align:center}"+
      ".book .actions>.dl-formats{flex:1 1 100%;display:flex;flex-direction:row;gap:6px;min-height:0}"+
      ".book .actions>.ba-listen-btn{flex:1 1 100%;min-height:40px;height:40px;padding:6px 12px}" +
      ".book .actions>.ba-listen-btn.ba-listen-half{flex:1 1 42%}" +
      ".ba-audio-badge{display:inline-block;background:var(--accent,#2e7d32);color:#fff;border-radius:999px;padding:2px 10px;font-size:.8rem;margin-left:8px;vertical-align:middle}";
    document.head.appendChild(style);

    sheet = document.createElement("div");
    sheet.id = "baAudioSheet";
    sheet.innerHTML =
      '<div class="ba-audio-box" role="dialog" aria-label="Audiobook player">' +
      '<div class="ba-audio-head"><h3></h3>' +
      '<button type="button" class="ba-close-x" aria-label="Close">✕</button></div>' +
      "<div class='ba-audio-meta'></div>" +
      '<div class="ba-player-count"></div>' +
      '<div class="ba-resume-note" role="status"></div>' +
      /* Part controls sit ABOVE the player frame for every source.
         Below a 16:9 YouTube frame they fell under the fold on
         phones (শ্রীকান্ত looked like it had no selector at all),
         while short stream players showed them fine. */
      '<div class="ba-part-nav">' +
      '<button type="button" class="ba-prev-part" aria-label="Previous part">← Prev</button>' +
      '<select class="ba-part-select" aria-label="Choose part"></select>' +
      '<button type="button" class="ba-next-part" aria-label="Next part">Next →</button>' +
      "</div>" +
      '<div class="ba-audio-frame"></div>' +
      '<div class="ba-audio-actions">' +
      '<button type="button" class="ba-mode primary">Listen only</button>' +
      '<button type="button" class="ba-later">Listen later</button>' +
      '<a class="ba-original" target="_blank" rel="noopener">Original video</a>' +
      '<a class="ba-download" target="_blank" rel="noopener" download style="display:none">Download</a>' +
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
    sheet.querySelector(".ba-close-x").addEventListener("click", closePlayer);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && sheet.classList.contains("show")) closePlayer();
    });
    sheet.addEventListener("click", function (e) { if (e.target === sheet) closePlayer(); });
    sheet.querySelector(".ba-later").addEventListener("click", function () {
      if (current) toggleLater(current, this);
    });
    sheet.querySelector(".ba-prev-part").addEventListener("click", function () {
      goPart(currentPartIdx - 1);
    });
    sheet.querySelector(".ba-next-part").addEventListener("click", function () {
      goPart(currentPartIdx + 1);
    });
    sheet.querySelector(".ba-part-select").addEventListener("change", function () {
      goPart(parseInt(this.value, 10) || 0);
    });
  }
  function applyMode() {
    var audio = mode === "audio";
    frameWrap.classList.toggle("audio-only", audio);
    var note = frameWrap.querySelector(".ba-audio-note");
    if (audio && !note) {
      note = document.createElement("div");
      note.className = "ba-audio-note";
      note.textContent = (current && !current.youtube_id &&
                          (current.stream_url || current.drive_file_id))
        ? L("🎧 অডিও এই পেজেই চলবে, অন্য কোথাও যাবে না।","🎧 Audio plays on this page.")
        : L("🎧 শুধু শোনা চলছে। ফোন লক করলে চলা ব্রাউজার আর YouTube এর উপর নির্ভর করে।","🎧 Audio only. Playback with the phone locked depends on your browser and YouTube.");
      frameWrap.appendChild(note);
    }
    if (!audio && note) note.remove();
    toggleBtn.textContent = audio ? L("ভিডিও দেখুন","Watch video") : L("শুধু শুনুন","Listen only");
  }

  function paintPartNav() {
    if (!sheet) return;
    var nav = sheet.querySelector(".ba-part-nav");
    if (!currentParts || currentParts.length < 2) {
      nav.classList.remove("show");
      nav.style.display = "none";
      return;
    }
    /* Inline display as well as the class: visibility must not
       depend on stylesheet order for any source (YouTube, stream,
       embed), and controls render above the frame in one row. */
    nav.classList.add("show");
    nav.style.display = "flex";
    var total = currentParts.length;
    var totalLabel = total;
    currentParts.forEach(function (pt) {
      if ((pt._part || 0) > totalLabel) totalLabel = pt._part;
    });
    nav.querySelector(".ba-prev-part").disabled = currentPartIdx <= 0;
    nav.querySelector(".ba-next-part").disabled = currentPartIdx >= total - 1;
    nav.querySelector(".ba-prev-part").textContent = L("← আগের", "← Prev");
    nav.querySelector(".ba-next-part").textContent = L("পরের →", "Next →");
    var sel = nav.querySelector(".ba-part-select");
    /* Rebuild every paint: two series can share a part count, and
       reusing options then showed the previous book's part numbers
       (e.g. gaps like শ্রীকান্ত 17/18 missing). Each option carries
       the total, so the closed dropdown reads পর্ব ১ / ৬. */
    sel.innerHTML = "";
    currentParts.forEach(function (pt, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = (curLangIsEn() ? "Part " : "পর্ব ") +
        bnFmt(pt._part || i + 1) + " / " + bnFmt(totalLabel);
      sel.appendChild(o);
    });
    sel.value = String(currentPartIdx);
  }
  function goPart(idx) {
    if (!currentParts || idx < 0 || idx >= currentParts.length) return;
    flushCurrentPos();
    openPlayerNow(currentParts[idx], currentToken,
      { base: currentBase, parts: currentParts, partIdx: idx, explicit: true });
  }
  function advancePart() {
    if (currentParts && currentPartIdx < currentParts.length - 1) {
      goPart(currentPartIdx + 1);
    } else if (currentParts && currentParts.length > 1) {
      seriesFinished = true;
      clearSeries();
    }
  }

  function openPlayer(entry, token) {
    /* One click must play: open inside the tap gesture so YouTube /
       stream autoplay is allowed. Server resume positions pull in
       the background for the next open; delaying here ate the
       gesture and forced a second play click. */
    if (signedIn() && !serverPosLoaded && !serverPosDead) {
      pullServerPos().catch(function () {});
    }
    openPlayerNow(entry, token);
  }
  /* Public one-click play by title (most-searched শুনুন): find the
     audio, load its full entry and open the player playing, all
     from the first click. Never routes through search. */
  function playAudioForTitle(title, author, btn, extraTitles) {
    var old = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = L("খুলছে…","Opening…"); }
    function done(ok) {
      if (!btn) return ok;
      btn.disabled = false;
      btn.textContent = ok ? old : L("অডিও পাওয়া যায়নি","No audio found");
      if (!ok) setTimeout(function () { btn.textContent = old; }, 2500);
      return ok;
    }
    return loadSearchRegistry().then(function () {
      var entry = findForBookName(title);
      if (!entry && author) entry = findForBookName(title + " " + author);
      /* Most-searched cards carry every row/alias title; audio may be
         filed under a variant, so try them all before giving up.
         Still never a search round-trip. */
      if (!entry && Array.isArray(extraTitles)) {
        for (var ti = 0; ti < extraTitles.length && !entry; ti++) {
          if (extraTitles[ti]) entry = findForBookName(extraTitles[ti]);
        }
      }
      if (!entry) {
        var n = norm(title);
        entry = (registry || []).find(function (e) {
          return norm(e.matched_name) === n || norm(e.title) === n ||
            norm(e.title).indexOf(n + " ") === 0;
        });
      }
      if (!entry) return done(false);
      return loadFullEntry(entry).then(function (full) {
        openPlayer(full);
        return done(true);
      });
    }).catch(function (error) {
      console.error("Could not play audiobook", error);
      return done(false);
    });
  }
  window.baPlayAudioForTitle = playAudioForTitle;
  function openPlayerNow(entry, token, opts) {
    buildSheet();
    saveCurrentPos();
    seriesFinished = false;
    opts = opts || {};
    currentToken = token;
    if (opts.parts) {
      currentParts = opts.parts;
      currentBase = opts.base || entry;
      currentPartIdx = opts.partIdx || 0;
    } else {
      currentParts = partsFor(entry);
      currentBase = entry;
      currentPartIdx = 0;
      if (currentParts && currentParts.length > 1) {
        var selfIdx = currentParts.findIndex(function (pt) {
          return entryKey(pt) === entryKey(entry);
        });
        var rec = seriesResume(entry, currentParts);
        /* Resume wins when the book-level (first-part) entry is
           opened; a specific later part clicked on purpose plays. */
        if (selfIdx > 0 && !(entry.parts && entry.parts.length > 1)) {
          currentPartIdx = selfIdx;
          entry = currentParts[selfIdx];
        } else if (rec) {
          currentPartIdx = rec.i;
          entry = currentParts[rec.i];
        } else {
          entry = currentParts[0];
        }
      }
    }
    current = entry;
    currentIframe = null;
    lastTime = 0; lastDuration = 0; lastSaveAt = 0;
    mode = "video";
    /* Bengali numerals everywhere in Bengali mode: titles arrive
       with Latin digits ("চাঁদের পাহাড় পর্ব 1"). */
    titleEl.textContent = curLangIsEn() ? entry.title : bnNum(entry.title);
    metaEl.textContent = curLangIsEn()
      ? entry.author + " · Voice: " + entry.channel
      : bnNum(entry.author + " · কণ্ঠ ও পরিবেশনা: " + entry.channel);
    paintListenCount(sheet.querySelector(".ba-player-count"), entry, token, true);
    var startAt = resumeStart(posKey(entry));
    var resumeNote = sheet.querySelector(".ba-resume-note");
    if (startAt > 0) {
      var clock = fmtClock(startAt);
      var curPartNo = (currentParts && currentParts[currentPartIdx] &&
                       currentParts[currentPartIdx]._part) || currentPartIdx + 1;
      var partTotalNo = currentParts ? currentParts.length : 0;
      if (currentParts) currentParts.forEach(function (pt) {
        if ((pt._part || 0) > partTotalNo) partTotalNo = pt._part;
      });
      var partBit = currentParts && currentParts.length > 1
        ? (curLangIsEn() ? ", part " + curPartNo + "/" + partTotalNo
                         : ", পর্ব " + bnNum(curPartNo) + "/" + bnNum(partTotalNo))
        : "";
      resumeNote.textContent = curLangIsEn()
        ? "▶ Resuming from where you left off (" + clock + partBit + ")"
        : "▶ আগের জায়গা থেকে চলছে (" + bnNum(clock) + partBit + ")";
      resumeNote.classList.add("show");
      lastTime = startAt;
    } else {
      resumeNote.textContent = "";
      resumeNote.classList.remove("show");
    }
    /* "আসল ভিডিও" only makes sense for a real video/source page.
       Own-voice and other stream entries used to point it at the
       Drive file, so tapping it left the site for Drive and the
       audio never played here. Hide it (and the video/audio mode
       toggle) for stream entries; playback stays on this page. */
    var isStream = !entry.youtube_id &&
      (entry.drive_file_id || entry.stream_url ||
       /\.(mp3|m4a|ogg)(\?|$)/i.test(entry.download_url || ""));
    var origLink = sheet.querySelector(".ba-original");
    if (entry.youtube_id) {
      origLink.href = entry.original_url ||
        "https://www.youtube.com/watch?v=" + entry.youtube_id;
      origLink.textContent = L("আসল ভিডিও","Original video");
      origLink.style.display = "";
    } else if (!isStream && entry.embed_url) {
      origLink.href = entry.original_url || entry.embed_url;
      origLink.textContent = L("আসল পেজ","Original page");
      origLink.style.display = "";
    } else {
      origLink.removeAttribute("href");
      origLink.style.display = "none";
    }
    toggleBtn.style.display = isStream ? "none" : "";
    var dl = sheet.querySelector(".ba-download");
    if ((entry.rights === "public-domain" || entry.rights === "own") && entry.download_url) {
      dl.href = entry.download_url; dl.style.display = "";
    } else { dl.style.display = "none"; }
    var laterBtn = sheet.querySelector(".ba-later");
    laterBtn.setAttribute("data-ba-later-key", entryKey(entry));
    laterBtn.textContent = isLater(entry) ? L("পরে শুনব ✓","Listen later ✓") : L("পরে শুনব","Listen later");
    frameWrap.innerHTML = "";
    if (isStream) {
      var audio = document.createElement("audio");
      audio.controls = true; audio.preload = "auto";
      audio.setAttribute("playsinline", "");
      /* Own voice goes through our same-origin proxy: Drive's
         usercontent host sends Cross-Origin-Resource-Policy:
         same-site, so browsers refuse to play it in an <audio>
         element here ("Unable to play media") even though the URL
         itself is fine. /api/audio forwards Range, so seek/resume
         work, and playback never leaves the site for Drive. */
      var streamSrc = entry.drive_file_id
        ? "/api/audio?id=" + encodeURIComponent(entry.drive_file_id)
        : (entry.stream_url || entry.download_url);
      audio.src = streamSrc;
      audio.style.width = "100%";
      /* Mobile browsers often block autoplay (the signed-in resume
         pull can also eat the tap gesture), which looked like
         "audio does not play". A big in-page play button always
         works: tapping it is a fresh gesture, no Drive redirect. */
      var playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "ba-play-big";
      playBtn.textContent = L("▶ চালু করুন","▶ Play");
      playBtn.addEventListener("click", function () {
        if (audio.error) audio.load();
        var p = audio.play();
        if (p && p.catch) p.catch(function () {
          playBtn.textContent = L("▶ আবার চাপুন","▶ Tap again");
        });
      });
      audio.addEventListener("playing", function () {
        playBtn.style.display = "none";
      });
      audio.addEventListener("pause", function () {
        if (!audio.ended) {
          playBtn.textContent = L("▶ চালু করুন","▶ Play");
          playBtn.style.display = "";
        }
      });
      var streamRetried = false;
      audio.addEventListener("error", function () {
        if (entry.drive_file_id && !streamRetried) {
          /* Proxy failed (e.g. not deployed yet): one direct-Drive
             attempt before giving up to the retry button. */
          streamRetried = true;
          audio.src = "https://drive.usercontent.google.com/download?id=" +
            encodeURIComponent(entry.drive_file_id) + "&export=open";
          audio.load();
          return;
        }
        playBtn.textContent = L("▶ আবার চেষ্টা করুন","▶ Try again");
        playBtn.style.display = "";
      });
      audio.addEventListener("loadedmetadata", function () {
        lastDuration = audio.duration || 0;
        if (startAt > 0 && startAt < lastDuration - 60) audio.currentTime = startAt;
      });
      audio.addEventListener("timeupdate", function () {
        lastTime = audio.currentTime;
        var now = Date.now();
        if (now - lastSaveAt >= 5000) { lastSaveAt = now; saveCurrentPos(); }
      });
      audio.addEventListener("pause", function () {
        lastTime = audio.currentTime; saveCurrentPos();
      });
      audio.addEventListener("ended", function () {
        clearPos(posKey(entry)); lastTime = 0; advancePart();
      });
      var streamFb = makePlayerFallback(entry);
      var streamSt = streamFb.querySelector(".ba-fb-status");
      if (streamSt) streamSt.textContent = L("🎧 শুনুন", "🎧 Listen");
      frameWrap.appendChild(streamFb);
      frameWrap.appendChild(playBtn);
      frameWrap.appendChild(audio);
      mode = "audio"; applyMode();
      paintPartNav(); saveSeries(false); sheet.classList.add("show");
      var ap = audio.play();
      if (ap && ap.catch) ap.catch(function () { /* big button stays */ });
      track("listen_book", { book_name: entry.title });
      logListen(entry, token);
      return;
    }
    var iframe = document.createElement("iframe");
    if (!entry.youtube_id && entry.embed_url) {
      iframe.src = entry.embed_url; iframe.title = entry.title;
      iframe.allow = "autoplay; encrypted-media; picture-in-picture"; iframe.allowFullscreen = true;
      iframe.style.width="100%"; iframe.style.minHeight="180px"; iframe.style.border="0";
      frameWrap.appendChild(makePlayerFallback(entry));
      iframe.addEventListener("load", markPlayerAlive);
      frameWrap.appendChild(iframe); armPlayerWatchdog(entry, iframe);
      applyMode(); paintPartNav(); saveSeries(false); sheet.classList.add("show");
      track("listen_book", { book_name: entry.title }); logListen(entry, token); return;
    }
    var origin = "";
    try { origin = "&origin=" + encodeURIComponent(window.location.origin); } catch (e) {}
    iframe.src = "https://www.youtube-nocookie.com/embed/" + entry.youtube_id +
      "?autoplay=1&rel=0&playsinline=1&enablejsapi=1" + origin +
      (startAt > 0 ? "&start=" + startAt : "");
    iframe.title = entry.title;
    iframe.allow = "accelerometer; autoplay; encrypted-media; picture-in-picture";
    iframe.allowFullscreen = true;
    currentIframe = iframe;
    iframe.addEventListener("load", function () {
      ytHandshake();
      setTimeout(ytHandshake, 800);
      setTimeout(ytHandshake, 2500);
    });
    frameWrap.appendChild(makePlayerFallback(entry));
    frameWrap.appendChild(iframe);
    armPlayerWatchdog(entry, iframe);
    applyMode();
    paintPartNav(); saveSeries(false); sheet.classList.add("show");
    track("listen_book", { book_name: entry.title });
    logListen(entry, token);
    try {
      if ("mediaSession" in navigator && window.MediaMetadata) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: entry.title,
          artist: entry.author,
          album: L("বই অরণ্য অডিওবুক","Boi Aranya audiobook"),
          artwork: coverUrl(entry) ? [{ src: coverUrl(entry), sizes: "480x360", type: "image/jpeg" }] : []
        });
      }
    } catch (e) {}
  }
  function closePlayer() {
    if (!sheet) return;
    if (playerWatchdog) { clearTimeout(playerWatchdog); playerWatchdog = null; }
    flushCurrentPos();
    sheet.classList.remove("show");
    frameWrap.innerHTML = "";
    current = null;
    currentIframe = null;
    currentParts = null; currentBase = null; currentPartIdx = 0;
    lastTime = 0; lastDuration = 0;
  }

  /* ---------- Matching ---------- */
  var findCache = {};
  function findForBookName(name) {
    var n = norm(name);
    if (!registry) return null;
    if (Object.prototype.hasOwnProperty.call(findCache, n)) return findCache[n];
    var found = findForBookNameScan(n);
    findCache[n] = found;
    return found;
  }
  function findForBookNameScan(n) {
    /* Exact matched_name wins; among duplicates (82 matched names
       have 2+ audio entries) prefer a multi-part entry so the
       part selector is not lost to a part-less twin. */
    var exact = null;
    var matched = searchIndex && searchIndex.matched[n] || [];
    for (var i = 0; i < matched.length; i++) {
      var e = matched[i];
      if ((e._partsCount || (e.parts || []).length) > 1) return e;
      if (!exact) exact = e;
    }
    if (exact) return exact;
    /* Prefix fallback: longest title wins, and a multi-part entry
       beats a same-prefix single entry, so the শুনুন button never
       opens a part-less twin and loses the selector. */
    var best = null, bestScore = -1;
    var possible = searchIndex && searchIndex.firstWord[n.split(" ")[0]] || [];
    for (var j = 0; j < possible.length; j++) {
      var b = possible[j];
      if (!b.title) continue;
      var bt = b._baNormTitle;
      if (!bt || (n !== bt && n.indexOf(bt + " ") !== 0)) continue;
      var score = bt.length +
        ((b._partsCount || (b.parts || []).length) > 1 ? 10000 : 0);
      if (score > bestScore) { best = b; bestScore = score; }
    }
    return best;
  }
  /* Registry title "Robert Kiyosaki Rich Dad Poor Dad" never equals
     or prefixes the card title, so it used to inject a second card.
     Match on BoiGroup titleKey (leading author stripped) + author.
     A grouped card carries EVERY variant title/author in
     data-ba-titles/authors; matching only the best row missed audio
     filed under another variant (eBook PDF / Bangla author), so a
     separate audio card was injected beside a card that already had
     শুনুন (live Rich Dad, 27 Dec 2026). */
  function cardIdentities(card) {
    var out = [{ title: card.getAttribute("data-ba-title") || "",
                 author: card.getAttribute("data-ba-author") || "" }];
    try {
      var titles = JSON.parse(card.getAttribute("data-ba-titles") || "[]");
      var authors = JSON.parse(card.getAttribute("data-ba-authors") || "[]");
      titles.forEach(function (title, i) {
        out.push({ title: title, author: authors[i] || out[0].author });
      });
    } catch (e) { /* best-row identity above still applies */ }
    return out.filter(function (id) { return id.title; });
  }
  /* Cross-script title identity for audio filed in Bangla script
     under a Latin book title (রিচ ড্যাড পুওর ড্যাড = Rich Dad Poor
     Dad). BoiGroup.titleSkeleton drops vowels; fold the remaining
     spelling differences (ড্যাড -> dyd -> dd, chh/bh/dh/th/sh) so
     the transliteration and the original share one skeleton.
     Whole-title equality only, author already checked by caller,
     and the volume suffix must agree, so a different book, a
     summary or Part 2 never suppresses against the base card. */
  function audioSkeleton(title, author) {
    if (!window.BoiGroup || !window.BoiGroup.titleSkeleton) return "";
    var key = window.BoiGroup.titleKey(audioCleanTitle(title), author);
    if (!key) return "";
    var vol = (key.match(/\|v=(\d+)$/) || [])[1] || "";
    var skel = window.BoiGroup.titleSkeleton(key)
      .replace(/chh/g, "ch").replace(/bh/g, "b").replace(/dh/g, "d")
      .replace(/th/g, "t").replace(/ph/g, "f").replace(/sh/g, "s")
      .replace(/([bcdfgjklmnpqrstvwxz])y(?=[bcdfgjklmnpqrstvwxz]|$)/g, "$1");
    return skel ? skel + "|v=" + vol : "";
  }

  /* Registry author typo: "Rober t kiyosaki" for Robert T. Kiyosaki
     (live Telugu row 2p8D8llfLO8). sameAuthor=false rejected the
     exact-title audio, so it injected beside the main card. Near
     author = same surname token + first name within edit distance 2
     (initials ignored); a clearly different author still rejects. */
  function audioAuthorNear(a, b) {
    function toks(x) {
      return norm(x).split(" ").filter(function (w) { return w.length > 1; });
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
      for (j = 1; j <= y.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
          prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[y.length] <= 2;
  }
  function audioAuthorCompatible(a, b) {
    return !a || !b || !window.BoiGroup ||
      window.BoiGroup.sameAuthor(a, b) !== false ||
      audioAuthorNear(a, b);
  }
  function audioMatchesIdentity(entry, title, author) {
    if (!window.BoiGroup || !title) return false;
    if (window.BoiGroup.editionKey(entry.title) !==
        window.BoiGroup.editionKey(title)) return false;
    var auth = audioCleanAuthor(entry);
    var cardKey = window.BoiGroup.titleKey(title, author);
    if (!cardKey) return false;
    var clean = audioCleanTitle(entry.title);
    /* Title itself carries the card author, as a bare prefix
       ("Robert Kiyosaki Rich Dad Poor Dad") or a by-tail
       ("Rich Dad Poor Dad by Robert Kiyosaki"), while the registry
       author field is channel/narrator junk. That is the same book:
       match it even when the junk author disagrees, or each such
       upload injects its own audio card beside the book card
       (live 27 Dec 2026). Initials may be dropped in the title. */
    if (author) {
      var variants = [author,
        author.replace(/\b[A-Za-z]\.?\s+/g, "").trim()];
      var carried = variants.some(function (v) {
        if (!v || v.length < 4) return false;
        var esc = v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
          .replace(/\s+/g, "\\s+");
        var inTitle = new RegExp("^" + esc + "\\b", "i").test(clean) ||
          new RegExp("\\bby\\s+" + esc + "$", "i").test(clean);
        return inTitle &&
          window.BoiGroup.titleKey(clean, v) === cardKey;
      });
      if (carried) return true;
    }
    if (!audioAuthorCompatible(author, auth)) return false;
    /* Audio author may be blank/channel junk while the title carries
       the author prefix, so also key it with the card author. */
    if ([auth, author, ""].some(function (a) {
      return window.BoiGroup.titleKey(clean, a) === cardKey;
    })) return true;
    /* Bangla-script audio title vs Latin card title (or reverse):
       exact consonant-skeleton equality, volume included. */
    var cardSkel = audioSkeleton(title, author);
    return !!cardSkel && cardSkel.length >= 5 &&
      [auth, author, ""].some(function (a) {
        return audioSkeleton(entry.title, a) === cardSkel;
      });
  }
  function audioMatchesIdentities(entry, identities) {
    return identities.some(function (id) {
      return audioMatchesIdentity(entry, id.title, id.author);
    });
  }
  function audioMatchesCard(entry, card) {
    return audioMatchesIdentities(entry, cardIdentities(card));
  }
  function addAudioIndex(map, key, entry) {
    if (!key) return;
    if (!map[key]) map[key] = [];
    map[key].push(entry);
  }
  function buildAudioSearchIndex(list) {
    var index = {
      bookKey: Object.create(null), skeleton: Object.create(null),
      matched: Object.create(null), firstWord: Object.create(null),
      word: Object.create(null), trigram: Object.create(null)
    };
    (list || []).forEach(function (entry) {
      if (!entry) return;
      entry._baNormTitle = norm(audioCleanTitle(entry.title));
      entry._baNormAuthor = norm(audioCleanAuthor(entry));
      entry._baNormMatched = norm(entry.matched_name);
      var titles = [audioCleanTitle(entry.title)];
      if (entry.matched_name) titles.push(audioCleanTitle(entry.matched_name));
      var authors = [audioCleanAuthor(entry), audioTitleAuthor(entry), ""];
      titles.forEach(function (title) {
        authors.forEach(function (author) {
          if (window.BoiGroup && title) {
            addAudioIndex(index.bookKey,
              window.BoiGroup.titleKey(title, author), entry);
            var skel = audioSkeleton(title, author);
            if (skel) addAudioIndex(index.skeleton, skel, entry);
          }
        });
      });
      if (entry.matched_name)
        addAudioIndex(index.matched, entry._baNormMatched, entry);
      if (entry._baNormTitle) {
        var first = entry._baNormTitle.split(" ")[0];
        addAudioIndex(index.firstWord, first, entry);
      }
      var words = {};
      [entry._baNormTitle, entry._baNormAuthor,
        norm(entry.matched_name)].join(" ").split(" ").forEach(function (word) {
        if (word && !words[word]) {
          words[word] = 1;
          addAudioIndex(index.word, word, entry);
        }
      });
      var grams = {};
      [entry._baNormTitle, entry._baNormAuthor,
        norm(entry.matched_name)].forEach(function (text) {
        var chars = Array.from(text || "");
        for (var i = 0; i + 2 < chars.length; i++) {
          var gram = chars.slice(i, i + 3).join("");
          if (!grams[gram]) {
            grams[gram] = 1;
            addAudioIndex(index.trigram, gram, entry);
          }
        }
      });
    });
    searchIndex = index;
    return index;
  }
  function audioCandidatesForIdentities(identities) {
    var out = [], seen = Object.create(null);
    if (!searchIndex) return out;
    (identities || []).forEach(function (identity) {
      var key = window.BoiGroup && window.BoiGroup.titleKey(
        identity.title, identity.author);
      var keys = key ? [key] : [];
      var plain = window.BoiGroup && window.BoiGroup.titleKey(
        identity.title, "");
      if (plain && keys.indexOf(plain) < 0) keys.push(plain);
      keys.forEach(function (k) {
        (searchIndex.bookKey[k] || []).forEach(function (entry) {
          var id = entryKey(entry);
          if (!seen[id]) { seen[id] = 1; out.push(entry); }
        });
      });
      var skeleton = audioSkeleton(identity.title, identity.author);
      (searchIndex.skeleton[skeleton] || []).forEach(function (entry) {
        var id = entryKey(entry);
        if (!seen[id]) { seen[id] = 1; out.push(entry); }
      });
      (searchIndex.matched[norm(identity.title)] || []).forEach(function (entry) {
        var id = entryKey(entry);
        if (!seen[id]) { seen[id] = 1; out.push(entry); }
      });
    });
    return out;
  }
  function audioCandidatesForQuery(query) {
    if (!searchIndex || !query) return [];
    var chars = Array.from(query), grams = [];
    for (var i = 0; i + 2 < chars.length; i++) {
      var gram = chars.slice(i, i + 3).join("");
      if (grams.indexOf(gram) < 0) grams.push(gram);
    }
    var out = [], seen = Object.create(null);
    if (grams.length) {
      var lists = grams.map(function (gram) {
        return searchIndex.trigram[gram] || [];
      }).sort(function (a, b) { return a.length - b.length; });
      if (lists[0].length) {
        var postingSets = lists.slice(1).map(function (list) {
          return new Set(list);
        });
        lists[0].forEach(function (entry) {
          var hit = true;
          for (var j = 0; j < postingSets.length && hit; j++)
            hit = postingSets[j].has(entry);
          if (hit && !seen[entryKey(entry)]) {
            seen[entryKey(entry)] = 1; out.push(entry);
          }
        });
      }
    }
    /* A longer query can contain a complete short title rather than
       being contained by it; token candidates retain that matching rule. */
    if (!grams.length || !out.length) {
      query.split(" ").forEach(function (word) {
        (searchIndex.word[word] || []).forEach(function (entry) {
          if (!seen[entryKey(entry)]) {
            seen[entryKey(entry)] = 1; out.push(entry);
          }
        });
      });
    }
    return out;
  }
  function findForCard(card) {
    if (!registry || !window.BoiGroup) return null;
    var best = null;
    audioCandidatesForIdentities(cardIdentities(card)).forEach(function (entry) {
      if (entry.matched_name) return;
      if (!audioMatchesCard(entry, card)) return;
      if (!best || ((entry._partsCount || (entry.parts || []).length) > 1 &&
          !((best._partsCount || (best.parts || []).length) > 1))) best = entry;
    });
    return best;
  }
  function listenButton(entry, token, langLabel, half) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ba-listen-btn" + (half ? " ba-listen-half" : "");
    btn.textContent = L("🎧 শুনুন","🎧 Listen") +
      (langLabel ? " (" + langLabel + ")" : "");
    btn.addEventListener("click", function () {
      var old = btn.textContent;
      btn.disabled = true;
      btn.textContent = L("খুলছে…", "Opening…");
      loadFullEntry(entry).then(function (full) {
        openPlayer(full, token);
        btn.textContent = old;
      }).catch(function (error) {
        btn.textContent = L("অডিও লোড হয়নি", "Audio unavailable");
        btn.title = error && error.message ? error.message : "Audio unavailable";
        console.error("Could not load audiobook", error);
        setTimeout(function () { btn.textContent = old; }, 2500);
      }).then(function () { btn.disabled = false; });
    });
    return btn;
  }
  /* One Bangla + one English audiobook per book is enough (owner,
     27 Dec 2026): five Bangla uploads of Rich Dad Poor Dad must not
     become five choices. Every surface that offers audio (search
     card শুনুন, audio-only card, audio tab) keeps only the best
     entry per language slot for a canonical book+edition/volume;
     extras are suppressed, never listed. Ranking is deterministic:
     own Boi Aranya voice first, then complete/full over a single
     episode/part (a volume marker that IS the book identity is not
     penalised), then clear title/author match, then longer/complete
     metadata, then a stable entry-key tie-break. */
  function audioLanguage(entry) {
    if (!entry) return "unknown";
    var explicit = "";
    if (window.BoiGroup && window.BoiGroup.languageKey)
      explicit = window.BoiGroup.languageKey("", "",
        entry.language || entry.lang);
    if (explicit) return explicit;
    var title = String(entry.title || "");
    var channel = String(entry.channel || "");
    /* Explicit narration-language metadata wins over title script:
       "Rich Dad Poor Dad | Bangla Audio Book" is Bangla audio with
       a Latin title, "… | English Audiobook" is English even when
       the book title itself is Bangla script. The own-brand channel
       name is a brand, not a language signal. */
    var meta = title + " | " +
      (/বই অরণ্য|boi aranya|boiaranyabd/i.test(channel) ? "" : channel);
    if (/\b(bangla|bengali)\b|বাংলা|অনুবাদ/i.test(meta)) return "bn";
    if (/\benglish\b|ইংরেজি/i.test(meta)) return "en";
    if (/\bhindi\b|हिन्दी|हिंदी/i.test(meta)) return "hi";
    if (/\burdu\b|اردو/i.test(meta)) return "ur";
    if (/\barabic\b|العربية/i.test(meta)) return "ar";
    if (/\btelugu\b|తెలుగు/i.test(meta)) return "te";
    if (/\btamil\b|தமிழ்/i.test(meta)) return "ta";
    if (/\bmalayalam\b|മലയാളം/i.test(meta)) return "ml";
    if (/\bkannada\b|ಕನ್ನಡ/i.test(meta)) return "kn";
    if (/\bmarathi\b|मराठी/i.test(meta)) return "mr";
    if (/\bgujarati\b|ગુજરાતી/i.test(meta)) return "gu";
    if (/\bpunjabi\b|ਪੰਜਾਬੀ/i.test(meta)) return "pa";
    if (/[\u0980-\u09FF]/.test(title)) return "bn";
    if (/[A-Za-z]/.test(title)) return "en";
    if (/[\u0980-\u09FF]/.test(String(entry.author || "") + channel))
      return "bn";
    return "unknown";
  }
  function audioIsOwn(entry) {
    if (!entry) return false;
    if (entry.rights === "own" || entry.own === true ||
        entry.own_voice === true) return true;
    if (/বই অরণ্য|boi aranya|boiaranyabd/i.test(String(entry.channel || "")))
      return true;
    /* Own-voice stream entries are the Drive-hosted ones with no
       external video/embed; an external upload never carries a
       drive_file_id in this registry. */
    return !!(entry.drive_file_id && !entry.youtube_id && !entry.embed_url);
  }
  function audioDurationSec(entry) {
    var raw = entry && (entry.duration_seconds != null
      ? entry.duration_seconds
      : entry.duration != null ? entry.duration
      : entry.length_seconds != null ? entry.length_seconds
      : entry.length);
    if (typeof raw === "number" && isFinite(raw) && raw > 0) return raw;
    if (typeof raw === "string") {
      var t = raw.trim();
      if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
      var m = /^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/.exec(t);
      if (m) return (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]);
      var iso = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(t);
      if (iso) return (+(iso[1] || 0)) * 3600 + (+(iso[2] || 0)) * 60 +
        (+(iso[3] || 0));
    }
    if (entry && entry.parts && entry.parts.length) {
      var sum = 0, any = false;
      entry.parts.forEach(function (pt) {
        var d = audioDurationSec(pt);
        if (d > 0) { sum += d; any = true; }
      });
      if (any) return sum;
    }
    return 0;
  }
  /* 0 complete/full, 1 plain (no completeness marker),
     2 single episode/part/chapter of a larger whole. */
  function audioCompleteness(entry) {
    var title = String((entry && entry.title) || "");
    if (entry && ((entry._partsCount || 0) > 1 ||
        (entry.parts && entry.parts.length > 1))) return 0;
    if (/\b(full|complete|unabridged)\b|সম্পূর্ণ|পুরো\s*(বই|অডিও)/i.test(title))
      return 0;
    var pp = parsePart(title);
    var episode = /\b(episode|ep\.?|chapter)\b|পর্ব\s*[-#:]?\s*[0-9০-৯]/i
      .test(title);
    if (episode) return 2;
    if (pp) {
      /* "Part 2" as the book's own volume identity (titleKey |v=2)
         is a separate book, not an incomplete upload of the base
         book, so it is not penalised inside its own slot. A bare
         "1/16" fraction is one piece of a series: incomplete. */
      if (pp.total && pp.total > 1) return 2;
      if (window.BoiGroup && window.BoiGroup.titleKey) {
        var key = window.BoiGroup.titleKey(
          audioCleanTitle(title), audioCleanAuthor(entry));
        var vol = (key.match(/\|v=(\d+)$/) || [])[1];
        if (vol && +vol === pp.n) return 1;
      }
      return 2;
    }
    return 1;
  }
  function audioPartNo(entry) {
    var pp = parsePart(String((entry && entry.title) || ""));
    if (pp && pp.n) return pp.n;
    if (entry && entry.parts && entry.parts.length &&
        entry.parts[0].part) return entry.parts[0].part;
    return 0;
  }
  /* Clear title/author match against the canonical book (ctx:
     {title, author} or {identities:[{title,author}]}). 0 clear,
     1 partial, 2 weak/unknown. Without ctx, a present clean author
     and a matched library copy still count as clearer metadata. */
  function audioMatchClass(entry, ctx) {
    var auth = audioCleanAuthor(entry);
    var ids = ctx && ctx.identities && ctx.identities.length
      ? ctx.identities
      : ctx && ctx.title ? [{ title: ctx.title, author: ctx.author || "" }]
      : null;
    if (!ids) {
      if (entry.matched_name && auth) return 0;
      if (entry.matched_name || auth) return 1;
      return 2;
    }
    var best = 2;
    ids.forEach(function (id) {
      if (!window.BoiGroup) return;
      var cardKey = window.BoiGroup.titleKey(id.title, id.author);
      var clean = audioCleanTitle(entry.title);
      var exact = [auth, id.author, ""].some(function (a) {
        return window.BoiGroup.titleKey(clean, a) === cardKey;
      });
      var authorClear = !!(auth && id.author &&
        window.BoiGroup.sameAuthor(auth, id.author) === true);
      var cls = exact && (authorClear || entry.matched_name) ? 0
        : exact || authorClear ? 1 : 2;
      if (cls < best) best = cls;
    });
    return best;
  }
  function audioScore(entry, ctx) {
    var dur = audioDurationSec(entry);
    return (audioIsOwn(entry) ? 0 : 1000000) +
      audioCompleteness(entry) * 100000 +
      audioMatchClass(entry, ctx) * 10000 +
      audioPartNo(entry) * 100 -
      Math.min(dur / 3600, 60) * 10 -
      ((entry && ((entry._partsCount || 0) > 1 ||
        (entry.parts && entry.parts.length > 1)))
        ? Math.min(entry._partsCount || entry.parts.length, 40) : 0) -
      (coverUrl(entry) ? 1 : 0);
  }
  function compareAudio(a, b, ctx) {
    var d = audioScore(a, ctx) - audioScore(b, ctx);
    if (d) return d;
    var ka = entryKey(a), kb = entryKey(b);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  }
  var AUDIO_LANG_ORDER = { bn: 0, en: 1, unknown: 2 };
  function audioLangRank(lang) {
    return AUDIO_LANG_ORDER[lang] != null ? AUDIO_LANG_ORDER[lang] : 3;
  }
  /* Best entry per language slot for ONE canonical book.
     Returns [{lang, entry, suppressed}] in bn, en, unknown, other
     order. Unknown-language duplicates collapse into one slot;
     a known other language (Hindi, Urdu, …) also gets one slot. */
  function bestAudioPerLanguage(entries, ctx) {
    var byLang = {}, order = [];
    (entries || []).forEach(function (entry) {
      if (!entry) return;
      var lang = audioLanguage(entry);
      if (!byLang[lang]) {
        byLang[lang] = { lang: lang, entry: entry, suppressed: [] };
        order.push(lang);
      } else if (compareAudio(entry, byLang[lang].entry, ctx) < 0) {
        byLang[lang].suppressed.push(byLang[lang].entry);
        byLang[lang].entry = entry;
      } else {
        byLang[lang].suppressed.push(entry);
      }
    });
    var keptAll = order.map(function (lang) { return byLang[lang]; });
    /* Owner rule: one Bangla + one English is enough. When a Bangla
       or English entry is kept, other-language uploads (Telugu,
       Hindi, …) are suppressed, not offered as a third choice; an
       other language survives only when it is the book's only audio.
       Unknown collapses away once both bn and en are kept. */
    if (byLang.bn || byLang.en) {
      keptAll = keptAll.filter(function (k) {
        return k.lang === "bn" || k.lang === "en" ||
          (k.lang === "unknown" && !(byLang.bn && byLang.en));
      });
    }
    return keptAll
      .sort(function (a, b) {
        return audioLangRank(a.lang) - audioLangRank(b.lang) ||
          (a.lang < b.lang ? -1 : a.lang > b.lang ? 1 : 0);
      });
  }
  /* Same canonical book? Edition (summary), volume (in titleKey /
     skeleton) and a clearly different author stay separate;
     Bangla transliteration merges with the Latin title. */
  /* Author carried in the title by-tail: "Rich Dad Poor Dad by
     Robert Kiyosaki" with a junk registry author. */
  function audioTitleAuthor(entry) {
    var m = /\bby\s+([A-Za-z][A-Za-z .'-]{2,40})$/
      .exec(audioCleanTitle(entry && entry.title));
    return m ? m[1].trim() : "";
  }
  function audioEffectiveAuthor(entry) {
    return audioCleanAuthor(entry) || audioTitleAuthor(entry);
  }
  function audioSameBook(a, b) {
    if (!window.BoiGroup) return norm(a.title) === norm(b.title);
    if (window.BoiGroup.editionKey(a.title) !==
        window.BoiGroup.editionKey(b.title)) return false;
    var authA = audioEffectiveAuthor(a), authB = audioEffectiveAuthor(b);
    /* Hint authors let a bare author-prefix title
       ("Robert Kiyosaki Rich Dad Poor Dad", junk registry author)
       key to the same book as its by-tail twin. Exact live rows:
       author fields "Financial Literacy For Kids" / "Master Your
       Money" are channel junk, titles carry Robert Kiyosaki. */
    var hints = [authA, authB, audioTitleAuthor(a),
                 audioTitleAuthor(b), ""];
    var titleHint = audioTitleAuthor(a) || audioTitleAuthor(b);
    var hintCarried = titleHint && [a, b].every(function (e) {
      var clean = audioCleanTitle(e.title);
      var esc = titleHint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\s+/g, "\\s+");
      return new RegExp("^" + esc + "\\b", "i").test(clean) ||
        new RegExp("\\bby\\s+" + esc + "$", "i").test(clean) ||
        audioAuthorCompatible(audioEffectiveAuthor(e), titleHint);
    });
    if (titleHint && hintCarried &&
        window.BoiGroup.titleKey(audioCleanTitle(a.title), titleHint) &&
        window.BoiGroup.titleKey(audioCleanTitle(a.title), titleHint) ===
        window.BoiGroup.titleKey(audioCleanTitle(b.title), titleHint))
      return true;
    /* Bare author-prefix twin vs exact-title row whose author is a
       typo/near form: "Robert Kiyosaki Rich Dad Poor Dad" vs
       "Rich dad poor dad book in telugu" / "Rober t kiyosaki". */
    var cleanA = audioCleanTitle(a.title), cleanB = audioCleanTitle(b.title);
    var prefixTwin = [[cleanA, cleanB, authB], [cleanB, cleanA, authA]]
      .some(function (pair) {
        var long = pair[0], short = pair[1], otherAuth = pair[2];
        if (!short || long.length <= short.length) return false;
        if (long.slice(-short.length).toLowerCase() !== short.toLowerCase())
          return false;
        var prefix = long.slice(0, long.length - short.length).trim();
        var words = prefix.split(/\s+/).filter(Boolean);
        return words.length >= 2 && words.length <= 3 &&
          (!otherAuth || audioAuthorNear(prefix, otherAuth) ||
           (window.BoiGroup.sameAuthor(prefix, otherAuth) !== false));
      });
    if (prefixTwin) return true;
    if (!audioAuthorCompatible(authA, authB)) return false;
    var keysA = hints.map(function (x) {
      return window.BoiGroup.titleKey(audioCleanTitle(a.title), x);
    });
    var keysB = hints.map(function (x) {
      return window.BoiGroup.titleKey(audioCleanTitle(b.title), x);
    });
    if (keysA.some(function (k) { return k && keysB.indexOf(k) >= 0; }))
      return true;
    var skelA = audioSkeleton(a.title, authA) ||
      audioSkeleton(a.title, authB);
    var skelB = audioSkeleton(b.title, authB) ||
      audioSkeleton(b.title, authA);
    return !!skelA && skelA.length >= 5 && skelA === skelB;
  }
  /* Group a mixed candidate list into canonical books, each limited
     to one kept entry per language slot. */
  function limitAudioVariants(entries, ctx) {
    var groups = [];
    (entries || []).forEach(function (entry) {
      if (!entry) return;
      var g = null;
      for (var i = 0; i < groups.length; i++) {
        /* A blank-author row must not bridge a clearly different
           author into the group: the entry's known author has to
           be compatible with every known author already grouped. */
        var entryAuth = audioEffectiveAuthor(entry);
        var authorOk = !entryAuth || !window.BoiGroup ||
          groups[i].rows.every(function (r) {
            var ra = audioEffectiveAuthor(r);
            return !ra ||
              audioAuthorCompatible(entryAuth, ra) ||
              audioSameBook(entry, r);
          });
        if (authorOk && groups[i].rows.some(function (r) {
          return audioSameBook(r, entry);
        })) { g = groups[i]; break; }
      }
      if (!g) { g = { rows: [] }; groups.push(g); }
      g.rows.push(entry);
    });
    groups.forEach(function (g) {
      g.kept = bestAudioPerLanguage(g.rows, ctx);
      g.best = g.kept.length ? g.kept[0].entry : g.rows[0];
      g.suppressed = g.kept.reduce(function (all, k) {
        return all.concat(k.suppressed);
      }, []);
    });
    return groups;
  }
  function audioLangLabel(lang) {
    if (lang === "bn") return L("বাংলা", "Bangla");
    if (lang === "en") return "English";
    if (lang === "hi") return L("হিন্দি", "Hindi");
    if (lang === "ur") return L("উর্দু", "Urdu");
    if (lang === "ar") return L("আরবি", "Arabic");
    return "";
  }
  /* Append the kept শুনুন choices: one plain button when a single
     language survives, labelled side-by-side buttons otherwise. */
  function appendListenChoices(actions, kept, token) {
    var half = kept.length > 1;
    kept.forEach(function (k) {
      actions.appendChild(listenButton(k.entry, token,
        half ? audioLangLabel(k.lang) : "", half));
    });
  }
  var registryRetryAt = 0;
  function decorateResults() {
    if (!registry || !searchIndex) {
      if (Date.now() - registryRetryAt > 30000) {
        registryRetryAt = Date.now();
        loadSearchRegistry().then(decorateResults).catch(function (error) {
          console.error("Could not load audiobook search index", error);
        });
      }
      return;
    }
    var results = document.getElementById("results");
    if (!results) return;
    var querySig = norm(results.dataset.bookQuery || "");
    results.querySelectorAll(".book").forEach(function (card) {
      if (card.querySelector(".ba-listen-btn")) return;
      /* Hang guard: without this, every #results mutation rescanned
         the 11k registry for every card with no audio, forever. */
      if (card.dataset && card.dataset.baAudioChecked === querySig) return;
      if (card.dataset) card.dataset.baAudioChecked = querySig;
      var nameEl = card.querySelector(".name");
      if (!nameEl) return;
      /* Every audio variant of this book, then one kept entry per
         language: the card offers at most শুনুন (বাংলা) and
         শুনুন (English), never five Bangla uploads. */
      var identities = cardIdentities(card);
      var names = {};
      identities.forEach(function (id) { names[norm(id.title)] = 1; });
      names[norm((nameEl.querySelector(".card-desktop-name") || nameEl)
        .textContent)] = 1;
      var seenKeys = {}, candidates = [];
      audioCandidatesForIdentities(identities).forEach(function (entry) {
        var k = entryKey(entry);
        if (seenKeys[k]) return;
        var hit = (entry.matched_name &&
            names[entry._baNormMatched]) ||
          audioMatchesIdentities(entry, identities);
        if (hit) { seenKeys[k] = 1; candidates.push(entry); }
      });
      if (!candidates.length) {
        var fallback = findForBookName(
          (nameEl.querySelector(".card-desktop-name") || nameEl).textContent);
        if (fallback) candidates.push(fallback);
      }
      if (!candidates.length) return;
      var kept = bestAudioPerLanguage(candidates,
        { identities: identities });
      var actions = card.querySelector(".actions");
      if (!actions) {
        actions = document.createElement("div");
        actions.className = "actions";
        card.appendChild(actions);
      }
      var info = card.querySelector("[data-boi-counts-for]");
      var token = info ? info.getAttribute("data-boi-counts-for") : null;
      if (!token) {
        var dl = card.querySelector("a.dl[data-token], a.dl-chip[data-token]");
        if (dl) token = dl.getAttribute("data-token");
      }
      appendListenChoices(actions, kept, token);
    });
    injectAudioOnly(results);
  }
  /* Audio registry author is often channel junk ("Free Listening",
     "Immersive Reading", "Narrated by Karen Savage"), not the book
     author. Treat it as unknown so exact-title audio from several
     channels groups into one card (Pride and Prejudice x5). */
  function audioCleanAuthor(entry) {
    var a = String(entry.author || "").trim();
    if (!a || norm(a) === norm(entry.channel)) return "";
    if (/free listening|immersive|narrated|audio ?books?|listening|reading hub|learn (&|and) listen|libri ?vox|greatest audio|the ?audio|hub$|library$|channel$|audio|book ?(club|hub|world|zone|library|house)|story ?(time|hub|world)|read ?aloud|voice ?(over|book)/i.test(a)) return "";
    return a;
  }
  function audioCleanTitle(title) {
    var t = String(title || "")
      .replace(/^\s*[\[\(\{]?\s*(audio ?book|e-?book|book)\s*[\]\)\}]\s*/i, "")
      .replace(/\s*(…|\.\.\.)\s*$/, "")
      .replace(/\.(pdf|epub|mobi)\s*$/i, "")
      .replace(/\b(z-?lib(\.org)?|oceanofpdf(\.com)?|pdfdrive(\.com)?|dokumen\.pub|annas?-?archive)\b/gi, " ")
      .replace(/^\s*(no ads!?\s*)?(audio ?book\s*[-:\u2013]\s*)/i, "")
      .replace(/[,\-\u2013]\s*narrated by\s+.*$/i, "")
      .replace(/\s*&\s*/g, " and ")
      .trim();
    // Hyphenated slug titles ("The-Laws-of-Human-Nature-by-Robert-
    // Greene") clean to the spaced form so BoiGroup.titleKey sees
    // the same by-author tail as the book card. Spaced dashes
    // ("Title - Subtitle") are left alone.
    for (var hy = 0; hy < 8; hy++) {
      var expanded = t.replace(/([^\s\-–—])[-–—]([^\s\-–—])/g, "$1 $2");
      if (expanded === t) break;
      t = expanded;
    }
    t = t.replace(/\s+/g, " ").trim();
    /* YouTube-style registry titles carry format metadata after a
       pipe: "Rich Dad Poor Dad – Robert T. Kiyosaki | বাংলা
       অডিওবুক", "Rich Dad Poor Dad | Full Bangla Audio Book",
       "Rich Dad Poor Dad Bangla Audiobook | Episode 1". titleKey
       does not split on "|", so those words entered the key and
       each variant injected its own card beside the grouped book
       card that already had শুনুন (live 27 Dec 2026, 5 cards).
       Drop pipe segments that are only format/language/episode
       metadata; a real subtitle segment stays, rejoined with a
       dash so titleKey treats it as a subtitle. "Part 2" is NOT
       metadata: a book part stays a separate card. */
    if (t.indexOf("|") !== -1) {
      var META_WORDS = { full: 1, bangla: 1, bengali: 1, english: 1,
        audio: 1, book: 1, audiobook: 1, episode: 1, ep: 1,
        chapter: 1, part: 0, in: 1, telugu: 1, tamil: 1,
        malayalam: 1, kannada: 1, marathi: 1, gujarati: 1,
        punjabi: 1, hindi: 1, urdu: 1, arabic: 1,
        "বাংলা": 1, "ইংরেজি": 1,
        "অডিওবুক": 1, "অডিও": 1, "পর্ব": 1 };
      var segs = t.split("|").map(function (x) { return x.trim(); })
        .filter(Boolean);
      var keptSegs = segs.filter(function (seg) {
        var ws = seg.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
        if (!ws.length) return false;
        var meta = ws.every(function (w) {
          return META_WORDS[w] === 1 || /^[0-9০-৯]+$/.test(w);
        });
        return !(meta && ws.some(function (w) {
          return w === "audio" || w === "audiobook" ||
            w === "অডিওবুক" || w === "অডিও" ||
            w === "episode" || w === "ep" || w === "chapter" ||
            w === "পর্ব";
        }));
      });
      if (keptSegs.length) t = keptSegs.join(" - ");
    }
    /* Same metadata without a pipe, as a trailing phrase, repeated:
       "... Full Bangla Audio Book", "... Bangla Audiobook",
       "... বাংলা অডিওবুক", "... Episode 1". Never strip the whole
       title, and never a bare trailing "book". */
    for (var round = 0; round < 4; round++) {
      var before = t;
      t = t.replace(/,\s*with\b[^,]*\b(voice|audio|hd|clear)\b.*$/i, "")
           .replace(/[\s\-–—|,:]+(with\s+)?(crystal\s+clear\s+)?(hd\s+|clear\s+|human\s+|ai\s+)?voice\b.*$/i, "")
           .replace(/[\s\-–—|,:]+no\s+ads!?\s*$/i, "")
           .replace(/[\s\-–—|,:]+(episode|ep|chapter|পর্ব)\s*[-#:]?\s*[0-9০-৯]+\s*$/i, "")
           .replace(/[\s\-–—|,:]+(full\s+)?(bangla|bengali|english|বাংলা|ইংরেজি)?\s*(audio\s*book|audiobook|অডিওবুক|অডিও)(\s+(full|bangla|bengali|english|বাংলা|ইংরেজি))?\s*$/i, "")
           /* "… Full Audiobook In English", "… Audiobook in",
              "… book in telugu": language/format tail with "in",
              repeated rounds peel "book in telugu" then nothing. */
           .replace(/[\s\-–—|,:]+(full\s+)?(audio\s*book|audiobook|book|e-?book)?\s*in\s+(telugu|tamil|malayalam|kannada|marathi|gujarati|punjabi|hindi|urdu|arabic|english|bangla|bengali)\s*$/i, "")
           .replace(/[\s\-–—|,:]+(full\s+)?(audio\s*book|audiobook)\s+in\s*$/i, "")
           .replace(/\s*(…|\.\.\.)\s*$/, "")
           .trim();
      if (t === before || !t) { t = before; break; }
    }
    return t.replace(/^(full\s+)?(audio ?book|e-?book)\s*[-:–—]?\s+/i, "")
      .replace(/[\s\-–—:,]+(full\s+)?(audio ?book|e-?book|pdf|epub|mobi)\s*$/i, "")
      .replace(/[\s\-–—]+$/, "").trim();
  }
  /* An audio card injected by an earlier pass (or older cached
     audio.js) must not survive beside the book card it duplicates,
     even when the book card already has শুনুন. */
  function removeDuplicateAudioCards(results) {
    if (!window.BoiGroup) return;
    var bookCards = Array.prototype.slice.call(
      results.querySelectorAll(".book:not([data-ba-audio])"));
    if (!bookCards.length) return;
    results.querySelectorAll("[data-ba-audio]").forEach(function (div) {
      var nameEl = div.querySelector(".name");
      var pathEl = div.querySelector(".path");
      var pseudo = {
        title: div.getAttribute("data-ba-title") ||
          (nameEl ? nameEl.textContent.replace(/\s*(অডিও|Audio)\b.*$/, "").trim() : ""),
        author: div.getAttribute("data-ba-author") ||
          (pathEl ? pathEl.textContent.split("·")[0].trim() : ""),
        channel: ""
      };
      if (!pseudo.title) return;
      var dup = bookCards.some(function (cardEl) {
        return audioMatchesCard(pseudo, cardEl);
      });
      if (dup) div.remove();
    });
    results.dataset.baAudioCount = String(
      results.querySelectorAll("[data-ba-audio]").length);
  }
  function injectAudioOnly(results) {
    var query = norm(results.dataset.bookQuery);
    if (!query || query.length < 2) return;
    removeDuplicateAudioCards(results);
    /* Already injected for this query and still in the DOM: the
       MutationObserver + 1s interval would otherwise rescan all
       10k entries and re-query the DOM on every tick. */
    if (results.dataset.baAudioQuery === query &&
        results.querySelectorAll("[data-ba-audio]").length ===
          (+results.dataset.baAudioCount || 0)) return;
    // Collect candidates first, then group: same book from several
    // channels (Pride and Prejudice x3) is ONE card with an
    // "N audio" chip, best entry kept for শুনুন.
    var cands = [];
    audioCandidatesForQuery(query).forEach(function (entry) {
      if (entry.matched_name) return;
      if (!audioQueryMatch(entry._baNormTitle, entry._baNormAuthor, query)) return;
      cands.push(entry);
    });
    /* Canonical grouping + one kept entry per language slot.
       Summary, volume and a clearly different author stay separate
       groups; Bangla transliteration merges with the Latin title.
       Suppressed extras are never counted or offered. Primary card
       entry prefers the UI language, then Bangla, then English. */
    var groups = window.BoiGroup
      ? limitAudioVariants(cands)
      : cands.map(function (entry) {
          return { rows: [entry],
            kept: [{ lang: audioLanguage(entry), entry: entry,
                     suppressed: [] }],
            best: entry, suppressed: [] };
        });
    groups.forEach(function (g) {
      var uiLang = curLangIsEn() ? "en" : "bn";
      var primary = g.kept.filter(function (k) {
        return k.lang === uiLang;
      })[0] || g.kept[0];
      g.best = primary ? primary.entry : g.rows[0];
    });
    var injected = 0;
    groups.forEach(function (g) {
      if (injected >= 60) return;
      var entry = g.best;
      if (window.BoiGroup) {
        var dupCard = false;
        results.querySelectorAll(".book:not([data-ba-audio])").forEach(function (cardEl) {
          if (dupCard) return;
          /* Every variant identity on the grouped card counts, not
             only its best row. If it already has শুনুন, still a
             duplicate: skip injection, never a second card. */
          if (g.rows.some(function (row) {
                return audioMatchesCard(row, cardEl);
              })) {
            dupCard = true;
            if (!cardEl.querySelector(".ba-listen-btn")) {
              var acts = cardEl.querySelector(".actions");
              if (!acts) {
                acts = document.createElement("div");
                acts.className = "actions";
                cardEl.appendChild(acts);
              }
              appendListenChoices(acts, g.kept);
            }
          }
        });
        if (dupCard) return;
      }
      var ek = entryKey(entry);
      if (Array.prototype.some.call(results.querySelectorAll("[data-ba-audio]"),
          function (el) { return el.getAttribute("data-ba-audio") === ek; })) return;
      var div = document.createElement("div");
      div.className = "book";
      div.setAttribute("data-ba-audio", entryKey(entry));
      div.setAttribute("data-ba-title", entry.title || "");
      div.setAttribute("data-ba-author", audioCleanAuthor(entry) || "");
      var cover = document.createElement("div");
      cover.className = "cover";
      if (coverUrl(entry)) {
        var img = document.createElement("img");
        img.src = coverUrl(entry);
        img.alt = ""; img.loading = "lazy"; img.decoding = "async";
        img.onerror = function () { cover.textContent = "🎧"; };
        cover.appendChild(img);
      } else { cover.textContent = "🎧"; }
      var info = document.createElement("div");
      info.className = "info";
      var nm = document.createElement("div");
      nm.className = "name";
      nm.textContent = entry.title;
      var badge = document.createElement("span");
      badge.className = "ba-audio-badge";
      badge.textContent = L("অডিও","Audio");
      nm.appendChild(document.createTextNode(" "));
      nm.appendChild(badge);
      if (g.kept.length > 1) {
        var copies = document.createElement("span");
        copies.className = "fmt copy-chip";
        copies.textContent = bnFmt(g.kept.length) + L("টি অডিও", " audio");
        nm.appendChild(copies);
      }
      var pt = document.createElement("div");
      pt.className = "path";
      pt.textContent = entry.author + " · " + entry.channel;
      info.appendChild(nm); info.appendChild(pt);
      paintListenCount(info, entry, null);
      var actions = document.createElement("div");
      actions.className = "actions";
      appendListenChoices(actions, g.kept);
      actions.appendChild(laterButton(entry));
      div.appendChild(cover); div.appendChild(info); div.appendChild(actions);
      results.appendChild(div);
      injected++;
      // Never overwrite #status itself, which owns retry and request controls.
      var message = document.getElementById("searchMessage");
      if (message && window.searchMessage && window.searchMessage.requestTitle) {
        message.textContent = L("অডিওবুক পাওয়া গেছে","Audiobook found");
      }
    });
    results.dataset.baAudioQuery = query;
    results.dataset.baAudioCount = String(
      results.querySelectorAll("[data-ba-audio]").length);
  }
  try {
    window.__baAudioDedupe = { audioCleanTitle: audioCleanTitle,
      audioCleanAuthor: audioCleanAuthor,
      audioMatchesIdentity: audioMatchesIdentity,
      audioSkeleton: audioSkeleton,
      cardIdentities: cardIdentities,
      audioLanguage: audioLanguage,
      audioIsOwn: audioIsOwn,
      audioCompleteness: audioCompleteness,
      audioDurationSec: audioDurationSec,
      audioScore: audioScore,
      compareAudio: compareAudio,
      bestAudioPerLanguage: bestAudioPerLanguage,
      limitAudioVariants: limitAudioVariants,
      audioSameBook: audioSameBook,
      audioAuthorNear: audioAuthorNear };
  } catch (e) {}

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
  /* ---------- Dynamic homepage filters (2026-12-13) ----------
     Owner request: the old "সব বই" tab becomes the audio option
     ("অডিও বই" / "Audio Books", language-aware); "সব বই" moves to the
     মোট বই KPI. Every KPI tile is clickable and dynamic:
       মোট বই -> all books, PDF/EPUB/MOBI -> that format only,
       মোট লেখক -> writers browse panel.
     Reuses the site's own showAllBooks() view and its format chips,
     so rendering, reader, download and counts stay the site's own.
     Audio list renders in 60-card chunks from the lazy registry. */
  var audioShown = 0, audioPool = [], audioEntries = [], audioQuery = "", audioFmt = "all";
  var AUDIO_PAGE = 60;
  function curLangIsEn() {
    try { return localStorage.getItem("boiAranyaLang") === "en"; }
    catch (e) { return false; }
  }
  function L(bn, en) { return curLangIsEn() ? en : bn; }
  function bnFmt(n) { return curLangIsEn() ? String(n) : bnNum(n); }

  function exitAudioView() {
    var main = document.querySelector("main");
    if (main) main.classList.remove("ba-audio-mode");
    var tab = document.getElementById("tabAll");
    if (tab) tab.classList.remove("active");
  }
  function setAllHeading(bn, en) {
    var h = document.querySelector("#allView .all-head h3 span[data-bn]");
    if (!h) return;
    h.setAttribute("data-bn", bn);
    h.setAttribute("data-en", en);
    h.textContent = L(bn, en);
  }
  /* Open the site's all-books view, then pick its own format chip.
     Chips render after /api/all loads, so poll briefly for them. */
  function openAllFiltered(fmt) {
    exitAudioView();
    if (fmt === "all") setAllHeading("📚 সব বই", "📚 All books");
    else setAllHeading("📚 " + fmt + " বই", "📚 " + fmt + " books");
    if (typeof window.showAllBooks === "function") window.showAllBooks();
    var want = fmt === "all" ? ["সব", "All"] : [fmt];
    var tries = 0;
    (function pick() {
      var chips = document.querySelectorAll("#allFmtRow .catbrowse-fmt");
      for (var i = 0; i < chips.length; i++) {
        if (want.indexOf(chips[i].textContent.trim()) >= 0) {
          if (!chips[i].classList.contains("on")) chips[i].click();
          return;
        }
      }
      if (++tries < 150) setTimeout(pick, 100);
    })();
    try { if (window.gtag) gtag("event", "kpi_filter", { format: fmt }); } catch (e) {}
  }
  function openWriters() {
    exitAudioView();
    var main = document.querySelector("main");
    if (main) {
      main.classList.remove("all-mode");
      main.classList.remove("shelf-mode");
    }
    if (typeof window.showBrowse === "function") window.showBrowse("writer");
    var panel = document.getElementById("panelWriter");
    if (panel) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    try { if (window.gtag) gtag("event", "kpi_filter", { format: "writers" }); } catch (e) {}
  }

  function buildAudioView() {
    var view = document.getElementById("baAudioView");
    if (view) return view;
    var style = document.createElement("style");
    style.textContent =
      "main.ba-audio-mode>*:not(#baAudioView){display:none!important}" +
      "#baAudioView{max-width:760px;margin:26px auto 0;text-align:left;display:none}" +
      "main.ba-audio-mode #baAudioView{display:block}" +
      "#baAudioStatus{color:var(--muted,#5c6b58);text-align:center;margin:10px 0}" +
      "#baAudioSearch{width:100%;box-sizing:border-box;padding:11px 14px;border:1.5px solid var(--border,#d8e2d2);border-radius:12px;font:inherit;background:var(--card,#fff);color:var(--ink,#22301f);margin-bottom:12px}" +
      "#baAudioFmtRow{display:flex;flex-wrap:wrap;gap:8px;margin:2px 0 12px}" +
      "#baAudioFmtRow .ba-audio-fmt{cursor:pointer}" +
      "#baAudioMore{display:block;margin:14px auto;background:var(--card,#fff);color:var(--accent,#2e7d32);border:1.5px solid var(--accent,#2e7d32);border-radius:999px;padding:9px 22px;font:inherit;font-weight:600;cursor:pointer}" +
      "#baAudioList .actions{flex-wrap:wrap;align-items:stretch}" +
      "#baAudioList .actions>*{flex:1 1 42%;display:inline-flex;align-items:center;justify-content:center;min-height:42px;height:42px;line-height:1.2;text-align:center;box-sizing:border-box}"+
      "#baAudioList .actions>.dl-formats{flex:1 1 100%;display:flex;flex-direction:row;gap:6px;min-height:0;height:auto}" +
      "#baAudioList .ba-listen-btn{padding:9px 14px}" +
      ".stat-tile.ba-kpi{cursor:pointer;transition:transform .15s ease,border-color .15s ease,box-shadow .15s ease,background .15s ease}" +
      ".stat-tile.ba-kpi:hover,.stat-tile.ba-kpi:focus-visible{border-color:var(--accent,#2e7d32)!important;transform:translateY(-3px);box-shadow:0 8px 20px rgba(46,125,50,.22);background:rgba(46,125,50,.07);outline:none}" +
      ".stat-tile.ba-kpi:active{transform:translateY(-1px);box-shadow:0 3px 10px rgba(46,125,50,.2)}";
    document.head.appendChild(style);
    view = document.createElement("section");
    view.id = "baAudioView";
    view.innerHTML =
      '<div class="all-head"><h3><span id="baAudioTitle"></span> ' +
      '<span id="baAudioCount"></span></h3>' +
      '<button class="all-back" type="button" id="baAudioBack"></button></div>' +
      '<input id="baAudioSearch" type="search">' +
      '<div id="baAudioFmtRow" role="group"></div>' +
      '<p id="baAudioStatus"></p><div id="baAudioList"></div>' +
      '<button id="baAudioMore" type="button" style="display:none"></button>';
    var main = document.querySelector("main");
    var allView = document.getElementById("allView");
    if (main && allView && allView.parentNode === main) {
      main.insertBefore(view, allView.nextSibling);
    } else if (main) { main.appendChild(view); }
    view.querySelector("#baAudioBack").addEventListener("click", function () {
      exitAudioView();
      window.scrollTo(0, 0);
    });
    view.querySelector("#baAudioMore").addEventListener("click", renderAudioChunk);
    var search = view.querySelector("#baAudioSearch");
    search.addEventListener("input", function () {
      audioQuery = norm(search.value);
      applyAudioFilter();
    });
    return view;
  }
  /* Format of a matched library book from its filename extension.
     Matched without extension -> "unknown" (shows under সব only);
     no matched book -> "audio" (শুধু অডিও). */
  function entryFormat(e) {
    if (!e.matched_name) return "audio";
    var m = /\.(pdf|epub|mobi)$/i.exec(e.matched_name);
    return m ? m[1].toUpperCase() : "unknown";
  }
  var AUDIO_FMTS = [
    ["all", "সব", "All"], ["PDF", "PDF", "PDF"], ["EPUB", "EPUB", "EPUB"],
    ["MOBI", "MOBI", "MOBI"], ["audio", "শুধু অডিও", "Audio only"]
  ];
  function paintAudioChips() {
    var row = document.getElementById("baAudioFmtRow");
    if (!row) return;
    var counts = { all: 0, PDF: 0, EPUB: 0, MOBI: 0, audio: 0 };
    if (registry) registry.forEach(function (e) {
      counts.all++;
      var f = entryFormat(e);
      if (counts[f] != null) counts[f]++;
    });
    row.innerHTML = "";
    AUDIO_FMTS.forEach(function (pair) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "catbrowse-fmt ba-audio-fmt" + (audioFmt === pair[0] ? " on" : "");
      b.setAttribute("aria-pressed", audioFmt === pair[0] ? "true" : "false");
      b.textContent = L(pair[1], pair[2]) + " (" + bnFmt(counts[pair[0]]) + ")";
      b.addEventListener("click", function () {
        audioFmt = pair[0];
        applyAudioFilter();
        try { if (window.gtag) gtag("event", "audio_format_filter", { format: audioFmt }); } catch (e) {}
      });
      row.appendChild(b);
    });
  }
  function paintAudioTexts() {
    var title = document.getElementById("baAudioTitle");
    if (title) title.textContent = "🎧 " + L("অডিও বই", "Audio Books");
    var back = document.getElementById("baAudioBack");
    if (back) back.textContent = L("← ফিরে যান", "← Back");
    var search = document.getElementById("baAudioSearch");
    if (search) search.placeholder = L("অডিও বই বা লেখক খুঁজুন…", "Search audio books or authors…");
    var count = document.getElementById("baAudioCount");
    var keptAudio = audioEntries.reduce(function (sum, e) {
      return sum + (e.kept ? e.kept.length : 1);
    }, 0);
    if (count && registry) count.textContent = audioEntries.length === keptAudio
      ? "(" + bnFmt(keptAudio) + ")"
      : "(" + bnFmt(audioEntries.length) + L(" টি বই · ", " books · ") +
        bnFmt(keptAudio) + L(" টি অডিও", " audio") + ")";
    paintAudioChips();
    paintAudioMore();
    document.querySelectorAll("#baAudioList .ba-read-btn,#baAudioList .ba-dl-btn")
      .forEach(function (b) {
        if (!b.getAttribute("data-loading")) {
          b.textContent = curLangIsEn() ?
            b.getAttribute("data-en") : b.getAttribute("data-bn");
        }
      });
  }
  function paintAudioMore() {
    var more = document.getElementById("baAudioMore");
    if (!more) return;
    if (audioShown < audioEntries.length) {
      more.style.display = "block";
      more.textContent = L("আরও দেখুন", "Show more") +
        " (" + bnFmt(audioEntries.length - audioShown) + ")";
    } else { more.style.display = "none"; }
  }
function groupAudioEntries(pool) {
    if (!window.BoiGroup) {
      return pool.map(function (e) {
        return { best: e, rows: [e], copyCount: 1, extraCopies: 0,
                 formats: [], formatList: [], coverRow: e };
      });
    }
    return window.BoiGroup.groupRows(pool, {
      title: function (e) { return audioCleanTitle(e.title); },
      author: function (e) { return audioCleanAuthor(e); },
      format: function (e) {
        var f = entryFormat(e);
        return (f === "PDF" || f === "EPUB" || f === "MOBI") ? f : "";
      },
      cover: function (e) { return coverUrl(e) || ""; },
      missingAuthor: "title",
      language: function (e) {
        return window.BoiGroup.languageKey(
          e.matched_name || e.title, "", e.language || e.lang);
      },
      edition: function (e) {
        return window.BoiGroup.editionKey(e.matched_name || e.title);
      },
      rank: function (e) {
        return audioScore(e) +
               window.BoiGroup.formatRank(entryFormat(e));
      }
    }).map(function (entry) {
      /* Audio tab: same one-per-language limit. Preserve the best
         matched library row for পড়ুন/ডাউনলোড even when the kept
         audio row itself has no matched copy. */
      var matched = entry.rows.filter(function (e) {
        return e.matched_name;
      });
      if (matched.length) entry._readRow = matched[0];
      var kept = bestAudioPerLanguage(entry.rows);
      entry.kept = kept;
      entry.suppressedCount = entry.rows.length - kept.length;
      entry.rows = kept.map(function (k) { return k.entry; });
      entry.copyCount = kept.length;
      entry.best = entry.rows[0] || entry.best;
      return entry;
    });
  }
function audioReadEntry(entry) {
    // Best matched copy for পড়ুন/ডাউনলোড: EPUB > PDF > MOBI.
    if (entry._readRow) return entry._readRow;
    var matched = entry.rows.filter(function (e) { return e.matched_name; });
    if (!matched.length) return null;
    return matched.slice().sort(function (a, b) {
      return window.BoiGroup
        ? window.BoiGroup.formatRank(entryFormat(a)) -
          window.BoiGroup.formatRank(entryFormat(b))
        : 0;
    })[0];
  }
  function applyAudioFilter() {
    if (!registry) return;
    audioPool = registry.filter(function (e) {
      if (audioFmt !== "all" && entryFormat(e) !== audioFmt) return false;
      if (!audioQuery) return true;
      return audioQueryMatch(norm(e.title), norm(e.author), audioQuery) ||
        (audioQuery.length < 3
          ? hasToken(norm(e.channel), audioQuery)
          : norm(e.channel).indexOf(audioQuery) >= 0);
    });
    audioEntries = groupAudioEntries(audioPool);
    audioShown = 0;
    var list = document.getElementById("baAudioList");
    if (list) list.innerHTML = "";
    var status = document.getElementById("baAudioStatus");
    if (status) {
      status.textContent = audioPool.length ? "" :
        L("কোনো অডিও বই পাওয়া যায়নি।", "No audio books found.");
    }
    paintAudioTexts();
    renderAudioChunk();
  }
  /* Matched library book -> site record (read/dl URLs) via the site's
     own /api/search, resolved lazily on first পড়ুন/ডাউনলোড click and
     cached on the entry. Avoids the heavy /api/all catalogue. The
     reader itself is the site's openReader(), so reading, counts,
     shelf and download-block rules stay the site's own. */
  function stripExt(name) {
    return String(name || "").replace(/\.(pdf|epub|mobi)$/i, "");
  }
  function pickRecord(entry, results) {
    if (!results || !results.length) return null;
    var mn = norm(entry.matched_name), ms = norm(stripExt(entry.matched_name));
    var i, r;
    for (i = 0; i < results.length; i++) {
      if (norm(results[i].name) === mn) return results[i];
    }
    for (i = 0; i < results.length; i++) {
      if (norm(stripExt(results[i].name)) === ms) return results[i];
    }
    var t = norm(entry.title), a = norm(entry.author);
    for (i = 0; i < results.length; i++) {
      r = results[i];
      if (t && (norm(r.name) === t || norm(r.name).indexOf(t + " ") === 0) &&
          (!a || norm(r.name).indexOf(a) >= 0 ||
           norm(r.folder).indexOf(a) >= 0)) return r;
    }
    return null;
  }
  function resolveMatched(entry) {
    if (entry._baRec) return Promise.resolve(entry._baRec);
    if (entry._baRecLoading) return entry._baRecLoading;
    var queries = [];
    [stripExt(entry.matched_name), entry.title].forEach(function (q) {
      q = String(q || "").trim();
      if (q && queries.indexOf(q) < 0) queries.push(q);
    });
    function attempt(idx) {
      if (idx >= queries.length) return Promise.resolve(null);
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var kill = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
      return fetch("/api/search?q=" + encodeURIComponent(queries[idx]),
        { signal: ctl ? ctl.signal : undefined })
        .then(function (r) { if (kill) clearTimeout(kill); return r; })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          var rec = pickRecord(entry, d && d.results);
          if (rec && d && d.results) {
            // Reader fallback copies: same title stem, same
            // language folder/marker, best format first.
            var stem = norm(stripExt(rec.name));
            var langOf = function (r) {
              return window.BoiGroup
                ? window.BoiGroup.languageKey(r.name, r.folder, r.lang || r.language)
                : "";
            };
            var recLang = langOf(rec);
            rec._baCopies = d.results.filter(function (r) {
              return (r.read || r.dl) &&
                norm(stripExt(r.name)).indexOf(stem.split(" - ")[0]) !== -1 &&
                (!recLang || !langOf(r) || langOf(r) === recLang);
            }).sort(function (a, b) {
              var rank = function (r) {
                var f = entryFormat({ matched_name: r.name });
                return f === "EPUB" ? 0 : f === "PDF" ? 1 : f === "MOBI" ? 2 : 3;
              };
              return rank(a) - rank(b);
            }).map(function (r) {
              return { name: r.name, url: r.read || r.dl, folder: r.folder || "" };
            });
          }
          return rec || attempt(idx + 1);
        })
        .catch(function () { return attempt(idx + 1); });
    }
    entry._baRecLoading = attempt(0).then(function (rec) {
      entry._baRecLoading = null;
      if (rec) entry._baRec = rec;
      return rec;
    });
    return entry._baRecLoading;
  }
  function busyBtn(btn, labelBn, labelEn, work) {
    var old = btn.textContent;
    btn.setAttribute("data-loading", "1");
    btn.textContent = L("অপেক্ষা করুন…", "Please wait…");
    btn.style.pointerEvents = "none";
    return work().then(function (ok) {
      btn.removeAttribute("data-loading");
      btn.style.pointerEvents = "";
      if (ok !== "keep") {
        btn.textContent = ok ? L(labelBn, labelEn) :
          L("পাওয়া যায়নি", "Not found");
      }
      if (!ok) {
        setTimeout(function () { btn.textContent = L(labelBn, labelEn); }, 2500);
      }
      return ok;
    }).catch(function () {
      btn.removeAttribute("data-loading");
      btn.style.pointerEvents = "";
      btn.textContent = old;
      return false;
    });
  }
  function readButton(entry) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "read ba-read-btn";
    btn.setAttribute("data-bn", "পড়ুন");
    btn.setAttribute("data-en", "Read");
    btn.textContent = L("পড়ুন", "Read");
    btn.addEventListener("click", function () {
      busyBtn(btn, "পড়ুন", "Read", function () {
        return resolveMatched(entry).then(function (rec) {
          if (!rec || !(rec.read || rec.dl) ||
              typeof window.openReader !== "function") return false;
          window.openReader(rec.name, rec.read || rec.dl,
            { folder: rec.folder, copies: rec._baCopies || [] });
          return true;
        });
      });
    });
    return btn;
  }
  function downloadButton(entry) {
    var a = document.createElement("a");
    a.className = "dl ba-dl-btn";
    a.href = "#";
    var dlFmt = entryFormat(entry);
    if (["PDF","EPUB","MOBI"].indexOf(dlFmt) === -1) dlFmt = "";
    var dlLabelBn = "ডাউনলোড" + (dlFmt ? " " + dlFmt : "");
    var dlLabelEn = "Download" + (dlFmt ? " " + dlFmt : "");
    a.setAttribute("data-bn", dlLabelBn);
    a.setAttribute("data-en", dlLabelEn);
    a.textContent = L(dlLabelBn, dlLabelEn);
    a.addEventListener("click", function (ev) {
      ev.preventDefault();
      busyBtn(a, dlLabelBn, dlLabelEn, function () {
        return resolveMatched(entry).then(function (rec) {
          if (!rec || !rec.dl) return false;
          try {
            if (typeof window.dlBlockedForBook === "function" &&
                window.dlBlockedForBook(rec)) {
              a.textContent = L("ডাউনলোড বন্ধ আছে", "Downloads are off");
              a.removeAttribute("href");
              a.setAttribute("aria-disabled", "true");
              return "keep";
            }
          } catch (e) {}
          track("download_book", { book_name: rec.name });
          if (typeof window.baGateDownload === "function") {
            if (window.baGateToken && !window.baGateToken() &&
                window.baGatePrompt) {
              window.baGatePrompt({ type: "dl", url: rec.dl, name: rec.name });
            } else {
              window.baGateDownload(rec.dl, rec.name);
            }
          } else {
            window.open(rec.dl, "_blank", "noopener");
          }
          return true;
        });
      });
    });
    return a;
  }
  function renderAudioChunk() {
    var list = document.getElementById("baAudioList");
    if (!list) return;
    var end = Math.min(audioShown + AUDIO_PAGE, audioEntries.length);
    for (var i = audioShown; i < end; i++) {
      (function (entry) {
        var best = entry.best;              // শুনুন target
        var readEntry = audioReadEntry(entry); // পড়ুন/ডাউনলোড target
        var row = document.createElement("div");
        row.className = "all-row";
        row.dataset.baTitle = best.title || "";
        row.dataset.baAuthor = audioCleanAuthor(best) || "";
        var cover = document.createElement("div");
        cover.className = "cover";
        var coverEntry = entry.rows.filter(function (e) { return coverUrl(e); })[0] || best;
        if (coverUrl(coverEntry)) {
          var img = document.createElement("img");
          img.src = coverUrl(coverEntry);
          img.alt = "";
          img.loading = "lazy";
          img.decoding = "async";
          img.onerror = function () { cover.textContent = "🎧"; };
          cover.appendChild(img);
        } else { cover.textContent = "🎧"; }
        var info = document.createElement("div");
        info.className = "info";
        var nm = document.createElement("div");
        nm.className = "name";
        nm.textContent = String(best.title || "")
          .replace(/\(\s*(bangla|bengali|বাংলা)\s+[0-9০-৯]+\s*\)/gi, "($1)")
          .replace(/\(\s*(bangla|bengali|বাংলা)\s*\)\s*[0-9০-৯]+(?=$|[\s\-–—])/gi, "($1)") +
          (entry.lang === "bn" && !/bangla|bengali|বাংলা/i.test(best.title) &&
           !/[\u0980-\u09FF]/.test(best.title) ? " (Bangla)" : "");
        var badge = document.createElement("span");
        badge.className = "ba-audio-badge";
        badge.textContent = readEntry
          ? L("বই + অডিও", "Book + audio") +
            (entry.formatList.length ? " · " + entry.formatList.join("/") : "")
          : L("অডিও", "Audio");
        nm.appendChild(document.createTextNode(" "));
        nm.appendChild(badge);
        if (entry.copyCount > 1) {
          var copies = document.createElement("span");
          copies.className = "fmt copy-chip";
          copies.textContent = bnFmt(entry.copyCount) + L("টি অডিও", " audio");
          nm.appendChild(copies);
        }
        var pt = document.createElement("div");
        pt.className = "path";
        pt.textContent = best.author + " · " + best.channel;
        info.appendChild(nm); info.appendChild(pt);
        paintListenCount(info, best, null);
        var actions = document.createElement("div");
        actions.className = "actions";
        if (readEntry) {
          actions.appendChild(readButton(readEntry));
          actions.appendChild(downloadButton(readEntry));
        }
        if (entry.kept && entry.kept.length) {
          appendListenChoices(actions, entry.kept);
        } else {
          actions.appendChild(listenButton(best));
        }
        actions.appendChild(laterButton(best));
        info.appendChild(actions);
        row.appendChild(cover); row.appendChild(info);
        list.appendChild(row);
      })(audioEntries[i]);
    }
    audioShown = end;
    paintAudioMore();
  }
  function showAudioBooks() {
    buildAudioView();
    var main = document.querySelector("main");
    if (!main) return;
    main.classList.remove("all-mode", "shelf-mode", "author-mode");
    main.classList.add("ba-audio-mode");
    ["tabTotal", "tabCat", "tabWriter", "tabShelf"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.classList.remove("active");
    });
    var tab = document.getElementById("tabAll");
    if (tab) tab.classList.add("active");
    window.scrollTo(0, 0);
    paintAudioTexts();
    var status = document.getElementById("baAudioStatus");
    if (!registry && status) {
      status.textContent = L("অডিও বইয়ের তালিকা আসছে…", "Loading audio books…");
    }
    loadRegistry().then(function () {
      /* Matched library books first, then the rest; stable within. */
      registry.sort(function (a, b) {
        return (b.matched_name ? 1 : 0) - (a.matched_name ? 1 : 0);
      });
      applyAudioFilter();
      paintTabLabel();
    });
    try { if (window.gtag) gtag("event", "view_audio_books", {}); } catch (e) {}
  }
  function paintTabLabel() {
    var tab = document.getElementById("tabAll");
    if (!tab) return;
    var span = tab.querySelector("span") || tab;
    var cached = 0;
    try { cached = parseInt(localStorage.getItem("baAudioCountV2") || "0", 10) || 0; } catch (e) {}
    if (registry) { try { localStorage.setItem("baAudioCountV2", String(registry.length)); } catch (e) {} }
    var n = registry ? registry.length : cached;
    var count = n ? " (" + bnFmt(n) + ")" : "";
    span.setAttribute("data-bn", "🎧 অডিও বই" + (n && !curLangIsEn() ? count : ""));
    span.setAttribute("data-en", "🎧 Audio Books" + (n && curLangIsEn() ? count : ""));
    span.textContent = "🎧 " + L("অডিও বই", "Audio Books") + count;
  }
  /* Site-wide hover polish (2026-12-13): beautiful hover everywhere.
     Transform/shadow/border/background only, no layout shift. Hover
     effects only on real hover devices; focus-visible for keyboard;
     reduced-motion respected. Chat button hover only, never moved. */
  function injectHoverStyle() {
    if (document.getElementById("baHoverStyle")) return;
    var ks = document.createElement("style");
    ks.id = "baHoverStyle";
    ks.textContent =
      /* smooth transitions everywhere interactive */
      ".tab-btn,.chip,.catbrowse-fmt,.stat-tile.ba-kpi,.lang-toggle,.acct-btn,#acctAvatarBtn,.acct-menu-item,.searchbox button,.book,.all-row,.comm-card,.rev-item,.catbrowse-card,.admin-stat,.book a.dl,.all-row a.dl,.book button.read,.all-row button.read,.ba-listen-btn,.tool-btn,.comm-btn,.all-back,#allMore,#baAudioMore,#baAudioSearch,.ba-audio-actions button,.ba-audio-actions a,footer a,.foot-mail,#chatBtn,#chatMenu button,#chatMenu a,#chatSend,#chatClose,.rbtn,.marks-btn,.marks-dot,.rev-star,.rev-more,.card-close-btn,.catbrowse-close,.catbrowse-crumb,.catbrowse-tab,#installBtn,#installClose,.shelf-row-btn,.shelf-card-btn,.author-link,.card-open-book,#noticeBar .nb-item a,#cordKnob,.catbrowse-filters select,.admin-row,.admin-user-row,.shelf-cont-row,.shelf-mark-row,.acct-continue-item,.marks-item,.bday-close,.searchbox input,#q,#writerFilter,#baAudioSearch{transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease,background-color .18s ease,color .18s ease,opacity .18s ease,filter .18s ease}" +
      ".book .cover img,.all-row .cover img{transition:transform .3s ease}" +
      ".stat-tile.ba-kpi{cursor:pointer}" +
      /* keyboard focus, same green language */
      ".tab-btn:focus-visible,.chip:focus-visible,.catbrowse-fmt:focus-visible,.stat-tile.ba-kpi:focus-visible,.lang-toggle:focus-visible,.acct-btn:focus-visible,.acct-menu-item:focus-visible,.searchbox button:focus-visible,.book a.dl:focus-visible,.all-row a.dl:focus-visible,.book button.read:focus-visible,.all-row button.read:focus-visible,.ba-listen-btn:focus-visible,.tool-btn:focus-visible,.comm-btn:focus-visible,.all-back:focus-visible,#allMore:focus-visible,#baAudioMore:focus-visible,.ba-audio-actions button:focus-visible,.ba-audio-actions a:focus-visible,footer a:focus-visible,#chatBtn:focus-visible,#chatSend:focus-visible,.rbtn:focus-visible,.marks-btn:focus-visible,.rev-star:focus-visible,.shelf-row-btn:focus-visible,.author-link:focus-visible,#cordKnob:focus-visible{outline:2px solid var(--accent,#2e5d33);outline-offset:2px}" +
      /* pressed feel (also on touch) */
      ".tab-btn:active,.chip:active,.catbrowse-fmt:active,.comm-btn:active,.all-back:active,.book a.dl:active,.all-row a.dl:active,.book button.read:active,.all-row button.read:active,.ba-listen-btn:active,.tool-btn:active,#allMore:active,#baAudioMore:active,.searchbox button:active,#chatSend:active,.lang-toggle:active,.acct-btn:active{transform:scale(.97)}" +
      ".stat-tile.ba-kpi:active{transform:translateY(-1px);box-shadow:0 3px 10px rgba(46,93,51,.2)}" +
      "@media (hover:hover) and (pointer:fine){" +
      /* KPI tiles */
      ".stat-tile.ba-kpi:hover{border-color:var(--accent,#2e5d33)!important;transform:translateY(-3px);box-shadow:0 8px 20px rgba(46,93,51,.22);background:var(--accent-soft,#e3edde)}" +
      /* nav tabs */
      ".tab-btn:hover{border-color:var(--accent);background:var(--accent-soft);color:var(--accent);transform:translateY(-2px);box-shadow:0 6px 14px rgba(46,93,51,.16)}" +
      ".tab-btn.active:hover{background:var(--accent);color:#fff;box-shadow:0 8px 18px rgba(46,93,51,.3)}" +
      /* category / author / popular chips + filter chips */
      ".chip:hover,.catbrowse-fmt:hover{border-color:var(--accent);background:var(--accent-soft);color:var(--accent);transform:translateY(-2px);box-shadow:0 6px 14px rgba(46,93,51,.16)}" +
      ".chip:hover .cnt{color:var(--accent)}" +
      ".catbrowse-fmt.on:hover{background:var(--accent);color:#fff;box-shadow:0 6px 14px rgba(46,93,51,.3)}" +
      /* book cards + rows: lift, shadow, cover zoom, title greens */
      ".book:hover,.all-row:hover{transform:translateY(-3px);border-color:var(--accent);box-shadow:0 12px 26px rgba(46,93,51,.18)}" +
      ".book:hover .cover img,.all-row:hover .cover img{transform:scale(1.08)}" +
      ".book:hover .cover,.all-row:hover .cover{border-color:var(--accent)}" +
      ".book:hover .name,.all-row:hover .name{color:var(--accent)}" +
      /* primary buttons: download / search / submit / back / install / chat send */
      ".book a.dl:hover,.all-row a.dl:hover,.comm-btn:hover,.all-back:hover,.searchbox button:not(.searchx-clear):hover,#installBtn:hover,#chatSend:not(:disabled):hover{opacity:1;filter:brightness(1.12) saturate(1.1);transform:translateY(-2px);box-shadow:0 8px 18px rgba(46,93,51,.32)}" +
      ".searchbox button.searchx-clear:hover{transform:scale(1.12)}" +
      /* outline buttons: read / listen / tools / more / player actions */
      ".book button.read:hover,.all-row button.read:hover,.ba-listen-btn:hover,#allMore:hover,#baAudioMore:hover,.ba-audio-actions button:hover,.ba-audio-actions a:hover{background:var(--accent);color:#fff;border-color:var(--accent);transform:translateY(-2px);box-shadow:0 8px 18px rgba(46,93,51,.28)}" +
      ".ba-audio-actions .primary:hover{filter:brightness(1.12)}" +
      ".tool-btn:hover{transform:translateY(-1px);box-shadow:0 4px 10px rgba(46,93,51,.18)}" +
      ".tool-btn.on:hover{background:var(--accent);color:#fff}" +
      /* header: language, login, avatar, account menu */
      ".lang-toggle:hover,.acct-btn:hover{border-color:var(--accent);color:var(--accent);background:var(--accent-soft);transform:translateY(-2px);box-shadow:0 6px 14px rgba(46,93,51,.18)}" +
      "#acctAvatarBtn:hover{border-color:var(--accent);transform:scale(1.07);box-shadow:0 4px 12px rgba(46,93,51,.3)}" +
      ".acct-menu-item:hover{background:var(--accent-soft);color:var(--accent);transform:translateX(3px)}" +
      /* search inputs glow */
      ".searchbox input:hover,#q:hover,#writerFilter:hover,#baAudioSearch:hover{border-color:var(--accent);box-shadow:0 0 0 3px rgba(46,93,51,.14)}" +
      ".searchbox:hover{filter:drop-shadow(0 6px 14px rgba(46,93,51,.12))}" +
      /* community / review cards, stars, more */
      ".comm-card:hover,.rev-item:hover{transform:translateY(-3px);border-color:var(--accent);box-shadow:0 12px 26px rgba(46,93,51,.16)}" +
      ".rev-star:hover{transform:scale(1.25) rotate(-6deg);color:#e8a13a}" +
      ".rev-more:hover{color:var(--accent)}" +
      /* shelf / continue / marks / admin rows */
      ".shelf-row-btn:hover .ci-title,.acct-continue-item:hover .ci-title{color:var(--accent);text-decoration:underline}" +
      ".shelf-cont-row:hover,.shelf-mark-row:hover,.marks-item:hover,.admin-user-row:hover{background:var(--accent-soft);border-radius:10px}" +
      ".admin-stat:hover{transform:translateY(-3px);border-color:var(--accent);box-shadow:0 8px 20px rgba(46,93,51,.2)}" +
      ".admin-row:hover{background:var(--accent-soft)}" +
      /* category browser */
      ".catbrowse-crumb:hover{color:var(--accent);transform:translateY(-1px)}" +
      ".catbrowse-close:hover,.card-close-btn:hover{transform:rotate(90deg) scale(1.1);color:var(--accent)}" +
      ".catbrowse-filters select:hover{border-color:var(--accent);box-shadow:0 0 0 3px rgba(46,93,51,.14)}" +
      /* reader bar + marks */
      ".rbtn:hover{background:rgba(238,243,234,.18);transform:translateY(-1px)}" +
      ".marks-btn:hover{transform:translateY(-1px)}" +
      ".marks-dot:hover{transform:scale(1.25);border-color:#fff}" +
      /* footer + ticker links */
      "footer a:hover,.foot-mail:hover{color:var(--accent);text-decoration:underline;text-underline-offset:3px}" +
      "#noticeBar .nb-item a:hover{text-decoration:underline;text-underline-offset:3px}" +
      ".author-link:hover,.card-open-book:hover{color:var(--accent)}" +
      /* chat: hover only, position untouched */
      "#chatBtn:hover{transform:scale(1.09) rotate(-4deg);box-shadow:0 10px 26px rgba(0,0,0,.42)}" +
      "#chatMenu button:hover,#chatMenu a:hover{color:var(--accent);transform:translateX(3px)}" +
      "#chatClose:hover{transform:rotate(90deg) scale(1.15)}" +
      "#installClose:hover{transform:rotate(90deg) scale(1.15);color:var(--accent)}" +
      ".bday-close:hover{border-color:var(--accent);color:var(--accent);background:var(--accent-soft);transform:translateY(-2px)}" +
      /* day/night cord knob: inline transform is JS-driven, so
         hover uses shadow/brightness only, never transform */
      "#cordKnob:hover{filter:brightness(1.12);box-shadow:0 5px 14px rgba(0,0,0,.42)}" +
      "}" +
      "@media (prefers-reduced-motion:reduce){" +
      ".tab-btn,.chip,.catbrowse-fmt,.stat-tile.ba-kpi,.lang-toggle,.acct-btn,#acctAvatarBtn,.acct-menu-item,.searchbox button,.book,.all-row,.comm-card,.rev-item,.catbrowse-card,.admin-stat,.book a.dl,.all-row a.dl,.book button.read,.all-row button.read,.ba-listen-btn,.tool-btn,.comm-btn,.all-back,#allMore,#baAudioMore,.ba-audio-actions button,.ba-audio-actions a,footer a,#chatBtn,#chatMenu button,#chatMenu a,#chatSend,.rbtn,.marks-btn,.marks-dot,.rev-star,.card-close-btn,.catbrowse-close,#installBtn,.shelf-row-btn,#cordKnob,.book .cover img,.all-row .cover img{transition:none!important}" +
      ".tab-btn:hover,.chip:hover,.catbrowse-fmt:hover,.stat-tile.ba-kpi:hover,.book:hover,.all-row:hover,.comm-card:hover,.rev-item:hover,.admin-stat:hover,#chatBtn:hover,#cordKnob:hover,.book:hover .cover img,.all-row:hover .cover img{transform:none!important}" +
      "}";
    document.head.appendChild(ks);
  }
  function setupDynamicFilters() {
    injectHoverStyle();
    var tab = document.getElementById("tabAll");
    if (tab && !tab.getAttribute("data-ba-audio-tab")) {
      tab.setAttribute("data-ba-audio-tab", "1");
      tab.removeAttribute("onclick");
      paintTabLabel();
      tab.addEventListener("click", showAudioBooks);
    }
    var kpis = [
      ["stTotal", function () { openAllFiltered("all"); }],
      ["stPdf", function () { openAllFiltered("PDF"); }],
      ["stEpub", function () { openAllFiltered("EPUB"); }],
      ["stMobi", function () { openAllFiltered("MOBI"); }],
      ["stWriters", openWriters]
    ];
    kpis.forEach(function (pair) {
      var b = document.getElementById(pair[0]);
      var tile = b && b.closest ? b.closest(".stat-tile") : null;
      if (!tile || tile.getAttribute("data-ba-kpi")) return;
      tile.setAttribute("data-ba-kpi", "1");
      tile.classList.add("ba-kpi");
      tile.setAttribute("role", "button");
      tile.setAttribute("tabindex", "0");
      tile.addEventListener("click", pair[1]);
      tile.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pair[1](); }
      });
    });
    ["tabTotal", "tabCat", "tabWriter", "tabShelf"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("click", exitAudioView);
    });
    var langBtn = document.getElementById("langToggle");
    if (langBtn) {
      langBtn.addEventListener("click", function () {
        setTimeout(function () { paintTabLabel(); paintAudioTexts(); }, 120);
      });
    }
  }

  function init() {
    if (!document.getElementById("baBadgeStyle")) {
      var bs = document.createElement("style");
      bs.id = "baBadgeStyle";
      bs.textContent = ".ba-audio-badge{display:inline-block;background:var(--accent,#2e7d32);color:#fff;border-radius:999px;padding:2px 10px;font-size:.8rem;margin-left:8px;vertical-align:middle;white-space:nowrap}";
      document.head.appendChild(bs);
    }
    setupDynamicFilters();
    renderLaterShelf();
    var mainEl = document.querySelector("main");
    if (mainEl && window.MutationObserver) new MutationObserver(function () {
      if (mainEl.classList.contains("shelf-mode")) renderLaterShelf();
    }).observe(mainEl, { attributes: true, attributeFilter: ["class"] });
    if (window.addEventListener) window.addEventListener("storage", function (e) {
      if (e.key === "baListenLater") { paintLaterButtons(); renderLaterShelf(); }
    });
    var results = document.getElementById("results");
    if (!results) return;
    var started = false;
    function start() {
      if (started) return;
      started = true;
      var isDeepLink = !!new URLSearchParams(window.location.search).get("audio");
      (isDeepLink ? loadRegistry() : loadSearchRegistry()).then(function () {
        decorateResults();
        openFromDeepLink();
        var queued = false;
        var obs = new MutationObserver(function (muts) {
          var relevant = muts.some(function (m) {
            return Array.prototype.some.call(m.addedNodes, function (n) {
              return n.nodeType === 1 && n.classList &&
                n.classList.contains("book") &&
                !(n.hasAttribute && n.hasAttribute("data-ba-audio"));
            });
          });
          if (!relevant || queued) return;
          queued = true;
          requestAnimationFrame(function () {
            queued = false; decorateResults();
          });
        });
        obs.observe(results, { childList: true });
        /* Perf: MutationObserver above is enough; a 1s interval rescanned 10k entries forever. */
      }).catch(function (error) {
        console.error("Could not initialize audiobook search", error);
      });
    }
    // Avoid fetching the entire audio catalog during composition or typing.
    results.addEventListener("bookresults", function(){
      if (!started) start();
      else if (registry && !results.children.length) decorateResults();
    });
    if (results.dataset.bookQuery) start();
    try {
      if (new URLSearchParams(window.location.search).get("audio")) start();
    } catch (e) {}
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else { init(); }
})();
