// Boi Aranya — Open Library public-domain section (standalone, lazy).
// Add <script src="/openlibrary.js" defer></script> before </body>.
// Injects its own section before #donation (or footer); touches nothing
// else: chat button, notice bar and existing search stay as they are.
(function () {
  "use strict";
  var state = { q: "", page: 1, total: 0, loading: false };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function norm(s) { return String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ""); }
  // Duplicate guard: hide Open Library hits whose title already exists in
  // our catalogue (checked through the existing fast search endpoint).
  function isDuplicate(title) {
    return fetch("/api/search?fast=1&q=" + encodeURIComponent(title))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var items = (d && (d.books || d.results || d.items)) || [];
        return items.some(function (b) { return norm(b.title || b.name) === norm(title); });
      })
      .catch(function () { return false; });
  }
  function reader(book) {
    var ov = el("div", "ol-reader");
    ov.style.cssText = "position:fixed;inset:0;z-index:9998;background:rgba(0,0,0,.85);display:flex;flex-direction:column";
    var bar = el("div");
    bar.style.cssText = "display:flex;justify-content:space-between;align-items:center;padding:10px 14px;color:#fff;gap:10px";
    bar.appendChild(el("span", "", book.title + " · Source: Internet Archive"));
    var close = el("button", "", "✕");
    close.style.cssText = "background:none;border:0;color:#fff;font-size:20px;cursor:pointer";
    close.onclick = function () { ov.remove(); };
    bar.appendChild(close);
    var frame = document.createElement("iframe");
    frame.src = book.read;
    frame.style.cssText = "flex:1;border:0;width:100%";
    frame.setAttribute("allowfullscreen", "");
    ov.appendChild(bar); ov.appendChild(frame);
    document.body.appendChild(ov);
  }
  function card(book) {
    var c = el("div", "ol-card");
    c.style.cssText = "border:1px solid #ddd;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px";
    var img = document.createElement("img");
    img.src = book.cover; img.alt = ""; img.loading = "lazy";
    img.style.cssText = "width:100%;height:160px;object-fit:cover;border-radius:6px;background:#eee";
    c.appendChild(img);
    c.appendChild(el("strong", "", book.title));
    c.appendChild(el("small", "", [book.author, book.year].filter(Boolean).join(" · ")));
    c.appendChild(el("small", "", "Source: Internet Archive"));
    var btn = el("button", "", "পড়ুন");
    btn.onclick = function () { reader(book); };
    c.appendChild(btn);
    return c;
  }
  function load(grid, status, more) {
    if (state.loading) return;
    state.loading = true;
    status.textContent = "লোড হচ্ছে…";
    fetch("/api/openlibrary?rows=24&page=" + state.page + (state.q ? "&q=" + encodeURIComponent(state.q) : ""))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        state.loading = false;
        if (!d.ok) { status.textContent = "এই মুহূর্তে Open Library পাওয়া যাচ্ছে না।"; return; }
        state.total = d.total;
        status.textContent = "Open Library public domain বই: " + d.total.toLocaleString("bn-BD") + "টি · Source: Internet Archive";
        var checks = d.books.map(function (b) {
          return isDuplicate(b.title).then(function (dup) { if (!dup) grid.appendChild(card(b)); });
        });
        return Promise.all(checks).then(function () {
          more.style.display = state.page * 24 < state.total ? "" : "none";
        });
      })
      .catch(function () { state.loading = false; status.textContent = "এই মুহূর্তে Open Library পাওয়া যাচ্ছে না।"; });
  }
  function init() {
    var anchor = document.getElementById("donation") || document.querySelector("footer");
    if (!anchor || document.getElementById("open-library")) return;
    var sec = el("section");
    sec.id = "open-library";
    sec.style.cssText = "max-width:1100px;margin:32px auto;padding:0 16px";
    sec.appendChild(el("h2", "", "Open Library থেকে আরও বই"));
    var status = el("p", "", "");
    var input = document.createElement("input");
    input.placeholder = "Open Library বই খুঁজুন…";
    input.style.cssText = "width:100%;padding:10px;border:1px solid #ccc;border-radius:8px;margin:8px 0";
    var grid = el("div");
    grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px";
    var more = el("button", "", "আরও দেখুন");
    more.style.cssText = "margin:16px auto;display:block;padding:10px 22px";
    more.onclick = function () { state.page += 1; load(grid, status, more); };
    var timer;
    input.oninput = function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        state.q = input.value.trim(); state.page = 1; grid.innerHTML = "";
        load(grid, status, more);
      }, 500);
    };
    sec.appendChild(status); sec.appendChild(input); sec.appendChild(grid); sec.appendChild(more);
    anchor.parentNode.insertBefore(sec, anchor);
    // Lazy: only fetch when the section nears the viewport.
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { io.disconnect(); load(grid, status, more); }
      }, { rootMargin: "400px" });
      io.observe(sec);
    } else load(grid, status, more);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
