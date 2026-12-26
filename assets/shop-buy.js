/* Boi Aranya Buy decorator.
   Fail closed: disabled flag, fetch failure, empty data, missing author or
   ambiguous title/author match means no Buy button is rendered. */
(function () {
  "use strict";
  var started = false;
  var byKey = Object.create(null);
  var ambiguous = Object.create(null);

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
  function indexItems(items) {
    (items || []).forEach(function (item) {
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
  function findItem(card) {
    var id = cardIdentity(card);
    var variants = titleVariants(id.title, id.author);
    for (var i = 0; i < variants.length; i++) {
      var k = key(variants[i], id.author);
      if (k && byKey[k] && !ambiguous[k]) return byKey[k];
    }
    return null;
  }
  function decorate(root) {
    (root || document).querySelectorAll(".book,.all-row").forEach(function (card) {
      if (card.querySelector(":scope .actions > .ba-buy-btn")) return;
      var item = findItem(card);
      if (!item) return;
      var actions = card.querySelector(":scope .actions") || card.querySelector(".actions");
      if (!actions) return;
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
        if (!document.querySelector(".ba-shop-link")) {
          var link = document.createElement("a");
          link.className = "ba-shop-link";
          link.href = "/shop/";
          link.textContent = "ছাপা বই কিনুন";
          link.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:9999;background:#7a3b12;color:#fff;padding:12px 18px;border-radius:999px;font-weight:700;text-decoration:none;box-shadow:0 4px 16px rgba(0,0,0,.25)";
          document.body.appendChild(link);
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
  window.BAShopBuy = { decorate: decorate, _normalize: normalize, _key: key };
})();
