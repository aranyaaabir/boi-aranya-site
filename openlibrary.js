// Boi Aranya — Open Library public-domain results in main search only.
// Add <script src="/openlibrary.js" defer></script> before </body>.
// No separate section. After the site renders its own results
// (#results fires "bookresults"), public-domain hits for the same
// query are appended below them, even when the main search found
// nothing (e.g. Vishnu Puran). Reader is our own overlay loading the
// direct PDF file; no archive.org embed/branding. Small source line
// at the reader bottom only. Existing search is never modified; if
// archive.org is down, only these extra cards are absent.
(function () {
  "use strict";
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); }
  function pdfUrl(book) {
    if (book.pdf) return book.pdf;
    if (book.download && /\.pdf($|\?)/i.test(book.download)) return book.download;
    return "";
  }
  // Download through our own proxy endpoint so the browser never
  // navigates to archive.org. Falls back to the direct file only if
  // the identifier/filename cannot be parsed.
  function downloadUrl(book) {
    var src = book.download || book.pdf || "";
    try {
      var u = new URL(src);
      var parts = u.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      // /download/<identifier>/<file...>
      if (u.hostname === "archive.org" && parts[0] === "download" && parts.length >= 3) {
        return "/api/openlibrary-download?id=" + encodeURIComponent(parts[1]) +
          "&file=" + encodeURIComponent(parts.slice(2).join("/")) +
          "&name=" + encodeURIComponent(book.title || parts[parts.length - 1]);
      }
    } catch (e) { /* fall through */ }
    if (book.id) {
      return "/api/openlibrary-download?id=" + encodeURIComponent(book.id) +
        "&file=" + encodeURIComponent(book.id + ".pdf") +
        "&name=" + encodeURIComponent(book.title || book.id);
    }
    return src;
  }
  function isEn() {
    try { return (localStorage.getItem("boiAranyaLang") || "bn") === "en"; }
    catch (e) { return false; }
  }
  function fmt(n) { return Number(n || 0).toLocaleString(isEn() ? "en-US" : "bn-BD"); }
  function reader(book) {
    var url = pdfUrl(book);
    if (!url) { if (book.download) window.location.href = downloadUrl(book); return; }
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
    frame.src = url;
    frame.title = book.title;
    frame.style.cssText = "flex:1;border:0;width:100%;background:#fff";
    var foot = el("div", "", "Source: Internet Archive");
    foot.style.cssText = "padding:4px 14px;color:#9db8a4;font-size:11px;background:#1a2e1f;text-align:right";
    ov.appendChild(bar); ov.appendChild(frame); ov.appendChild(foot);
    document.body.appendChild(ov);
  }
  function card(book) {
    var c = el("div", "ol-card");
    c.style.cssText = "border:1px solid #ddd;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px";
    var img = document.createElement("img");
    img.src = book.cover; img.alt = ""; img.loading = "lazy";
    img.style.cssText = "width:100%;height:160px;object-fit:cover;border-radius:6px;background:#1a2e1f";
    img.onerror = function () { img.remove(); };
    c.appendChild(img);
    c.appendChild(el("strong", "", book.title));
    c.appendChild(el("small", "", [book.author, book.year].filter(Boolean).join(" · ")));
    var row = el("div");
    row.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
    var btn = el("button", "", "পড়ুন");
    btn.onclick = function () { reader(book); };
    row.appendChild(btn);
    if (book.download || book.pdf) {
      var dl = el("a", "", "ডাউনলোড");
      dl.href = downloadUrl(book);
      dl.setAttribute("download", "");
      dl.style.cssText = "text-decoration:none";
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
    fetch("/api/openlibrary?rows=12&q=" + encodeURIComponent(query))
      .then(function (r) { return r.json(); })
      .then(function (d) { searchCache[query] = d; render(d); })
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
  function boot() {
    var legacy = document.getElementById("open-library");
    if (legacy) legacy.remove();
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
