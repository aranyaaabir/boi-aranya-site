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
  // Every read/download URL goes through our own proxy endpoint so
  // the browser never navigates to archive.org (the old iframe
  // reader showed the browser PDF viewer's archive.org address and
  // its download button). Returns "" rather than a direct link if
  // neither identifier nor filename can be determined.
  function proxyUrl(book, inline) {
    var src = (inline && book.pdf) || book.download || book.pdf || "";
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
  function downloadUrl(book) { return proxyUrl(book, false); }
  function readExt(book) {
    var src = book.pdf || book.download || "";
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
      window.openReader(name, inline + "&t=" + encodeURIComponent("ol-" + book.id));
      addReaderExtras(book);
      return;
    }
    // Fallback only if the site reader is absent: our proxy inline
    // in a plain overlay (still no archive.org address/branding).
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
  function card(book) {
    var c = el("div", "ol-card");
    c.style.cssText = "border:1px solid var(--border,#ddd);background:var(--card,#fff);color:var(--ink,#22301f);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px";
    var img = document.createElement("img");
    img.src = book.cover; img.alt = ""; img.loading = "lazy";
    img.style.cssText = "width:100%;height:160px;object-fit:cover;border-radius:6px;background:#1a2e1f";
    img.onerror = function () { img.remove(); };
    c.appendChild(img);
    c.appendChild(el("strong", "", book.title));
    c.appendChild(el("small", "", [book.author, book.year].filter(Boolean).join(" · ")));
    var row = el("div");
    row.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin-top:auto";
    // Same look as the site's own card buttons (.all-row button.read
    // / a.dl in index.html): read = card bg + green border/text,
    // download = solid green + white text, 9px 18px, radius 10px.
    // Inline styles with the site's CSS variables (fallbacks match
    // the light theme) because the site rules are scoped to
    // .all-row and do not reach these cards.
    var btn = el("button", "read", isEn() ? "Read" : "পড়ুন");
    btn.type = "button";
    btn.style.cssText = "background:var(--card,#fff);color:var(--accent,#2e5d33);" +
      "border:1.5px solid var(--accent,#2e5d33);padding:9px 18px;border-radius:10px;" +
      "font:inherit;font-size:.95rem;cursor:pointer";
    btn.onclick = function () { reader(book); };
    row.appendChild(btn);
    var dlHref = downloadUrl(book);
    if (dlHref) {
      var dl = el("a", "dl", isEn() ? "Download" : "ডাউনলোড");
      dl.href = dlHref;
      dl.setAttribute("download", "");
      dl.style.cssText = "background:var(--accent,#2e5d33);color:#fff;text-decoration:none;" +
        "padding:9px 18px;border-radius:10px;font-size:.95rem;display:inline-block";
      row.appendChild(dl);
    }
    c.appendChild(row);
    return c;
  }
  var searchToken = 0, searchCache = {}, searchTimer = null;
  // When extra results exist, the main-search status above #results
  // ("কোনো বই পাওয়া যায়নি" + request button) is wrong/confusing.
  // Replace it with the combined shown count and hide the request
  // button. Original status is stashed so it can be restored if a
  // later render for the same query has no extra results; a new
  // main search re-renders the status itself anyway.
  function updateStatus(query, mainCount, extraCount) {
    var msg = document.getElementById("searchMessage");
    var reqBtn = document.getElementById("searchRequestBook");
    var retryBtn = document.getElementById("searchRetry");
    if (!msg) return;
    if (msg.dataset.olQuery !== query) {
      msg.dataset.olOrigText = msg.textContent;
      msg.dataset.olOrigReqHidden = reqBtn && reqBtn.hidden ? "1" : "";
      msg.dataset.olQuery = query;
    }
    var total = mainCount + extraCount;
    msg.textContent = isEn()
      ? fmt(total) + (total === 1 ? " file found" : " files found")
      : fmt(total) + " টি ফাইল পাওয়া গেছে";
    if (reqBtn) reqBtn.hidden = true;
    if (retryBtn) retryBtn.hidden = true;
  }
  function restoreStatus(query) {
    var msg = document.getElementById("searchMessage");
    if (!msg || msg.dataset.olQuery !== query || msg.dataset.olOrigText == null) return;
    msg.textContent = msg.dataset.olOrigText;
    var reqBtn = document.getElementById("searchRequestBook");
    if (reqBtn) reqBtn.hidden = msg.dataset.olOrigReqHidden === "1";
    delete msg.dataset.olQuery;
    delete msg.dataset.olOrigText;
    delete msg.dataset.olOrigReqHidden;
  }
  function existingTitles(results) {
    var set = {};
    results.querySelectorAll(".book, article, li").forEach(function (n) {
      if (n.id === "ol-search-results" || n.closest("#ol-search-results")) return;
      var t = norm(n.textContent);
      if (t) set[t] = true;
    });
    return set;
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
      var have = existingTitles(results);
      var books = d.books.filter(function (b) {
        return !Object.keys(have).some(function (t) { return t.indexOf(norm(b.title)) !== -1; });
      });
      if (!books.length) { restoreStatus(query); return; }
      var mainCount = results.querySelectorAll(".book").length;
      var box = el("div");
      box.id = "ol-search-results";
      box.style.cssText = "margin-top:20px";
      box.appendChild(el("h3", "", (isEn() ? "More results" : "আরও ফলাফল") +
        " · " + fmt(books.length) + (isEn() ? "" : "টি")));
      var grid = el("div");
      grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-top:10px";
      books.forEach(function (b) { grid.appendChild(card(b)); });
      box.appendChild(grid);
      // Main search empty: cards go first so they are immediately
      // visible, not below an empty-state gap. Otherwise below the
      // site's own results.
      if (mainCount === 0 && results.firstChild) results.insertBefore(box, results.firstChild);
      else results.appendChild(box);
      updateStatus(query, mainCount, books.length);
    };
    if (searchCache[query]) { render(searchCache[query]); return; }
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, 8000) : null;
    fetch("/api/openlibrary?rows=12&q=" + encodeURIComponent(query),
      ctl ? { signal: ctl.signal } : undefined)
      .then(function (r) { return r.json(); })
      .then(function (d) { if (kill) clearTimeout(kill); searchCache[query] = d; render(d); })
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

  // --- Homepage tile merge (trusted counts, see header) ---
  // Site renders tiles itself (Bengali or Latin numerals) and
  // re-renders on language toggle, so each tile is observed and the
  // Open Library addition is applied to whatever base the site last
  // rendered. Guarded per tile so our own write never re-adds.
  var TILE_ADD = { stTotal: "total", stPdf: "pdf", stEpub: "epubOnly", stWriters: "authors" };
  var olStats = null;
  function parseCount(text) {
    var digits = String(text || "").replace(/[০-৯]/g, function (c) {
      return String("০১২৩৪৫৬৭৮৯".indexOf(c));
    }).replace(/[^0-9]/g, "");
    return digits ? parseInt(digits, 10) : 0;
  }
  function applyTile(id) {
    var node = document.getElementById(id);
    if (!node || !olStats) return;
    var add = Number(olStats[TILE_ADD[id]]) || 0;
    if (!add) return;
    var text = node.textContent.trim();
    if (text === node.dataset.olMergedText) return; // our own write
    var base = parseCount(text);
    if (!base || base < 100 || base > 1000000) return; // "…" placeholder etc.
    if (node.dataset.olBase && base === Number(node.dataset.olBase) + add) return;
    node.dataset.olBase = String(base);
    node.dataset.olAdded = String(add);
    node.dataset.olMergedText = fmt(base + add);
    node.textContent = node.dataset.olMergedText;
    node.title = isEn()
      ? "Site " + fmt(base) + " + Open Library " + fmt(add) + " (verified count)"
      : "সাইট " + fmt(base) + " + Open Library " + fmt(add) + " (যাচাই করা হিসাব)";
  }
  function applyTiles() { Object.keys(TILE_ADD).forEach(applyTile); }
  function initMergedTiles() {
    var any = false;
    Object.keys(TILE_ADD).forEach(function (id) {
      var node = document.getElementById(id);
      if (!node || node.dataset.olCountHook) return;
      any = true;
      node.dataset.olCountHook = "1";
      if (typeof MutationObserver !== "undefined") {
        new MutationObserver(function () { applyTile(id); }).observe(node, {
          childList: true, characterData: true, subtree: true
        });
      }
    });
    if (!any) return;
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, 20000) : null;
    fetch("/api/openlibrary?stats=1", ctl ? { signal: ctl.signal } : undefined)
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (kill) clearTimeout(kill);
        // Sanity guard against a broken upstream count.
        if (d && d.ok && d.total > 0 && d.total <= 5000000 &&
            d.pdf + d.epubOnly === d.total) { olStats = d; applyTiles(); }
      })
      .catch(function () { /* tiles stay site-only */ });
  }
  function boot() {
    var legacy = document.getElementById("open-library");
    if (legacy) legacy.remove();
    initMergedTiles();
    var results = document.getElementById("results");
    if (!results || results.dataset.olHook) return;
    results.dataset.olHook = "1";
    results.addEventListener("bookresults", scheduleSearchHook);
    var input = document.getElementById("q");
    if (input) input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") setTimeout(scheduleSearchHook, 1500);
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
