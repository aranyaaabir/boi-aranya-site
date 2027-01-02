/* Boi Aranya Turnstile (fix2 2 Jan 2027): visible checkbox.
   Blank-widget root cause: the drawer repaints by replacing
   innerHTML, which destroys the auth form and detaches the old
   widget box. The old code then re-inserted that same box (moving
   its iframe, which reloads to blank) and skipped render because
   an iframe element still existed. Repeated MutationObserver
   calls also raced ensureWidget while the script loaded.
   Now: single-flight script load and render, a brand-new
   container for every form instance, render only while the form
   is actually visible with width, supported params only
   (language auto, size normal, theme light, appearance always,
   execution render), placeholder text until the iframe paints,
   and a visible Bangla error if rendering fails. */
(function () {
  "use strict";
  if (window.__baTurnstile) return;
  var SITE_KEY = "0x4AAAAAAHMU6kC4c2GP0djJ";
  var PATHS = ["/api/request", "/api/contact", "/api/reviews",
    "/api/shop/order", "/api/shop/cart-order"];
  var widgetId = null, box = null, boxForm = null;
  var scriptPromise = null, renderPromise = null;
  var cachedToken = "", cachedAt = 0, waiters = [];
  function protectedPath(url, method) {
    if ((method || "GET").toUpperCase() !== "POST") return false;
    var path;
    try { path = new URL(url, location.href).pathname; }
    catch (e) { return false; }
    if (PATHS.indexOf(path) >= 0) return true;
    if (path.indexOf("/api/auth") === 0 &&
        String(url).indexOf("grant_type=refresh_token") < 0) return true;
    return false;
  }
  function msg(text, bad) {
    try {
      var el = document.getElementById("baTurnstileMsg");
      if (!el) {
        el = document.createElement("div");
        el.id = "baTurnstileMsg";
        el.setAttribute("role", "alert");
        document.body.appendChild(el);
      }
      el.style.cssText = "position:fixed;left:50%;bottom:150px;" +
        "transform:translateX(-50%);z-index:100000;color:#fff;" +
        "padding:10px 16px;border-radius:10px;font-size:15px;" +
        "max-width:92vw;text-align:center;background:" +
        (bad ? "#7a1f1f" : "#2e5d33") +
        ";box-shadow:0 4px 18px rgba(0,0,0,.35)";
      el.textContent = text;
      el.style.display = "block";
      clearTimeout(el.__t);
      el.__t = setTimeout(function () { el.style.display = "none"; },
        bad ? 8000 : 20000);
      var formMsg = document.getElementById("baAuthMsg");
      if (formMsg) formMsg.textContent = text;
    } catch (e) {}
  }
  function hideMsg() {
    var el = document.getElementById("baTurnstileMsg");
    if (el) el.style.display = "none";
  }
  function loadScript() {
    if (window.turnstile) return Promise.resolve(true);
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise(function (resolve) {
      var done = false;
      function finish(ok) {
        if (done) return; done = true;
        if (!ok) scriptPromise = null;
        resolve(ok && !!window.turnstile);
      }
      window.__baTurnstileOnload = function () { finish(true); };
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js" +
        "?render=explicit&onload=__baTurnstileOnload";
      s.async = true; s.defer = true;
      s.onerror = function () { finish(false); };
      document.head.appendChild(s);
      var poll = setInterval(function () {
        if (window.turnstile) { clearInterval(poll); finish(true); }
      }, 150);
      setTimeout(function () {
        clearInterval(poll); finish(!!window.turnstile);
      }, 10000);
    });
    return scriptPromise;
  }
  function visible(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 200 || r.height < 10) return false;
    var st = window.getComputedStyle(el);
    return st.display !== "none" && st.visibility !== "hidden";
  }
  function freshBox(form) {
    if (widgetId !== null && window.turnstile) {
      try { window.turnstile.remove(widgetId); } catch (e) {}
    }
    widgetId = null; cachedToken = "";
    if (box && box.parentNode) box.parentNode.removeChild(box);
    box = document.createElement("div");
    box.id = "baTurnstileBox";
    box.setAttribute("aria-label", "মানুষ যাচাই");
    box.style.cssText = "display:block;margin:12px auto;min-height:65px;" +
      "width:300px;max-width:100%;text-align:center;color:#444;" +
      "font-size:14px;line-height:65px";
    box.textContent = "মানুষ যাচাই বাক্স আসছে…";
    boxForm = form || null;
    if (form) {
      var anchor = document.getElementById("baAuthMsg");
      if (anchor && anchor.parentNode === form) {
        form.insertBefore(box, anchor);
      } else { form.appendChild(box); }
    } else {
      box.style.cssText += ";position:fixed;left:50%;bottom:150px;" +
        "transform:translateX(-50%);z-index:99999;background:#fff;" +
        "padding:6px;border-radius:10px;box-shadow:0 4px 18px rgba(0,0,0,.3)";
      document.body.appendChild(box);
    }
    return box;
  }
  function ensureWidget() {
    var form = document.getElementById("baAuthForm");
    /* Healthy widget already in this exact form instance. */
    if (form && box && boxForm === form && box.parentNode === form &&
        widgetId !== null && box.querySelector("iframe")) {
      return Promise.resolve(true);
    }
    if (renderPromise) return renderPromise;
    renderPromise = loadScript().then(function (ok) {
      renderPromise = null;
      if (!ok || !window.turnstile) return false;
      form = document.getElementById("baAuthForm");
      if (form && !visible(form)) return false;
      if (!form || boxForm !== form || !box || !box.isConnected ||
          box.parentNode !== form || widgetId === null ||
          !box.querySelector("iframe")) {
        freshBox(form);
      }
      box.textContent = "";
      try {
        widgetId = window.turnstile.render(box, {
          sitekey: SITE_KEY,
          appearance: "always",
          execution: "render",
          size: "normal",
          theme: "light",
          language: "auto",
          retry: "auto",
          callback: function (token) {
            cachedToken = token || "";
            cachedAt = Date.now();
            hideMsg();
            var w = waiters; waiters = [];
            w.forEach(function (fn) { fn(cachedToken); });
          },
          "error-callback": function () {
            cachedToken = "";
            msg("যাচাই বাক্সটি লোড হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", true);
          },
          "expired-callback": function () { cachedToken = ""; },
          "timeout-callback": function () { cachedToken = ""; },
          "unsupported-callback": function () {
            cachedToken = "";
            msg("এই ব্রাউজারে যাচাই বাক্স চলছে না। অন্য ব্রাউজারে চেষ্টা করুন।", true);
          }
        });
      } catch (e) {
        box.textContent = "যাচাই বাক্সটি লোড হয়নি। আবার চেষ্টা করুন।";
        return false;
      }
      return widgetId !== null && widgetId !== undefined;
    });
    return renderPromise;
  }
  function getToken() {
    return new Promise(function (resolve) {
      if (cachedToken && Date.now() - cachedAt < 240000) {
        var t = cachedToken; cachedToken = "";
        resolve(t); return;
      }
      var done = false;
      function finish(token) {
        if (done) return; done = true;
        if (token) cachedToken = "";
        resolve(token || "");
      }
      msg("মানুষ যাচাই চলছে, একটু অপেক্ষা করুন…", false);
      waiters.push(finish);
      setTimeout(function () { finish(""); }, 20000);
      var existed = widgetId !== null;
      ensureWidget().then(function (ok) {
        if (!ok) { finish(""); return; }
        if (cachedToken && Date.now() - cachedAt < 240000) {
          finish(cachedToken); return;
        }
        if (existed) {
          try { window.turnstile.reset(widgetId); } catch (e) {}
        }
      });
    });
  }
  var queue = Promise.resolve();
  function nextToken() {
    var run = queue.then(getToken, getToken);
    queue = run.then(function () {}, function () {});
    return run;
  }
  var watchTimer = null;
  function watchForm() {
    if (watchTimer) return;
    watchTimer = setTimeout(function () {
      watchTimer = null;
      var form = document.getElementById("baAuthForm");
      if (!form || !visible(form)) return;
      if (box && boxForm === form && box.parentNode === form &&
          widgetId !== null && box.querySelector("iframe")) return;
      ensureWidget();
    }, 60);
  }
  try {
    new MutationObserver(watchForm).observe(document.documentElement,
      { childList: true, subtree: true, attributes: true,
        attributeFilter: ["class", "hidden", "style"] });
  } catch (e) {}
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", watchForm);
  } else { watchForm(); }
  var origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input :
      (input && input.url) || "";
    var method = (init && init.method) ||
      (input && input.method) || "GET";
    if (!protectedPath(url, method)) return origFetch(input, init);
    return nextToken().then(function (token) {
      if (!token) {
        msg("আপনি মানুষ কিনা যাচাই করা যায়নি। উপরের যাচাই বাক্সে টিক দিয়ে আবার চেষ্টা করুন।", true);
        try {
          if (widgetId !== null && window.turnstile) {
            window.turnstile.reset(widgetId);
          }
        } catch (e) {}
        return new Response(JSON.stringify({
          error: "captcha_required",
          message: "আপনি মানুষ কিনা যাচাই করা যায়নি। আবার চেষ্টা করুন।"
        }), { status: 403,
          headers: { "Content-Type": "application/json" } });
      }
      hideMsg();
      var opts = init || {};
      var headers = new Headers(
        opts.headers || (input && input.headers) || {});
      headers.set("x-turnstile-token", token);
      opts = Object.assign({}, opts, { headers: headers });
      if (typeof input !== "string" && input && input.url) {
        input = new Request(input, opts); opts = undefined;
      }
      return origFetch(input, opts).then(function (r) {
        if (r && r.status === 403) {
          r.clone().json().then(function (j) {
            if (j && j.error === "captcha_required") {
              msg("আপনি মানুষ কিনা যাচাই করা যায়নি। উপরের যাচাই বাক্সে টিক দিয়ে আবার চেষ্টা করুন।", true);
              try {
                if (widgetId !== null && window.turnstile) {
                  window.turnstile.reset(widgetId);
                }
              } catch (e) {}
            }
          }).catch(function () {});
        }
        return r;
      });
    });
  };
  window.__baTurnstile = { siteKey: SITE_KEY, header: "x-turnstile-token" };
})();

/* Stable idempotency: same checkout signature reuses one key across
   retries/network failures; changed cart/customer/payment gets new. */
window.__baStableIdemKey = window.__baStableIdemKey || function (sig) {
  var store = {};
  try { store = JSON.parse(sessionStorage.getItem("baIdemKeysV1") || "{}"); } catch (e) {}
  if (!store[sig]) {
    store[sig] = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ("idem-" + Date.now() + "-" + Math.random().toString(36).slice(2));
    try { sessionStorage.setItem("baIdemKeysV1", JSON.stringify(store)); } catch (e) {}
  }
  return store[sig];
};
/* ===== Book interest counts (social proof) =====
   Card/detail: 🛒 X জন কার্টে রেখেছেন · ❤️ Y জন পছন্দে রেখেছেন,
   shown only when a count is above zero. Counts people, not copies:
   this browser sends one +1 per book per kind (tracked in
   baShopInterestV1) and -1 when the book leaves cart/wishlist, so
   quantity changes never inflate the numbers. Backend:
   backend/supabase/20261227_05_book_interest_counts.sql */
var BaInterest = (function () {
  "use strict";
  var URL = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var STORE = "baShopInterestV1";
  var counts = {};      /* slug -> {cart, wish} */
  var loaded = false;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bnum(n) { return String(Math.max(0, Math.round(Number(n) || 0)))
    .replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  function tracked() {
    try {
      var v = JSON.parse(localStorage.getItem(STORE) || "{}");
      return { cart: Array.isArray(v.cart) ? v.cart : [],
               wish: Array.isArray(v.wish) ? v.wish : [] };
    } catch (e) { return { cart: [], wish: [] }; }
  }
  function saveTracked(t) {
    try { localStorage.setItem(STORE, JSON.stringify(t)); } catch (e) {}
  }
  function text(slug) {
    var c = counts[slug] || { cart: 0, wish: 0 };
    var parts = [];
    if (c.cart > 0) parts.push("🛒 " + bnum(c.cart) + " জন কার্টে রেখেছেন");
    if (c.wish > 0) parts.push("❤️ " + bnum(c.wish) + " জন পছন্দে রেখেছেন");
    return parts.join(" · ");
  }
  function html(slug) {
    var t = text(slug);
    return '<p class="ba-shop-interest" data-ba-interest="' + esc(slug) + '"' +
      (t ? "" : " hidden") + ">" + esc(t) + "</p>";
  }
  function paint() {
    if (typeof document === "undefined") return;
    document.querySelectorAll("[data-ba-interest]").forEach(function (el) {
      var t = text(el.dataset.baInterest);
      if (el.textContent !== t) el.textContent = t;
      el.hidden = !t;
    });
  }
  function headers() {
    return { apikey: KEY, Authorization: "Bearer " + KEY,
             "Content-Type": "application/json" };
  }
  function load() {
    if (loaded || typeof fetch === "undefined") return;
    loaded = true;
    fetch(URL + "/rest/v1/book_interest?select=slug,cart_count,wish_count",
      { headers: headers() })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        (rows || []).forEach(function (r) {
          if (r && r.slug) counts[r.slug] = {
            cart: Math.max(0, Number(r.cart_count) || 0),
            wish: Math.max(0, Number(r.wish_count) || 0) };
        });
        paint();
      }).catch(function () {});
  }
  /* present=true: book entered cart/wishlist in this browser.
     present=false: book left. Delta sent once per book per browser. */
  function bump(slug, kind, present) {
    if (!slug || (kind !== "cart" && kind !== "wish")) return;
    var t = tracked(), list = t[kind], idx = list.indexOf(slug);
    if (present && idx >= 0) return;
    if (!present && idx < 0) return;
    if (present) list.push(slug); else list.splice(idx, 1);
    saveTracked(t);
    var delta = present ? 1 : -1;
    var c = counts[slug] || (counts[slug] = { cart: 0, wish: 0 });
    c[kind] = Math.max(0, c[kind] + delta);
    paint();
    if (typeof fetch === "undefined") return;
    fetch(URL + "/rest/v1/rpc/ba_book_interest", {
      method: "POST", headers: headers(),
      body: JSON.stringify({ p_slug: slug, p_kind: kind, p_delta: delta })
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rows) {
        var row = Array.isArray(rows) ? rows[0] : rows;
        if (row && row.slug) {
          counts[row.slug] = {
            cart: Math.max(0, Number(row.cart_count) || 0),
            wish: Math.max(0, Number(row.wish_count) || 0) };
          paint();
        }
      }).catch(function () {});
  }
  /* Seed people who already had the book before this feature, and
     reconcile after account-cart merge. Only ever adds. */
  function syncPresent(kind, slugs) {
    (slugs || []).forEach(function (slug) { bump(slug, kind, true); });
  }
  function score(slug){var c=counts[slug]||{cart:0,wish:0};return c.cart+c.wish;}
  return { html: html, paint: paint, load: load, bump: bump, score: score,
           syncPresent: syncPresent, text: text };
})();
if (typeof window !== "undefined") window.BaInterest = BaInterest;
/* ===== Reader reviews (logged-in, verified badge) =====
   Detail page: star 1-5 + text from logged-in readers, name +
   ✓ যাচাইকৃত পাঠক badge, average/count list. Guest sees login
   prompt. Backend: backend/supabase/20261227_06_book_reviews.sql
   One review per reader per book (upsert on slug+user_id). */
var BaReaderReviews = (function () {
  "use strict";
  var URL = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bnum(n) { return String(n).replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  function stars(n) {
    n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n);
  }
  function summary(rows) {
    rows = rows || [];
    if (!rows.length) return { count: 0, avg: 0, text: "এখনো কোনো পাঠক রিভিউ দেননি" };
    var sum = rows.reduce(function (a, r) { return a + (Number(r.rating) || 0); }, 0);
    var avg = sum / rows.length;
    return { count: rows.length, avg: avg,
      text: stars(avg) + " " + bnum(avg.toFixed(1)) + " · " + bnum(rows.length) + " জন পাঠকের রিভিউ" };
  }
  function auth() {
    if (typeof window !== "undefined" && window.BaProfileCart && window.BaProfileCart.auth)
      return window.BaProfileCart.auth();
    try { return JSON.parse(localStorage.getItem("baShopAuthV1") || "null"); }
    catch (e) { return null; }
  }
  function displayName(a) {
    var name = "";
    try { name = (JSON.parse(localStorage.getItem("baShopProfileV1") || "{}") || {}).name || ""; }
    catch (e) {}
    return name || (a && a.user && a.user.name) || "পাঠক";
  }
  function headers(a, extra) {
    var h = { apikey: KEY, "Content-Type": "application/json" };
    h.Authorization = "Bearer " + ((a && a.access_token) || KEY);
    Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function html(slug) {
    return '<section class="ba-reader-reviews" data-ba-reader-reviews="' + esc(slug) +
      '" aria-label="পাঠকদের রিভিউ"><h2>পাঠকদের রিভিউ</h2>' +
      '<p class="ba-reader-reviews-summary" data-ba-rr-summary>রিভিউ লোড হচ্ছে…</p>' +
      '<div data-ba-rr-list></div><div data-ba-rr-form></div></section>';
  }
  function reviewHtml(r) {
    return '<article class="ba-reader-review"><p class="ba-reader-review-head">' +
      '<strong>' + esc(r.display_name || "পাঠক") + '</strong> ' +
      '<span class="ba-verified-badge">✓ যাচাইকৃত পাঠক</span> ' +
      '<span class="ba-reader-review-stars" aria-label="' + bnum(r.rating) + ' স্টার">' +
      stars(r.rating) + '</span></p>' +
      '<p class="ba-reader-review-body">' + esc(r.body) + '</p></article>';
  }
  function formHtml(a, own) {
    if (!a || !a.access_token || !a.user || !a.user.id)
      return '<div class="ba-reader-review-login"><p>রিভিউ দিতে লগইন করুন। লগইন করা পাঠকের নামের পাশে যাচাইকৃত ব্যাজ দেখাবে।</p>' +
        '<button class="ba-shop-btn secondary" type="button" data-ba-rr-login>লগইন করুন</button></div>';
    var rating = own ? Number(own.rating) || 0 : 0;
    var btns = [1, 2, 3, 4, 5].map(function (n) {
      return '<button type="button" class="ba-rr-star' + (n <= rating ? " is-on" : "") +
        '" data-ba-rr-star="' + n + '" aria-label="' + bnum(n) + ' স্টার" aria-pressed="' +
        (n <= rating) + '">' + (n <= rating ? "★" : "☆") + '</button>';
    }).join("");
    return '<form class="ba-reader-review-form" data-ba-rr-form-el>' +
      '<p class="ba-reader-review-head"><strong>' + esc(displayName(a)) + '</strong> ' +
      '<span class="ba-verified-badge">✓ যাচাইকৃত পাঠক</span></p>' +
      '<div class="ba-rr-stars" role="group" aria-label="স্টার দিন">' + btns + '</div>' +
      '<input type="hidden" name="rating" value="' + rating + '">' +
      '<label>আপনার মতামত<textarea name="body" rows="3" maxlength="1000" required ' +
      'placeholder="বইটা পড়ে কেমন লাগলো লিখুন…">' + esc(own ? own.body : "") + '</textarea></label>' +
      '<p class="ba-rr-msg" role="status"></p>' +
      '<button class="ba-shop-btn" type="submit">' + (own ? "রিভিউ আপডেট করুন" : "রিভিউ দিন") + '</button></form>';
  }
  function mount(slug) {
    if (typeof document === "undefined") return;
    var root = document.querySelector('[data-ba-reader-reviews="' + slug + '"]');
    if (!root) return;
    var a = auth();
    fetch(URL + "/rest/v1/book_reviews?select=display_name,rating,body,created_at,user_id" +
      "&slug=eq." + encodeURIComponent(slug) + "&order=created_at.desc&limit=50",
      { headers: headers(a), })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        rows = Array.isArray(rows) ? rows : [];
        root.querySelector("[data-ba-rr-summary]").textContent = summary(rows).text;
        root.querySelector("[data-ba-rr-list]").innerHTML = rows.map(reviewHtml).join("");
        var own = a && a.user ? rows.filter(function (r) { return r.user_id === a.user.id; })[0] : null;
        root.querySelector("[data-ba-rr-form]").innerHTML = formHtml(a, own);
        bind(root, slug, a);
      })
      .catch(function () {
        root.querySelector("[data-ba-rr-summary]").textContent = "রিভিউ লোড হয়নি।";
        root.querySelector("[data-ba-rr-form]").innerHTML = formHtml(a, null);
        bind(root, slug, a);
      });
  }
  function bind(root, slug, a) {
    var login = root.querySelector("[data-ba-rr-login]");
    if (login) login.addEventListener("click", function () {
      if (window.BaProfileCart && window.BaProfileCart.open) window.BaProfileCart.open("profile");
      else { var b = document.getElementById("baProfileBtn"); if (b) b.click(); }
    });
    var form = root.querySelector("[data-ba-rr-form-el]");
    if (!form) return;
    form.querySelectorAll("[data-ba-rr-star]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var n = Number(btn.dataset.baRrStar);
        form.elements.rating.value = n;
        form.querySelectorAll("[data-ba-rr-star]").forEach(function (b) {
          var on = Number(b.dataset.baRrStar) <= n;
          b.classList.toggle("is-on", on);
          b.textContent = on ? "★" : "☆";
          b.setAttribute("aria-pressed", on ? "true" : "false");
        });
      });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = form.querySelector(".ba-rr-msg");
      var rating = Number(form.elements.rating.value);
      var body = String(form.elements.body.value || "").trim();
      if (!rating) { msg.textContent = "আগে স্টার দিন।"; return; }
      if (!body) { msg.textContent = "কিছু লিখুন।"; return; }
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; msg.textContent = "রিভিউ পাঠানো হচ্ছে…";
      fetch(URL + "/rest/v1/book_reviews?on_conflict=slug,user_id", {
        method: "POST",
        headers: headers(a, { Prefer: "resolution=merge-duplicates,return=representation" }),
        body: JSON.stringify({ slug: slug, user_id: a.user.id,
          display_name: displayName(a), rating: rating, body: body, updated_at: new Date().toISOString() })
      }).then(function (r) {
        if (!r.ok) throw new Error("review " + r.status);
        mount(slug);
      }).catch(function () {
        btn.disabled = false;
        msg.textContent = "রিভিউ দেওয়া যায়নি। আবার চেষ্টা করুন।";
      });
    });
  }
  return { html: html, mount: mount, stars: stars, summary: summary,
    reviewHtml: reviewHtml, formHtml: formHtml };
})();
if (typeof window !== "undefined") window.BaReaderReviews = BaReaderReviews;
/* ===== Bangladesh delivery location cascade =====
   বিভাগ -> জেলা -> থানা/উপজেলা -> বিস্তারিত ঠিকানা.
   Delivery is derived from district only: Dhaka district 60, every
   other district 120. There is no customer area selector to tamper.
   Dataset: /assets/bd-locations.json (lazy, MIT, see LICENSE file). */
/* BA_LOCATION_CORE_START */
var BaLocationCore = (function () {
  "use strict";
  var DHAKA_DISTRICT_ID = 55;
  function rows(list, keys) {
    return (list || []).map(function (r) {
      var o = {}; keys.forEach(function (k, i) { o[k] = r[i]; }); return o;
    });
  }
  function normalize(data) {
    data = data || {};
    return {
      divisions: rows(data.divisions, ["id", "name", "bn_name"]),
      districts: rows(data.districts, ["id", "division_id", "name", "bn_name"]),
      thanas: rows(data.thanas, ["id", "district_id", "name", "bn_name", "type"])
    };
  }
  function byId(list, id) {
    id = Number(id);
    return (list || []).filter(function (x) { return Number(x.id) === id; })[0] || null;
  }
  function districtsFor(data, divisionId) {
    return data.districts.filter(function (d) { return Number(d.division_id) === Number(divisionId); });
  }
  function thanasFor(data, districtId) {
    return data.thanas.filter(function (t) { return Number(t.district_id) === Number(districtId); });
  }
  function zoneForDistrict(districtId) {
    if (!districtId) return "";
    return Number(districtId) === DHAKA_DISTRICT_ID ? "inside_dhaka" : "outside_dhaka";
  }
  function chargeForDistrict(districtId) {
    var z = zoneForDistrict(districtId);
    return z === "inside_dhaka" ? 60 : z === "outside_dhaka" ? 120 : 0;
  }
  function selection(data, ids) {
    ids = ids || {};
    var division = byId(data.divisions, ids.division_id);
    var district = byId(data.districts, ids.district_id);
    var thana = byId(data.thanas, ids.thana_id);
    if (district && (!division || Number(district.division_id) !== Number(division.id))) district = null;
    if (thana && (!district || Number(thana.district_id) !== Number(district.id))) thana = null;
    return { division: division, district: district, thana: thana,
      zone: district ? zoneForDistrict(district.id) : "",
      delivery_charge: district ? chargeForDistrict(district.id) : 0 };
  }
  function validate(data, ids, detail) {
    var s = selection(data, ids), errors = {};
    if (!s.division) errors.division = "বিভাগ সিলেক্ট করুন।";
    else if (!s.district) errors.district = "জেলা সিলেক্ট করুন।";
    else if (!s.thana) errors.thana = "থানা/উপজেলা সিলেক্ট করুন।";
    if (!String(detail || "").trim()) errors.address_detail = "বাসা/রোডসহ বিস্তারিত ঠিকানা লিখুন।";
    return { ok: !Object.keys(errors).length, errors: errors, selection: s };
  }
  function formatAddress(sel, detail) {
    return [String(detail || "").trim(),
      sel.thana && (sel.thana.bn_name || sel.thana.name),
      sel.district && (sel.district.bn_name || sel.district.name),
      sel.division && (sel.division.bn_name || sel.division.name)]
      .filter(Boolean).join(", ");
  }
  /* Client area/delivery fields are deliberately not read here. */
  function payload(data, ids, detail) {
    var v = validate(data, ids, detail), s = v.selection;
    return { ok: v.ok, errors: v.errors,
      division_id: s.division ? Number(s.division.id) : null,
      division: s.division ? s.division.name : "",
      district_id: s.district ? Number(s.district.id) : null,
      district: s.district ? s.district.name : "",
      thana_id: s.thana ? Number(s.thana.id) : null,
      thana: s.thana ? s.thana.name : "",
      address_detail: String(detail || "").trim(),
      address: formatAddress(s, detail),
      area: s.zone, delivery_zone: s.zone,
      delivery_charge: s.delivery_charge };
  }
  return { DHAKA_DISTRICT_ID: DHAKA_DISTRICT_ID, normalize: normalize, byId: byId,
    districtsFor: districtsFor, thanasFor: thanasFor, zoneForDistrict: zoneForDistrict,
    chargeForDistrict: chargeForDistrict, selection: selection, validate: validate,
    formatAddress: formatAddress, payload: payload };
})();
/* BA_LOCATION_CORE_END */
(function () {
  "use strict";
  if (typeof document === "undefined") return;
  var cache = null, uid = 0;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function bn(n) { var v = String(Math.round(Number(n) || 0)); var neg = v.charAt(0) === "-"; if (neg) v = v.slice(1); var tail = v.length > 3 ? v.slice(-3) : v; var head = v.length > 3 ? v.slice(0, -3) : ""; head = head.replace(/\B(?=(\d{2})+(?!\d))/g, ","); var out = (head ? head + "," : "") + tail; return (neg ? "-" : "") + "৳ " + out.replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  function load() {
    if (cache) return cache;
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 6000) : null;
    cache = fetch("/assets/bd-locations.json?v=20261229-round7", ctl ? { signal: ctl.signal } : {})
      .then(function (r) { if (!r.ok) throw new Error("locations"); return r.json(); })
      .then(function (d) { if (timer) clearTimeout(timer); return BaLocationCore.normalize(d); })
      .catch(function (e) { cache = null; throw e; });
    return cache;
  }
  function savedLocation() {
    try {
      var p = JSON.parse(localStorage.getItem("baShopProfileV1") || "{}");
      var a = JSON.parse(localStorage.getItem("baShopAddressesV1") || "[]");
      var loc = JSON.parse(localStorage.getItem("baShopLocationV1") || "null");
      if (loc && loc.district_id) return loc;
      if (p.location && p.location.district_id) return p.location;
      if (a[0] && a[0].location) return a[0].location;
      return { address_detail: p.address || (a[0] && a[0].address_detail) || "" };
    } catch (e) { return {}; }
  }
  function field(level, label, placeholder) {
    return '<label class="ba-location-field" data-ba-loc-wrap="' + level + '"' +
      (level === "division" ? "" : " hidden") + '>' + label +
      '<select data-ba-loc="' + level + '" aria-label="' + label + '">' +
      '<option value="">' + placeholder + '</option></select>' +
      '<small class="ba-field-error" data-ba-loc-error="' + level + '"></small></label>';
  }
  function html(saved) {
    saved = saved || savedLocation();
    var id = "baLoc" + (++uid);
    return '<fieldset class="ba-location" data-ba-location id="' + id + '">' +
      '<legend>ডেলিভারির ঠিকানা</legend>' +
      field("division", "বিভাগ", "বিভাগ সিলেক্ট করুন") +
      field("district", "জেলা", "জেলা সিলেক্ট করুন") +
      field("thana", "থানা/উপজেলা", "থানা/উপজেলা সিলেক্ট করুন") +
      '<label class="ba-location-field" data-ba-loc-wrap="address_detail" hidden>বিস্তারিত ঠিকানা' +
      '<textarea data-ba-loc="address_detail" rows="2" placeholder="বাসা/হোল্ডিং, রোড, এলাকা">' +
      esc(saved.address_detail || "") + '</textarea>' +
      '<small class="ba-field-error" data-ba-loc-error="address_detail"></small></label>' +
      '<p class="ba-location-note" data-ba-loc-note>বিভাগ সিলেক্ট করলেই জেলা আসবে। ডেলিভারি চার্জ জেলা থেকে অটো বসবে।</p>' +
      '<p class="ba-location-loading" data-ba-loc-loading>ঠিকানার তালিকা লোড হচ্ছে…</p></fieldset>';
  }
  function options(list, selected) {
    return list.map(function (x) {
      return '<option value="' + x.id + '"' + (Number(selected) === Number(x.id) ? " selected" : "") + '>' +
        esc(x.bn_name || x.name) + (x.bn_name && x.name ? " (" + esc(x.name) + ")" : "") + '</option>';
    }).join("");
  }
  function bind(root, opts) {
    opts = opts || {};
    var box = root && (root.matches && root.matches("[data-ba-location]") ? root : root.querySelector("[data-ba-location]"));
    if (!box) return Promise.resolve(null);
    if (box.dataset.baLocBound) return box._baLocReady || Promise.resolve(box);
    box.dataset.baLocBound = "1";
    var saved = opts.saved || savedLocation();
    var sel = { division: box.querySelector('[data-ba-loc="division"]'),
      district: box.querySelector('[data-ba-loc="district"]'),
      thana: box.querySelector('[data-ba-loc="thana"]'),
      detail: box.querySelector('[data-ba-loc="address_detail"]') };
    var data = null;
    function wrap(level) { return box.querySelector('[data-ba-loc-wrap="' + level + '"]'); }
    function ids() { return { division_id: sel.division.value, district_id: sel.district.value, thana_id: sel.thana.value }; }
    function current() {
      if (!data) return { ok: false, errors: { division: "ঠিকানার তালিকা লোড হচ্ছে।" },
        division_id: null, district_id: null, thana_id: null, address_detail: sel.detail.value.trim(),
        address: sel.detail.value.trim(), area: "", delivery_zone: "", delivery_charge: 0 };
      return BaLocationCore.payload(data, ids(), sel.detail.value);
    }
    function paint(notify) {
      var p = current(), note = box.querySelector("[data-ba-loc-note]");
      wrap("district").hidden = !sel.division.value;
      wrap("thana").hidden = !sel.district.value;
      wrap("address_detail").hidden = !sel.thana.value && !sel.detail.value;
      if (note) note.textContent = p.district_id
        ? (p.delivery_zone === "inside_dhaka" ? "ঢাকা জেলা: ডেলিভারি " : "ঢাকার বাইরে: ডেলিভারি ") + bn(p.delivery_charge) + " অটো বসেছে।"
        : "বিভাগ সিলেক্ট করলেই জেলা আসবে। ডেলিভারি চার্জ জেলা থেকে অটো বসবে।";
      box._baLocation = p;
      if (notify && opts.onChange) opts.onChange(p);
      return p;
    }
    function fill(level, list, selected, placeholder) {
      sel[level].innerHTML = '<option value="">' + placeholder + '</option>' + options(list, selected);
      if (selected) sel[level].value = String(selected);
    }
    sel.division.addEventListener("change", function () {
      sel.district.value = ""; sel.thana.value = "";
      if (data) fill("district", BaLocationCore.districtsFor(data, sel.division.value), "", "জেলা সিলেক্ট করুন");
      fill("thana", [], "", "থানা/উপজেলা সিলেক্ট করুন"); paint(true);
    });
    sel.district.addEventListener("change", function () {
      sel.thana.value = "";
      if (data) fill("thana", BaLocationCore.thanasFor(data, sel.district.value), "", "থানা/উপজেলা সিলেক্ট করুন");
      paint(true);
    });
    sel.thana.addEventListener("change", function () { paint(true); });
    sel.detail.addEventListener("input", function () { paint(true); });
    box._baLocReady = load().then(function (d) {
      data = d;
      var loading = box.querySelector("[data-ba-loc-loading]"); if (loading) loading.remove();
      fill("division", d.divisions, saved.division_id, "বিভাগ সিলেক্ট করুন");
      if (saved.division_id) fill("district", BaLocationCore.districtsFor(d, saved.division_id), saved.district_id, "জেলা সিলেক্ট করুন");
      if (saved.district_id) fill("thana", BaLocationCore.thanasFor(d, saved.district_id), saved.thana_id, "থানা/উপজেলা সিলেক্ট করুন");
      if (saved.address_detail) sel.detail.value = saved.address_detail;
      paint(true);
      return box;
    }).catch(function () {
      var loading = box.querySelector("[data-ba-loc-loading]");
      if (loading) loading.textContent = "ঠিকানার তালিকা লোড হয়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।";
      paint(false); return box;
    });
    box._baLocationRead = current;
    box._baLocationValidate = function () {
      var p = current(), first = null;
      ["division", "district", "thana", "address_detail"].forEach(function (k) {
        var e = box.querySelector('[data-ba-loc-error="' + k + '"]');
        if (e) e.textContent = p.errors[k] || "";
        if (p.errors[k] && !first) first = k === "address_detail" ? sel.detail : sel[k];
      });
      if (first) { var w = wrap(first === sel.detail ? "address_detail" : first.dataset.baLoc); if (w) w.hidden = false; first.focus(); }
      return p;
    };
    paint(false);
    return box._baLocReady;
  }
  function read(root) {
    var box = root && (root.matches && root.matches("[data-ba-location]") ? root : root.querySelector("[data-ba-location]"));
    return box && box._baLocationRead ? box._baLocationRead() : null;
  }
  function validate(root) {
    var box = root && (root.matches && root.matches("[data-ba-location]") ? root : root.querySelector("[data-ba-location]"));
    return box && box._baLocationValidate ? box._baLocationValidate() : { ok: false, errors: { division: "ঠিকানা দিন।" } };
  }
  window.BaLocation = { core: BaLocationCore, load: load, html: html, bind: bind,
    read: read, validate: validate, saved: savedLocation };
})();

/* Shop preview/live shell.
   Seed catalogue is shown for preview. Real availability, stock and order
   creation must come from Supabase through server APIs before sale opens.
   Checkout is disabled unless /api/shop/availability says enabled:true. */
(function () {
  "use strict";
  var BOOKS = [
    { slug: "mith-puran-o-jyotish-bijnan", title: "মিথ-পুরাণ ও জ্যোতিষ বিজ্ঞান", author: "আর কে ভূঁইয়া",
      meta: "রেডিয়্যান্ট · তৃতীয় সংস্করণ, এপ্রিল ২০১৬ · ISBN 984 32 2508 2",
      list_price: 250, discount_percent: 20, stock: 1, cover: "/assets/covers/cover-mith-puran.jpg" },
    { slug: "rich-dad-poor-dad", title: "Rich Dad Poor Dad", author: "Robert T. Kiyosaki",
      meta: "English edition · Personal finance", list_price: 300, discount_percent: 20, stock: 1,
      cover: "/assets/covers/cover-rich-dad.jpg" },
    { slug: "mein-kampf-bangla", title: "মাইন ক্যাম্ফ", author: "অ্যাডলফ হিটলার · অনুবাদ: রমিজ রায়হান",
      meta: "আমির বুক হাউজ · প্রথম প্রকাশ, নভেম্বর ২০২২ · ISBN 978-984-96930-8-6",
      note: "ঐতিহাসিক দলিল হিসেবে তালিকাভুক্ত। ইতিহাস বোঝার জন্য সমালোচনামূলক পাঠ, কোনো মতাদর্শের প্রচার নয়।",
      list_price: 350, discount_percent: 20, stock: 1, cover: "/assets/covers/cover-mein-kampf.jpg" }
  ];
  // Preview example only. Live used copies come from admin/Supabase with
  // real photos, condition, defects and admin-set price.
  var USED = [
    { id: "preview-used-mith-1", book_slug: "mith-puran-o-jyotish-bijnan", price: 160, stock: 1,
      condition: "ভালো", defects: "মলাটে সামান্য দাগ, সব পৃষ্ঠা ঠিক আছে", source_type: "own_stock",
      status: "available", preview_example: true }
  ];
  var root = document.getElementById("baShop");
  var app = document.getElementById("baShopApp");
  var status = document.getElementById("baShopStatus");
  var slug = root && root.dataset.slug;
  var saleEnabled = false;
  /* sajano28: admin-controlled sections/settings. Defaults = sajano27
     behaviour; every fetch fails soft so reading/catalogue never breaks. */
  var BA_SET_DEFAULTS = { deals_enabled: true, popular_enabled: true,
    banner_enabled: true, coupon_enabled: true, shop_open: true,
    cod_enabled: true, qr_enabled: true, delivery_inside: 60,
    delivery_outside: 120, free_delivery_threshold: 0,
    shop_notice: "", maintenance_message: "",
    banner_order: 1, deals_order: 2, collections_order: 3, popular_order: 4 };
  window.__baShopSettings = Object.assign({}, BA_SET_DEFAULTS);
  var baCollections = [], baBanners = [];
  function baSet(k) { var v = window.__baShopSettings[k];
    return v === undefined ? BA_SET_DEFAULTS[k] : v; }
  function baShopOpen() { return baSet("shop_open") !== false; }
  window.BaCoupon = (function () {
    var KEY = "baShopCouponV1";
    function get() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); }
      catch (e) { return null; } }
    function set(c) { try { c ? localStorage.setItem(KEY, JSON.stringify(c))
      : localStorage.removeItem(KEY); } catch (e) {} }
    function discountFor(subtotal, delivery) {
      var c = get(); if (!c || !c.code) return 0;
      if (window.__baShopSettings.coupon_enabled === false) return 0;
      /* Recompute from quoted type/value so qty changes stay honest;
         server revalidates at order time regardless. */
      var d = 0, cap = c.max_discount ? Number(c.max_discount) : Infinity;
      if (c.discount_type === "percent")
        d = Math.min(Math.round(subtotal * Number(c.discount_value || 0) / 100), cap);
      else if (c.discount_type === "fixed")
        d = Math.min(Number(c.discount_value || 0), cap);
      else if (c.discount_type === "free_delivery") d = delivery;
      if (subtotal < Number(c.min_subtotal || 0)) return 0;
      return Math.max(0, Math.min(subtotal + delivery, d));
    }
    function quote(code, subtotal, delivery) {
      return fetch("https://abupzbefkpcwziiponql.supabase.co/rest/v1/rpc/ba_coupon_quote", {
        method: "POST",
        headers: { apikey: "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS",
          "Content-Type": "application/json" },
        body: JSON.stringify({ p_code: String(code || "").trim().toUpperCase(),
          p_subtotal: Math.round(subtotal), p_delivery: Math.round(delivery) })
      }).then(function (r) { return r.json().catch(function () { return null; }); });
    }
    function html() {
      if (window.__baShopSettings.coupon_enabled === false) return "";
      var c = get();
      return '<div class="ba-coupon"><label>কুপন কোড (থাকলে)' +
        '<input name="coupon_code" autocomplete="off" placeholder="কোড লিখুন" value="' +
        (c ? esc(c.code) : "") + '"></label>' +
        '<button type="button" class="ba-shop-btn secondary" data-ba-coupon-apply>কুপন বসান</button>' +
        '<p class="ba-coupon-msg' + (c ? " is-success" : "") + '" role="status">' +
        (c ? "কুপন বসানো আছে: " + esc(c.code) : "") + "</p></div>";
    }
    function errorText(r, subtotal) {
      var e = r && r.error;
      if (e === "coupon_min_subtotal") {
        var min = Number(r.min_subtotal || 0), left = Math.max(0, min - Number(subtotal || 0));
        return "এই কুপনে সর্বনিম্ন " + bn(min) + " এর বই লাগবে। আরো " + bn(left) + " এর বই যোগ করুন।";
      }
      if (e === "coupon_disabled") return "কুপন এখন বন্ধ আছে।";
      if (e === "coupon_exhausted") return "এই কুপনের ব্যবহার শেষ হয়ে গেছে।";
      if (e === "coupon_phone_limit") return "এই মোবাইল নম্বরে কুপনটি আগেই ব্যবহার হয়েছে।";
      return "কুপনটি চলছে না বা মেয়াদ শেষ।";
    }
    /* Order-submit failures carry a machine reason (d.reason, or a
       gate code in d.error). Show the real cause instead of one
       generic line for coupon, stock and backend failures alike. */
    function orderErrorText(d) {
      var e = String((d && (d.reason || d.error)) || "").replace(/^coupon_rejected:/, "");
      var map = {
        coupon_phone_limit: "এই মোবাইল নম্বরে কুপনটি আগেই ব্যবহার হয়েছে। কুপন ছাড়া অর্ডার করুন বা অন্য নম্বর দিন।",
        coupon_min_subtotal: "কুপনের সর্বনিম্ন কেনাকাটা পূরণ হয়নি। আরো বই যোগ করুন বা কুপন ছাড়া অর্ডার করুন।",
        coupon_exhausted: "এই কুপনের ব্যবহার শেষ হয়ে গেছে। কুপন ছাড়া অর্ডার করুন।",
        coupon_invalid: "কুপনটি চলছে না বা মেয়াদ শেষ। কুপন ছাড়া অর্ডার করুন।",
        coupon_disabled: "কুপন এখন বন্ধ আছে। কুপন ছাড়া অর্ডার করুন।",
        coupon_not_ready: "কুপনের অর্ডার এখনো চালু হয়নি। কুপন ছাড়া অর্ডার করুন।",
        coupon_order_update_failed: "কুপনসহ অর্ডারটি নেওয়া যায়নি। কুপন ছাড়া আবার চেষ্টা করুন।",
        out_of_stock: "বইটির এতগুলো কপি স্টকে নেই। সংখ্যা কমিয়ে আবার চেষ্টা করুন।",
        copy_reserved: "এই কপিটি আর available নেই। কার্ট থেকে বাদ দিয়ে আবার চেষ্টা করুন।",
        draft_not_orderable: "এই বইটি এখন অর্ডার করা যাচ্ছে না।",
        invalid_customer: "নাম, মোবাইল, ইমেইল ও ঠিকানা আবার যাচাই করুন।",
        payment_method_disabled: "এই পেমেন্টের ধরন এখন বন্ধ আছে। অন্য ধরন সিলেক্ট করুন।",
        duplicate_payment_reference: "এই Transaction ID দিয়ে আগেই অর্ডার হয়েছে।",
        shop_closed: "দোকান সাময়িক বন্ধ আছে। একটু পরে আবার চেষ্টা করুন।",
        settings_not_ready: "অর্ডারের সেটিংস এখনো তৈরি নয়। একটু পরে আবার চেষ্টা করুন।",
        order_backend_not_ready: "অর্ডার নেওয়ার ব্যবস্থা এখনো তৈরি নয়। একটু পরে আবার চেষ্টা করুন।",
        order_backend_unavailable: "অর্ডার নেওয়ার ব্যবস্থায় সমস্যা হচ্ছে। একটু পরে আবার চেষ্টা করুন।",
        shop_disabled: "দোকান সাময়িক বন্ধ আছে। একটু পরে আবার চেষ্টা করুন।",
        session_expired: "লগইন সেশন শেষ হয়ে গেছে। আবার লগইন করে অর্ডার করুন, কার্ট এখানেই থাকবে।"
      };
      return map[e] || "";
    }
    return { get: get, set: set, discountFor: discountFor, quote: quote, html: html, errorText: errorText, orderErrorText: orderErrorText };
  })();
  function baBannerHtml() {
    if (baSet("banner_enabled") === false || !baBanners.length) return "";
    return baBanners.map(function (b) {
      var href = b.link_url || (b.book_slug ? "/shop/" + b.book_slug + "/" : "");
      var inner = (b.image_url ? '<img src="' + esc(b.image_url) + '" alt="" loading="lazy">' : "") +
        '<span class="ba-banner-text"><strong>' + esc(b.title) + "</strong>" +
        (b.subtitle ? "<small>" + esc(b.subtitle) + "</small>" : "") + "</span>";
      return '<section class="ba-shop-banner">' +
        (href ? '<a href="' + esc(href) + '">' + inner + "</a>" : inner) + "</section>";
    }).join("");
  }
  function baCollectionsHtml() {
    var bySlug = {}; BOOKS.forEach(function (b) { bySlug[b.slug] = b; });
    return baCollections.map(function (c) {
      var books = (c.shop_collection_books || []).slice()
        .sort(function (a, b) { return a.sort_order - b.sort_order; })
        .map(function (x) { return bySlug[x.book_slug]; }).filter(Boolean);
      if (!books.length) return "";
      return '<section class="ba-shop-section" aria-label="' + esc(c.title) + '">' +
        '<div class="ba-shop-section-head"><h2>' + esc(c.title) + "</h2>" +
        '<span class="ba-shop-section-count">' + bn(books.length).replace("৳ ", "") +
        "টি বই</span></div>" +
        (c.subtitle ? '<p class="ba-shop-muted">' + esc(c.subtitle) + "</p>" : "") +
        '<div class="ba-shop-grid">' + books.map(cardHtml).join("") + "</div></section>";
    }).join("");
  }
  function baLoadSections() {
    var base = "https://abupzbefkpcwziiponql.supabase.co/rest/v1/";
    var head = { headers: { apikey: "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS" } };
    function get(path) {
      return fetch(base + path, head).then(function (r) {
        return r.ok ? r.json() : [];
      }).catch(function () { return []; });
    }
    Promise.all([
      get("shop_settings?select=key,value"),
      get("shop_collections?select=*,shop_collection_books(book_slug,sort_order)&order=sort_order.asc"),
      get("shop_banners?select=*&order=sort_order.asc")
    ]).then(function (r) {
      (r[0] || []).forEach(function (x) { window.__baShopSettings[x.key] = x.value; });
      baCollections = r[1] || []; baBanners = r[2] || [];
      if (catalogueState === "ready") render();
    }).catch(function () {});
  }
  var catalogueState = "loading";
  var selected = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bn(n) { var v = String(Math.round(Number(n) || 0)); var neg = v.charAt(0) === "-"; if (neg) v = v.slice(1); var tail = v.length > 3 ? v.slice(-3) : v; var head = v.length > 3 ? v.slice(0, -3) : ""; head = head.replace(/\B(?=(\d{2})+(?!\d))/g, ","); var out = (head ? head + "," : "") + tail; return (neg ? "-" : "") + "৳ " + out.replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  function sale(book) {
    /* Admin/Supabase sale price is authoritative; recomputing from a
       rounded percent can drift from the invoice total. */
    if (Number(book.sale_price) > 0) return Math.round(Number(book.sale_price));
    return Math.round(book.list_price * (100 - book.discount_percent) / 100);
  }
  var COVER_FALLBACK = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">' +
    '<rect width="100" height="140" fill="#e3edde"/>' +
    '<text x="50" y="78" font-size="42" text-anchor="middle">🌳</text></svg>');
  function coverFor(book) { if (book.cover) return book.cover; var local = {"book-my5a2aqu":"/assets/covers/cover-ghyachang-samagra.jpg","book-my5a5j6s":"/assets/covers/cover-salat.jpg","tuesdays-with-morrie":"/assets/covers/cover-tuesdays-with-morrie.png"}; if (local[book.slug]) return local[book.slug]; if (book.title === "ঘ্যাচাং সমগ্র") return "/assets/covers/cover-ghyachang-samagra.jpg"; if (book.title === "সালাত") return "/assets/covers/cover-salat.jpg"; return COVER_FALLBACK; }
  function delivery(area) { return area === "outside_dhaka" ? Number(baSet("delivery_outside")) || 120 : area === "inside_dhaka" ? Number(baSet("delivery_inside")) || 60 : 0; }
  var PREVIEW_SLUGS = { "rich-dad-poor-dad": true };
  var SEARCH_ALIASES = {
    "rich-dad-poor-dad": "rich dad poor dad robert kiyosaki finance business taka",
    "mith-puran-o-jyotish-bijnan": "mith puran jyotish biggan mythology astrology",
    "mein-kampf-bangla": "mein kampf main kampf hitler history itihas",
    "book-my5a2aqu": "ghyachang samagra ghachang somogro adil morshed",
    "book-my5a5j6s": "salat namaz nabijir shesh adesh ahmad musa jibril islamic"
  };
  function previewUrl(book) {
    if (!PREVIEW_SLUGS[book.slug]) return "";
    return "/?q=" + encodeURIComponent(book.title) + "&utm_source=shop&utm_medium=organic&utm_campaign=book_preview&utm_content=" + encodeURIComponent(book.slug);
  }
  function discountPct(book) {
    var pct = Math.round(Number(book.discount_percent) || 0);
    if (!pct && Number(book.list_price) > sale(book)) pct = Math.round((1 - sale(book) / Number(book.list_price)) * 100);
    return pct;
  }
  function coverHtml(book) {
    var pct = discountPct(book);
    return '<span class="ba-shop-cover">' + (pct > 0 ? '<span class="ba-shop-discount">-' + String(pct).replace(/[0-9]/g, function(d){return "০১২৩৪৫৬৭৮৯"[d];}) + '%</span>' : '') +
      '<img src="' + esc(coverFor(book)) + '" alt="' + esc(book.title) + '" loading="lazy" decoding="async"></span>';
  }

  function wishList(){ try{ var v=JSON.parse(localStorage.getItem("baShopWishlistV1")||"[]"); return Array.isArray(v)?v:[]; }catch(e){ return []; } }
  function wishHas(slug){ return wishList().some(function(w){ return w && w.slug===slug; }); }
  function wishBtnHtml(b, detail){
    var on = wishHas(b.slug);
    var label = on ? "পছন্দের বই থেকে সরান" : "পছন্দের বইয়ে রাখুন";
    return '<button type="button" class="ba-wish-btn'+(detail?' ba-wish-btn-detail':'')+(on?' is-active':'')+'" data-ba-wish="'+esc(b.slug)+'" data-title="'+esc(b.title)+'" data-author="'+esc(b.author)+'" data-cover="'+esc(coverFor(b))+'" data-price="'+sale(b)+'" data-stock="'+(Number(b.stock)||0)+'" data-copy-type="'+esc(b.copy_type||"new")+'" aria-pressed="'+on+'" aria-label="'+label+'" title="'+label+'"><span class="ba-wish-heart" aria-hidden="true">'+(detail||on?"❤️":"🤍")+'</span>'+'</button>';
  }
  /* Business number: shop-only and signed-in only (owner order
     29 Dec). Guest DOM gets empty slots; sync fills them after
     login and clears them on sign-out. */
  function shopSignedIn() {
    try {
      var a = JSON.parse(localStorage.getItem("baShopAuthV1") || "null");
      return !!(a && a.access_token && a.user);
    } catch (e) { return false; }
  }
  function numSlot(kind) {
    return '<span class="ba-num-slot" style="display:contents" data-ba-num="' + kind + '"></span>';
  }
  function syncShopContact() {
    var on = shopSignedIn();
    var wa = "https://wa.me/8801623321524";
    var html = {
      trust: '<a href="' + wa + '" target="_blank" rel="noopener">WhatsApp 01623321524</a>',
      menuWa: '<a class="ba-menu-item" href="' + wa + '" target="_blank" rel="noopener"><span>💬 WhatsApp 01623321524</span></a>',
      menuCall: '<a class="ba-menu-item" href="tel:+8801623321524"><span>📞 কল করুন 01623321524</span></a>',
      footSocial: '<a href="' + wa + '" target="_blank" rel="noopener">WhatsApp 01623321524</a>',
      footHelp: '<a href="' + wa + '" target="_blank" rel="noopener">WhatsApp 01623321524</a><br><a href="tel:+8801623321524">কল 01623321524</a><br>'
    };
    document.querySelectorAll(".ba-num-slot").forEach(function (el) {
      el.innerHTML = on ? (html[el.getAttribute("data-ba-num")] || "") : "";
    });
  }
  if (typeof window !== "undefined") {
    window.__baSyncShopContact = syncShopContact;
    window.addEventListener("storage", function (e) {
      if (!e || e.key === "baShopAuthV1") syncShopContact();
    });
  }
  function trustHtml() {
    return '<div class="ba-shop-trust" aria-label="অর্ডারের তথ্য">' +
      '<span>ক্যাশ অন ডেলিভারি (COD)</span><span>Bangla QR পেমেন্ট</span>' +
      '<span>ডেলিভারি ঢাকায় ৳ ৬০ · বাইরে ৳ ১২০</span>' +
      numSlot('trust') +
      '<a href="https://t.me/BoiAranyaChannel" target="_blank" rel="noopener">প্রশ্ন থাকলে Telegram</a>' +
      '<a href="https://www.facebook.com/profile.php?id=61597190281410" target="_blank" rel="noopener">Facebook Page</a></div>';
  }
  var BOOK_REVIEWS = {"rich dad poor dad": "টাকা নিয়ে আমাদের শেখা ধারণাগুলোকে প্রশ্ন করে এই বই। দুই বাবার দুই রকম ভাবনার ভেতর দিয়ে লেখক বোঝাতে চেয়েছেন সম্পদ, ঋণ আর আয়ের পার্থক্য। সব পরামর্শ সবার জীবনে খাটবে না, কিছু জায়গায় বাড়াবাড়িও মনে হতে পারে, তবু টাকা নিয়ে নতুন করে ভাবতে শেখায় বইটা। যারা ব্যবসা বা বিনিয়োগে আগ্রহী, তাদের জন্য শুরু হিসেবে ভালো। পড়ার পর খরচ আর সঞ্চয় নিয়ে নিজের অভ্যাসগুলো যাচাই করতে ইচ্ছে হবে। তরুণ পাঠকের জন্য ভাষাটা সহজ রাখা হয়েছে, তাই অর্থনীতির ভারী শব্দে আটকে যেতে হয় না।", "tuesdays with morrie": "মৃত্যুশয্যায় থাকা পুরনো শিক্ষক মরির সঙ্গে প্রতি মঙ্গলবার দেখা করতে যান তাঁর ছাত্র মিচ। সেই দেখাগুলোতেই উঠে আসে ভালোবাসা, পরিবার, কাজ, ক্ষমা আর মৃত্যু নিয়ে সহজ কিন্তু গভীর কথা। বইটা বড় নয়, ভাষাও কঠিন নয়, তবু অনেক জায়গায় থেমে নিজের জীবনের দিকে তাকাতে হয়। যারা ব্যস্ততার ভেতরে সম্পর্ক আর সময়ের মূল্য ভুলে যাচ্ছেন, তাদের জন্য এটা শান্ত একটা পড়া। আবেগ আছে, কিন্তু বাড়াবাড়ি নেই। শেষ করার পর প্রিয় মানুষকে ফোন করতে ইচ্ছে হতে পারে।", "অপেক্ষা": "অপেক্ষা হুমায়ূন আহমেদের সেই বই, যেখানে একটা পরিবারের প্রতীক্ষা আর না ফেরার কষ্ট ধীরে ধীরে গভীর হয়ে ওঠে। চরিত্রগুলো খুব সাধারণ, অথচ তাদের আশা আর ভাঙন পড়তে গিয়ে বুক ভারী হয়ে আসে। হুমায়ূন আহমেদের সহজ ভাষা আর ছোট ছোট দৃশ্য গল্পটাকে আরও জীবন্ত করেছে। বড় কোনো ঘটনা ছাড়াই যে এতটা টান তৈরি করা যায়, এই বই তার প্রমাণ। যারা পারিবারিক আর আবেগের উপন্যাস পছন্দ করেন, তাদের সংগ্রহে থাকার মতো বই।", "আজি হতে হাজার বছর আগে": "আরিফ আজাদ এই বইয়ে ইতিহাসের গল্পকে সহজ আর প্রাণবন্ত ভাষায় বলেছেন। হাজার বছর আগের মানুষ, তাদের বিশ্বাস, সংগ্রাম আর সভ্যতার কথা পড়তে গিয়ে মনে হয় অতীতটা খুব দূরের নয়। তথ্যের সঙ্গে গল্পের টান আছে, তাই শুকনো ইতিহাস বই মনে হয় না। কিছু জায়গায় আরও বিস্তারিত জানতে ইচ্ছে হতে পারে, সেটা বরং আগ্রহ বাড়ায়। যারা ইতিহাস জানতে চান কিন্তু ভারী বইয়ে ভয় পান, তাদের জন্য এটা ভালো শুরু হতে পারে। বইটা শেষ করে আরও ইতিহাস পড়ার আগ্রহ তৈরি হওয়ার সম্ভাবনাই বেশি।", "ঘ্যাচাং সমগ্র": "ঘ্যাচাং সমগ্র হাসি আর অদ্ভুত সব ঘটনার মজার সংকলন। ছোট ছোট লেখায় এমন সব পরিস্থিতি তৈরি হয় যে পড়তে পড়তে হেসে ফেলতে হয়। ভাষা সহজ, গতি দ্রুত, তাই ক্লান্ত দিনের শেষে হালকা পড়া হিসেবে ভালো মানায়। সব লেখা সমান জমে না, কিছু জায়গায় হাসিটা কমও লাগতে পারে, তবু সামগ্রিক মজা থাকে। যারা হিউমার আর হালকা গল্প পছন্দ করেন, তাদের জন্য এই সমগ্রটা আনন্দের হতে পারে। বন্ধুদের সঙ্গে বসে দুই একটা লেখা পড়ে শোনানোর মতো মজাও এতে আছে।", "ডিসেম্বরের শহরে": "ডিসেম্বরের শহরে শীতের শহর, পুরনো স্মৃতি আর হারিয়ে যাওয়া মানুষের গল্প একসঙ্গে মিশেছে। লেখকের বর্ণনায় শহরের রাস্তা, কুয়াশা আর সন্ধ্যার আলো চোখের সামনে ভেসে ওঠে। গল্পটা তাড়াহুড়োর নয়, ধীরে ধীরে চরিত্রদের ভেতরে ঢুকতে হয়। মাঝে মাঝে গতি কম মনে হলেও আবহটা ধরে রাখে। যারা নস্টালজিয়া আর নীরব ভালোবাসার গল্প পছন্দ করেন, তাদের ভালো লাগবে। পড়া শেষে শীতের সন্ধ্যায় এক কাপ চা' টা নিয়ে বসতে ইচ্ছে করবে। ছোট বই বলে এক সন্ধ্যাতেই শেষ করা যায়, কিন্তু রেশটা থেকে যায়।", "নীলকন্ঠী": "নীলকন্ঠীতে সাদাত হোসাইন মানুষের ভেতরের না বলা কষ্ট আর সম্পর্কের টানাপোড়েন তুলে ধরেছেন। চরিত্রগুলো খুব চেনা, তাদের সিদ্ধান্ত আর দ্বিধা পড়তে গিয়ে নিজের চারপাশের মানুষের কথা মনে পড়ে। ভাষা সহজ, বর্ণনায় আবেগ বেশি, তাই এক বসায় অনেকটা পড়ে ফেলা যায়। কোথাও কোথাও আবেগ একটু বেশি মনে হতে পারে, তবু গল্পের টান কমে না। যারা মন খারাপের দিনে অনুভূতির গল্প পড়তে চান, তাদের জন্য এই বইটা মানানসই। প্রচ্ছদ আর নামের মতোই ভেতরের আবহটা নীরব আর গভীর।", "পরীজান": "পরীজান এমন এক মেয়ের গল্প, যার জীবনে ভালোবাসা, পরিবার আর সমাজের চাপ একসঙ্গে এসে দাঁড়ায়। লেখিকা আবেগের জায়গাগুলো সহজ ভাষায় ধরেছেন, তাই পড়তে পড়তে চরিত্রের কষ্টটা নিজের মতো লাগে। গল্পের গতি মাঝখানে কোথাও কোথাও ধীর হলেও টানটা থাকে, পরের পৃষ্ঠায় কী হবে জানতে ইচ্ছে করে। যারা রোমান্টিক আর পারিবারিক গল্প পছন্দ করেন, তাদের ভালো লাগার কথা। হালকা পড়া মনে হলেও কিছু দৃশ্য মনে থেকে যায় অনেকক্ষণ। শেষটা জানার পরও চরিত্রগুলো মাথা থেকে সহজে নামে না।", "প্যারাডক্সিক্যাল সাজিদ": "সাজিদের প্রশ্ন আর যুক্তির ভেতর দিয়ে ধর্ম, বিজ্ঞান আর বিশ্বাস নিয়ে প্রচলিত কিছু প্রশ্নের উত্তর খোঁজা হয়েছে এই বইয়ে। লেখার ধরন গল্পের মতো, তাই কঠিন বিষয়ও পড়তে ভারী লাগে না। সব যুক্তির সঙ্গে সবাই একমত নাও হতে পারেন, তবু ভাবার মতো অনেক জায়গা আছে। যারা প্রশ্ন করতে ভালোবাসেন আর সহজ ভাষায় উত্তর খোঁজেন, তাদের জন্য বইটা কাজের। পড়ার সময় নিজের মনেও নতুন প্রশ্ন জাগবে, এটাই এই বইয়ের সবচেয়ে বড় শক্তি।", "মাইন ক্যাম্ফ": "এটি একটি ঐতিহাসিক দলিল হিসেবে পড়ার বই। দ্বিতীয় বিশ্বযুদ্ধের আগের জার্মানির রাজনীতি আর একটি ধ্বংসাত্মক মতাদর্শ কীভাবে গড়ে উঠেছিল, তা বুঝতে গবেষকরা এই বইয়ের দিকে তাকান। লেখার ভেতরে ঘৃণা আর ভুল ধারণা আছে, তাই পড়তে হবে সতর্ক আর সমালোচনামূলক মন নিয়ে। ইতিহাসের ছাত্র বা গবেষণায় আগ্রহী পাঠকের জন্য এটি প্রাসঙ্গিক হতে পারে। সাধারণ পাঠকের জন্য সহজ বা আনন্দের পড়া এটি নয়। প্রসঙ্গ না বুঝে পড়লে ভুল ধারণা তৈরি হতে পারে, তাই পাশাপাশি নির্ভরযোগ্য ইতিহাস পড়া জরুরি।", "মিথ-পুরাণ ও জ্যোতিষ বিজ্ঞান": "পুরাণের গল্প আর জ্যোতিষের ধারণা কীভাবে মানুষের বিশ্বাসে জায়গা করে নিয়েছে, এই বইয়ে তার খোঁজ করা হয়েছে। নানা মিথ আর প্রতীকের ব্যাখ্যা পড়তে গিয়ে বোঝা যায়, গল্পগুলো শুধু গল্প নয়, মানুষের ভয় আর আশারও ছবি। বিষয়টা বিতর্কিত, সব মতের সঙ্গে একমত হওয়া জরুরি নয়, জানার আগ্রহ থাকলেই পড়া যায়। যারা পুরাণ, প্রতীক আর প্রাচীন বিশ্বাস নিয়ে কৌতূহলী, তাদের জন্য বইটা ভাবনার খোরাক দেবে। এক বসায় না পড়ে অংশ ধরে ধরে পড়লেই বেশি ভালো লাগবে।", "সাতকাহন": "দীপাবলির জীবনসংগ্রামই সাতকাহনের প্রাণ। ছোটবেলা থেকে নানা বাধা পেরিয়ে নিজের জায়গা তৈরি করার এই গল্প পড়তে গিয়ে বারবার থামতে হয়, ভাবতে হয়। সমরেশ মজুমদার চরিত্রটাকে এমনভাবে গড়েছেন যে তার রাগ, জেদ আর কষ্ট সবই বিশ্বাসযোগ্য লাগে। বইটা বড়, সময় নিয়ে পড়তে হবে, কিন্তু প্রতিটা অংশই টানে। যারা শক্তিশালী নারী চরিত্র আর জীবনঘনিষ্ঠ উপন্যাস পছন্দ করেন, তাদের জন্য সাতকাহন অবশ্যই পড়ার মতো একটা বই। দীপাবলির লড়াই অনেক পাঠকের নিজের জীবনের সঙ্গেও মিলে যেতে পারে।", "সালাত": "নামাজকে শুধু অভ্যাস নয়, জীবনের কেন্দ্র হিসেবে দেখার কথা বলা হয়েছে এই বইয়ে। সালাতের গুরুত্ব, মনোযোগ আর আন্তরিকতা নিয়ে আলোচনা সহজ ভাষায় করা হয়েছে, তাই সাধারণ পাঠকের বুঝতে অসুবিধা হয় না। বইটা ছোট, কিন্তু পড়ার পর নিজের নামাজের দিকে নতুন করে তাকাতে হয়। যারা নামাজে মন বসাতে চান বা সালাতের তাৎপর্য গভীরভাবে বুঝতে চান, তাদের জন্য এটি উপকারী হতে পারে। ধীরে পড়ে ভাবার মতো বই। পরিবারের সবাই মিলে পড়ে আলোচনা করার মতো বিষয়ও এতে আছে।"};
  var AUTHOR_BIOS = {"mitch albom": "মার্কিন লেখক ও সাংবাদিক মিচ অ্যালবম জীবন, সম্পর্ক আর মৃত্যু নিয়ে সহজ ভাষায় লেখার জন্য পরিচিত। Tuesdays with Morrie তাঁর পুরনো শিক্ষক মরি শোয়ার্টজের সঙ্গে কাটানো মঙ্গলবারগুলোর স্মৃতি থেকে লেখা।", "সমরেশ মজুমদার": "পশ্চিমবঙ্গের ঔপন্যাসিক সমরেশ মজুমদার (১৯৪৪-২০২৩) উত্তরবঙ্গের জীবন আর রাজনৈতিক সময়কে উপন্যাসে ধরেছেন। সাতকাহন, কালবেলা ও উত্তরাধিকার তাঁর পরিচিত কাজ।", "আরিফ আজাদ": "বাংলাদেশি লেখক আরিফ আজাদ ধর্ম, ইতিহাস আর বিশ্বাসের প্রশ্ন সহজ গল্পের ভাষায় তুলে ধরেন। প্যারাডক্সিক্যাল সাজিদ তাঁকে তরুণ পাঠকের কাছে ব্যাপক পরিচিতি দেয়।", "সাদাত হোসাইন": "বাংলাদেশি কথাসাহিত্যিক সাদাত হোসাইন সম্পর্ক, একাকীত্ব আর মানুষের না বলা কষ্ট নিয়ে লেখেন। তাঁর উপন্যাসে আবেগ আর চেনা জীবনের টানাপোড়েন বড় জায়গা পায়।", "ঈশিতা রহমান সানজিদা": "ঈশিতা রহমান সানজিদা সমকালীন বাংলা কথাসাহিত্যের লেখক। পরীজানে তিনি পরিবার, ভালোবাসা আর সমাজের চাপের ভেতরে এক মেয়ের জীবনসংগ্রাম তুলে ধরেছেন।", "সবুজ আহম্মদ মুরসালিন": "সবুজ আহম্মদ মুরসালিন সমকালীন বাংলা উপন্যাসের লেখক। ডিসেম্বরের শহরে শীতের শহর, স্মৃতি আর হারিয়ে যাওয়া মানুষের গল্প তিনি ধীর আবহে বুনেছেন।", "হুমায়ূন আহমেদ": "বাংলাদেশি ঔপন্যাসিক ও চলচ্চিত্রকার হুমায়ূন আহমেদ (১৯৪৮-২০১২) সহজ ভাষা আর জীবন্ত সংলাপে বাংলা কথাসাহিত্যে আলাদা জায়গা করেছেন। হিমু, মিসির আলি আর শুভ্র তাঁর সৃষ্ট পরিচিত চরিত্র।", "রমাপদ চৌধুরী": "ভারতীয় বাঙালি কথাসাহিত্যিক রমাপদ চৌধুরী (১৯২২-২০১৮) মধ্যবিত্ত জীবন আর মানবসম্পর্কের সূক্ষ্ম টান নিয়ে লিখেছেন। খারিজ ও বনপলাশীর পদাবলী তাঁর পরিচিত কাজ।", "তপন বন্দ্যোপাধ্যায়": "পশ্চিমবঙ্গের লেখক তপন বন্দ্যোপাধ্যায় গোয়েন্দা গার্গী সিরিজের স্রষ্টা। গার্গী একজন তরুণ গোয়েন্দা, যার রহস্য সমাধানে যুক্তি আর পর্যবেক্ষণই প্রধান শক্তি।", "হার্জে": "বেলজিয়ান কার্টুনিস্ট হার্জে (জর্জ রেমি, ১৯০৭-১৯৮৩) দুঃসাহসী টিনটিন কমিকসের স্রষ্টা। টিনটিন আর কুকুর কুট্টুসের অভিযান বিশ্বজুড়ে নানা ভাষায় অনূদিত হয়েছে।", "পরিমল ভট্টাচার্য": "পরিমল ভট্টাচার্য বাংলা গদ্যের লেখক ও গবেষক, প্রান্তিক মানুষ আর হারিয়ে যাওয়া পেশা নিয়ে লেখেন। সাতগাঁর হাওয়াতাঁতিরা তাঁতশিল্পী সম্প্রদায়ের জীবন নিয়ে তাঁর পরিচিত কাজ।", "মফিজ ইমাম মিলন": "মফিজ ইমাম মিলন এই স্মারকগ্রন্থের সম্পাদক। বইটিতে হুমায়ূন আহমেদের জীবন ও সাহিত্য নিয়ে নানা লেখা সংকলিত হয়েছে।", "gill hasson": "ব্রিটিশ লেখক জিল হ্যাসন ব্যক্তিগত উন্নয়ন আর যোগাযোগ দক্ষতা নিয়ে ব্যবহারিক বই লেখেন। কঠিন মানুষের সঙ্গে আচরণ ও আত্মবিশ্বাস তাঁর লেখার পরিচিত বিষয়।", "robert t. kiyosaki": "মার্কিন উদ্যোক্তা ও লেখক রবার্ট টি. কিয়োসাকি ব্যক্তিগত অর্থ ব্যবস্থাপনা নিয়ে লেখেন। Rich Dad Poor Dad বইয়ে সম্পদ, ঋণ আর আর্থিক শিক্ষা নিয়ে তাঁর ধারণা তুলে ধরা হয়েছে।", "অ্যাডলফ হিটলার": "অ্যাডলফ হিটলার (১৮৮৯-১৯৪৫) ছিলেন জার্মানির নাৎসি নেতা। মাইন ক্যাম্ফ তাঁর লেখা রাজনৈতিক বই, যা ইতিহাস বোঝার জন্য সমালোচনামূলকভাবে পড়া হয়।", "আর কে ভূঁইয়া": "আর কে ভূঁইয়া মিথ-পুরাণ ও জ্যোতিষ বিজ্ঞান বইয়ের লেখক। বইটিতে পুরাণের গল্প, প্রতীক আর জ্যোতিষের ধারণা নিয়ে আলোচনা করা হয়েছে।", "আদিল মোর্শেদ": "আদিল মোর্শেদ হাস্যরসাত্মক লেখার জন্য পরিচিত লেখক। ঘ্যাচাং সমগ্রে তাঁর ছোট ছোট মজার লেখা সংকলিত হয়েছে।", "আহমাদ মূসা জিবরীল": "শাইখ আহমাদ মূসা জিবরীল ইসলামি বিষয়ে লেখা ও বক্তৃতার জন্য পরিচিত। সালাত বইয়ে নামাজের গুরুত্ব ও মনোযোগ নিয়ে আলোচনা করা হয়েছে।"};
  function authorBio(book) {
    if (book.author_bio && String(book.author_bio).trim()) return String(book.author_bio).trim();
    var name = normTitle(book.author);
    if (AUTHOR_BIOS[name]) return AUTHOR_BIOS[name];
    var keys = Object.keys(AUTHOR_BIOS);
    for (var i = 0; i < keys.length; i++) {
      if (name.indexOf(keys[i]) > -1) return AUTHOR_BIOS[keys[i]];
    }
    return "";
  }
  function authorHtml(book) {
    var bio = authorBio(book);
    if (!book.author) return "";
    return '<details class="ba-shop-author-about"><summary>লেখক সম্পর্কে · ' + esc(book.author) + '</summary>' +
      (book.author_photo ? '<img class="ba-shop-author-photo" src="' + esc(book.author_photo) + '" alt="' + esc(book.author) + '" loading="lazy" decoding="async">' : '') +
      '<p>' + esc(bio || (book.author + " এই বইয়ের লেখক।")) + '</p></details>';
  }
  function normTitle(t) { return String(t || "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function reviewText(book) {
    if (book.description && String(book.description).trim()) return String(book.description).trim();
    return BOOK_REVIEWS[normTitle(book.title)] ||
      (window.BaBookReviewsExtra && window.BaBookReviewsExtra[normTitle(book.title)]) ||
      "এই বইটি সম্পর্কে বিস্তারিত জানতে বই অরণ্যের সংগ্রহে খুঁজে দেখুন, অথবা অর্ডারের আগে আমাদের জানান।";
  }
  var extraReviewsState = "";
  /* Reviews show in full. Only a very long description collapses, with
     an expand button. (Was: every review cut at 300 chars with "…",
     and async-loaded extra reviews got no expand button at all, so
     they looked half-written with no way to read the rest.) */
  var REVIEW_COLLAPSE_OVER = 900;
  function reviewPreview(text) {
    return text.slice(0, 600).replace(/\s+\S*$/, "") + "…";
  }
  function loadExtraReviews(book) {
    if (extraReviewsState || (book.description && String(book.description).trim()) ||
        BOOK_REVIEWS[normTitle(book.title)]) return;
    extraReviewsState = "loading";
    var sc = document.createElement("script");
    sc.src = "/assets/book-reviews-wanted.js?v=20261227-wanted1";
    sc.onload = function () {
      extraReviewsState = "done";
      var section = document.getElementById("baReviewSection");
      var text = window.BaBookReviewsExtra && window.BaBookReviewsExtra[normTitle(book.title)];
      if (section && text) {
        section.outerHTML = reviewHtml(book);
        bindReviewToggle(book);
      }
    };
    sc.onerror = function () { extraReviewsState = "error"; };
    document.head.appendChild(sc);
  }
  function reviewHtml(book) {
    loadExtraReviews(book);
    var text = reviewText(book);
    var long = text.length > REVIEW_COLLAPSE_OVER;
    var shown = long ? reviewPreview(text) : text;
    return '<section class="ba-shop-review" id="baReviewSection" aria-label="বই রিভিউ"><h2>বই রিভিউ</h2>' +
      '<p class="ba-shop-review-text" id="baReviewText">' + esc(shown) + '</p>' +
      (long ? '<button class="ba-shop-review-toggle" type="button" id="baReviewToggle" aria-expanded="false">আরো পড়ুন</button>' : '') +
      '</section>';
  }
  function bindReviewToggle(book) {
    var reviewToggle = document.getElementById("baReviewToggle");
    if (!reviewToggle) return;
    reviewToggle.addEventListener("click", function () {
      var expanded = reviewToggle.getAttribute("aria-expanded") === "true";
      var full = reviewText(book);
      document.getElementById("baReviewText").textContent =
        expanded ? reviewPreview(full) : full;
      reviewToggle.textContent = expanded ? "আরো পড়ুন" : "কম দেখুন";
      reviewToggle.setAttribute("aria-expanded", expanded ? "false" : "true");
    });
  }
  function cardHtml(b) {
    var buy = b.stock > 0
      ? (saleEnabled ? '<a class="ba-shop-btn" href="/shop/' + esc(b.slug) + '/">কিনুন</a>' : '<p class="ba-shop-noorder">অর্ডার এখন বন্ধ</p>')
      : '<button class="ba-shop-btn" type="button" disabled aria-disabled="true">স্টক শেষ</button>';
    return '<article class="ba-shop-card ba-shop-card-link" data-ba-card="' + esc(b.slug) + '" tabindex="0" role="link" aria-label="' + esc(b.title) + ' বিস্তারিত দেখুন">' + coverHtml(b) + wishBtnHtml(b) +
      (b.format === "ebook" ? '<div class="ba-shop-meta-row"><span class="ba-shop-badge">ই-বুক (PDF)</span></div>' : b.format === "ebook_bundle" ? '<div class="ba-shop-meta-row"><span class="ba-shop-badge">পুরো সিরিজ · ই-বুক</span></div>' : b.copy_type === "used" ? '<div class="ba-shop-meta-row"><span class="ba-shop-badge">পুরান</span></div>' : '') +
      '<h2 class="ba-shop-title">' + esc(b.title) + '</h2>' +
      '<p class="ba-shop-author">' + esc(b.author) + '</p>' +
      (b.copy_type === "used" && b.condition ? '<p class="ba-shop-condition">অবস্থা: ' + esc(b.condition) + '</p>' : '') +
      '<p class="ba-shop-price">' + (Number(b.list_price) > sale(b) ? '<s>' + bn(b.list_price) + '</s>' : '') + '<strong>' + bn(sale(b)) + '</strong>' + '</p>' + BaInterest.html(b.slug) +
      '<div class="ba-shop-actions">' + buy +
      (b.stock > 0 ? '<button class="ba-shop-btn secondary ba-shop-add-cart" type="button" data-ba-add="' + esc(b.slug) + '" data-copy-type="' + esc(b.copy_type || "new") + '" data-title="' + esc(b.title) + '" data-author="' + esc(b.author) + '" data-cover="' + esc(coverFor(b)) + '" data-price="' + sale(b) + '" data-stock="' + b.stock + '" data-source-type="' + esc(b.source_type || "own_stock") + '" aria-label="কার্টে যোগ করুন" title="কার্টে যোগ করুন">🛒</button>' : '') +
      '</div></article>';
  }

  var shopDeal=false;var shopQ='',shopTab='all',shopAuthor='',shopCat='',shopSort='latest',shopType='all',shopScroll=0;
try{var savedShopState=JSON.parse(sessionStorage.getItem('baShopState')||'null');if(savedShopState){shopQ=savedShopState.q||'';shopTab=savedShopState.tab||'all';shopAuthor=savedShopState.author||'';shopCat=savedShopState.cat||'';shopSort=savedShopState.sort||'latest';shopType=savedShopState.type||'all';shopScroll=Number(savedShopState.scroll)||0;}}catch(e){}
function saveShopState(){try{sessionStorage.setItem('baShopState',JSON.stringify({q:shopQ,tab:shopTab,author:shopAuthor,cat:shopCat,sort:shopSort,type:shopType,scroll:window.scrollY||0}));}catch(e){}}
window.addEventListener('pagehide',saveShopState);
/* sajano11: hide search+filter toolbar on scroll down, show on
   scroll up / at top. Transform only, so no layout jump. Header
   (বই অরণ্য) stays. Never hide while typing/focused in toolbar,
   or while menu/drawer open. One passive listener, rAF-throttled. */
if(!window.__baToolsScrollHide){window.__baToolsScrollHide=true;var __baLastY=window.scrollY||0,__baTick=false;function __baTools(){return document.querySelector('.ba-shop-tools');}function __baShowTools(){var t=__baTools();if(t)t.classList.remove('is-scroll-hidden');}document.addEventListener('focusin',function(e){var t=__baTools();if(t&&t.contains(e.target))__baShowTools();});window.addEventListener('scroll',function(){if(__baTick)return;__baTick=true;requestAnimationFrame(function(){__baTick=false;var y=Math.max(0,window.scrollY||0),dy=y-__baLastY,t=__baTools();if(!t){__baLastY=y;return;}var busy=document.body.classList.contains('ba-menu-open')||document.body.classList.contains('ba-drawer-open')||t.contains(document.activeElement);if(y<140||dy<-8||busy)t.classList.remove('is-scroll-hidden');else if(dy>8&&y>220)t.classList.add('is-scroll-hidden');if(Math.abs(dy)>4)__baLastY=y;});},{passive:true});}
/* sajano16: search panel in header middle on PC (between brand
   and cart/login), below header full width on mobile/tablet.
   Same node moves, so listeners/value stay; resize moves it back. */
function placeHeadSearch(){var slot=document.getElementById('baHeadSearch');var bar=document.querySelector('.ba-shop-stickybar');var inTools=document.querySelector('.ba-shop-tools .ba-shop-search');var inSlot=slot?slot.querySelector('.ba-shop-search'):null;if(inTools&&inSlot&&inTools!==inSlot)inSlot.remove();var search=inTools||inSlot;if(!slot||!search)return;var pc=window.matchMedia('(min-width:1024px)').matches;if(pc){if(search.parentNode!==slot)slot.appendChild(search);}else if(bar&&search.parentNode!==bar){bar.insertBefore(search,bar.firstChild);}document.documentElement.classList.toggle('ba-head-search-on',pc&&search.parentNode===slot);}
if(!window.__baHeadSearchResize){window.__baHeadSearchResize=true;var __baHSRT=null;window.addEventListener('resize',function(){clearTimeout(__baHSRT);__baHSRT=setTimeout(placeHeadSearch,120);},{passive:true});}
function bookCat(b){return b.category||({'rich-dad-poor-dad':'ব্যবসা ও অর্থনীতি','mein-kampf-bangla':'ইতিহাস','mith-puran-o-jyotish-bijnan':'পুরাণ ও জ্যোতিষ'}[b.slug]||'অন্যান্য');}function uniq(a){return a.filter(function(v,i){return v&&a.indexOf(v)===i;});}function catalogue(){if(status)status.innerHTML='';var authors=uniq(BOOKS.map(function(b){return b.author;}));var cats=uniq(BOOKS.map(bookCat));function chips(list,val,attr){return list.map(function(v){return '<button type="button" class="ba-shop-chip'+(val===v?' is-active':'')+'" data-'+attr+'="'+esc(v)+'">'+esc(v)+'</button>';}).join('');}var catCounts={},authorCounts={};BOOKS.forEach(function(b){catCounts[bookCat(b)]=(catCounts[bookCat(b)]||0)+1;authorCounts[b.author]=(authorCounts[b.author]||0)+1;});function menuItems(list,counts,attr){return list.slice().sort(function(a,b){return counts[b]-counts[a];}).map(function(v){return '<button type="button" class="ba-menu-item" data-menu-'+attr+'="'+esc(v)+'"><span>'+esc(v)+'</span><span class="ba-menu-count">'+bn(counts[v]).replace('৳ ','')+'</span></button>';}).join('');}function menuDrop(title,attr,list,counts,ph){return '<div class="ba-menu-drop" data-drop="'+attr+'"><button type="button" class="ba-menu-drop-head" aria-expanded="false"><span>'+title+'</span><span class="ba-menu-drop-meta"><span class="ba-menu-count">'+bn(list.length).replace('৳ ','')+'</span><span class="ba-menu-chev" aria-hidden="true">▾</span></span></button><div class="ba-menu-drop-body" hidden><input type="search" class="ba-menu-search" data-menu-search="'+attr+'" placeholder="'+ph+'" aria-label="'+ph+'"><div class="ba-menu-list" data-menu-list="'+attr+'">'+menuItems(list,counts,attr)+'<p class="ba-menu-none" hidden>পাওয়া যায়নি</p></div></div></div>';}function ddOptions(list,counts,attr,allLabel,current){var html='<button type="button" class="ba-dd-item'+(!current?' is-active':'')+'" data-dd-'+attr+'=""><span>'+allLabel+'</span></button>';html+=list.slice().sort(function(a,b){return counts[b]-counts[a]||String(a).localeCompare(String(b));}).map(function(v){return '<button type="button" class="ba-dd-item'+(current===v?' is-active':'')+'" data-dd-'+attr+'="'+esc(v)+'"><span>'+esc(v)+'</span><span class="ba-menu-count">'+bn(counts[v]).replace('৳ ','')+'</span></button>';}).join('');return html;}
function catOptions(){return ddOptions(cats,catCounts,'cat','সব বিষয়',shopCat);}
function authorOptions(){return '<input type="search" class="ba-dd-search" data-dd-search="author" placeholder="লেখক খুঁজুন" aria-label="লেখক খুঁজুন"><div class="ba-dd-list" data-dd-list="author">'+ddOptions(authors,authorCounts,'author','সব লেখক',shopAuthor)+'<p class="ba-menu-none" hidden>পাওয়া যায়নি</p></div>';}
function typeLabel(){return shopType==='new'?'নতুন':shopType==='used'?'পুরান':'';}
function typeOptions(){return [['all','সব'],['new','নতুন'],['used','পুরান']].map(function(x){return '<button type="button" class="ba-dd-item'+(shopType===x[0]?' is-active':'')+'" data-dd-type="'+x[0]+'"><span>'+x[1]+'</span></button>';}).join('');}
function sortLabel(){return shopSort==='price-low'?'দাম কম → বেশি':shopSort==='price-high'?'দাম বেশি → কম':'নতুন আগে';}
function sortOptions(){return [['latest','নতুন আগে'],['price-low','দাম কম → বেশি'],['price-high','দাম বেশি → কম']].map(function(x){return '<button type="button" class="ba-dd-item'+(shopSort===x[0]?' is-active':'')+'" data-dd-sort="'+x[0]+'"><span>'+x[1]+'</span></button>';}).join('');}
function dd(key,title,selected,body){return '<div class="ba-dd" data-dd-wrap="'+key+'"><button type="button" class="ba-dd-btn'+(selected?' is-active':'')+'" data-dd-toggle="'+key+'" aria-expanded="false" aria-haspopup="true"><span>'+(selected?esc(selected):title)+'</span><span aria-hidden="true">▾</span></button><div class="ba-dd-panel" hidden>'+body+'</div></div>';}
var inAppFoot=/BoiAranyaApp\//.test(navigator.userAgent||'')||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||window.navigator.standalone===true;var menuHtml='<div class="ba-menu-overlay" id="baMenuOverlay" hidden></div><aside class="ba-menu-panel" id="baMenuPanel" aria-label="শপ মেনু" aria-hidden="true"><div class="ba-menu-head"><strong>বই অরণ্য</strong><button type="button" class="ba-menu-close" id="baMenuClose" aria-label="মেনু বন্ধ করুন">✕</button></div><nav class="ba-menu-nav"><button type="button" class="ba-menu-item" data-menu-action="all"><span>📚 সব বই</span><span class="ba-menu-count">'+bn(BOOKS.length).replace('৳ ','')+'</span></button><button type="button" class="ba-menu-item" data-menu-action="deals"><span>🏷️ ছাড়ের বই</span></button><button type="button" class="ba-menu-item" data-menu-action="popular"><span>⭐ জনপ্রিয় বই</span></button>'+menuDrop('বিষয়','cat',cats,catCounts,'বিষয় খুঁজুন')+menuDrop('লেখক','author',authors,authorCounts,'লেখক খুঁজুন')+'<h3>আমার অ্যাকাউন্ট</h3><button type="button" class="ba-menu-item" data-menu-open="orders"><span>📦 আমার অর্ডার / অর্ডার খুঁজুন</span></button><button type="button" class="ba-menu-item" data-menu-open="cart"><span>🛒 কার্ট</span></button><button type="button" class="ba-menu-item" data-menu-open="wishlist"><span>❤️ পছন্দের বই</span></button><button type="button" class="ba-menu-item" data-menu-open="profile"><span>👤 প্রোফাইল</span></button><h3>আরো</h3><a class="ba-menu-item" href="/"><span>📖 মূল সাইট / বই পড়ুন</span></a>'+numSlot('menuWa')+numSlot('menuCall')+'<a class="ba-menu-item" href="https://t.me/BoiAranyaChannel" target="_blank" rel="noopener"><span>✈️ Telegram চ্যানেল</span></a><a class="ba-menu-item" href="https://www.facebook.com/profile.php?id=61597190281410" target="_blank" rel="noopener"><span>📘 Facebook Page</span></a></nav></aside>';app.innerHTML=''
+'<div class="ba-shop-tools"><div class="ba-shop-stickybar"><div class="ba-shop-search"><input id="baShopSearch" type="search" placeholder="বই বা লেখক খুঁজুন…" value="'+esc(shopQ)+'" aria-label="বই বা লেখক খুঁজুন"><button type="button" id="baShopSearchBtn">খুঁজুন</button></div>'
+'<button type="button" class="ba-shop-cart-btn ba-shop-sticky-cart" id="baStickyCart" aria-label="কার্ট দেখুন"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.5a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg><span class="ba-shop-count" id="baStickyCartCount" hidden></span></button>'
+'</div><div class="ba-shop-filterbar" role="group" aria-label="বই ফিল্টার ও সাজানো"><button type="button" data-tab="all" class="ba-dd-all '+(shopTab==='all'&&!shopCat&&!shopAuthor?'is-active':'')+'">সব বই</button>'
+dd('cat','বিষয়',shopCat,catOptions())
+dd('author','লেখক',shopAuthor,authorOptions())
+dd('type','ধরন',typeLabel(),typeOptions())
+dd('sort','সাজান',sortLabel(),sortOptions())
+'</div></div>'
+'<div id="baShopGrid"></div><footer class="ba-shop-foot"><div class="ba-foot-shop"><nav class="ba-foot-col" aria-label="কেনাকাটা"><h3>কেনাকাটা</h3><a href="/shop/">সব ছাপা বই</a><button type="button" data-foot-open="orders">অর্ডার খুঁজুন</button><button type="button" data-foot-open="cart">আমার কার্ট</button><button type="button" data-foot-open="wishlist">পছন্দের বই</button></nav><div class="ba-foot-col"><h3>ডেলিভারি ও পেমেন্ট</h3><p>ঢাকায় ৳ ৬০ · বাইরে ৳ ১২০</p><p>ক্যাশ অন ডেলিভারি · Bangla QR</p></div></div><nav class="ba-foot-links" aria-label="Footer"><div class="ba-foot-lcol"><a href="/#copyright">কপিরাইট ও বই সরানোর অনুরোধ</a><a href="/privacy.html">গোপনীয়তা নীতি</a></div><div class="ba-foot-rcol"><a href="/about.html">আমাদের সম্পর্কে</a><a href="/terms.html">শর্তাবলি</a></div></nav><div class="ba-foot-contact"><span>যোগাযোগ:</span><a class="ba-foot-icon" href="mailto:boiaranyabd@gmail.com" aria-label="Email: boiaranyabd@gmail.com" title="boiaranyabd@gmail.com"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg></a><a class="ba-foot-icon" href="https://www.facebook.com/boiaranyabd" target="_blank" rel="noopener" aria-label="Facebook Page" title="Facebook Page"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5z"/></svg></a><a class="ba-foot-icon" href="https://t.me/BoiAranyaChannel" target="_blank" rel="noopener" aria-label="Telegram channel" title="Telegram channel"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M21.9 4.6 19 19.3c-.2 1-.8 1.2-1.7.8l-4.6-3.4-2.2 2.1c-.3.3-.5.5-1 .5l.4-4.7L18.4 7c.4-.3-.1-.5-.6-.2L7.3 13.4 2.8 12c-1-.3-1-1 .2-1.4l17.6-6.8c.8-.3 1.5.2 1.3.8z"/></svg></a>'+(inAppFoot?'':'<a class="ba-foot-app" href="https://boiaranyabd.github.io/app/" aria-label="অ্যাপ ডাউনলোড করুন" title="অ্যাপ ডাউনলোড করুন"><img src="/icon-192.png" alt="" width="56" height="56" loading="lazy"></a>')+'</div><div class="ba-foot-num">'+numSlot('footHelp')+'</div><div class="ba-foot-bottom">বই অরণ্য © ২০২৬</div></footer>'+menuHtml;placeHeadSearch();syncShopContact();
/* sajano24: paint books BEFORE binding menu/dropdown handlers.
   Root cause of empty grid with 65 in dropdown: closeMenu/menuOverlay
   were referenced but never defined, so catalogue() threw a
   ReferenceError before the old paint() at the end; dropdowns/menu
   (built from BOOKS) showed, grid stayed empty. Paint first, and
   define the missing menu open/close/drop bindings. */
var menuPanel=document.getElementById('baMenuPanel'),menuOverlay=document.getElementById('baMenuOverlay');
function closeMenu(){var mp=document.getElementById('baMenuPanel'),ov=document.getElementById('baMenuOverlay');if(mp){mp.classList.remove('is-open');mp.setAttribute('aria-hidden','true');}if(ov)ov.hidden=true;document.body.classList.remove('ba-menu-open');var mb=document.getElementById('baMenuBtn');if(mb)mb.setAttribute('aria-expanded','false');}
function openMenu(){var mp=document.getElementById('baMenuPanel'),ov=document.getElementById('baMenuOverlay');if(mp){mp.classList.add('is-open');mp.setAttribute('aria-hidden','false');}if(ov)ov.hidden=false;document.body.classList.add('ba-menu-open');var mb=document.getElementById('baMenuBtn');if(mb)mb.setAttribute('aria-expanded','true');}
paint();
function initDeals(){var track=document.getElementById('baDealsTrack');if(window.__baDealsTimer){clearInterval(window.__baDealsTimer);window.__baDealsTimer=null;}if(!track)return;var dots=Array.prototype.slice.call(document.querySelectorAll('#baDealsDots .ba-deals-dot'));var stepCache=0;function step(){if(!stepCache){var card=track.querySelector('.ba-shop-card');stepCache=card?card.offsetWidth+14:280;}return stepCache;}window.addEventListener('resize',function(){stepCache=0;},{passive:true});function go(dir){var max=track.scrollWidth-track.clientWidth;var next=track.scrollLeft+dir*step();if(dir>0&&track.scrollLeft>=max-8)next=0;if(dir<0&&track.scrollLeft<=8)next=max;track.scrollTo({left:next,behavior:'smooth'});}var prev=document.querySelector('[data-ba-deals-prev]'),nextBtn=document.querySelector('[data-ba-deals-next]');if(prev)prev.addEventListener('click',function(){pause();go(-1);resumeSoon();});if(nextBtn)nextBtn.addEventListener('click',function(){pause();go(1);resumeSoon();});var ticking=false;track.addEventListener('scroll',function(){if(ticking)return;ticking=true;requestAnimationFrame(function(){ticking=false;var idx=Math.min(dots.length-1,Math.max(0,Math.round(track.scrollLeft/step())));dots.forEach(function(d,i){d.classList.toggle('is-active',i===idx);});});},{passive:true});var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;var resumeTimer=null;var dealsVisible=true;function start(){if(reduced||window.__baDealsTimer)return;window.__baDealsTimer=setInterval(function(){if(!document.hidden&&dealsVisible&&document.body.contains(track))go(1);},5000);}if('IntersectionObserver' in window){new IntersectionObserver(function(es){dealsVisible=es.some(function(e){return e.isIntersecting;});},{rootMargin:'80px'}).observe(track);}function pause(){if(window.__baDealsTimer){clearInterval(window.__baDealsTimer);window.__baDealsTimer=null;}if(resumeTimer){clearTimeout(resumeTimer);resumeTimer=null;}}function resumeSoon(){if(reduced)return;if(resumeTimer)clearTimeout(resumeTimer);resumeTimer=setTimeout(start,5000);}track.addEventListener('mouseenter',pause);track.addEventListener('mouseleave',resumeSoon);track.addEventListener('touchstart',pause,{passive:true});track.addEventListener('touchend',resumeSoon,{passive:true});track.addEventListener('focusin',pause);track.addEventListener('focusout',resumeSoon);start();}function baGridCols(){return window.innerWidth<=760?2:window.innerWidth<=1050?4:5;}function baTwoRows(){return baGridCols()*2;}function baPagedHtml(books){var shown=Math.min(baTwoRows(),books.length);window.__baAllList=books;window.__baAllShown=shown;window.__baAllCols=baGridCols();window.__baAllRows=2;return '<div class="ba-shop-grid" id="baAllGrid">'+books.slice(0,shown).map(cardHtml).join('')+'</div>'+(books.length>shown?'<div class="ba-shop-more-wrap"><button type="button" class="ba-shop-more" id="baMoreBooks" aria-controls="baAllGrid">আরো বই দেখুন</button></div>':'');}function baBindMore(){var moreBtn=document.getElementById('baMoreBooks');if(moreBtn)moreBtn.addEventListener('click',function(){var all=window.__baAllList||[];var from=window.__baAllShown||0;var to=Math.min(all.length,from+baTwoRows());window.__baAllShown=to;window.__baAllCols=baGridCols();window.__baAllRows=(window.__baAllRows||2)+2;document.getElementById('baAllGrid').insertAdjacentHTML('beforeend',all.slice(from,to).map(cardHtml).join(''));if(to>=all.length)moreBtn.parentNode.remove();BaInterest.paint();});if(!window.__baPagedResize){window.__baPagedResize=true;window.addEventListener('resize',function(){var grid=document.getElementById('baAllGrid');var all=window.__baAllList||[];var cols=baGridCols();if(!grid||!all.length||cols===window.__baAllCols)return;var rows=window.__baAllRows||2;var shown=Math.min(all.length,rows*cols);window.__baAllShown=shown;window.__baAllCols=cols;grid.innerHTML=all.slice(0,shown).map(cardHtml).join('');var wrap=grid.parentNode.querySelector('.ba-shop-more-wrap');if(shown<all.length&&!wrap){grid.insertAdjacentHTML('afterend','<div class="ba-shop-more-wrap"><button type="button" class="ba-shop-more" id="baMoreBooks" aria-controls="baAllGrid">আরো বই দেখুন</button></div>');baBindMore();}else if(shown>=all.length&&wrap)wrap.remove();BaInterest.paint();},{passive:true});}}function paint(){var q=shopQ.trim().toLowerCase();var list=BOOKS.filter(function(b){var hay=(b.title+' '+b.author+' '+bookCat(b)+' '+(SEARCH_ALIASES[b.slug]||'')+' '+(b.aliases||'')).toLowerCase();return (!q||hay.indexOf(q)>-1)&&(shopType==='all'||(b.copy_type||'new')===shopType)&&(!shopAuthor||b.author===shopAuthor)&&(!shopCat||bookCat(b)===shopCat)&&(!shopDeal||Number(b.list_price)>sale(b));});list=list.slice();if(shopSort==='price-low')list.sort(function(a,b){return sale(a)-sale(b);});else if(shopSort==='price-high')list.sort(function(a,b){return sale(b)-sale(a);});else if(shopDeal)list.sort(function(a,b){return (1-sale(b)/Number(b.list_price||sale(b)))-(1-sale(a)/Number(a.list_price||sale(a)));});else list.sort(function(a,b){return String(b.created_at||'').localeCompare(String(a.created_at||''));});saveShopState();var gridEl=document.getElementById('baShopGrid');if(!list.length){window.__baAllList=[];window.__baAllShown=0;gridEl.innerHTML='<p class="ba-shop-note">কোনো বই পাওয়া যায়নি।</p>';}else if(!q&&!shopDeal&&!shopAuthor&&!shopCat&&shopType==='all'&&shopSort==='latest'&&list.length>10){var inStock=list.filter(function(b){return b.stock>0;});var popular=inStock.filter(function(b){return BaInterest.score(b.slug)>0;}).sort(function(a,b){return BaInterest.score(b.slug)-BaInterest.score(a.slug);}).slice(0,10);var deals=inStock.filter(function(b){return Number(b.list_price)>sale(b);}).sort(function(a,b){return (1-sale(b)/Number(b.list_price))-(1-sale(a)/Number(a.list_price));}).slice(0,10);function section(title,books,id){return books.length?'<section class="ba-shop-section"'+(id?' id="'+id+'"':'')+' aria-label="'+title+'"><div class="ba-shop-section-head"><h2>'+title+'</h2><span class="ba-shop-section-count">'+bn(books.length).replace('৳ ','')+'টি বই</span></div><div class="ba-shop-grid">'+books.map(cardHtml).join('')+'</div></section>':'';}var dealsHtml=deals.length?'<section class="ba-shop-section ba-deals" aria-label="সপ্তাহের অফার"><div class="ba-shop-section-head"><h2>সপ্তাহের অফার</h2><span class="ba-deals-nav"><button type="button" class="ba-deals-arrow" data-ba-deals-prev aria-label="আগের বই">‹</button><button type="button" class="ba-deals-arrow" data-ba-deals-next aria-label="পরের বই">›</button></span></div><div class="ba-deals-track" id="baDealsTrack" tabindex="0" aria-label="সপ্তাহের অফারের বই, পাশে টেনে দেখুন">'+deals.map(cardHtml).join('')+'</div><div class="ba-deals-dots" id="baDealsDots" aria-hidden="true">'+deals.map(function(_,i){return '<span class="ba-deals-dot'+(i===0?' is-active':'')+'"></span>';}).join('')+'</div></section>':'';var allHtml='<section class="ba-shop-section" aria-label="সব ছাপা বই"><div class="ba-shop-section-head"><h2>সব ছাপা বই</h2><span class="ba-shop-section-count">'+bn(list.length).replace('৳ ','')+'টি বই</span></div>'+baPagedHtml(list)+'</section>';var __blocks=[[Number(baSet('banner_order'))||1,baBannerHtml()],[Number(baSet('deals_order'))||2,baSet('deals_enabled')===false?'':dealsHtml],[Number(baSet('collections_order'))||3,baCollectionsHtml()],[Number(baSet('popular_order'))||4,baSet('popular_enabled')===false?'':section('জনপ্রিয় বই',popular,'baPopularSection')]];__blocks.sort(function(a,b){return a[0]-b[0];});var __notice=baSet('shop_notice')?'<p class="ba-shop-notice" role="status">'+esc(baSet('shop_notice'))+'</p>':'';var __maint=baShopOpen()?'':'<p class="ba-shop-notice is-maint" role="alert">'+esc(baSet('maintenance_message')||'দোকান সাময়িক বন্ধ আছে। বই দেখা যাবে, অর্ডার একটু পরে আবার চালু হবে।')+'</p>';gridEl.innerHTML=__notice+__maint+__blocks.map(function(x){return x[1];}).join('')+allHtml;initDeals();baBindMore();}else{gridEl.innerHTML=baPagedHtml(list);baBindMore();}BaInterest.paint();}var input=document.getElementById('baShopSearch');var paintTimer=null;input.addEventListener('input',function(){shopQ=input.value;saveShopState();if(paintTimer)clearTimeout(paintTimer);if(!shopQ.trim()){paint();return;}paintTimer=setTimeout(paint,180);});document.getElementById('baShopSearchBtn').addEventListener('click',paint);app.querySelectorAll('[data-tab]').forEach(function(btn){btn.addEventListener('click',function(){shopTab='all';shopAuthor='';shopCat='';shopDeal=false;catalogue();});});app.querySelectorAll('[data-dd-toggle]').forEach(function(btn){btn.addEventListener('click',function(e){e.stopPropagation();var wrap=btn.parentNode,panel=wrap.querySelector('.ba-dd-panel'),open=panel.hidden;app.querySelectorAll('.ba-dd-panel').forEach(function(x){x.hidden=true;});app.querySelectorAll('[data-dd-toggle]').forEach(function(x){x.setAttribute('aria-expanded','false');x.parentNode.classList.remove('is-open');});if(open){panel.hidden=false;btn.setAttribute('aria-expanded','true');wrap.classList.add('is-open');var inp=panel.querySelector('.ba-dd-search');if(inp&&window.matchMedia('(min-width:761px)').matches)inp.focus();}});});app.querySelectorAll('.ba-dd-panel').forEach(function(panel){panel.addEventListener('click',function(e){e.stopPropagation();});});if(!window.__baDdOutside){window.__baDdOutside=true;document.addEventListener('click',function(e){if(!e.target.closest||!e.target.closest('.ba-dd')){document.querySelectorAll('.ba-dd-panel').forEach(function(x){x.hidden=true;});document.querySelectorAll('[data-dd-toggle]').forEach(function(x){x.setAttribute('aria-expanded','false');x.parentNode.classList.remove('is-open');});}});document.addEventListener('keydown',function(e){if(e.key==='Escape'){document.querySelectorAll('.ba-dd-panel').forEach(function(x){x.hidden=true;});}});}app.querySelectorAll('[data-dd-search]').forEach(function(inp){inp.addEventListener('input',function(){var q=inp.value.trim().toLowerCase(),list=app.querySelector('[data-dd-list="'+inp.dataset.ddSearch+'"]'),shown=0;list.querySelectorAll('.ba-dd-item').forEach(function(item){var hit=!q||item.textContent.toLowerCase().indexOf(q)>-1;item.hidden=!hit;if(hit)shown++;});var none=list.querySelector('.ba-menu-none');if(none)none.hidden=shown>0;});});app.querySelectorAll('[data-dd-cat]').forEach(function(btn){btn.addEventListener('click',function(){shopCat=btn.dataset.ddCat;shopAuthor='';shopTab=shopCat?'cat':'all';catalogue();});});app.querySelectorAll('[data-dd-author]').forEach(function(btn){btn.addEventListener('click',function(){shopAuthor=btn.dataset.ddAuthor;shopCat='';shopTab=shopAuthor?'author':'all';catalogue();});});app.querySelectorAll('[data-dd-type]').forEach(function(btn){btn.addEventListener('click',function(){shopType=btn.dataset.ddType;saveShopState();catalogue();});});app.querySelectorAll('[data-dd-sort]').forEach(function(btn){btn.addEventListener('click',function(){shopSort=btn.dataset.ddSort;saveShopState();catalogue();});});app.querySelectorAll('[data-menu-search]').forEach(function(inp){inp.addEventListener('input',function(){var q=inp.value.trim().toLowerCase(),list=app.querySelector('[data-menu-list="'+inp.dataset.menuSearch+'"]'),shown=0;list.querySelectorAll('.ba-menu-item').forEach(function(item){var hit=!q||item.textContent.toLowerCase().indexOf(q)>-1;item.hidden=!hit;if(hit)shown++;});var none=list.querySelector('.ba-menu-none');if(none)none.hidden=shown>0;});});var __mb=document.getElementById('baMenuBtn');if(__mb){__mb.onclick=null;if(!__mb.dataset.baMenuBound){__mb.dataset.baMenuBound='1';__mb.addEventListener('click',function(){var mp=document.getElementById('baMenuPanel');if(mp&&mp.classList.contains('is-open'))closeMenu();else openMenu();});}}
app.querySelectorAll('.ba-menu-drop-head').forEach(function(head){head.addEventListener('click',function(){var body=head.parentNode.querySelector('.ba-menu-drop-body');var open=body.hidden;body.hidden=!open;head.setAttribute('aria-expanded',open?'true':'false');head.parentNode.classList.toggle('is-open',open);});});
document.getElementById('baMenuClose').addEventListener('click',closeMenu);if(menuOverlay)menuOverlay.addEventListener('click',closeMenu);if(!window.__baMenuEsc){window.__baMenuEsc=true;document.addEventListener('keydown',function(e){if(e.key==='Escape'){var mp=document.getElementById('baMenuPanel');if(mp&&mp.classList.contains('is-open'))closeMenu();}});}app.querySelectorAll('[data-menu-cat]').forEach(function(btn){btn.addEventListener('click',function(){shopCat=btn.dataset.menuCat;shopAuthor='';shopDeal=false;shopTab='cat';closeMenu();catalogue();window.scrollTo(0,0);});});app.querySelectorAll('[data-menu-author]').forEach(function(btn){btn.addEventListener('click',function(){shopAuthor=btn.dataset.menuAuthor;shopCat='';shopDeal=false;shopTab='author';closeMenu();catalogue();window.scrollTo(0,0);});});app.querySelectorAll('[data-menu-open]').forEach(function(btn){btn.addEventListener('click',function(){closeMenu();if(window.BaProfileCart)window.BaProfileCart.open(btn.dataset.menuOpen);});});app.querySelectorAll('[data-foot-open]').forEach(function(btn){btn.addEventListener('click',function(){if(window.BaProfileCart)window.BaProfileCart.open(btn.dataset.footOpen);});});app.querySelectorAll('[data-menu-action]').forEach(function(btn){btn.addEventListener('click',function(){var act=btn.dataset.menuAction;closeMenu();shopQ='';shopAuthor='';shopCat='';shopType='all';shopTab='all';shopDeal=(act==='deals');catalogue();if(act==='popular'){var el=document.getElementById('baPopularSection');if(el)el.scrollIntoView({behavior:'smooth'});}else window.scrollTo(0,0);});});if(shopScroll>0){window.scrollTo(0,shopScroll);shopScroll=0;}}function catalogueOld() {
    app.innerHTML = '<h1>ছাপা বই</h1><p class="ba-shop-muted">নতুন বইয়ের পাশাপাশি পুরান বই থাকলে একই বইয়ের পেজে দুটো অপশন পাবেন। ডেলিভারি ঢাকায় ৳ ৬০, ঢাকার বাইরে ৳ ১২০।</p>' +
      '<div class="ba-shop-grid">' + BOOKS.map(function (b) {
        return '<article class="ba-shop-card"><img src="' + esc(b.cover) + '" alt="">' +
          '<div><span class="ba-shop-badge">' + (b.copy_type === "used" ? "পুরান" : "নতুন") + '</span><span class="ba-shop-badge">' + (b.stock > 0 ? "স্টক " + bn(b.stock).replace("৳ ","") + " কপি" : "স্টক শেষ") + '</span>' +
          '<span class="ba-shop-badge">' + bn(Math.round(b.discount_percent)).replace("৳ ","") + '% ছাড়</span></div><h2>' + esc(b.title) + '</h2>' +
          '<p class="ba-shop-muted">' + esc(b.author) + '<br>' + esc(b.meta) + '</p>' +
          (b.note ? '<p class="ba-shop-muted">' + esc(b.note) + '</p>' : '') +
          '<p class="ba-shop-price"><s>' + bn(b.list_price) + '</s>' + bn(sale(b)) + '</p>' +
          (saleEnabled?'<a class="ba-shop-btn" href="/shop/' + esc(b.slug) + '/">কিনুন</a>':'<p class="ba-shop-noorder">প্রিভিউ উদাহরণ। অর্ডার এখন বন্ধ।</p><button class="ba-shop-btn" type="button" disabled aria-disabled="true">কিনুন, অর্ডার এখন বন্ধ</button>')+'</article>';
      }).join("") + "</div>";
  }

  function checkout(book) {
    if (!selected) return "";
    var price = selected.price;
    return '<section class="ba-shop-card"><h2>অর্ডার করুন</h2>' + trustHtml() +
      '<p class="ba-shop-muted">নির্বাচিত: <strong>' + esc(selected.label) + '</strong> · ' + bn(price) +
      ' · মাত্র ১ কপি</p><form class="ba-shop-form" id="baCheckout" novalidate>' +
      '<ol class="ba-checkout-steps" aria-label="অর্ডারের ধাপ"><li class="is-active" data-ba-step-dot="1"><span>১</span>ঠিকানা</li><li data-ba-step-dot="2"><span>২</span>কুপন</li><li data-ba-step-dot="3"><span>৩</span>পেমেন্ট</li></ol>' +
      '<section data-ba-single-step="1"><h3 class="ba-checkout-title">ডেলিভারির ঠিকানা</h3>' +
      '<label>নাম<input name="name" required autocomplete="name"></label>' +
      '<label>মোবাইল<input name="phone" required inputmode="tel" placeholder="01XXXXXXXXX"></label>' +
      '<label>ইমেইল (গেস্ট অর্ডারে লাগবে)<input name="email" type="email" autocomplete="email"></label>' +
      window.BaLocation.html() +
      '<p class="ba-checkout-error" data-ba-single-error role="alert"></p>' +
      '<div class="ba-checkout-nav"><span></span><button type="button" class="ba-shop-btn" data-ba-single-go="2">কুপনে যান →</button></div></section>' +
      '<section data-ba-single-step="2" hidden><h3 class="ba-checkout-title">কুপন থাকলে বসান</h3>' +
      (window.BaCoupon.html() || '<p class="ba-shop-muted">এখন কোনো কুপন চালু নেই।</p>') +
      '<p class="ba-shop-muted">কুপন না থাকলে সরাসরি পেমেন্টে যান।</p>' +
      '<div class="ba-checkout-nav"><button type="button" class="ba-shop-btn secondary" data-ba-single-go="1">← পেছনে</button><button type="button" class="ba-shop-btn" data-ba-single-go="3">পেমেন্টে যান →</button></div></section>' +
      '<section data-ba-single-step="3" hidden><h3 class="ba-checkout-title">পেমেন্ট ও অর্ডার</h3>' +
      '<label>পেমেন্ট<select name="payment_method">' +
      (selected.source_type === "broker" || baSet("cod_enabled") === false
        ?  '<option value="bkash">Bangla QR স্ক্যান করে পেমেন্ট</option>'
        :  '<option value="cod">ক্যাশ অন ডেলিভারি (COD)</option>' +
           (baSet("qr_enabled") === false ? "" : '<option value="bkash">Bangla QR স্ক্যান করে পেমেন্ট</option>')) +
      '</select></label>' +
      '<div class="ba-shop-qr" id="baQrBox" hidden><img src="/assets/donation-qr.png" alt="Bangla QR পেমেন্ট" width="220">' +
      '<p class="ba-shop-muted">QR স্ক্যান করে মোট টাকা পাঠান, তারপর Transaction ID দিন।</p></div>' +
      '<label id="baTrxField" hidden>Transaction ID (QR পেমেন্ট হলে লাগবে)<input name="payment_reference" aria-required="false"><small class="ba-field-error" data-error-for="payment_reference"></small></label>' +
      '<p class="ba-shop-muted">অর্ডার নিশ্চিত করার আগেই ডেলিভারি চার্জসহ মোট দেখতে পাবেন।</p><p class="ba-shop-total" id="baTotal"></p><p id="baOrderMsg" role="status"></p>' +
      '<button class="ba-shop-btn" type="submit" ' + (saleEnabled ? "" : "disabled") + '>' +
      (saleEnabled ? "অর্ডার নিশ্চিত করুন" : "বিক্রি এখনো চালু হয়নি") + '</button>' +
      '<div class="ba-checkout-nav"><button type="button" class="ba-shop-btn secondary" data-ba-single-go="2">← পেছনে</button><span></span></div></section></form></section>';
  }


  function isEbook(b){ return b && (b.format === "ebook" || b.format === "ebook_bundle"); }
  function isAccountEbook(b){ return isEbook(b) && b.ebook_access === "account"; }
  function previewUrlFor(b){
    if (!b || !b.preview_path) return "";
    /* Preview PDF lives in Cloudflare R2, served public by /api/ebook. */
    return "/api/ebook?action=preview&slug=" + encodeURIComponent(b.slug);
  }
  function shareBtnHtml(b){
    return '<button class="ba-shop-btn secondary" type="button" data-ba-share="' + esc(b.slug) +
      '" data-title="' + esc(b.title) + '">🔗 শেয়ার</button>';
  }
  function bindShare(book){
    var btn = app.querySelector("[data-ba-share]");
    if (!btn) return;
    btn.addEventListener("click", function(){
      var url = location.origin + "/shop/" + book.slug + "/";
      var data = { title: book.title + " | বই অরণ্য", text: book.title, url: url };
      if (window.AndroidApp && window.AndroidApp.shareText) { window.AndroidApp.shareText(data.title, url); return; }
      if (navigator.share) { navigator.share(data).catch(function(){}); return; }
      function done(){ btn.textContent = "✓ লিংক কপি হয়েছে"; setTimeout(function(){ btn.textContent = "🔗 শেয়ার"; }, 2000); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, done);
      else { var t=document.createElement("textarea"); t.value=url; document.body.appendChild(t); t.select(); try{document.execCommand("copy");}catch(e){} t.remove(); done(); }
    });
  }
  function seriesHtml(book){
    if (!book.series_slug) return "";
    var vols = BOOKS.filter(function(b){ return b.series_slug === book.series_slug && b.format === "ebook"; })
      .sort(function(a,b){ return (a.volume_no||0)-(b.volume_no||0); });
    var bundle = BOOKS.filter(function(b){ return b.series_slug === book.series_slug && b.format === "ebook_bundle"; })[0];
    if (!vols.length && !bundle) return "";
    var h = '<section class="ba-shop-review" aria-label="সিরিজ"><h2>' + esc(book.series_title || "সিরিজ") + '</h2>';
    if (bundle && bundle.slug !== book.slug)
      h += '<p><a class="ba-shop-btn" href="/shop/' + esc(bundle.slug) + '/">পুরো সিরিজ কিনুন · ' + bn(sale(bundle)) + '</a></p>';
    h += vols.map(function(v){
      return '<p>' + (v.volume_no ? "খণ্ড " + bn(v.volume_no).replace("৳ ","") + " · " : "") +
        (v.slug === book.slug ? "<strong>" + esc(v.title) + "</strong>" :
          '<a href="/shop/' + esc(v.slug) + '/">' + esc(v.title) + '</a>') +
        ' · ' + bn(sale(v)) + '</p>';
    }).join("") + '</section>';
    return h;
  }
  function bindEbookDownload(book){
    var box = document.getElementById("baEbookDownload");
    if (!box) return;
    var auth = null;
    try { auth = JSON.parse(localStorage.getItem("baShopAuthV1") || "null"); } catch(e){}
    var targets = book.format === "ebook_bundle"
      ? BOOKS.filter(function(b){ return b.series_slug === book.series_slug && b.format === "ebook"; })
          .sort(function(a,b){ return (a.volume_no||0)-(b.volume_no||0); })
      : [book];
    /* Server decides: access paid|account, download toggle on|off.
       Guest check is public so account books can invite signup. */
    Promise.all(targets.map(function(v){
      var h = {};
      if (auth && auth.access_token) h.Authorization = "Bearer " + auth.access_token;
      return fetch("/api/ebook?action=check&slug=" + encodeURIComponent(v.slug),
        { headers: h })
        .then(function(r){ return r.ok ? r.json() : null; })
        .then(function(j){ return { book: v, st: j || {} }; })
        .catch(function(){ return { book: v, st: {} }; });
    })).then(function(rows){
      var html = "";
      rows.forEach(function(row){
        var v = row.book, st = row.st;
        if (st.can_read) {
          html += '<p><button class="ba-shop-btn" type="button" data-ba-ebook-read="' +
            esc(v.slug) + '">📖 ' + esc(v.title) + ' পড়ুন</button>';
          if (st.can_download)
            html += ' <button class="ba-shop-btn secondary" type="button" data-ba-ebook-dl="' +
              esc(v.slug) + '">⬇ ডাউনলোড</button>';
          html += '</p>';
        } else if (st.access === "account" || v.ebook_access === "account") {
          html += '<p class="ba-shop-muted">এই বইটি অ্যাকাউন্ট থাকলেই ফ্রি পড়া যাবে।</p>' +
            '<p><button class="ba-shop-btn" type="button" data-ba-ebook-login="1">' +
            'অ্যাকাউন্ট খুলুন / লগইন করে পড়ুন</button></p>';
        } else {
          html += '<p class="ba-shop-muted">কেনার পর পেমেন্ট যাচাই হলে লগইন করে এখান থেকে বইটি পড়তে পারবেন।' +
            (st.allow_download ? '' : ' ডাউনলোড করা যাবে না।') + '</p>';
        }
      });
      box.innerHTML = html;
      box.querySelectorAll("[data-ba-ebook-read]").forEach(function(btn){
        btn.addEventListener("click", function(){
          openEbookReader(btn.getAttribute("data-ba-ebook-read"), auth, !!st.can_download);
        });
      });
      box.querySelectorAll("[data-ba-ebook-login]").forEach(function(btn){
        btn.addEventListener("click", function(){
          if (window.BaProfileCart) window.BaProfileCart.open("profile");
        });
      });
      box.querySelectorAll("[data-ba-ebook-dl]").forEach(function(btn){
        btn.addEventListener("click", function(){
          var slug = btn.getAttribute("data-ba-ebook-dl");
          btn.disabled = true; btn.textContent = "ডাউনলোড হচ্ছে…";
          fetch("/api/ebook?action=download&slug=" + encodeURIComponent(slug),
            { headers: { Authorization: "Bearer " + auth.access_token } })
            .then(function(r){ if (!r.ok) throw new Error(r.status); return r.blob(); })
            .then(function(blob){
              var a = document.createElement("a");
              a.href = URL.createObjectURL(blob);
              a.download = slug + ".pdf";
              document.body.appendChild(a); a.click(); a.remove();
              setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
              btn.disabled = false; btn.textContent = "⬇ ডাউনলোড";
            }).catch(function(){
              btn.disabled = false; btn.textContent = "ডাউনলোড হয়নি, আবার চেষ্টা করুন";
            });
        });
      });
    });
  }
  function openEbookReader(slug, auth, canDownload){
    var old = document.getElementById("baEbookReader");
    if (old) old.remove();
    var mode = "book", soundOn = true, night = false, candle = false, zoom = 1;
    try {
      var savedMode = localStorage.getItem("baReaderMode");
      if (savedMode === "single" || savedMode === "book") mode = savedMode;
      soundOn = localStorage.getItem("baReaderSound") !== "0";
      candle = localStorage.getItem("baReaderCandle") === "1";
    } catch(e){}
    var wrap = document.createElement("div");
    wrap.id = "baEbookReader";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", "বই পড়ুন");
    wrap.style.cssText = "position:fixed;inset:0;height:100dvh;z-index:9999;background:#111;overflow:auto";
    wrap.innerHTML =
      '<style>' +
      '#baEbookReader:fullscreen{width:100%;height:100%;background:#111}' +
      'body.ba-paid-reader-immersive header,body.ba-paid-reader-immersive #noticeBar,body.ba-paid-reader-immersive #installBar,body.ba-paid-reader-immersive #chatBtn,body.ba-paid-reader-immersive #baShopFab,body.ba-paid-reader-immersive #baAppFab{display:none!important}' +
      '#baEbookReader .ba-er-bar{position:sticky;top:0;z-index:2;background:#111;padding:8px;display:grid;grid-template-columns:auto auto auto auto 1fr auto auto auto auto auto;gap:6px;align-items:center;transition:opacity .25s ease,transform .25s ease}' +
      '#baEbookReader.ba-controls-hidden .ba-er-bar{display:none!important}' +
      '#baEbookReader.ba-controls-hidden{cursor:none}' +
      '#baEbookReader .ba-er-hint{position:fixed;left:50%;bottom:calc(18px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:5;background:rgba(17,17,17,.9);color:#eee;border:1px solid rgba(238,238,238,.45);border-radius:999px;padding:7px 13px;font-size:13px;line-height:1;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .3s ease}' +
      '#baEbookReader .ba-er-hint.show{opacity:1}' +
      '#baEbookReader .ba-er-bar button{height:40px;min-width:40px;padding:0 8px;border-radius:10px;white-space:nowrap;overflow:hidden}' +
      '#baEbookReader .ba-er-page{color:#eee;text-align:center;font-size:14px;min-width:72px}' +
      '#baEbookReader .ba-er-pages{margin:0 auto;padding:8px;box-sizing:border-box}' +
      '#baEbookReader .ba-er-pages.ba-book{display:grid;grid-template-columns:1fr 1fr;align-items:center;align-content:center;justify-content:center;max-width:1440px;min-height:calc(100dvh - 72px)}' +
      '#baEbookReader.ba-controls-hidden .ba-er-pages.ba-book{min-height:100dvh}' +
      '#baEbookReader .ba-er-pages.ba-single{display:block;max-width:820px}' +
      '#baEbookReader canvas,#baEbookReader .ba-er-blank{display:block;width:100%;height:auto;background:#fff;margin:0 auto 10px;box-shadow:0 2px 14px rgba(0,0,0,.35)}' +
      '#baEbookReader .ba-book canvas,#baEbookReader .ba-book .ba-er-blank{margin-bottom:0}' +
      '#baEbookReader .ba-left{border-radius:6px 0 0 6px;box-shadow:inset -18px 0 24px rgba(0,0,0,.16)}' +
      '#baEbookReader .ba-right{border-radius:0 6px 6px 0;box-shadow:inset 18px 0 24px rgba(0,0,0,.16)}' +
      '#baEbookReader .ba-hidden{display:none!important}' +
      '#baEbookReader.ba-night{background:#000}#baEbookReader.ba-night .ba-er-bar{background:#000}' +
      '#baEbookReader.ba-night canvas{filter:invert(1) hue-rotate(180deg)}' +
      '#baEbookReader.ba-candle{background:radial-gradient(ellipse 75% 58% at 50% 42%,rgba(255,176,66,.22),transparent 62%),radial-gradient(ellipse at center,#2b1b0d 0%,#171006 62%,#0d0803 100%)}' +
      '#baEbookReader.ba-candle .ba-er-bar{background:rgba(23,16,6,.92)}' +
      '#baEbookReader.ba-candle::after{content:"";position:fixed;inset:0;z-index:3;pointer-events:none;background:radial-gradient(ellipse 68% 54% at 50% 42%,rgba(255,183,77,.20),rgba(255,140,40,.07) 48%,transparent 72%),radial-gradient(ellipse at center,transparent 52%,rgba(18,9,1,.58) 100%);animation:baErCandleFlicker 3.6s ease-in-out infinite}' +
      '#baEbookReader.ba-candle::before{content:"\\1F56F\\FE0F";position:fixed;right:18px;bottom:14px;z-index:4;pointer-events:none;font-size:34px;line-height:1;filter:drop-shadow(0 0 20px rgba(255,170,60,.95)) drop-shadow(0 6px 10px rgba(0,0,0,.6));animation:baErCandleFlame 2.8s ease-in-out infinite}' +
      '@keyframes baErCandleFlicker{0%,100%{opacity:.86}22%{opacity:1}41%{opacity:.9}63%{opacity:1}82%{opacity:.93}}' +
      '@keyframes baErCandleFlame{0%,100%{transform:translateY(0) scale(1)}30%{transform:translateY(-1px) scale(1.04)}58%{transform:translateY(0) scale(.98)}80%{transform:translateY(-1px) scale(1.03)}}' +
      '#baEbookReader.ba-candle canvas{filter:sepia(.34) brightness(.97) contrast(1.02) saturate(1.06)}' +
      '#baEbookReader .ba-er-candle.ba-on{background:rgba(255,166,60,.35)!important;border-color:#ffb45e!important;box-shadow:0 0 14px rgba(255,166,60,.55)}' +
      '#baEbookReader .ba-er-pages{position:relative}' +
      '#baEbookReader .ba-er-text{position:absolute;overflow:hidden;line-height:1;z-index:4;user-select:text;-webkit-user-select:text;touch-action:auto}' +
      '#baEbookReader .ba-er-text span{position:absolute;white-space:pre;color:transparent;cursor:text;transform-origin:0 0;user-select:text;-webkit-user-select:text}' +
      '#baEbookReader .ba-er-text ::selection{background:rgba(46,93,51,.35)}' +
      '#baEbookReader .ba-er-marks{position:fixed;left:50%;bottom:calc(14px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:10000;display:none;gap:7px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:96vw;background:#243520;color:#eef3ea;border-radius:999px;padding:7px 10px;box-shadow:0 8px 24px rgba(0,0,0,.45)}' +
      '#baEbookReader .ba-er-marks.show{display:flex}' +
      '#baEbookReader .ba-er-marks button{background:transparent;border:1px solid rgba(238,243,234,.7);color:#eef3ea;border-radius:999px;padding:6px 12px;cursor:pointer;font:inherit}' +
      '#baEbookReader .ba-er-toast{position:fixed;left:50%;bottom:76px;transform:translateX(-50%);z-index:10001;display:none;background:#243520;color:#eef3ea;border-radius:12px;padding:11px 16px;max-width:92vw;text-align:center}' +
      '#baEbookReader .ba-er-toast.show{display:block}' +
      '#baEbookReader .ba-flip-leaf{position:absolute;z-index:20;pointer-events:none;transform-style:preserve-3d;will-change:transform;filter:drop-shadow(0 14px 18px rgba(0,0,0,.45))}' +
      '#baEbookReader .ba-flip-next{transform-origin:left center;animation:baErLeafNext .68s cubic-bezier(.45,.05,.25,1) both}' +
      '#baEbookReader .ba-flip-prev{transform-origin:right center;animation:baErLeafPrev .68s cubic-bezier(.45,.05,.25,1) both}' +
      '#baEbookReader .ba-flip-face{position:absolute;inset:0;overflow:hidden;background:linear-gradient(90deg,#fffaf0,#fff 22%,#f7efdc);backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:2px 7px 7px 2px}' +
      '#baEbookReader .ba-flip-back{transform:rotateY(180deg);border-radius:7px 2px 2px 7px}' +
      '#baEbookReader .ba-flip-face::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(60,40,10,.28),transparent 18%,transparent 72%,rgba(60,40,10,.16))}' +
      '#baEbookReader .ba-flip-prev .ba-flip-face::after{background:linear-gradient(270deg,rgba(60,40,10,.28),transparent 18%,transparent 72%,rgba(60,40,10,.16))}' +
      '#baEbookReader .ba-flip-face>canvas{width:100%!important;height:100%!important;margin:0!important;box-shadow:none!important}' +
      '#baEbookReader.ba-night .ba-flip-face>canvas{filter:invert(1) hue-rotate(180deg)}' +
      '#baEbookReader.ba-candle .ba-flip-face>canvas{filter:sepia(.34) brightness(.97) contrast(1.02) saturate(1.06)}' +
      '@keyframes baErLeafNext{0%{transform:perspective(1500px) rotateY(0deg) skewY(0deg)}38%{transform:perspective(1500px) rotateY(-72deg) skewY(-1.2deg)}62%{transform:perspective(1500px) rotateY(-112deg) skewY(1deg)}100%{transform:perspective(1500px) rotateY(-180deg) skewY(0deg)}}' +
      '@keyframes baErLeafPrev{0%{transform:perspective(1500px) rotateY(0deg) skewY(0deg)}38%{transform:perspective(1500px) rotateY(72deg) skewY(1.2deg)}62%{transform:perspective(1500px) rotateY(112deg) skewY(-1deg)}100%{transform:perspective(1500px) rotateY(180deg) skewY(0deg)}}' +
      '@media(max-width:700px){#baEbookReader .ba-er-bar{grid-template-columns:repeat(6,1fr);grid-template-rows:auto auto}' +
      '#baEbookReader #baEbookReaderClose{grid-column:1/3;grid-row:1}#baEbookReader .ba-er-zoom-out{grid-column:3;grid-row:1}#baEbookReader .ba-er-zoom-in{grid-column:4;grid-row:1}#baEbookReader .ba-er-fit{grid-column:5/7;grid-row:1}' +
      '#baEbookReader .ba-er-page{grid-column:2;grid-row:2;min-width:56px}#baEbookReader .ba-er-mode{grid-column:1;grid-row:2}' +
      '#baEbookReader .ba-er-sound{grid-column:3;grid-row:2}#baEbookReader .ba-er-candle{grid-column:4;grid-row:2}#baEbookReader .ba-er-night{grid-column:5;grid-row:2}#baEbookReader .ba-er-download{grid-column:6;grid-row:2}' +
      '#baEbookReader.ba-candle::before{right:10px;bottom:10px;font-size:25px}}' +
      '@media(min-width:1024px){' +
      '#baEbookReader{background:radial-gradient(ellipse at 50% 42%,rgba(253,246,221,.10),transparent 55%),radial-gradient(ellipse at center,#1c2b1c 0%,#101a10 62%,#0a120a 100%)}' +
      '#baEbookReader.ba-night{background:radial-gradient(ellipse at center,#0d150d 0%,#050805 70%)}' +
      '#baEbookReader .ba-er-pages.ba-book{padding:16px 20px;box-sizing:border-box}' +
      '#baEbookReader .ba-er-pages.ba-book::before{content:"";position:absolute;z-index:0;pointer-events:none;left:var(--ba-cover-x,0px);top:var(--ba-cover-y,0px);width:var(--ba-cover-w,0px);height:var(--ba-cover-h,0px);border-radius:14px;background:linear-gradient(90deg,rgba(255,255,255,.16),transparent 3%,transparent 97%,rgba(0,0,0,.38)),linear-gradient(135deg,#33663a,#1e4025 55%,#132a18);box-shadow:inset 0 0 0 1px rgba(212,175,55,.38),inset 0 0 46px rgba(0,0,0,.5),0 34px 74px rgba(0,0,0,.68),0 10px 26px rgba(0,0,0,.55)}' +
      '#baEbookReader .ba-er-pages.ba-book::after{content:"";position:absolute;z-index:3;pointer-events:none;left:calc(var(--ba-cover-x,0px) + 12px);top:calc(var(--ba-cover-y,0px) + 10px);width:calc(var(--ba-cover-w,0px) - 24px);height:calc(var(--ba-cover-h,0px) - 20px);border-radius:9px;background:linear-gradient(90deg,transparent calc(50% - 36px),rgba(60,40,10,.26) calc(50% - 7px),rgba(0,0,0,.44) calc(50% - 1px),rgba(255,250,230,.55) 50%,rgba(0,0,0,.44) calc(50% + 1px),rgba(60,40,10,.26) calc(50% + 7px),transparent calc(50% + 36px)),repeating-linear-gradient(90deg,rgba(122,96,55,.4) 0 1px,rgba(255,252,240,0) 1px 3px) left top/7px 100% no-repeat,repeating-linear-gradient(270deg,rgba(122,96,55,.4) 0 1px,rgba(255,252,240,0) 1px 3px) right top/7px 100% no-repeat,repeating-linear-gradient(0deg,rgba(122,96,55,.4) 0 1px,rgba(255,252,240,0) 1px 3px) left bottom/100% 7px no-repeat,repeating-linear-gradient(180deg,rgba(122,96,55,.28) 0 1px,rgba(255,252,240,0) 1px 3px) left top/100% 5px no-repeat,linear-gradient(90deg,rgba(60,40,10,.3),transparent 5%,transparent 95%,rgba(60,40,10,.3))}' +
      '#baEbookReader .ba-book canvas,#baEbookReader .ba-book .ba-er-blank{position:relative;z-index:1}' +
      '#baEbookReader .ba-left{border-radius:10px 3px 3px 10px;box-shadow:inset -26px 0 30px -22px rgba(60,40,10,.7),inset 10px 0 18px -14px rgba(60,40,10,.45)}' +
      '#baEbookReader .ba-right{border-radius:3px 10px 10px 3px;box-shadow:inset 26px 0 30px -22px rgba(60,40,10,.7),inset -10px 0 18px -14px rgba(60,40,10,.45)}' +
      '#baEbookReader:not(.ba-night):not(.ba-candle) .ba-book canvas{filter:sepia(.14) brightness(1.005) contrast(1.01)}' +
      '#baEbookReader.ba-night .ba-er-pages.ba-book::before{background:linear-gradient(90deg,rgba(255,255,255,.07),transparent 3%,transparent 97%,rgba(0,0,0,.5)),linear-gradient(135deg,#1a2c1e,#101f13 55%,#0a140c);box-shadow:inset 0 0 0 1px rgba(212,175,55,.2),inset 0 0 46px rgba(0,0,0,.65),0 34px 74px rgba(0,0,0,.8),0 10px 26px rgba(0,0,0,.65)}' +
      '#baEbookReader.ba-night .ba-er-pages.ba-book::after{opacity:.55}' +
      '#baEbookReader .ba-flip-face{border-radius:3px 10px 10px 3px}' +
      '#baEbookReader .ba-flip-back{border-radius:10px 3px 3px 10px}' +
      '}' +
      '@media(prefers-reduced-motion:reduce){#baEbookReader .ba-flip-leaf{animation:none!important;display:none!important}#baEbookReader.ba-candle::after,#baEbookReader.ba-candle::before{animation:none!important}}' +
      '</style>' +
      '<div class="ba-er-bar">' +
      '<button type="button" id="baEbookReaderClose" class="ba-shop-btn">বন্ধ করুন</button>' +
      '<button type="button" class="ba-shop-btn secondary ba-er-zoom-out" aria-label="ছোট করুন" title="ছোট করুন">−</button>' +
      '<button type="button" class="ba-shop-btn secondary ba-er-zoom-in" aria-label="বড় করুন" title="বড় করুন">+</button>' +
      '<button type="button" class="ba-shop-btn secondary ba-er-fit" aria-label="পৃষ্ঠা মাপে আনুন" title="পৃষ্ঠা মাপে আনুন">⛶</button>' +
      '<span class="ba-er-page" id="baEbookReaderMsg">…</span>' +
      '<button type="button" class="ba-shop-btn secondary ba-er-mode" aria-label="বই মোড" title="বই / এক পৃষ্ঠা">📖</button>' +
      '<button type="button" class="ba-shop-btn secondary ba-er-sound" aria-label="শব্দ চালু / বন্ধ" title="শব্দ চালু / বন্ধ">🔊</button>' +
      '<button type="button" class="ba-shop-btn secondary ba-er-candle" aria-label="মোমবাতির আলো" title="মোমবাতির আলো">🕯️</button>' +
      '<button type="button" class="ba-shop-btn secondary ba-er-night" aria-label="রাতের মোড" title="রাতের মোড">🌙</button>' +
      (canDownload ? '<button type="button" class="ba-shop-btn secondary ba-er-download" aria-label="ডাউনলোড" title="ডাউনলোড">⬇</button>' : '') +
      '</div><div class="ba-er-marks" role="toolbar"><button type="button" class="ba-er-hl">হাইলাইট</button><button type="button" class="ba-er-copy">কপি</button><button type="button" class="ba-er-card">কার্ড</button></div><div class="ba-er-toast" role="status"></div><div class="ba-er-hint" aria-hidden="true">👆 মাঝখানে চাপ দিলে বাটন আসবে</div><div id="baEbookReaderPages" class="ba-er-pages ba-book"></div>';
    document.body.appendChild(wrap);
    document.body.style.overflow = "hidden";
    wrap.addEventListener("contextmenu", function(e){ if (!canDownload) e.preventDefault(); });
    var msg = wrap.querySelector("#baEbookReaderMsg");
    var pagesBox = wrap.querySelector("#baEbookReaderPages");
    var modeBtn = wrap.querySelector(".ba-er-mode");
    var soundBtn = wrap.querySelector(".ba-er-sound");
    var nightBtn = wrap.querySelector(".ba-er-night");
    var candleBtn = wrap.querySelector(".ba-er-candle");
    var total = 0, spreadStart = 0, audioCtx = null, tapStart = null, flipping = false;
    var hideTimer = null, hintTimer = null, mouseAt = 0;
    var fullscreenEntered = false, fullscreenWanted = true, fullscreenTried = false;
    var HIDE_MS = 2500;
    function controlsHidden(){ return wrap.classList.contains("ba-controls-hidden"); }
    function scheduleHide(){
      clearTimeout(hideTimer);
      hideTimer = setTimeout(controlsHide, HIDE_MS);
    }
    function controlsShow(){
      var wasHidden = controlsHidden();
      wrap.classList.remove("ba-controls-hidden");
      if (wasHidden) apply();
      scheduleHide();
    }
    function controlsHide(){
      if (controlsHidden()) return;
      var sel = window.getSelection ? window.getSelection() : null;
      if (sel && !sel.isCollapsed && String(sel).trim()){ scheduleHide(); return; }
      wrap.classList.add("ba-controls-hidden");
      apply(); // spread refits to full height, exactly 2 pages
    }
    function controlsToggle(){
      if (controlsHidden()) controlsShow();
      else { clearTimeout(hideTimer); controlsHide(); }
    }
    function nativeImmersive(on){
      try {
        if (window.AndroidApp && typeof window.AndroidApp.setReaderImmersive === "function"){
          window.AndroidApp.setReaderImmersive(!!on);
          return true;
        }
      } catch(e){}
      return false;
    }
    function requestFullscreen(force){
      if (!fullscreenWanted) return;
      // Android WebView: native immersive-sticky hides the status
      // and navigation bars; element fullscreen alone does not.
      if (nativeImmersive(true)) return;
      if ((fullscreenTried && !force) || document.fullscreenElement) return;
      fullscreenTried = true;
      var tryEl = function(el){
        var req = el && (el.requestFullscreen || el.webkitRequestFullscreen);
        if (!req) return Promise.reject(new Error("no fullscreen"));
        var out = req.call(el);
        return out && out.then ? out : Promise.resolve();
      };
      tryEl(wrap).catch(function(){ return tryEl(document.documentElement); }).catch(function(){});
    }
    function onFullscreenChange(){
      if (document.fullscreenElement === wrap) fullscreenEntered = true;
      else if (fullscreenEntered){
        fullscreenEntered = false;
        fullscreenWanted = false; // user left fullscreen: do not force back
      }
      controlsShow(); apply();
    }
    function close(){
      clearTimeout(hideTimer); clearTimeout(hintTimer);
      wrap.classList.remove("ba-controls-hidden");
      document.body.classList.remove("ba-paid-reader-immersive");
      nativeImmersive(false);
      fullscreenWanted = false;
      if (fullscreenEntered && document.fullscreenElement === wrap){
        try {
          var out = document.exitFullscreen && document.exitFullscreen();
          if (out && out.catch) out.catch(function(){});
        } catch(e){}
      }
      fullscreenEntered = false;
      wrap.remove();
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
    }
    function pageEls(){ return Array.prototype.slice.call(pagesBox.querySelectorAll("canvas[data-page]")); }
    function clampSpread(i){
      if (!total) return 0;
      return Math.min(Math.floor(Math.max(0, i || 0) / 2) * 2, Math.floor((total - 1) / 2) * 2);
    }
    function currentIndex(){
      if (mode === "book") return spreadStart;
      var pages = pageEls(), idx = 0, top = wrap.scrollTop + (controlsHidden() ? 24 : 90);
      pages.forEach(function(el, i){ if (el.offsetTop <= top) idx = i; });
      return idx;
    }
    function apply(){
      var book = mode === "book";
      spreadStart = clampSpread(spreadStart);
      pagesBox.classList.toggle("ba-book", book);
      pagesBox.classList.toggle("ba-single", !book);
      var availH = Math.max(240, (wrap.clientHeight || window.innerHeight || 0) - (controlsHidden() ? 16 : 130));
      var desktop = (wrap.clientWidth || window.innerWidth || 0) >= 1024;
      if (book && desktop){
        // Real-book fit on PC: spread fills viewport height (width for
        // landscape pages) using the actual page aspect, no 1440 cap.
        var firstPage = pageEls()[spreadStart] || pageEls()[0];
        var aspect = 1.414;
        if (firstPage && firstPage.width > 0 && firstPage.height > 0 &&
            firstPage.dataset.done) aspect = firstPage.height / firstPage.width;
        var availW = Math.max(320, (wrap.clientWidth || window.innerWidth || 0) - 40);
        var spreadW = Math.min(availW, (2 * (availH - 32)) / aspect) * zoom;
        pagesBox.style.width = spreadW + "px";
        pagesBox.style.maxWidth = "none";
      } else {
        pagesBox.style.width = book ? "min(" + (100 * zoom) + "%, " + Math.max(320, availH * 1.414 * zoom) + "px)" : "";
        pagesBox.style.maxWidth = book ? (1440 * zoom) + "px" : (820 * zoom) + "px";
      }
      pageEls().forEach(function(el, i){
        el.classList.toggle("ba-left", book && i % 2 === 0);
        el.classList.toggle("ba-right", book && i % 2 === 1);
        el.classList.toggle("ba-hidden", book && (i < spreadStart || i > spreadStart + 1));
      });
      var blank = pagesBox.querySelector(".ba-er-blank");
      if (blank) blank.classList.toggle("ba-hidden", !book || spreadStart !== clampSpread(total - 1));
      modeBtn.textContent = book ? "📖" : "📄";
      modeBtn.setAttribute("aria-pressed", book ? "true" : "false");
      soundBtn.textContent = soundOn ? "🔊" : "🔇";
      soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
      nightBtn.textContent = night ? "☀️" : "🌙";
      nightBtn.setAttribute("aria-pressed", night ? "true" : "false");
      wrap.classList.toggle("ba-night", night);
      wrap.classList.toggle("ba-candle", candle);
      candleBtn.classList.toggle("ba-on", candle);
      candleBtn.setAttribute("aria-pressed", candle ? "true" : "false");
      candleBtn.setAttribute("aria-label", candle ? "মোমবাতির আলো বন্ধ করুন" : "মোমবাতির আলো চালু করুন");
      if (total) msg.textContent = book
        ? (spreadStart + 1) + (spreadStart + 2 <= total ? "-" + (spreadStart + 2) : "") + "/" + total
        : (currentIndex() + 1) + "/" + total;
      requestAnimationFrame(function(){ syncCover(); syncTextLayers(); });
    }
    // Desktop cover backing hugs the visible spread (scroll-content
    // coordinates), so zoom pan and flip stay aligned with the book.
    function syncCover(){
      var els = Array.prototype.slice.call(
        pagesBox.querySelectorAll("canvas[data-page], .ba-er-blank")
      ).filter(function(el){ return !el.classList.contains("ba-hidden") && el.offsetWidth > 0; });
      if (mode !== "book" || !els.length){
        pagesBox.style.setProperty("--ba-cover-w", "0px");
        pagesBox.style.setProperty("--ba-cover-h", "0px");
        return;
      }
      var left = Math.min.apply(null, els.map(function(el){ return el.offsetLeft; }));
      var top = Math.min.apply(null, els.map(function(el){ return el.offsetTop; }));
      var right = Math.max.apply(null, els.map(function(el){ return el.offsetLeft + el.offsetWidth; }));
      var bottom = Math.max.apply(null, els.map(function(el){ return el.offsetTop + el.offsetHeight; }));
      pagesBox.style.setProperty("--ba-cover-x", (left - 12) + "px");
      pagesBox.style.setProperty("--ba-cover-y", (top - 10) + "px");
      pagesBox.style.setProperty("--ba-cover-w", (right - left + 24) + "px");
      pagesBox.style.setProperty("--ba-cover-h", (bottom - top + 20) + "px");
    }
    function sound(){
      if (!soundOn) return;
      try {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === "suspended") audioCtx.resume();
        var ctx = audioCtx, now = ctx.currentTime, dur = 0.55;
        var buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        var data = buf.getChannelData(0), smooth = 0, max = 0.0001, i, x;
        for (i = 0; i < data.length; i++){
          x = i / data.length;
          smooth += 0.07 * ((Math.random() * 2 - 1) - smooth);
          data[i] = smooth * Math.pow(Math.sin(Math.PI * x), 1.6);
          if (Math.abs(data[i]) > max) max = Math.abs(data[i]);
        }
        for (i = 0; i < data.length; i++) data[i] *= 0.7 / max;
        var src = ctx.createBufferSource(); src.buffer = buf;
        var filter = ctx.createBiquadFilter(); filter.type = "lowpass"; filter.Q.value = 0.4;
        filter.frequency.setValueAtTime(1200, now);
        filter.frequency.linearRampToValueAtTime(550, now + dur);
        var gain = ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.03, now + 0.18);
        gain.gain.linearRampToValueAtTime(0.0165, now + 0.38);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -24; comp.knee.value = 18; comp.ratio.value = 12;
        comp.attack.value = 0.01; comp.release.value = 0.18;
        src.connect(filter); filter.connect(gain); gain.connect(comp); comp.connect(ctx.destination);
        src.start(now); src.stop(now + dur + 0.02);
      } catch(e){}
    }

    function reducedMotion(){
      try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
      catch(e){ return false; }
    }
    function flipClone(el){
      if (el && el.tagName === "CANVAS"){
        try {
          var c = document.createElement("canvas");
          c.width = el.width || 1; c.height = el.height || 1;
          c.getContext("2d").drawImage(el, 0, 0);
          return c;
        } catch(e){ /* shaded paper fallback */ }
      }
      var holder = document.createElement("div");
      holder.style.cssText = "width:100%;height:100%;background:linear-gradient(90deg,#e8dfc9,#fffaf0 18%,#fff)";
      return holder;
    }
    function makeLeaf(sourceEl, backEl, dir){
      if (!sourceEl || reducedMotion()) return null;
      var r = sourceEl.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      var leaf = document.createElement("div");
      leaf.className = "ba-flip-leaf " + (dir > 0 ? "ba-flip-next" : "ba-flip-prev");
      leaf.setAttribute("aria-hidden", "true");
      leaf.style.left = (sourceEl.offsetLeft || 0) + "px";
      leaf.style.top = (sourceEl.offsetTop || 0) + "px";
      leaf.style.width = r.width + "px";
      leaf.style.height = r.height + "px";
      var front = document.createElement("div");
      front.className = "ba-flip-face ba-flip-front";
      front.appendChild(flipClone(sourceEl));
      var back = document.createElement("div");
      back.className = "ba-flip-face ba-flip-back";
      back.appendChild(flipClone(backEl));
      leaf.appendChild(front); leaf.appendChild(back);
      return leaf;
    }
    function turn(dir){
      if (!total) return;
      if (mode === "book"){
        var next = clampSpread(spreadStart + dir * 2);
        if (next === spreadStart || flipping) return;
        var pages = pageEls();
        var sourceEl = dir > 0 ? (pages[spreadStart + 1] || pagesBox.querySelector(".ba-er-blank") || pages[spreadStart]) : pages[spreadStart];
        var backEl = dir > 0 ? pages[next] : (pages[next + 1] || null);
        var leaf = makeLeaf(sourceEl, backEl, dir);
        spreadStart = next; apply(); wrap.scrollTop = 0;
        if (leaf){
          flipping = true;
          pagesBox.appendChild(leaf);
          var doneLeaf = function(){ if (leaf.parentNode) leaf.parentNode.removeChild(leaf); flipping = false; };
          leaf.addEventListener("animationend", doneLeaf, { once: true });
          setTimeout(doneLeaf, 760);
        }
        sound(); return; // starts with the leaf animation
      }
      var idx = currentIndex(), nextSingle = Math.min(total - 1, Math.max(0, idx + dir)), moved = false;
      if (nextSingle !== idx){
        wrap.scrollTo({ top: Math.max(0, pageEls()[nextSingle].offsetTop - (controlsHidden() ? 12 : 70)), behavior: "smooth" }); moved = true;
      } else if (dir > 0 && wrap.scrollTop + wrap.clientHeight < wrap.scrollHeight - 4){
        wrap.scrollBy({ top: wrap.clientHeight * 0.9, behavior: "smooth" }); moved = true;
      } else if (dir < 0 && wrap.scrollTop > 4){
        wrap.scrollBy({ top: -wrap.clientHeight * 0.9, behavior: "smooth" }); moved = true;
      }
      if (moved){ sound(); setTimeout(apply, 350); }
    }
    function onKey(e){
      controlsShow(); // any key brings the bar back
      if (e.key === "Escape") close();
      if (!canDownload && (e.ctrlKey || e.metaKey) && ["s","p"].indexOf(e.key.toLowerCase()) >= 0) e.preventDefault();
      if (e.key === "ArrowRight" || e.key === "PageDown"){ e.preventDefault(); turn(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp"){ e.preventDefault(); turn(-1); }
    }
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    wrap.addEventListener("pointerdown", function(e){
      requestFullscreen(true); // retry inside a real tap if open was async
      if (e.target.closest && e.target.closest(".ba-er-bar")) controlsShow();
      else if (e.clientY <= 28) controlsShow(); // top edge
    });
    wrap.addEventListener("mousemove", function(e){
      var now = Date.now();
      if (now - mouseAt < 120) return;
      mouseAt = now;
      if (e.clientY <= 48 || (e.target.closest && e.target.closest(".ba-er-bar")))
        controlsShow(); // mouse to top / over bar on PC
    });
    wrap.addEventListener("focusin", function(e){
      if (e.target.closest && e.target.closest(".ba-er-bar")) controlsShow();
    });
    document.body.classList.add("ba-paid-reader-immersive");
    controlsShow();
    requestFullscreen();
    try {
      if (!localStorage.getItem("baReaderHintSeen")){
        localStorage.setItem("baReaderHintSeen", "1");
        var hint = wrap.querySelector(".ba-er-hint");
        if (hint){
          hint.classList.add("show");
          hintTimer = setTimeout(function(){ hint.classList.remove("show"); }, 3500);
        }
      }
    } catch(e){}
    wrap.addEventListener("scroll", function(){ if (mode === "single") apply(); }, { passive: true });
    wrap.querySelector("#baEbookReaderClose").addEventListener("click", close);
    modeBtn.addEventListener("click", function(){
      var keep = currentIndex();
      mode = mode === "book" ? "single" : "book";
      try {
        localStorage.setItem("baReaderMode", mode);
        localStorage.setItem("baReaderFlip", mode === "book" ? "1" : "0");
      } catch(e){}
      spreadStart = clampSpread(keep); apply();
      if (mode === "single" && pageEls()[keep]) wrap.scrollTop = Math.max(0, pageEls()[keep].offsetTop - (controlsHidden() ? 12 : 70));
      else wrap.scrollTop = 0;
    });
    soundBtn.addEventListener("click", function(){
      soundOn = !soundOn;
      try { localStorage.setItem("baReaderSound", soundOn ? "1" : "0"); } catch(e){}
      apply(); if (soundOn) sound();
    });
    nightBtn.addEventListener("click", function(){ night = !night; if (night && candle){ candle = false; try { localStorage.setItem("baReaderCandle", "0"); } catch(e){} } apply(); });
    candleBtn.addEventListener("click", function(){ candle = !candle; if (candle) night = false; try { localStorage.setItem("baReaderCandle", candle ? "1" : "0"); } catch(e){} apply(); });
    wrap.querySelector(".ba-er-zoom-in").addEventListener("click", function(){ zoom = Math.min(2.2, zoom * 1.2); apply(); });
    wrap.querySelector(".ba-er-zoom-out").addEventListener("click", function(){ zoom = Math.max(0.6, zoom / 1.2); apply(); });
    wrap.querySelector(".ba-er-fit").addEventListener("click", function(){ zoom = 1; apply(); wrap.scrollLeft = 0; });
    var dlBtn = wrap.querySelector(".ba-er-download");
    if (dlBtn) dlBtn.addEventListener("click", function(){
      dlBtn.disabled = true;
      fetch("/api/ebook?action=download&slug=" + encodeURIComponent(slug), {
        headers: { Authorization: "Bearer " + auth.access_token }
      }).then(function(r){ if (!r.ok) throw new Error(r.status); return r.blob(); })
      .then(function(blob){
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = slug + ".pdf";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
        dlBtn.disabled = false;
      }).catch(function(){ dlBtn.disabled = false; });
    });
    pagesBox.addEventListener("pointerdown", function(e){
      tapStart = null;
      if (e.isPrimary === false || (e.pointerType === "mouse" && e.button !== 0)) return;
      if (e.target.closest && e.target.closest("a,button,input,textarea,select")) return;
      tapStart = { id: e.pointerId, x: e.clientX, y: e.clientY, time: Date.now(),
        scrollTop: wrap.scrollTop, scrollLeft: wrap.scrollLeft };
    });
    pagesBox.addEventListener("pointermove", function(e){
      if (tapStart && e.pointerId === tapStart.id &&
          Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) > 12) tapStart = null;
    });
    pagesBox.addEventListener("pointercancel", function(){ tapStart = null; });
    pagesBox.addEventListener("pointerup", function(e){
      var start = tapStart; tapStart = null;
      if (!start || e.pointerId !== start.id || Date.now() - start.time > 600) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) return;
      if (Math.abs(wrap.scrollTop - start.scrollTop) > 6 || Math.abs(wrap.scrollLeft - start.scrollLeft) > 6) return;
      var sel = window.getSelection ? window.getSelection() : null;
      if (sel && !sel.isCollapsed && String(sel).trim()) return;
      var page = e.target.closest ? e.target.closest("canvas[data-page], .ba-er-blank, .ba-er-text") : null;
      if (page && page.classList.contains("ba-er-text")){
        var pc = pageEls()[Number(page.dataset.page) - 1];
        if (pc && pc.classList.contains("ba-left")){ turn(-1); return; }
        if (pc && pc.classList.contains("ba-right")){ turn(1); return; }
      }
      var r = pagesBox.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (e.clientY <= 28){ controlsShow(); return; } // top edge
      // Centre tap toggles the bar and never turns. Drag/pan, scroll,
      // long press and selection were rejected above, so zoom pan is safe.
      if (x >= r.width * 0.38 && x <= r.width * 0.62 &&
          y >= r.height * 0.30 && y <= r.height * 0.70){
        controlsToggle();
        return;
      }
      if (!controlsHidden()) scheduleHide(); // page tap: no forced bar
      if (mode === "single"){
        var edge = Math.min(64, r.width * 0.14);
        if (x <= edge) turn(-1); else if (x >= r.width - edge) turn(1);
        return;
      }
      if (page && page.classList.contains("ba-left")) turn(-1);
      else if (page && page.classList.contains("ba-right")) turn(1);
      else turn(x < r.width / 2 ? -1 : 1);
    });
    var marksBar = wrap.querySelector(".ba-er-marks");
    var marksToast = wrap.querySelector(".ba-er-toast");
    var pendingMark = null, scannedPages = {}, scannedChars = 0, scannedDecided = false;
    function toast(text){
      marksToast.textContent = text; marksToast.classList.add("show");
      setTimeout(function(){ marksToast.classList.remove("show"); }, 3000);
    }
    function marksKey(){ return "baPaidMarks:" + slug; }
    function loadMarks(){ try { return JSON.parse(localStorage.getItem(marksKey()) || "[]"); } catch(e){ return []; } }
    function saveMark(mark){
      var list = loadMarks(); list.push(mark);
      try { localStorage.setItem(marksKey(), JSON.stringify(list.slice(-200))); } catch(e){}
    }
    function syncTextLayers(){
      pageEls().forEach(function(canvas){
        var layer = canvas._tlDiv;
        if (!layer || !layer.isConnected) return;
        layer.classList.toggle("ba-hidden", canvas.classList.contains("ba-hidden"));
        if (layer.classList.contains("ba-hidden")) return;
        var baseW = parseFloat(layer.style.width) || canvas.clientWidth || 1;
        var scale = canvas.clientWidth ? canvas.clientWidth / baseW : 1;
        layer.style.left = canvas.offsetLeft + "px";
        layer.style.top = canvas.offsetTop + "px";
        layer.style.transformOrigin = "0 0";
        layer.style.transform = Math.abs(scale - 1) > 0.001 ? "scale(" + scale + ")" : "";
      });
    }
    function applyMarksToLayer(layer, pageNum){
      var marks = loadMarks().filter(function(m){ return m.page === pageNum; });
      if (!marks.length) return;
      var spans = Array.prototype.slice.call(layer.querySelectorAll("span"));
      marks.forEach(function(mark){
        var quote = String(mark.text || "").replace(/\s+/g, " ").trim();
        var chars = [], owner = [];
        spans.forEach(function(span, si){
          var txt = span.textContent || "";
          for (var i = 0; i < txt.length; i++){
            if (/\s/.test(txt[i])){ if (chars.length && chars[chars.length-1] !== " "){ chars.push(" "); owner.push(si); } }
            else { chars.push(txt[i]); owner.push(si); }
          }
          if (chars.length && chars[chars.length-1] !== " "){ chars.push(" "); owner.push(si); }
        });
        var at = chars.join("").indexOf(quote);
        if (at < 0) return;
        for (var k = at; k < at + quote.length; k++){
          if (spans[owner[k]]) spans[owner[k]].style.background = "rgba(255,213,74,.48)";
        }
      });
    }
    function buildTextLayer(page, canvas, viewport){
      if (!page.getTextContent) return;
      var pageNum = Number(canvas.dataset.page);
      page.getTextContent().then(function(tc){
        if (!canvas.isConnected) return;
        var layer = document.createElement("div");
        layer.className = "ba-er-text"; layer.dataset.page = pageNum;
        layer.style.width = viewport.width + "px";
        layer.style.height = viewport.height + "px";
        var chars = 0;
        (tc.items || []).forEach(function(item){
          if (!item || typeof item.str !== "string") return;
          chars += item.str.length;
          if (!item.str) return;
          var tx = [viewport.transform[0]*item.transform[0]+viewport.transform[2]*item.transform[1],
                    viewport.transform[1]*item.transform[0]+viewport.transform[3]*item.transform[1],
                    viewport.transform[0]*item.transform[2]+viewport.transform[2]*item.transform[3],
                    viewport.transform[1]*item.transform[2]+viewport.transform[3]*item.transform[3],
                    viewport.transform[0]*item.transform[4]+viewport.transform[2]*item.transform[5]+viewport.transform[4],
                    viewport.transform[1]*item.transform[4]+viewport.transform[3]*item.transform[5]+viewport.transform[5]];
          var fh = Math.sqrt(tx[2]*tx[2] + tx[3]*tx[3]) || 10;
          var span = document.createElement("span");
          span.textContent = item.str;
          span.style.left = tx[4] + "px";
          span.style.top = (tx[5] - fh) + "px";
          span.style.fontSize = fh + "px";
          layer.appendChild(span);
          var natural = span.offsetWidth, want = Math.abs(item.width || 0) * (viewport.scale || 1);
          if (natural > 0 && want > 0) span.style.transform = "scaleX(" + (want / natural) + ")";
        });
        if (canvas._tlDiv) canvas._tlDiv.remove();
        canvas._tlDiv = layer; pagesBox.appendChild(layer);
        if (!scannedPages[pageNum]){ scannedPages[pageNum] = 1; scannedChars += chars; }
        if (!scannedDecided && Object.keys(scannedPages).length >= Math.min(5, total || 5)){
          scannedDecided = true;
          if (scannedChars <= 20) toast("এটি স্ক্যান করা কপি, লেখা সিলেক্ট বা হাইলাইট করা যাবে না।");
        }
        applyMarksToLayer(layer, pageNum); syncTextLayers();
      }).catch(function(){});
    }
    function selectionInfo(){
      var sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
      var raw = sel.toString(), nonWs = raw.replace(/\s+/g, "").length;
      if (nonWs < 3 || nonWs > 2000) return null;
      var anchor = sel.anchorNode, focus = sel.focusNode;
      if (!anchor || !focus || (!pagesBox.contains(anchor) && !pagesBox.contains(focus))) return null;
      var el = (anchor.nodeType === 3 ? anchor.parentElement : anchor);
      if (!el || !pagesBox.contains(el)) el = (focus.nodeType === 3 ? focus.parentElement : focus);
      var layer = el && el.closest ? el.closest(".ba-er-text") : null;
      if (!layer) return null;
      return { text: raw.replace(/\s+/g, " ").trim(), page: Number(layer.dataset.page),
               range: sel.getRangeAt(0).cloneRange(), layer: layer };
    }
    function onSelectionChange(){
      pendingMark = selectionInfo();
      marksBar.classList.toggle("show", !!pendingMark);
      if (pendingMark) controlsShow();
    }
    document.addEventListener("selectionchange", onSelectionChange);
    marksBar.addEventListener("mousedown", function(e){ e.preventDefault(); });
    marksBar.addEventListener("pointerdown", function(e){ e.preventDefault(); });
    function copyText(text){
      function legacy(){
        var ta = document.createElement("textarea"); ta.value = text;
        ta.style.position = "fixed"; ta.style.left = "-9999px";
        document.body.appendChild(ta); ta.focus(); ta.select();
        var ok = false; try { ok = document.execCommand("copy"); } catch(e){}
        ta.remove(); return ok;
      }
      function done(ok){ toast(ok ? "কপি হয়েছে ✓" : "কপি হয়নি, লেখাটা ধরে কপি করে নিন"); }
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(text).then(function(){ done(true); }).catch(function(){ done(legacy()); });
      else done(legacy());
    }
    wrap.querySelector(".ba-er-copy").addEventListener("click", function(){
      if (pendingMark) copyText(pendingMark.text);
    });
    wrap.querySelector(".ba-er-hl").addEventListener("click", function(){
      if (!pendingMark) return;
      var mark = { text: pendingMark.text, page: pendingMark.page, ts: Date.now() };
      Array.prototype.forEach.call(pendingMark.layer.querySelectorAll("span"), function(span){
        var hit = false; try { hit = pendingMark.range.intersectsNode(span); } catch(e){}
        if (hit) span.style.background = "rgba(255,213,74,.48)";
      });
      saveMark(mark); pendingMark = null; marksBar.classList.remove("show");
      try { window.getSelection().removeAllRanges(); } catch(e){}
      toast("হাইলাইট সেভ হয়েছে ✓");
    });
    wrap.querySelector(".ba-er-card").addEventListener("click", function(){
      if (!pendingMark) return;
      var quote = pendingMark.text, cv = document.createElement("canvas");
      cv.width = 1080; cv.height = 1350;
      var ctx = cv.getContext("2d"); if (!ctx) return;
      ctx.fillStyle = "#f7f0e1"; ctx.fillRect(0, 0, 1080, 1350);
      ctx.strokeStyle = "#2e5d33"; ctx.lineWidth = 6; ctx.strokeRect(36, 36, 1008, 1278);
      ctx.textAlign = "center"; ctx.fillStyle = "#22301f";
      var words = quote.split(" "), lines = [], line = "";
      ctx.font = "54px Georgia, serif";
      words.forEach(function(w){
        var trial = line ? line + " " + w : w;
        if (ctx.measureText(trial).width <= 860) line = trial;
        else { if (line) lines.push(line); line = w; }
      });
      if (line) lines.push(line);
      var y = 360;
      lines.slice(0, 10).forEach(function(ln){ ctx.fillText(ln, 540, y); y += 86; });
      ctx.fillStyle = "#2e5d33"; ctx.font = "700 42px Georgia, serif";
      ctx.fillText(slug, 540, Math.max(y + 70, 1040));
      ctx.font = "32px Georgia, serif"; ctx.fillStyle = "#5c6b58";
      ctx.fillText("বই অরণ্য • boi-aranya.pages.dev", 540, 1246);
      cv.toBlob(function(blob){
        if (!blob){ copyText(quote); return; }
        var file = null;
        try { file = new File([blob], "boi-aranya-quote.png", { type: "image/png" }); } catch(e){}
        var canFile = false;
        try { canFile = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch(e){}
        if (canFile){
          navigator.share({ files: [file], text: quote }).catch(function(err){
            if (!err || err.name !== "AbortError") copyText(quote);
          });
        } else if (navigator.share){
          navigator.share({ text: quote }).catch(function(err){
            if (!err || err.name !== "AbortError") copyText(quote);
          });
        } else {
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = "boi-aranya-quote.png";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function(){ URL.revokeObjectURL(a.href); }, 4000);
          toast("কার্ড ডাউনলোড হয়েছে ✓");
        }
      }, "image/png");
    });
    function loadPdfJs(){
      if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
      return new Promise(function(res, rej){
        var sc = document.createElement("script");
        sc.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
        sc.onload = function(){
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
          res(window.pdfjsLib);
        };
        sc.onerror = rej;
        document.head.appendChild(sc);
      });
    }
    /* Reader speed: range-load the paid PDF (256 KB first chunk,
       tail + next chunk prefetched in parallel) instead of
       downloading the whole file before page 1. Persistent local
       cache only when this book's download toggle is ON for this
       entitled reader; download-off books stay memory-only.
       Falls back to the old full fetch if range is unavailable. */
    var BA_CHUNK = 262144;
    function baHash(str){
      var h = 5381;
      for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
      return h.toString(36);
    }
    var baOwner = auth && auth.user ? baHash(String(auth.user.id || auth.user.email || "").toLowerCase()) : "";
    var baCacheName = (canDownload && baOwner) ? "ba-reader-books-v1-" + baOwner : "";
    var baBookKey = "paid-" + baHash(slug);
    function baCacheReq(part){
      return new Request("https://boi-aranya.pages.dev/__reader_cache__/" + baBookKey + "/" + part);
    }
    function baCacheGet(part){
      if (!baCacheName || !("caches" in window)) return Promise.resolve(null);
      return caches.open(baCacheName).then(function(c){ return c.match(baCacheReq(part)); })
        .then(function(hit){ return hit ? hit.arrayBuffer() : null; })
        .then(function(buf){ return buf ? new Uint8Array(buf) : null; })
        .catch(function(){ return null; });
    }
    function baCachePut(part, bytes, total){
      if (!baCacheName || !("caches" in window) || !bytes || !bytes.length)
        return Promise.resolve();
      return caches.open(baCacheName).then(function(c){
        return c.put(baCacheReq(part), new Response(bytes.slice(),
          { headers: { "Content-Type": "application/octet-stream",
                       "X-Ba-Total": String(total || 0) } }));
      }).then(function(){
        try {
          var meta = JSON.parse(localStorage.getItem("baReaderCacheMetaV1") || "{}");
          var rec = meta[baBookKey] || { size: 0, parts: {} };
          rec.parts = rec.parts || {};
          rec.size = (rec.size || 0) - (rec.parts[part] || 0) + bytes.length;
          rec.parts[part] = bytes.length;
          rec.at = Date.now();
          if (total) rec.total = total;
          meta[baBookKey] = rec;
          localStorage.setItem("baReaderCacheMetaV1", JSON.stringify(meta));
        } catch(e){}
      }).catch(function(){});
    }
    var baMemo = {};
    function fetchRange(begin, end){
      var key = begin + "-" + end;
      if (baMemo[key]) return baMemo[key];
      var work = baCacheGet(key).then(function(hit){
        var total = 0;
        try {
          total = (JSON.parse(localStorage.getItem("baReaderCacheMetaV1") || "{}")[baBookKey] || {}).total || 0;
        } catch(e){}
        if (hit && total && hit.length === Math.min(end, total - 1) - begin + 1)
          return { bytes: hit, total: total };
        return fetch("/api/ebook?action=read&slug=" + encodeURIComponent(slug), {
          headers: { Authorization: "Bearer " + auth.access_token,
                     Range: "bytes=" + begin + "-" + end }
        }).then(function(r){
          if (r.status === 200)
            return r.arrayBuffer().then(function(buf){
              var all = new Uint8Array(buf);
              return { bytes: all.subarray(begin, Math.min(all.length, end + 1)),
                       total: all.length, whole: begin === 0 ? all : null };
            });
          if (r.status !== 206) throw new Error("read " + r.status);
          var cr = /bytes\s+(\d+)-(\d+)\/(\d+)/.exec(r.headers.get("Content-Range") || "");
          if (!cr) throw new Error("bad range");
          return r.arrayBuffer().then(function(buf){
            var bytes = new Uint8Array(buf);
            baCachePut(key, bytes, Number(cr[3]));
            return { bytes: bytes, total: Number(cr[3]) };
          });
        });
      });
      baMemo[key] = work;
      work.catch(function(){ if (baMemo[key] === work) delete baMemo[key]; });
      return work;
    }
    Promise.all([loadPdfJs(), fetchRange(0, BA_CHUNK - 1)])
    .then(function(pair){
      var lib = pair[0], first = pair[1];
      var fontParams = {
        cMapUrl: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/",
        cMapPacked: true,
        standardFontDataUrl: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/standard_fonts/"
      };
      if (first.whole || (first.total && first.bytes.length >= first.total))
        return lib.getDocument(Object.assign({ data: first.whole || first.bytes }, fontParams)).promise;
      if (!first.total) throw new Error("no total");
      var transport = new lib.PDFDataRangeTransport(first.total, first.bytes);
      transport.requestDataRange = function(begin, end){
        fetchRange(begin, end - 1).then(function(got){
          transport.onDataRange(begin, got.bytes);
        }).catch(function(){});
      };
      try {
        var tailBegin = Math.max(0, Math.floor((first.total - 1) / BA_CHUNK) * BA_CHUNK);
        if (tailBegin > 0) fetchRange(tailBegin, first.total - 1).catch(function(){});
        if (first.total > BA_CHUNK)
          fetchRange(BA_CHUNK, Math.min(first.total, BA_CHUNK * 2) - 1).catch(function(){});
      } catch(e){}
      return lib.getDocument(Object.assign({
        range: transport, disableAutoFetch: true, rangeChunkSize: BA_CHUNK
      }, fontParams)).promise;
    }).then(function(doc){
      total = doc.numPages;
      var observer = new IntersectionObserver(function(entries){
        entries.forEach(function(en){
          if (!en.isIntersecting || en.target.dataset.done) return;
          en.target.dataset.done = "1";
          var num = Number(en.target.dataset.page);
          doc.getPage(num).then(function(page){
            var vp0 = page.getViewport({ scale: 1 });
            var desktop = (wrap.clientWidth || 0) >= 1024;
            var targetW = desktop
              ? Math.min(1500, Math.max(720, (wrap.clientWidth || 800) * 0.62))
              : Math.min(1100, Math.max(360, (wrap.clientWidth || 800) * 0.75));
            var vp = page.getViewport({ scale: targetW / vp0.width });
            var canvas = en.target;
            var dpr = desktop ? Math.min(window.devicePixelRatio || 1, 2) : 1;
            canvas.width = vp.width * dpr; canvas.height = vp.height * dpr;
            canvas.style.aspectRatio = vp.width + " / " + vp.height;
            buildTextLayer(page, canvas, vp);
            return page.render({ canvasContext: canvas.getContext("2d"), viewport: vp,
              transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
          }).catch(function(){});
        });
      }, { root: wrap, rootMargin: "600px" });
      for (var i = 1; i <= doc.numPages; i++) {
        var c = document.createElement("canvas");
        c.dataset.page = i;
        c.style.aspectRatio = "1 / 1.414";
        pagesBox.appendChild(c);
        observer.observe(c);
      }
      if (doc.numPages % 2 === 1){
        var blank = document.createElement("div");
        blank.className = "ba-er-blank ba-right";
        blank.setAttribute("aria-hidden", "true");
        blank.style.aspectRatio = "1 / 1.414";
        pagesBox.appendChild(blank);
      }
      apply();
    }).catch(function(){
      msg.textContent = "খোলা যায়নি";
    });
  }
  function titlePage(book) {
    var used = USED.filter(function (c) { return c.book_slug === book.slug && c.status === "available" && c.stock > 0 && !c.preview_example; });
    var options = "";
    if (book.stock > 0 && !isAccountEbook(book)) {
      options += '<article class="ba-shop-card"><span class="ba-shop-badge">' + (isEbook(book) ? (book.format === "ebook_bundle" ? "পুরো সিরিজ · ই-বুক (PDF)" : "ই-বুক (PDF)") : book.copy_type === "used" ? "পুরান বই" : "নতুন বই") + '</span>' +
        (isEbook(book) ? '<span class="ba-shop-badge">ডেলিভারি চার্জ নেই</span>' : '<span class="ba-shop-badge">স্টক ' + bn(book.stock).replace("৳ ","") + ' কপি</span>') + '<span class="ba-shop-badge">' + bn(Math.round(discountPct(book))).replace("৳ ","") + '% ছাড়</span>' +
        '<p class="ba-shop-price"><s>' + bn(book.list_price) + '</s>' + bn(sale(book)) + '</p>' +
        '<button class="ba-shop-btn" data-select="new"'+(saleEnabled?'':' disabled aria-disabled="true"')+'>' + (isEbook(book) ? "ই-বুকটি কিনুন" : book.copy_type === "used" ? "পুরান বইটি নিন" : "নতুন বইটি নিন") + '</button></article>';
    }
    used.forEach(function (copy, i) {
      options += '<article class="ba-shop-card"><span class="ba-shop-badge">পুরান বই</span>' +
        '<span class="ba-shop-badge">মাত্র ১ কপি</span>' +
        (copy.preview_example ? '<span class="ba-shop-badge">প্রিভিউ উদাহরণ। আসল পুরান কপি নয়, অর্ডার করা যাবে না।</span>' : '') +
        '<p class="ba-shop-price">' + bn(copy.price) + '</p>' +
        '<p class="ba-shop-muted">অবস্থা: ' + esc(copy.condition) + '<br>' + esc(copy.defects) + '</p>' +
        '<p class="ba-shop-muted">' + (copy.source_type === "broker"
          ? "টাকা আগে বই অরণ্যের কাছে হোল্ড থাকবে। সেলারের তথ্য দেখানো হবে না।"
          : "বই অরণ্যের নিজের স্টক। COD চলতে পারে।") + '</p>' +
        '<button class="ba-shop-btn" data-select="used"'+(saleEnabled?'':' disabled aria-disabled="true"')+' data-index="' + i + '">পুরান বইটি নিন</button></article>';
    });
    if (!options && !isAccountEbook(book)) options = '<p class="ba-shop-note">এই বইটি এখন কেনা যাচ্ছে না।</p>';
    var preview = previewUrl(book);
    app.innerHTML = '<p class="ba-back-wrap"><a class="ba-back-pill" href="/shop/">← সব ছাপা বই</a></p><article class="ba-shop-card ba-shop-detail">' + coverHtml(book) +
      '<div><h1>' + esc(book.title) + '</h1>' +
      '<p class="ba-shop-author">' + esc(book.author) + '</p>' +
      (book.meta ? '<p class="ba-shop-muted">' + esc(book.meta) + '</p>' : '') +
      (book.note ? '<p class="ba-shop-muted">' + esc(book.note) + '</p>' : '') +
      '<p class="ba-shop-price">' + (isAccountEbook(book) ? '<strong>ফ্রি · অ্যাকাউন্ট থাকলেই পড়া যাবে</strong>' : (Number(book.list_price) > sale(book) ? '<s>' + bn(book.list_price) + '</s>' : '') + '<strong>' + bn(sale(book)) + '</strong>') + '</p>' +
      /* Buy/add-cart sit right under the price on mobile and
         desktop, not below review/author/reader-review blocks. */
      '<div class="ba-shop-detail-actions">' +
      (isAccountEbook(book) ? '' : book.stock > 0 && saleEnabled ? '<button class="ba-shop-btn ba-shop-buy-now" type="button" id="baDetailBuy">কিনুন</button>'
        : book.stock > 0 ? '<button class="ba-shop-btn ba-shop-buy-now" type="button" disabled aria-disabled="true">অর্ডার এখন বন্ধ</button>'
        : '<button class="ba-shop-btn ba-shop-buy-now" type="button" disabled aria-disabled="true">স্টক শেষ</button>') +
      (book.stock > 0 && !isAccountEbook(book) ? '<button class="ba-shop-btn secondary ba-shop-add-cart-detail" type="button" data-ba-add="' + esc(book.slug) + '" data-copy-type="' + esc(book.copy_type || "new") + '" data-title="' + esc(book.title) + '" data-author="' + esc(book.author) + '" data-cover="' + esc(coverFor(book)) + '" data-price="' + sale(book) + '" data-stock="' + book.stock + '" data-source-type="' + esc(book.source_type || "own_stock") + '" aria-label="কার্টে যোগ করুন" title="কার্টে যোগ করুন">🛒</button>' : '') +
      wishBtnHtml(book, true) + shareBtnHtml(book) +
      (isEbook(book) && previewUrlFor(book) ? '<a class="ba-shop-btn secondary" href="' + esc(previewUrlFor(book)) + '" target="_blank" rel="noopener">প্রিভিউ পড়ুন (' + bn(book.preview_pages || 7).replace("৳ ","") + ' পৃষ্ঠা)</a>' : '') +
      (!isEbook(book) && preview ? '<a class="ba-shop-btn secondary" href="' + esc(preview) + '">একটু পড়ে দেখুন</a>' : '') + '</div>' +
      (isEbook(book) ? '<div id="baEbookDownload"></div>' + seriesHtml(book) : '') +
      BaInterest.html(book.slug) +
      reviewHtml(book) +
      authorHtml(book) +
      BaReaderReviews.html(book.slug) +
      '</div></article>' +
      (saleEnabled?'':'<p class="ba-shop-noorder" role="status">প্রিভিউ মোড। অর্ডার এখন বন্ধ, কেনার বোতাম নিষ্ক্রিয়।</p>')+'<div class="ba-shop-options" id="baShopOptions">' + options + '</div><div id="baCheckoutWrap"></div>' +
      (!isAccountEbook(book) && book.stock > 0 && saleEnabled ? '<div class="ba-shop-sticky-order"><span class="ba-shop-sticky-price">' + bn(sale(book)) + '</span><button class="ba-shop-btn" type="button" id="baStickyOrder">অর্ডার করুন</button></div>' : book.stock <= 0 ? '<div class="ba-shop-sticky-order"><span class="ba-shop-sticky-price">' + bn(sale(book)) + '</span><button class="ba-shop-btn" type="button" disabled aria-disabled="true">স্টক শেষ</button></div>' : '') + '<div class="ba-shop-sticky-spacer" aria-hidden="true"></div>';

    BaReaderReviews.mount(book.slug);
    bindReviewToggle(book);
    bindShare(book);
    if (isEbook(book)) bindEbookDownload(book);
    syncShopContact();
    app.querySelectorAll("[data-select]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.dataset.select === "new") {
          selected = { option_type: book.copy_type === "used" ? "used" : "new", used_copy_id: null, source_type: isEbook(book) ? "broker" : "own_stock", price: sale(book), label: isEbook(book) ? "ই-বুক (PDF)" : book.copy_type === "used" ? "পুরান বই" : "নতুন বই" };
        } else {
          var copy = used[Number(btn.dataset.index)];
          selected = { option_type: "used", used_copy_id: copy.id, source_type: copy.source_type,
            price: copy.price, label: "পুরান বই (" + copy.condition + ")" };
        }
        document.getElementById("baCheckoutWrap").innerHTML = checkout(book);
        syncShopContact();
        bindCheckout(book);
        document.getElementById("baCheckoutWrap").scrollIntoView({ behavior: "smooth" });
      });
    });
    function startOrder() {
      var wrap = document.getElementById("baCheckoutWrap");
      if (wrap && wrap.innerHTML) { wrap.scrollIntoView({ behavior: "smooth" }); return; }
      var first = app.querySelector('[data-select="new"]') || app.querySelector('[data-select]');
      if (first) first.click();
      else { var opts = document.getElementById("baShopOptions"); if (opts) opts.scrollIntoView({ behavior: "smooth" }); }
    }
    var detailBuy = document.getElementById("baDetailBuy");
    if (detailBuy) detailBuy.addEventListener("click", startOrder);
    var sticky = document.getElementById("baStickyOrder");
    if (sticky) sticky.addEventListener("click", startOrder);
  }

  var FIELD_ERRORS = { payment_reference: "QR পেমেন্টের Transaction ID দিন।", name: "নাম ঠিক করে দিন।", phone: "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।", email: "সঠিক ইমেইল ঠিকানা দিন।", address: "বিস্তারিত ঠিকানা দিন।", location: "বিভাগ, জেলা ও থানা সিলেক্ট করুন।", area: "ঠিকানা অনুযায়ী ডেলিভারি এলাকা মিলছে না।", payment_method: "পেমেন্টের ধরন সিলেক্ট করুন।", quantity: "বইয়ের সংখ্যা ঠিক করুন।", items: "কার্টে বই যোগ করুন।" };
  function fieldErrorText(d) {
    var fields = d && Array.isArray(d.fields) ? d.fields : [];
    var msgs = fields.map(function (f) { return FIELD_ERRORS[f]; }).filter(Boolean);
    return msgs.length ? msgs.join(" ") : "";
  }
  function bindCheckout(book) {
    var form = document.getElementById("baCheckout");
    if (!form) return;
    var total = document.getElementById("baTotal"), loc = null;
    function paint(p) {
      loc = p || loc;
      /* No district yet means no zone: do not show a total that
         quietly leaves the delivery charge out. Once Dhaka (or any
         district) is selected, its charge is always added. */
      var hasZone = isEbook(book) || !!(loc && loc.delivery_zone);
      var d = isEbook(book) ? 0 : hasZone ? delivery(loc.delivery_zone) : 0;
      var disc = window.BaCoupon.discountFor(selected.price, d);
      total.textContent = "বই " + bn(selected.price) +
        (isEbook(book) ? " + ডেলিভারি চার্জ নেই" : hasZone ? " + ডেলিভারি " + bn(d) : " + ডেলিভারি (জেলা সিলেক্ট করলে বসবে)") +
        (disc ? " − কুপন " + bn(disc) : "") +
        (hasZone ? " = মোট " + bn(selected.price + d - disc) : "");
    }
    window.BaLocation.bind(form, { onChange: paint }); paint();
    var singleStep = 1;
    function showSingle(to) {
      singleStep = to;
      form.querySelectorAll("[data-ba-single-step]").forEach(function (x) { x.hidden = Number(x.dataset.baSingleStep) !== to; });
      form.querySelectorAll("[data-ba-step-dot]").forEach(function (x) {
        var n = Number(x.dataset.baStepDot);
        x.classList.toggle("is-active", n === to); x.classList.toggle("is-done", n < to);
        x.querySelector("span").textContent = n < to ? "✓" : ["", "১", "২", "৩"][n];
      });
      form.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    form.querySelectorAll("[data-ba-single-go]").forEach(function (b) {
      b.addEventListener("click", function () {
        var to = Number(b.dataset.baSingleGo);
        if (to > singleStep && singleStep === 1) {
          var err = form.querySelector("[data-ba-single-error]");
          var nm = String(form.elements.name.value || "").trim();
          var ph = String(form.elements.phone.value || "").replace(/\D/g, "");
          if (ph.indexOf("880") === 0) ph = ph.slice(2);
          if (nm.length < 2) { if (err) err.textContent = "নাম ঠিক করে দিন।"; form.elements.name.focus(); return; }
          if (!/^01[3-9]\d{8}$/.test(ph)) { if (err) err.textContent = "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।"; form.elements.phone.focus(); return; }
          if (!window.BaLocation.validate(form).ok) { if (err) err.textContent = "বিভাগ, জেলা, থানা ও বিস্তারিত ঠিকানা দিন।"; return; }
        }
        showSingle(to);
      });
    });
    var pay = form.elements.payment_method, qrBox = document.getElementById("baQrBox");
    function paintQr() { var hide = !pay || pay.value === "cod"; if (qrBox) { qrBox.hidden = hide; qrBox.style.display = hide ? "none" : ""; } var trx = document.getElementById("baTrxField"); if (trx) { trx.hidden = hide; trx.style.display = hide ? "none" : ""; var inp = trx.querySelector("input"); if (inp) { inp.required = !hide; inp.setAttribute("aria-required", hide ? "false" : "true"); } } }
    if (pay) pay.addEventListener("change", paintQr);
    paintQr();
    var couponBtn = form.querySelector("[data-ba-coupon-apply]");
    if (couponBtn) couponBtn.addEventListener("click", function () {
      var inp = form.elements.coupon_code, cmsg = form.querySelector(".ba-coupon-msg");
      var d = loc ? delivery(loc.delivery_zone) : 0;
      window.BaCoupon.quote(inp.value, selected.price, d).then(function (r) {
        if (r && r.ok) {
          window.BaCoupon.set({ code: r.code, discount_type: r.discount_type,
            discount_value: r.discount_value, max_discount: r.max_discount,
            min_subtotal: r.min_subtotal });
          if (cmsg) { cmsg.textContent = "কুপন বসেছে, ছাড় " + bn(r.discount);
            cmsg.classList.remove("is-error"); cmsg.classList.add("is-success");
            cmsg.setAttribute("role", "status"); }
        } else {
          window.BaCoupon.set(null);
          if (cmsg) { cmsg.textContent = window.BaCoupon.errorText(r, selected.price);
            cmsg.classList.remove("is-success"); cmsg.classList.add("is-error");
            cmsg.setAttribute("role", "alert"); }
        }
        paint();
      });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!saleEnabled || !baShopOpen()) return;
      var fd = new FormData(form);
      if (fd.get("payment_method") !== "cod" && String(fd.get("payment_reference") || "").trim().length < 4) {
        var trxErr = form.querySelector('[data-error-for="payment_reference"]');
        if (trxErr) trxErr.textContent = "QR পেমেন্টের Transaction ID দিন।";
        var trxInp = form.elements.payment_reference; if (trxInp) trxInp.focus();
        return;
      }
      var locPayload = window.BaLocation.validate(form);
      if (!locPayload.ok) return;
      var payload = {
        slug: book.slug, option_type: selected.option_type, used_copy_id: selected.used_copy_id || null,
        source_type: selected.source_type, mode: (window.BaProfileCart && window.BaProfileCart.auth && window.BaProfileCart.auth() && window.BaProfileCart.auth().access_token) ? "account" : "guest", name: fd.get("name"), phone: fd.get("phone"),
        email: fd.get("email"), address: locPayload.address, address_detail: locPayload.address_detail,
        division_id: locPayload.division_id, division: locPayload.division,
        district_id: locPayload.district_id, district: locPayload.district,
        thana_id: locPayload.thana_id, thana: locPayload.thana,
        area: locPayload.delivery_zone, delivery_zone: locPayload.delivery_zone, quantity: 1,
        payment_method: fd.get("payment_method"), payment_reference: fd.get("payment_reference") || null, coupon_code: (window.BaCoupon.get() || {}).code || null,
        idempotency_key: window.__baStableIdemKey(JSON.stringify([book.slug,selected.option_type,selected.used_copy_id,fd.get("phone"),fd.get("email"),locPayload.district_id,locPayload.thana_id,fd.get("payment_method"),fd.get("payment_reference")||"", (window.BaCoupon.get() || {}).code || ""])), website: ""
      };
      var msg = document.getElementById("baOrderMsg");
      var submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "অর্ডার পাঠানো হচ্ছে…"; }
      msg.textContent = "অর্ডার পাঠানো হচ্ছে…";
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var kill = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : null;
      var headers = { "Content-Type": "application/json" };
      var auth = window.BaProfileCart && window.BaProfileCart.auth && window.BaProfileCart.auth();
      if (auth && auth.access_token) headers.Authorization = "Bearer " + auth.access_token;
      fetch("/api/shop/order", { method: "POST", headers: headers,
        body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined })
        .then(function (r) { if (kill) clearTimeout(kill); return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          if (x.ok) {
            if (window.__baSaveCheckoutProfile) {
              try { window.__baSaveCheckoutProfile(fd, locPayload); } catch (e) {}
            }
            var o = (x.d && x.d.order) || {};
            var code = o.reference || o.order_code || o.code || "";
            document.getElementById("baCheckoutWrap").innerHTML =
              '<section class="ba-shop-card"><h2>অর্ডার নেওয়া হয়েছে</h2>' +
              (code ? '<p>অর্ডার নম্বর: <strong>' + esc(code) + '</strong></p>' : '') +
              '<p class="ba-shop-muted">আমরা যাচাই করে ইমেইল ও ফোনে নিশ্চিত করব। পেমেন্ট করে থাকলে Transaction ID সংরক্ষণ করুন।</p>' +
              '<p><a href="/shop/">আরও বই দেখুন</a> · <a href="/">হোমপেজ</a></p></section>';
            document.getElementById("baCheckoutWrap").scrollIntoView({ behavior: "smooth" });
            return;
          }
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "অর্ডার নিশ্চিত করুন"; }
          msg.className = "ba-shop-error";
          msg.textContent = fieldErrorText(x.d) || window.BaCoupon.orderErrorText(x.d) || "অর্ডার নেওয়া যায়নি। স্টক বা তথ্য আবার যাচাই করুন।";
        })
        .catch(function () { if (kill) clearTimeout(kill); if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "অর্ডার নিশ্চিত করুন"; } msg.className = "ba-shop-error"; msg.textContent = "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।"; });
    });
  }

  var catalogueSlow = false, catalogueLoadSeq = 0;
  function clearShopStatus() {
    if (!status) return;
    status.innerHTML = "";
    status.removeAttribute("aria-label");
    status.hidden = true;
  }
  function render() {
    BaInterest.load();
    clearShopStatus();
    if (catalogueState === "loading") {
      /* sajano17: skeleton cards only, no loading text */
      app.innerHTML = '<div role="status" aria-label="বই আসছে"><div class="ba-shop-skeleton-grid">' + '<div class="ba-shop-skeleton" aria-hidden="true"><div class="ba-shop-skel cover"></div><div class="ba-shop-skel line"></div><div class="ba-shop-skel line short"></div><div class="ba-shop-skel btn"></div></div>'.repeat(10) + '</div></div>' +
        (catalogueSlow
          ? '<p class="ba-shop-note" role="status">বই আসতে সময় লাগছে। নেটওয়ার্ক ধীর হতে পারে।</p>' +
            '<button class="ba-shop-btn" type="button" id="baShopRetrySlow">আবার চেষ্টা করুন</button>'
          : "");
      var slowRetry = document.getElementById("baShopRetrySlow");
      if (slowRetry) slowRetry.addEventListener("click", function () { startCatalogueLoad(); });
      return;
    }
    if (catalogueState === "error") {
      app.innerHTML = '<p class="ba-shop-note" role="alert">বইয়ের তালিকা লোড হয়নি। নেটওয়ার্ক দেখে আবার চেষ্টা করুন।</p>' +
        '<button class="ba-shop-btn" type="button" id="baShopRetry">আবার চেষ্টা করুন</button>';
      var retry = document.getElementById("baShopRetry");
      if (retry) retry.addEventListener("click", function () { startCatalogueLoad(); });
      return;
    }
    if (!slug) { catalogue(); return; }
    var book = BOOKS.filter(function (b) { return b.slug === slug || b.old_slug === slug; })[0]; if (book && book.slug !== slug) { try { history.replaceState(null, "", "/shop/" + book.slug + "/"); } catch(e){} slug = book.slug; }
    if (!book) { app.innerHTML = '<p class="ba-shop-note">এই বইয়ের শপ পেজ পাওয়া যায়নি। <a href="/shop/">সব ছাপা বই দেখুন</a></p>'; return; }
    titlePage(book);
  }

  render();
  /* sajano23: catalogue must not die on one failed request.
     Root cause of the live error screen: Promise.all coupled the
     availability gate with the books query, so ANY rejection (one
     transient network failure, a 400 from a renamed/missing column
     in the long select, or the availability endpoint) threw away
     the whole catalogue. Now: availability failure only closes
     ordering, books retry with timeout, select falls back to a
     minimal column set, and the last good catalogue is cached. */
  var BOOKS_CACHE_KEY = "baShopBooksV1";
  function fetchJsonTimeout(url, opts, ms) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var kill = ctl ? setTimeout(function () { ctl.abort(); }, ms || 8000) : null;
    var o = Object.assign({}, opts || {}, ctl ? { signal: ctl.signal } : {});
    return fetch(url, o).then(function (r) {
      if (kill) clearTimeout(kill);
      if (!r.ok) throw new Error("http " + r.status);
      return r.json();
    }, function (e) { if (kill) clearTimeout(kill); throw e; });
  }
  function loadAvailability() {
    /* One short try: availability only gates ordering, it must
       never hold the catalogue skeleton hostage. */
    return fetchJsonTimeout("/api/shop/availability", { credentials: "same-origin" }, 4000)
      .catch(function () { return { enabled: false, items: [] }; });
  }
  function loadBooks() {
    var base = "https://abupzbefkpcwziiponql.supabase.co/rest/v1/books?select=";
    var head = { headers: { apikey: "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS", Authorization: "Bearer sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS" } };
    var tail = "&status=eq.available&order=title.asc";
    var selects = [
      "slug,title,author,author_id,authors(name,bio,photo_url),category,description,cover_url,price,discount_price,list_price,discount_percent,stock,status,copy_type,created_at,format,series_slug,series_title,volume_no,preview_path,preview_pages,ebook_access,ebook_allow_download",
      "slug,title,author,author_id,authors(name,bio,photo_url),category,description,cover_url,price,discount_price,list_price,discount_percent,stock,status,copy_type,created_at",
      "slug,title,author,category,description,cover_url,price,discount_price,list_price,discount_percent,stock,status,copy_type,created_at",
      "slug,title,author,cover_url,price,list_price,discount_percent,stock,status"
    ];
    function attempt(i, tries) {
      return fetchJsonTimeout(base + selects[i] + tail, head, 6000).catch(function (e) {
        /* Column-shape errors (400) fall back to a smaller select;
           network/timeout retries the SAME select once. The old
           loop could chain 9 fetches x 8s of skeleton. */
        if (/^http 4/.test(e && e.message || "") && i + 1 < selects.length)
          return attempt(i + 1, tries);
        if (tries < 1) return new Promise(function (res) { setTimeout(res, 600); })
          .then(function () { return attempt(i, tries + 1); });
        throw e;
      });
    }
    return attempt(0, 0);
  }
  function applyRows(rows) {
      var old = {}; BOOKS.forEach(function(b){old[b.slug]=b;}); BOOKS.length = 0;
      rows.forEach(function(r){ var o = old[r.slug] || {}; BOOKS.push({ slug: r.slug, title: r.title, author: (r.authors && r.authors.name) || r.author || o.author || "", author_id: r.author_id || o.author_id || null, author_bio: (r.authors && r.authors.bio) || o.author_bio || "", author_photo: (r.authors && r.authors.photo_url) || o.author_photo || "", meta: o.meta || "", note: o.note || "", category: r.category || o.category || "", list_price: Number(r.list_price || r.price), sale_price: Number(r.discount_price || 0), discount_percent: Number(r.discount_percent || 0), stock: Number(r.stock || 0), copy_type: r.copy_type || "new", condition: r.condition || r.condition_grade || o.condition || "", created_at: r.created_at || o.created_at || "", description: r.description || o.description || "", aliases: o.aliases || "", cover: r.cover_url || o.cover || "", format: r.format || o.format || "print", series_slug: r.series_slug || o.series_slug || "", series_title: r.series_title || o.series_title || "", volume_no: Number(r.volume_no || o.volume_no || 0), preview_path: r.preview_path || o.preview_path || "", preview_pages: Number(r.preview_pages || o.preview_pages || 7), ebook_access: r.ebook_access || o.ebook_access || "paid", ebook_allow_download: r.ebook_allow_download === true }); });
  }
  baLoadSections();
  function cachedRows() {
    try {
      var c = JSON.parse(localStorage.getItem(BOOKS_CACHE_KEY) || "null");
      return Array.isArray(c) && c.length ? c : null;
    } catch (e) { return null; }
  }
  function startCatalogueLoad() {
    var seq = ++catalogueLoadSeq;
    catalogueSlow = false;
    var cached = cachedRows();
    if (cached) {
      /* Stale-while-revalidate: returning visitors see books at
         once; fresh rows replace them when they land. */
      applyRows(cached);
      catalogueState = "ready";
    } else {
      catalogueState = "loading";
    }
    render();
    var slowTimer = setTimeout(function () {
      if (seq !== catalogueLoadSeq || catalogueState !== "loading") return;
      catalogueSlow = true;
      render();
    }, 6000);
    /* Books and availability race independently: whichever lands
       first paints. Availability only flips ordering on/off. */
    loadAvailability().then(function (a) {
      if (seq !== catalogueLoadSeq) return;
      var was = saleEnabled;
      saleEnabled = !!(a && a.enabled === true);
      if (catalogueState === "ready" && was !== saleEnabled) render();
    });
    loadBooks().then(function (rows) {
      if (seq !== catalogueLoadSeq) return;
      clearTimeout(slowTimer);
      catalogueSlow = false;
      rows = Array.isArray(rows) ? rows : [];
      applyRows(rows);
      try { localStorage.setItem(BOOKS_CACHE_KEY, JSON.stringify(rows)); } catch (e) {}
      catalogueState = "ready";
      clearShopStatus();
      render();
    }).catch(function () {
      if (seq !== catalogueLoadSeq) return;
      clearTimeout(slowTimer);
      catalogueSlow = false;
      if (cachedRows()) {
        /* Keep the cached catalogue on screen; ordering stays as
           availability last reported. */
        catalogueState = "ready";
      } else {
        saleEnabled = false;
        catalogueState = "error";
      }
      clearShopStatus();
      render();
    });
  }
  startCatalogueLoad();
})();

/* ===== Profile + cart (27 Dec user order) =====
   Header top-right: profile button (replaces ছাপা বই label).
   Profile drawer: account, orders, cart, saved info, shelf link.
   Guest cart localStorage baShopCartV1 (same shape as account-cart,
   merge-ready: qty=max on login). No fake orders: order history only
   from Supabase orders under the signed-in session (RLS own-read);
   guest sees login prompt. Multi-item checkout posts to
   /api/shop/cart-order when backend is ready; until then it says so
   plainly and single-book কিনুন flow stays the working path. */

/* ===== Order lookup (অর্ডার খুঁজুন) =====
   Order number + checkout phone -> RPC ba_order_lookup returns safe
   fields only. Timeline: অর্ডার হয়েছে -> প্যাকেজিং -> কুরিয়ারে দেওয়া
   হয়েছে -> ডেলিভারি হয়েছে. Backend:
   backend/supabase/20261227_07_order_lookup.sql */
var BaOrderLookup = (function () {
  "use strict";
  var URL = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function bn(n) { var v = String(Math.round(Number(n) || 0)); var neg = v.charAt(0) === "-"; if (neg) v = v.slice(1); var tail = v.length > 3 ? v.slice(-3) : v; var head = v.length > 3 ? v.slice(0, -3) : ""; head = head.replace(/\B(?=(\d{2})+(?!\d))/g, ","); var out = (head ? head + "," : "") + tail; return (neg ? "-" : "") + "৳ " + out.replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  function bnum(n) { return String(n).replace(/[0-9]/g,
    function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  function digits(s) {
    return String(s == null ? "" : s)
      .replace(/[০-৯]/g, function (d) { return "০১২৩৪৫৬৭৮৯".indexOf(d); })
      .replace(/\D/g, "");
  }
  function normalizePhone(s) {
    var d = digits(s);
    if (d.length === 13 && d.indexOf("880") === 0) d = "0" + d.slice(3);
    return /^01[3-9]\d{8}$/.test(d) ? d : "";
  }
  function normalizeOrder(s) {
    return String(s == null ? "" : s)
      .replace(/[০-৯]/g, function (d) { return "০১২৩৪৫৬৭৮৯".indexOf(d); })
      .replace(/[\s#]/g, "").toUpperCase();
  }
  var STEPS = ["অর্ডার হয়েছে", "প্যাকেজিং", "কুরিয়ারে দেওয়া হয়েছে", "ডেলিভারি হয়েছে"];
  function stepFor(o) {
    var st = String((o && o.status) || "pending").toLowerCase() + " " +
      String((o && o.courier_status) || "").toLowerCase();
    if (/cancel/.test(st)) return -1;
    if (/deliver|complete|done/.test(st)) return 3;
    if (/ship|courier|dispatch|out_for|transit|handover/.test(st)) return 2;
    if (/pack|process|prepar|confirm/.test(st) && /pack|process|prepar/.test(st)) return 1;
    if (o && o.tracking_id) return 2;
    return 0;
  }
  function statusLabel(o) {
    var st = String((o && o.status) || "pending").toLowerCase();
    if (/cancel/.test(st)) return "বাতিল হয়েছে";
    return STEPS[stepFor(o)] || "অর্ডার হয়েছে";
  }
  function paymentLabel(o) {
    var ps = String((o && o.payment_status) || "").toLowerCase();
    var pm = String((o && o.payment_method) || "").toLowerCase();
    var method = /cod|cash/.test(pm) ? "ক্যাশ অন ডেলিভারি"
      : /bkash/.test(pm) ? "বিকাশ" : /nagad/.test(pm) ? "নগদ"
      : /qr|manual|bank/.test(pm) ? "ম্যানুয়াল পেমেন্ট" : (pm ? pm : "");
    var state = /verif|paid|success|complete/.test(ps) ? "পেমেন্ট যাচাই হয়েছে"
      : /fail|reject/.test(ps) ? "পেমেন্ট যাচাই হয়নি"
      : /cod|cash/.test(pm) ? "ডেলিভারিতে টাকা দেবেন" : "পেমেন্ট বাকি";
    return method ? method + " · " + state : state;
  }
  /* Known public tracking patterns; unknown courier -> copy id. */
  function trackingLink(courier, id, phone) {
    var c = String(courier || "").toLowerCase();
    if (!id) return "";
    if (/steadfast|স্টেডফাস্ট/.test(c))
      return "https://steadfast.com.bd/track/consignment/" + encodeURIComponent(id);
    if (/pathao|পাঠাও/.test(c))
      return "https://merchant.pathao.com/tracking?consignment_id=" +
        encodeURIComponent(id) + (phone ? "&phone=" + encodeURIComponent(phone) : "");
    return "";
  }
  function timelineHtml(o) {
    var step = stepFor(o);
    if (step < 0) return '<p class="ba-lookup-cancelled">এই অর্ডারটি বাতিল হয়েছে।</p>';
    return '<ol class="ba-lookup-timeline">' + STEPS.map(function (label, i) {
      var cls = i < step ? "is-done" : i === step ? "is-now" : "";
      return '<li class="' + cls + '"><span class="ba-lookup-dot">' +
        (i < step ? "✓" : bnum(i + 1)) + '</span><span>' + label + '</span></li>';
    }).join("") + '</ol>';
  }
  /* Coupon line only when a discount was actually given, so
     subtotal - coupon + delivery = total reconciles on screen.
     Older RPC rows without coupon fields simply show no line. */
  function couponLineHtml(o) {
    var disc = Math.max(0, Number(o && (o.coupon_discount != null
      ? o.coupon_discount : o.discount)) || 0);
    if (!disc) return "";
    var code = String((o && o.coupon_code) || "").trim();
    return '<p class="ba-order-coupon"><span>কুপন ছাড়' +
      (code ? " (" + esc(code) + ")" : "") + '</span><strong>−' +
      bn(disc) + '</strong></p>';
  }
  function resultHtml(o, phone) {
    if (!o) return "";
    var items = (o.items || []).map(function (i) {
      return '<li><span>' + esc(i.title || "বই") +
        (i.author ? '<small>' + esc(i.author) + '</small>' : '') +
        '</span><span>' + bnum(i.quantity || 1) + 'টি · ' +
        bn(i.total_price != null ? i.total_price
           : (Number(i.unit_price) || 0) * (Number(i.quantity) || 1)) +
        '</span></li>';
    }).join("");
    var area = o.delivery_area ||
      (/dhaka|ঢাকা/i.test(o.delivery_zone || "") &&
       !/outside|বাইরে/i.test(o.delivery_zone || "")
        ? "ঢাকার ভেতরে" : o.delivery_zone ? "ঢাকার বাইরে" : "");
    var link = trackingLink(o.courier_name, o.tracking_id, phone);
    var courier = "";
    if (o.courier_name || o.tracking_id || o.courier_status || o.courier_location) {
      courier = '<div class="ba-lookup-courier">' +
        (o.courier_name ? '<p>কুরিয়ার: <strong>' + esc(o.courier_name) + '</strong></p>' : '') +
        (o.tracking_id ? '<p>ট্র্যাকিং আইডি: <strong>' + esc(o.tracking_id) + '</strong></p>' : '') +
        (link ? '<a class="ba-shop-btn secondary" target="_blank" rel="noopener" href="' +
                esc(link) + '">কুরিয়ারে ট্র্যাক করুন</a>'
              : o.tracking_id
                ? '<button type="button" class="ba-shop-btn secondary" data-ba-copy-tracking="' +
                  esc(o.tracking_id) + '">ট্র্যাকিং আইডি কপি করুন</button>' : '') +
        '</div>';
      if (o.courier_status || o.courier_location) {
        var when = o.courier_updated_at
          ? new Date(o.courier_updated_at).toLocaleString("bn-BD",
              { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "";
        courier += '<div class="ba-lookup-auto">' +
          (o.courier_status ? '<p>কুরিয়ার অবস্থা: <strong>' + esc(o.courier_status) + '</strong></p>' : '') +
          (o.courier_location ? '<p>এখন আছে: <strong>' + esc(o.courier_location) + '</strong></p>' : '') +
          (when ? '<p><small>শেষ আপডেট: ' + esc(when) + '</small></p>' : '') + '</div>';
      }

    }
    return '<article class="ba-lookup-result">' +
      '<div class="ba-lookup-head"><strong>' + esc(o.order_number || "") + '</strong>' +
      '<span class="ba-shop-badge">' + esc(statusLabel(o)) + '</span></div>' +
      timelineHtml(o) + courier +
      (items ? '<ul class="ba-lookup-items">' + items + '</ul>' : '') +
      '<div class="ba-lookup-lines">' +
      '<p><span>বইয়ের দাম</span><strong>' + bn(o.subtotal) + '</strong></p>' +
      couponLineHtml(o) +
      '<p><span>ডেলিভারি চার্জ</span><strong>' + bn(o.delivery_charge) + '</strong></p>' +
      '<p class="is-total"><span>সব মিলিয়ে</span><strong>' + bn(o.total) + '</strong></p>' +
      '<p><span>পেমেন্ট</span><strong>' + esc(paymentLabel(o)) + '</strong></p>' +
      (area ? '<p><span>ডেলিভারি এলাকা</span><strong>' + esc(area) + '</strong></p>' : '') +
      '</div></article>';
  }
  function lookup(orderNumber, phone, fetchFn) {
    var num = normalizeOrder(orderNumber), ph = normalizePhone(phone);
    if (!num) return Promise.reject(new Error("অর্ডার নম্বর দিন।"));
    if (!ph) return Promise.reject(new Error("সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।"));
    var f = fetchFn || (typeof fetch !== "undefined" ? fetch : null);
    if (!f) return Promise.reject(new Error("এখন খোঁজা যাচ্ছে না।"));
    return f(URL + "/rest/v1/rpc/ba_order_lookup", {
      method: "POST",
      headers: { apikey: KEY, Authorization: "Bearer " + KEY,
                 "Content-Type": "application/json" },
      body: JSON.stringify({ p_order_number: num, p_phone: ph })
    }).then(function (r) {
      if (!r.ok) throw new Error("এখন খোঁজা যাচ্ছে না, একটু পরে আবার চেষ্টা করুন।");
      return r.json();
    }).then(function (row) {
      var o = Array.isArray(row) ? row[0] : row;
      if (!o) throw new Error("এই নম্বর ও মোবাইলে কোনো অর্ডার পাওয়া যায়নি। অর্ডার নম্বর আর অর্ডারের সময় দেওয়া মোবাইল নম্বর মিলিয়ে দেখুন।");
      return o;
    });
  }
  return { normalizePhone: normalizePhone, normalizeOrder: normalizeOrder,
           stepFor: stepFor, statusLabel: statusLabel,
           paymentLabel: paymentLabel, trackingLink: trackingLink,
           timelineHtml: timelineHtml, resultHtml: resultHtml,
           couponLineHtml: couponLineHtml,
           lookup: lookup, STEPS: STEPS };
})();
if (typeof window !== "undefined") window.BaOrderLookup = BaOrderLookup;

/* BA_PROFILE_CART_CORE_START */
var BaProfileCartCore = (function () {
  "use strict";
  var DELIVERY = { inside_dhaka: 60, outside_dhaka: 120 };
  function key(it) { return [it.slug, it.copy_type || "new", it.used_copy_id || ""].join("|"); }
  function cap(it, qty) {
    var max = (it.copy_type === "used") ? 1 : Math.max(0, Math.floor(Number(it.stock_snapshot) || 0));
    return Math.max(0, Math.min(max, Math.floor(Number(qty) || 0)));
  }
  function normalize(raw) {
    if (!raw || !/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(raw.slug || ""))) return null;
    var it = { slug: String(raw.slug), copy_type: raw.copy_type === "used" ? "used" : "new",
      used_copy_id: raw.used_copy_id ? String(raw.used_copy_id) : null,
      title: String(raw.title || "").slice(0, 300), author: String(raw.author || "").slice(0, 200),
      cover: String(raw.cover || ""), price_snapshot: Math.max(0, Math.round(Number(raw.price_snapshot) || 0)),
      stock_snapshot: Math.max(0, Math.floor(Number(raw.stock_snapshot) || 0)),
      source_type: raw.source_type === "broker" ? "broker" : "own_stock",
      added_at: raw.added_at || null, qty: 0 };
    it.qty = cap(it, raw.qty == null ? 1 : raw.qty);
    return it.qty > 0 ? it : null;
  }
  function add(items, raw) {
    var it = normalize(raw);
    if (!it) return { items: items.slice(), added: false, reason: "out_of_stock" };
    var out = items.map(function (x) { return Object.assign({}, x); });
    var found = null;
    out.forEach(function (x) { if (key(x) === key(it)) found = x; });
    if (found) {
      found.stock_snapshot = it.stock_snapshot; found.price_snapshot = it.price_snapshot;
      var next = cap(found, found.qty + it.qty);
      if (next <= found.qty) return { items: out, added: false, reason: "stock_cap" };
      found.qty = next;
    } else { it.added_at = it.added_at || new Date().toISOString(); out.push(it); }
    return { items: out, added: true };
  }
  function setQty(items, k, qty) {
    return items.map(function (x) {
      if (key(x) !== k) return Object.assign({}, x);
      var c = Object.assign({}, x); c.qty = cap(c, qty); return c;
    }).filter(function (x) { return x.qty > 0; });
  }
  function merge(guest, account) {
    var by = {};
    (account || []).concat(guest || []).forEach(function (raw) {
      var it = normalize(raw); if (!it) return;
      var k = key(it), prev = by[k];
      if (!prev) { by[k] = it; return; }
      prev.stock_snapshot = Math.max(prev.stock_snapshot, it.stock_snapshot);
      prev.qty = cap(prev, Math.max(prev.qty, it.qty));
      if (it.price_snapshot) prev.price_snapshot = it.price_snapshot;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (x) { return x.qty > 0; });
  }
  function totals(items, area) {
    var subtotal = 0, count = 0, broker = false;
    (items || []).forEach(function (it) {
      subtotal += it.price_snapshot * it.qty; count += it.qty;
      if (it.source_type === "broker") broker = true;
    });
    var set = window.__baShopSettings || {};
    var charge = area === "outside_dhaka"
      ? (Number(set.delivery_outside) || DELIVERY.outside_dhaka)
      : (Number(set.delivery_inside) || DELIVERY.inside_dhaka);
    /* Once a district is selected the location note promises the
       charge is auto-added (Dhaka 60), so it must always be in the
       cart total and order button: subtotal 1963 -> total 2023.
       A free_delivery_threshold setting must not silently drop it
       here while that note still says it was added. */
    var delivery = count && area ? charge : 0;
    var discount = window.BaCoupon ? window.BaCoupon.discountFor(subtotal, delivery) : 0;
    return { count: count, subtotal: subtotal, delivery: delivery,
      discount: discount,
      total: subtotal + delivery - discount, has_broker: broker,
      cod_allowed: !broker && set.cod_enabled !== false };
  }
  return { DELIVERY: DELIVERY, key: key, cap: cap, normalize: normalize,
    add: add, setQty: setQty, merge: merge, totals: totals };
})();
/* BA_PROFILE_CART_CORE_END */
(function () {
  "use strict";
  if (typeof document === "undefined") return;
  var SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
  var PUBLISHABLE = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var CART_KEY = "baShopCartV1", AUTH_KEY = "baShopAuthV1", PROFILE_KEY = "baShopProfileV1";
  /* Which account the local profile/cart/wishlist/addresses belong
     to. Guest state has no owner, so a guest cart still merges into
     the account on first login; a different account never inherits
     the previous account's local state. */
  var OWNER_KEY = "baShopOwnerV1";
  var core = BaProfileCartCore;
  function load(k, fb) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? fb : v; } catch (e) { return fb; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bn(n) { var v = String(Math.round(Number(n) || 0)); var neg = v.charAt(0) === "-"; if (neg) v = v.slice(1); var tail = v.length > 3 ? v.slice(-3) : v; var head = v.length > 3 ? v.slice(0, -3) : ""; head = head.replace(/\B(?=(\d{2})+(?!\d))/g, ","); var out = (head ? head + "," : "") + tail; return (neg ? "-" : "") + "৳ " + out.replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  function bnum(n) { return String(n).replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }

  var state = {
    items: (load(CART_KEY, []) || []).map(core.normalize).filter(Boolean),
    auth: load(AUTH_KEY, null),
    profile: load(PROFILE_KEY, {}) || {},
    location: load("baShopLocationV1", null) || (load(PROFILE_KEY, {}) || {}).location || null,
    area: "",
    tab: "profile", orders: null, ordersState: "idle", authView: "login", authEmail: "", authName: "", authCodeType: "email", authResendAt: 0, recoveryToken: "", recoveryRefresh: "", orderFilter: "all", orderQuery: "", lookup: { state: "idle", result: null, error: "", number: "", phone: "" }, addresses: load("baShopAddressesV1", []) || [], wishlist: load("baShopWishlistV1", []) || [], editingInfo: false, role: null, roleFor: null, checkoutStep: 1, checkoutDraft: {}
  };
  state.area = state.location
    ? (BaLocationCore.zoneForDistrict(state.location.district_id) ||
       state.location.delivery_zone || state.location.area || "")
    : "";
  if (window.BaCart && window.BaCart.auth && window.BaCart.auth()) state.auth = window.BaCart.auth();
  reconcileOwner();
  function user() { return state.auth && state.auth.user ? state.auth.user : null; }
  function isAdmin(){ return !!(user() && state.roleFor===user().id && state.role==="admin"); }
  function fetchAdminRole(){
    var u=user(); if(!u||!u.id||state.roleFor===u.id) return;
    state.roleFor=u.id; state.role=null;
    fetch(SUPABASE_URL+"/rest/v1/profiles?select=role&id=eq."+encodeURIComponent(u.id),{headers:authHeaders()})
      .then(function(r){return r.ok?r.json():[];})
      .then(function(rows){ if(user()&&user().id===u.id){state.role=rows&&rows[0]&&rows[0].role||null; if(state.tab==="profile")paintDrawer();} })
      .catch(function(){});
  }
  function legacyUser() {
    var rec = load("boiAranyaAcct", null);
    return rec && rec.user && rec.user.email ? rec.user : null;
  }
  function displayName() {
    var stale = !user() && ownerEmail();
    var em = (user() && user().email) || (stale ? "" : state.profile.email) ||
      (legacyUser() && legacyUser().email) || "";
    return (stale ? "" : state.profile.name) || (user() && user().name) ||
      (legacyUser() && legacyUser().name) || (em ? em.split("@")[0] : "");
  }
  function ownerEmail() {
    return String(load(OWNER_KEY, "") || "").toLowerCase();
  }
  function clearAccountState(keepCart) {
    state.profile = {}; state.addresses = []; state.wishlist = [];
    state.location = null; state.area = "";
    state.checkoutDraft = {}; state.checkoutStep = 1;
    state.lookup = { state: "idle", result: null, error: "", number: "", phone: "" };
    state.authView = "login"; state.editingInfo = false;
    if (!keepCart) state.items = [];
    [PROFILE_KEY, "baShopAddressesV1", "baShopWishlistV1",
     "baShopLocationV1", "baShopCouponV1"].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    if (!keepCart) { try { localStorage.removeItem(CART_KEY); } catch (e) {} }
    if (window.BaCoupon) window.BaCoupon.set(null);
  }
  /* Reconcile local state with the signed-in account on load: this
     covers sign-in that happened on the main site or in admin,
     where this drawer never saw adoptSession. */
  function reconcileOwner() {
    var u = user();
    if (!u || !u.email) return;
    var em = String(u.email).toLowerCase(), owner = ownerEmail();
    if (owner && owner !== em) clearAccountState(false);
    else if (!owner && state.profile.email &&
             String(state.profile.email).toLowerCase() !== em)
      /* No owner marker: identity saved under another email (guest
         checkout or pre-fix logout) must not show as this account.
         Cart is kept here because a guest cart is meant to merge
         on login and the two cases cannot be told apart. */
      clearAccountState(true);
    save(OWNER_KEY, em);
  }
  function authHeaders(extra) {
    var h = { apikey: PUBLISHABLE, "Content-Type": "application/json" };
    if (state.auth && state.auth.access_token) h.Authorization = "Bearer " + state.auth.access_token;
    Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  var syncTimer = null;
  function persist() {
    save(CART_KEY, state.items); save("baShopLocationV1", state.location);
    paintBadges();
    if (user()) { clearTimeout(syncTimer); syncTimer = setTimeout(syncAccountCart, 800); }
  }
  function syncAccountCart() {
    fetch(SUPABASE_URL + "/rest/v1/rpc/replace_cart", { method: "POST", headers: authHeaders(),
      body: JSON.stringify({ p_items: state.items.map(function (it) {
        return { slug: it.slug, copy_type: it.copy_type, used_copy_id: it.used_copy_id, quantity: it.qty };
      }) }) }).catch(function () {});
  }
  function fetchAccountCartMerge() {
    if (!user()) return Promise.resolve();
    return fetch(SUPABASE_URL + "/rest/v1/cart_items?select=slug,copy_type,used_copy_id,quantity",
      { headers: authHeaders(), })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var account = (rows || []).map(function (r) {
          var local = state.items.filter(function (x) {
            return x.slug === r.slug && x.copy_type === r.copy_type &&
              (x.used_copy_id || null) === (r.used_copy_id || null);
          })[0] || {};
          return Object.assign({}, local, { slug: r.slug, copy_type: r.copy_type,
            used_copy_id: r.used_copy_id, qty: r.quantity,
            stock_snapshot: local.stock_snapshot == null ? r.quantity : local.stock_snapshot });
        });
        state.items = core.merge(state.items, account);
        BaInterest.syncPresent("cart", state.items.map(function (x) { return x.slug; }));
        persist();
      }).catch(function () {});
  }

  /* ---------- header profile button + badges ---------- */
  var AVATAR_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>';
  var CART_SVG = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.5a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg>';

  var BULB_SVG = '<svg viewBox="0 0 28 42" width="28" height="42" aria-hidden="true"><circle class="ba-bulb-glow" cx="14" cy="27" r="13"/><rect class="ba-bulb-socket" x="9" y="0" width="10" height="8" rx="2"/><path class="ba-bulb-glass" d="M10 8h8c0 3.2 5 5.2 5 11a9 9 0 1 1-18 0c0-5.8 5-7.8 5-11z"/><path class="ba-bulb-filament" fill="none" d="M11.6 25l1.2-3.2 1.2 3.2 1.2-3.2 1.2 3.2"/></svg>';
  function nightOn() { return document.documentElement.getAttribute("data-night") === "1"; }
  function paintBulb() { var b = document.getElementById("baBulbBtn"); if (b) { b.setAttribute("aria-pressed", nightOn() ? "true" : "false"); b.title = "টান দিন, রাত/দিন বদলান"; b.setAttribute("aria-label", "টান দিন, রাত/দিন বদলান"); } }
  /* sajano24: same pull cord as main site (index.html #cordWrap):
     Verlet rope N=13 SEG=8 GRAV=0.55 DAMP=0.94 ITER=20, anchor top
     centre, pull past restY+24 toggles once (reset below restY+8),
     plain click (moved<6) toggles, drag swings, day glow/night dim.
     Shop slot is compact (36px in header flow); canvas/knob overlay
     so search/cart/profile layout never shifts. */
  function bindBulb() {
    var knob = document.getElementById("baBulbBtn");
    var wrap = document.getElementById("baCordWrap");
    var canvas = document.getElementById("baCordCanvas");
    if (!knob || knob.dataset.baBound) { paintBulb(); return; }
    knob.dataset.baBound = "1";
    function toggleNight() {
      var on = !nightOn();
      if (on) document.documentElement.setAttribute("data-night", "1"); else document.documentElement.removeAttribute("data-night");
      try { localStorage.setItem("boiAranyaNight", on ? "1" : "0"); } catch (e) {}
      paintBulb(); draw();
    }
    if (!wrap || !canvas || !canvas.getContext) {
      knob.addEventListener("click", toggleNight); paintBulb(); return;
    }
    var ctx2 = canvas.getContext("2d");
    var W = 180, H = (window.innerWidth <= 560) ? 150 : 180;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    ctx2.scale(dpr, dpr);
    var N = 13, SEG = 8, GRAV = 0.55, DAMP = 0.94, ITER = 20;
    var anchor = { x: W / 2, y: 0 };
    var pts = [], prev = [];
    for (var i = 0; i < N; i++) {
      var y0 = i * SEG * 0.9;
      pts.push({ x: anchor.x, y: y0 }); prev.push({ x: anchor.x, y: y0 });
    }
    var dragging = false, dragPos = null, pulled = false, pullFired = false, downAt = null, moved = 0, suppressClick = false;
    function localPos(e) {
      var r = canvas.getBoundingClientRect();
      return { x: Math.max(14, Math.min(W - 14, e.clientX - r.left)), y: Math.max(18, Math.min(H - 8, e.clientY - r.top)) };
    }
    knob.addEventListener("pointerdown", function (e) {
      dragging = true; moved = 0; downAt = { x: e.clientX, y: e.clientY };
      dragPos = localPos(e); wakeCord();
      try { knob.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
    });
    knob.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      dragPos = localPos(e); wakeCord();
      moved = Math.max(moved, Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y));
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false; dragPos = null;
      if (pullFired) { suppressClick = true; pullFired = false; }
      else if (moved < 6) { suppressClick = true; toggleNight(); }
      else { suppressClick = true; }
      wakeCord();
    }
    knob.addEventListener("pointerup", endDrag);
    knob.addEventListener("pointercancel", endDrag);
    knob.addEventListener("click", function () {
      if (suppressClick) { suppressClick = false; return; }
      toggleNight();
    });
    function step() {
      var i, p, pr;
      for (i = 1; i < N; i++) {
        p = pts[i]; pr = prev[i];
        var vx = (p.x - pr.x) * DAMP, vy = (p.y - pr.y) * DAMP;
        pr.x = p.x; pr.y = p.y;
        p.x += vx; p.y += vy + GRAV;
      }
      if (dragging && dragPos) { pts[N - 1].x = dragPos.x; pts[N - 1].y = dragPos.y; }
      for (var k = 0; k < ITER; k++) {
        pts[0].x = anchor.x; pts[0].y = anchor.y;
        for (var j = 0; j < N - 1; j++) {
          var a = pts[j], b = pts[j + 1];
          var dx = b.x - a.x, dy = b.y - a.y;
          var d = Math.sqrt(dx * dx + dy * dy) || 0.001;
          var diff = (d - SEG) / d;
          if (j === 0) { b.x -= dx * diff; b.y -= dy * diff; }
          else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
        }
        pts[0].x = anchor.x; pts[0].y = anchor.y;
        if (dragging && dragPos) { pts[N - 1].x = dragPos.x; pts[N - 1].y = dragPos.y; }
      }
      var restY = (N - 1) * SEG, endY = pts[N - 1].y;
      if (!pulled && endY > restY + 24) { pulled = true; pullFired = true; toggleNight(); }
      if (pulled && endY < restY + 8) pulled = false;
    }
    function draw() {
      if (!ctx2) return;
      ctx2.clearRect(0, 0, W, H);
      ctx2.beginPath();
      ctx2.moveTo(pts[0].x, pts[0].y);
      for (var i = 1; i < N - 1; i++) {
        var xc = (pts[i].x + pts[i + 1].x) / 2, yc = (pts[i].y + pts[i + 1].y) / 2;
        ctx2.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
      }
      ctx2.lineTo(pts[N - 1].x, pts[N - 1].y);
      ctx2.strokeStyle = nightOn() ? "rgba(230,240,225,.55)" : "rgba(46,93,51,.5)";
      ctx2.lineWidth = 2.5; ctx2.lineCap = "round";
      ctx2.stroke();
      var end = pts[N - 1];
      /* wrap slot centre x=18, canvas top offset -18 (see CSS) */
      knob.style.transform = "translate(" + (end.x - W / 2 + 18 - 14) + "px," + (end.y - 20) + "px)";
    }
    var cordVisible = true, lastFrame = 0, cordRaf = 0, idleFrames = 0;
    function cordMoving() {
      if (dragging) return true;
      for (var i = 1; i < N; i++) {
        if (Math.abs(pts[i].x - prev[i].x) > 0.05 || Math.abs(pts[i].y - prev[i].y) > 0.05) return true;
      }
      return false;
    }
    function loop(ts) {
      cordRaf = 0;
      if (document.hidden || !cordVisible) return;
      if (ts && ts - lastFrame < 33) { cordRaf = requestAnimationFrame(loop); return; }
      lastFrame = ts || 0;
      step(); draw();
      if (cordMoving()) idleFrames = 0; else idleFrames++;
      if (idleFrames < 8) cordRaf = requestAnimationFrame(loop);
    }
    function wakeCord() {
      idleFrames = 0;
      if (!cordRaf && !document.hidden && cordVisible) cordRaf = requestAnimationFrame(loop);
    }
    if ("IntersectionObserver" in window) { new IntersectionObserver(function (es) { cordVisible = es.some(function (e) { return e.isIntersecting; }); if (cordVisible) wakeCord(); }).observe(wrap); }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) wakeCord(); });
    paintBulb(); draw(); wakeCord();
  }
  if (!window.__baNightSync) { window.__baNightSync = true; window.addEventListener("storage", function (e) { if (e.key === "boiAranyaNight") { if (e.newValue === "1") document.documentElement.setAttribute("data-night", "1"); else document.documentElement.removeAttribute("data-night"); paintBulb(); } }); }
  function ensureHeader() {
    var top = document.querySelector(".ba-shop-top");
    if (!top) return;
    var existing = document.getElementById("baProfileBtn");
    if (existing) {
      if (!existing.dataset.baBound) {
        existing.dataset.baBound = "1";
        existing.addEventListener("click", function () { openDrawer("profile"); });
        var mb = document.getElementById("baMenuBtn");
        if (mb && !document.getElementById("baMenuPanel")) mb.onclick = function () { location.href = "/shop/"; };
        var hc = document.getElementById("baHeaderCart");
        if (hc) hc.addEventListener("click", function () { openDrawer("cart"); });
      }
      bindBulb(); paintBadges(); return;
    }
    var label = top.querySelector(".ba-shop-top-label");
    if (label) label.remove();
    var box = document.createElement("span");
    box.className = "ba-shop-top-actions";
    box.innerHTML =
      '<span class="ba-cord-wrap" id="baCordWrap"><canvas id="baCordCanvas" width="180" height="180" aria-hidden="true"></canvas><button type="button" class="ba-bulb-btn" id="baBulbBtn" aria-label="টান দিন, রাত/দিন বদলান" aria-pressed="false" title="টান দিন, রাত/দিন বদলান">' + BULB_SVG + '</button></span>' +
      '<button type="button" class="ba-shop-cart-btn" id="baHeaderCart" aria-label="কার্ট">' + CART_SVG +
      '<span class="ba-shop-count" id="baCartCount" hidden></span></button>' +
      '<button type="button" class="ba-shop-profile-btn" id="baProfileBtn" aria-label="আমার প্রোফাইল">' +
      '<span class="ba-shop-avatar" id="baAvatar">' + AVATAR_SVG + '</span>' +
      '<span class="ba-shop-profile-name" id="baProfileName">প্রোফাইল</span></button>';
    top.appendChild(box);
    document.getElementById("baProfileBtn").addEventListener("click", function () { openDrawer("profile"); });
    document.getElementById("baHeaderCart").addEventListener("click", function () { openDrawer("cart"); });
    bindBulb(); paintBadges();
  }
  function paintBadges() {
    var t = core.totals(state.items, state.area);
    ["baCartCount", "baStickyCartCount"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { var h=t.count===0, tx=bnum(t.count); if(el.hidden!==h)el.hidden=h; if(el.textContent!==tx)el.textContent=tx; }
    });
    var name = document.getElementById("baProfileName");
    if (name) { var nt=displayName() ? displayName().split(" ")[0] : (user() ? "আমার অ্যাকাউন্ট" : "লগইন"); if(name.textContent!==nt)name.textContent=nt; }
    try { if (window.AndroidApp && AndroidApp.setCartCount) AndroidApp.setCartCount(t.count); } catch (e) {}
    var av = document.getElementById("baAvatar");
    if (av) {
      var n = displayName();
      var ah=(user() && n) ? esc(n.trim().charAt(0).toUpperCase()) : AVATAR_SVG;
      if(av.innerHTML!==ah)av.innerHTML=ah;
      if(av.classList.contains("is-user")!==!!user())av.classList.toggle("is-user", !!user());
    }
  }

  /* ---------- drawer ---------- */
  function ensureDrawer() {
    if (document.getElementById("baProfileDrawer")) return;
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="ba-drawer-overlay" id="baDrawerOverlay" hidden></div>' +
      '<aside class="ba-drawer" id="baProfileDrawer" hidden role="dialog" aria-modal="true" aria-label="প্রোফাইল ও কার্ট">' +
      '<header class="ba-drawer-head"><span class="ba-shop-avatar big" id="baDrawerAvatar">' + AVATAR_SVG + '</span>' +
      '<div class="ba-drawer-who"><strong id="baDrawerName">অতিথি</strong><small id="baDrawerEmail"></small></div>' +
      '<button type="button" class="ba-drawer-close" id="baDrawerClose" aria-label="বন্ধ করুন">×</button></header>' +
      '<nav class="ba-drawer-tabs" role="tablist">' +
      '<button type="button" data-ba-tab="profile">প্রোফাইল</button>' +
      '<button type="button" data-ba-tab="orders">আমার অর্ডার</button>' +
      '<button type="button" data-ba-tab="cart">কার্ট <span class="ba-shop-count inline" id="baDrawerCartCount" hidden></span></button>' +
      '<span class="ba-drawer-more" id="baDrawerMore"><button type="button" id="baDrawerMoreBtn" aria-haspopup="menu" aria-expanded="false">আরো ▾</button>' +
      '<span class="ba-drawer-menu-pop" id="baDrawerMoreMenu" role="menu" hidden>' +
      '<button type="button" role="menuitem" data-ba-tab="wishlist">পছন্দের বই</button>' +
      '<button type="button" role="menuitem" data-ba-tab="info">তথ্য ও ঠিকানা</button></span></span></nav>' +
      '<div class="ba-drawer-body" id="baDrawerBody"></div></aside>';
    document.body.appendChild(wrap);
    document.getElementById("baDrawerClose").addEventListener("click", closeDrawer);
    document.getElementById("baDrawerOverlay").addEventListener("click", closeDrawer);
    wrap.querySelectorAll("[data-ba-tab]").forEach(function (b) {
      b.addEventListener("click", function () { state.tab = b.dataset.baTab; closeMoreMenu(); paintDrawer(); if (state.tab === "orders") loadOrders(); });
    });
    document.getElementById("baDrawerMoreBtn").addEventListener("click", function (e) {
      e.stopPropagation();
      var m = document.getElementById("baDrawerMoreMenu");
      setMoreMenu(m.hidden);
    });
    document.addEventListener("click", function (e) {
      var w = document.getElementById("baDrawerMore");
      if (w && !w.contains(e.target)) closeMoreMenu();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDrawer(); });
  }
  function setMoreMenu(open) {
    var m = document.getElementById("baDrawerMoreMenu"), b = document.getElementById("baDrawerMoreBtn");
    if (!m || !b) return;
    m.hidden = !open; b.setAttribute("aria-expanded", open ? "true" : "false");
  }
  function closeMoreMenu() { setMoreMenu(false); }
  function openDrawer(tab) {
    ensureDrawer(); ensureHeader();
    if (tab) state.tab = tab;
    document.getElementById("baProfileDrawer").hidden = false;
    document.getElementById("baDrawerOverlay").hidden = false;
    document.body.classList.add("ba-drawer-open");
    paintDrawer(); fetchAdminRole();
    if (state.tab === "orders") loadOrders();
  }
  function closeDrawer() {
    var d = document.getElementById("baProfileDrawer");
    if (!d) return;
    closeMoreMenu();
    d.hidden = true;
    document.getElementById("baDrawerOverlay").hidden = true;
    document.body.classList.remove("ba-drawer-open");
  }
  function paintDrawer() {
    ensureDrawer();
    var u = user(), legacy = legacyUser();
    document.getElementById("baDrawerName").textContent =
      displayName() || (u ? "আমার অ্যাকাউন্ট" : "অতিথি হিসেবে আছেন");
    document.getElementById("baDrawerEmail").textContent =
      u ? u.email : (legacy ? legacy.email + " (ওয়েবসাইট অ্যাকাউন্ট)" : "সাইন ইন করলে অর্ডার ও কার্ট থাকবে");
    var av = document.getElementById("baDrawerAvatar");
    var n = displayName();
    av.innerHTML = (u && n) ? esc(n.trim().charAt(0).toUpperCase()) : AVATAR_SVG;
    av.classList.toggle("is-user", !!u);
    var t = core.totals(state.items, state.area);
    var dc = document.getElementById("baDrawerCartCount");
    dc.hidden = t.count === 0; dc.textContent = bnum(t.count);
    document.querySelectorAll("[data-ba-tab]").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.baTab === state.tab);
    });
    var mb = document.getElementById("baDrawerMoreBtn");
    if (mb) mb.classList.toggle("is-active", state.tab === "wishlist" || state.tab === "info");
    var body = document.getElementById("baDrawerBody");
    if (state.tab === "cart") body.innerHTML = cartHtml(), bindCart(body);
    else if (state.tab === "orders") body.innerHTML = ordersHtml(), bindOrders(body);
    else if (state.tab === "info") body.innerHTML = infoHtml(), bindInfo(body);
    else if (state.tab === "wishlist") body.innerHTML = wishlistHtml(), bindWishlist(body);
    else body.innerHTML = profileHtml(), bindProfile(body);
    paintBadges();
  }


  function profileHtml() {
    var u = user(), legacy = legacyUser(), t = core.totals(state.items, state.area), html = "";
    if (!u || state.authView === "setpw") {
      /* Password-first (29 Dec): login email+password only.
         Email code only for signup verify and password set/reset.
         Google sign-in off. */
      var preEmail = esc(state.authEmail || state.profile.email || (legacy && legacy.email) || "");
      var preName = esc(state.profile.name || (legacy && legacy.name) || "");
      html += '<section class="ba-auth-sheet" aria-label="লগইন বা অ্যাকাউন্ট খুলুন">';
      if (state.authView === "setpw" && u) {
        html += '<h2>🔐 পাসওয়ার্ড সেট করে নিন</h2>' +
          '<p class="ba-drawer-note">আপনার অ্যাকাউন্টের নিরাপত্তা ও গোপনীয়তার জন্য একটি পাসওয়ার্ড সেট করে নিন। এরপর থেকে লগইনে আর ইমেইল কোড লাগবে না। আপনার তাক, পড়া বই আর অর্ডার সব আগের মতোই থাকবে।</p>' +
          '<form id="baSetPwForm" class="ba-drawer-form">' +
          '<label>পছন্দের পাসওয়ার্ড<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="কমপক্ষে ৮ অক্ষর, যা ইচ্ছা"></label>' +
          '<label>পাসওয়ার্ড আবার লিখুন<input name="password2" type="password" required minlength="8" autocomplete="new-password"></label>' +
          '<button type="submit" class="ba-shop-btn ba-drawer-wide">পাসওয়ার্ড সেট করুন</button>' +
          '<p id="baAuthMsg" role="status"></p></form>' +
          '<p class="ba-field-help"><button type="button" class="ba-drawer-link" id="baSetPwLater">পরে করব</button></p>';
      } else if (state.authView === "reset" && state.recoveryToken) {
        html += '<h2>নতুন পাসওয়ার্ড সেট করুন</h2>' +
          '<p class="ba-drawer-note">নতুন পাসওয়ার্ড দিন। এরপর থেকে এই পাসওয়ার্ড দিয়েই লগইন করবেন।</p>' +
          '<form id="baResetForm" class="ba-drawer-form">' +
          '<label>নতুন পাসওয়ার্ড<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="কমপক্ষে ৮ অক্ষর"></label>' +
          '<label>পাসওয়ার্ড আবার লিখুন<input name="password2" type="password" required minlength="8" autocomplete="new-password"></label>' +
          '<button type="submit" class="ba-shop-btn ba-drawer-wide">পাসওয়ার্ড সেট করুন</button>' +
          '<p id="baAuthMsg" role="status"></p></form>';
      } else if (state.authView === "signup") {
        html += '<h2>অ্যাকাউন্ট খুলুন</h2>' +
          '<p class="ba-drawer-note">নাম, ইমেইল আর পাসওয়ার্ড দিন। তারপর ইমেইলে ৬ সংখ্যার কোড যাবে, কোড দিলেই অ্যাকাউন্ট চালু হবে। পাসওয়ার্ড নিরাপদে hash হয়ে থাকে।</p>' +
          '<form id="baAuthForm" class="ba-drawer-form" data-mode="signup">' +
          '<label>নাম<input name="name" required autocomplete="name" maxlength="80" placeholder="আপনার নাম" value="' + preName + '"></label>' +
          '<label>ইমেইল<input name="email" type="email" required autocomplete="email" placeholder="you@example.com" value="' + preEmail + '"></label>' +
          '<label>পাসওয়ার্ড<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="কমপক্ষে ৮ অক্ষর"></label>' +
          '<label>পাসওয়ার্ড আবার লিখুন<input name="password2" type="password" required minlength="8" autocomplete="new-password"></label>' +
           '<button type="submit" class="ba-shop-btn ba-drawer-wide">কোড পাঠান</button>' +
          '<p id="baAuthMsg" role="status"></p></form>' +
          '<p class="ba-field-help">আগে অ্যাকাউন্ট আছে? <button type="button" class="ba-drawer-link" data-auth-view="login">লগইন করুন</button></p>';
      } else if (state.authView === "forgot" || state.authView === "otp") {
        html += '<h2>পাসওয়ার্ড সেট / রিসেট</h2>' +
          '<p class="ba-drawer-note">ইমেইল দিলে ৬ সংখ্যার কোড যাবে। কোড দিয়ে যাচাই করে নতুন পাসওয়ার্ড সেট করুন।</p>' +
          '<form id="baForgotForm" class="ba-drawer-form" data-mode="forgot">' +
          '<label>ইমেইল<input name="email" type="email" required autocomplete="email" placeholder="you@example.com" value="' + preEmail + '"></label>' +
          '<button type="submit" class="ba-shop-btn ba-drawer-wide">কোড পাঠান</button>' +
          '<p id="baAuthMsg" role="status"></p></form>' +
          '<p class="ba-field-help"><button type="button" class="ba-drawer-link" data-auth-view="login">লগইনে ফিরুন</button></p>';
      } else if (state.authView === "code") {
        var ct = state.authCodeType || "recovery";
        var ctext = ct === "signup" ? 'অ্যাকাউন্ট চালু করতে ইমেইলে পাঠানো ৬ সংখ্যার কোড দিন।'
          : ct === "recovery" ? 'অ্যাকাউন্ট থাকলে ইমেইলে কোড যাবে। কোড দিয়ে যাচাই করে নতুন পাসওয়ার্ড সেট করুন।'
          : 'ইমেইলে পাঠানো ৬ সংখ্যার কোড দিন।';
        html += '<h2>ইমেইলের কোড দিন</h2>' +
          '<p class="ba-drawer-note">' + ctext + '</p>' +
          '<p class="ba-drawer-note"><strong>' + esc(state.authEmail || "") + '</strong></p>' +
          '<form id="baCodeForm" class="ba-drawer-form">' +
          '<label>৬ সংখ্যার কোড<input name="code" type="text" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="------" style="font-size:24px;letter-spacing:8px;text-align:center;font-weight:800"></label>' +
          '<button type="submit" class="ba-shop-btn ba-drawer-wide">যাচাই করুন</button>' +
          '<p id="baAuthMsg" role="status"></p></form>' +
          '<button type="button" class="ba-shop-btn ba-drawer-wide ba-auth-secondary" id="baResendCode">কোড আবার পাঠান</button>' +
          '<p class="ba-field-help">কোড না পেলে Spam ফোল্ডার দেখুন। <button type="button" class="ba-drawer-link" data-auth-view="login">লগইনে ফিরুন</button></p>';
      } else {
        html += '<h2>লগইন করুন</h2>' +
          '<p class="ba-drawer-note">' + (legacy ? 'আপনার ওয়েবসাইট অ্যাকাউন্ট (' + esc(legacy.email) + ') পেয়েছি। পাসওয়ার্ড দিয়ে ঢুকুন, পাসওয়ার্ড না থাকলে নিচ থেকে সেট করুন।' : 'ইমেইল আর পাসওয়ার্ড দিয়ে ঢুকুন। পড়া আর কেনাকাটা, এক অ্যাকাউন্টেই।') + '</p>' +
          '<form id="baAuthForm" class="ba-drawer-form" data-mode="login">' +
          '<label>ইমেইল<input name="email" type="email" required autocomplete="email" placeholder="you@example.com" value="' + preEmail + '"></label>' +
          '<label>পাসওয়ার্ড<input name="password" type="password" required autocomplete="current-password"></label>' +
          '<button type="submit" class="ba-shop-btn ba-drawer-wide">লগইন করুন</button>' +
          '<p id="baAuthMsg" role="status"></p></form>' +
          '<p class="ba-field-help"><button type="button" class="ba-drawer-link" data-auth-view="forgot">পাসওয়ার্ড সেট / ভুলে গেছেন?</button></p>' +
          '<p class="ba-field-help">নতুন এখানে? <button type="button" class="ba-drawer-link" data-auth-view="signup">অ্যাকাউন্ট খুলুন</button></p>';
      }
      html += '</section>';
    } else html += '<p class="ba-drawer-note">' + esc(u.email) + ' হিসেবে সাইন ইন করা আছে।</p>';
    html += '<div class="ba-account-groups">' +
      (isAdmin() ? '<section><h3>অ্যাডমিন</h3><div class="ba-drawer-menu"><a class="ba-admin-card" id="baAdminCard" href="/admin/"><span class="ba-menu-icon" aria-hidden="true">🛠️</span><span class="ba-menu-label">অ্যাডমিন ড্যাশবোর্ড<small>বই, স্টক, অর্ডার ও সেটিংস পরিচালনা করুন</small></span><span aria-hidden="true">›</span></a></div></section>' : '') +
      '<section><h3>কেনাকাটা</h3><div class="ba-drawer-menu ba-account-grid">' +
        '<button type="button" data-go="orders"><span class="ba-menu-icon" aria-hidden="true">📦</span><span class="ba-menu-label">আমার অর্ডার</span></button>' +
        '<button type="button" data-go="cart"><span class="ba-menu-icon" aria-hidden="true">🛒</span><span class="ba-menu-label">কার্ট<small>' + (t.count ? bnum(t.count) + "টি বই · " + bn(t.subtotal) : "খালি") + '</small></span></button>' +
        '<button type="button" data-go="wishlist"><span class="ba-menu-icon" aria-hidden="true">❤️</span><span class="ba-menu-label">পছন্দের বই</span></button></div></section>' +
      '<section><h3>অ্যাকাউন্ট</h3><div class="ba-drawer-menu ba-account-grid">' +
        '<button type="button" data-go="info"><span class="ba-menu-icon" aria-hidden="true">👤</span><span class="ba-menu-label">প্রোফাইল ও ঠিকানা</span></button>' +
        '<a href="/"><span class="ba-menu-icon" aria-hidden="true">📚</span><span class="ba-menu-label">আমার তাক</span></a>' +
        '<a href="/shop/"><span class="ba-menu-icon" aria-hidden="true">📖</span><span class="ba-menu-label">সব ছাপা বই</span></a></div></section>' +
      '<section><h3>সাহায্য</h3><div class="ba-drawer-menu ba-account-grid">' +
        (u ? '<a href="https://wa.me/8801623321524" target="_blank" rel="noopener"><span class="ba-menu-icon" aria-hidden="true">💬</span><span class="ba-menu-label">WhatsApp 01623321524</span></a>' : '') +
        '<a href="mailto:boiaranyabd@gmail.com"><span class="ba-menu-icon" aria-hidden="true">✉️</span><span class="ba-menu-label">ইমেইলে যোগাযোগ</span></a>' +
        (u ? '<button type="button" id="baSignOut"><span class="ba-menu-icon" aria-hidden="true">🚪</span><span class="ba-menu-label">সাইন আউট</span></button>' : '') + '</div></section></div>';
    return html;
  }
  function bindProfile(body) {
    body.querySelectorAll("[data-go]").forEach(function (b) { b.addEventListener("click", function () { state.tab=b.dataset.go; paintDrawer(); if(state.tab==="orders") loadOrders(); }); });
    body.querySelectorAll("[data-auth-view]").forEach(function(b){ b.addEventListener("click",function(){
      var em=body.querySelector('input[name="email"]');
      if(em)state.authEmail=String(em.value||"").trim();
      state.authView=b.dataset.authView; paintDrawer(); }); });
    var form=body.querySelector("#baAuthForm");
    if(form)form.addEventListener("submit",function(e){e.preventDefault();emailAuth(form.dataset.mode||"login",new FormData(form),form);});
    var forgot=body.querySelector("#baForgotForm");
    if(forgot)forgot.addEventListener("submit",function(e){e.preventDefault();
      sendAuthCode(forgot.dataset.mode||"forgot",String(new FormData(forgot).get("email")||"").trim());});
    var codeForm=body.querySelector("#baCodeForm");
    if(codeForm)codeForm.addEventListener("submit",function(e){e.preventDefault();
      verifyAuthCode(String(new FormData(codeForm).get("code")||""));});
    var resendBtn=body.querySelector("#baResendCode");
    if(resendBtn){
      var tick=function(){
        var left=Math.ceil((state.authResendAt-Date.now())/1000);
        if(left>0){resendBtn.disabled=true;resendBtn.textContent="কোড আবার পাঠান ("+left+")";setTimeout(tick,1000);}
        else{resendBtn.disabled=false;resendBtn.textContent="কোড আবার পাঠান";}
      };tick();
      resendBtn.addEventListener("click",function(){
        if(resendBtn.disabled)return;resendBtn.disabled=true;
        resendAuthCode().then(function(x){
          if(x&&x.status===429)authMsg("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।");
          else authMsg("নতুন কোড পাঠানো হয়েছে। আগের কোড আর কাজ করবে না।");
          state.authResendAt=Date.now()+60000;tick();
        }).catch(function(){authMsg("কোড পাঠানো যায়নি। আবার চেষ্টা করুন।");resendBtn.disabled=false;});
      });
    }
    var setPw=body.querySelector("#baSetPwForm");
    if(setPw)setPw.addEventListener("submit",function(e){e.preventDefault();
      var fd=new FormData(setPw),pw=String(fd.get("password")||"");
      if(pw.length<8){authMsg("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।");return;}
      if(pw!==String(fd.get("password2")||"")){authMsg("দুই জায়গার পাসওয়ার্ড মেলেনি।");return;}
      authMsg("পাসওয়ার্ড সেট হচ্ছে…");
      updatePassword(state.auth.access_token,state.auth.refresh_token,pw)
        .then(function(out){if(!out.x.ok){authMsg(resetErrText(out.x));return;}
          state.auth.access_token=out.token;state.auth.refresh_token=out.refresh;save(AUTH_KEY,state.auth);
          try{localStorage.setItem("baPasswordSetV1",String(user().email||"").toLowerCase());localStorage.removeItem("baPwPopupAfterOtp");}catch(x){}
          state.authView="login";paintDrawer();})
        .catch(function(){authMsg("নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।");});
    });
    var setPwLater=body.querySelector("#baSetPwLater");
    if(setPwLater)setPwLater.addEventListener("click",function(){
      try{localStorage.removeItem("baPwPopupAfterOtp");}catch(x){}
      state.authView="login";paintDrawer();});
    var reset=body.querySelector("#baResetForm");
    if(reset)reset.addEventListener("submit",function(e){e.preventDefault();
      var fd=new FormData(reset),pw=String(fd.get("password")||"");
      if(pw.length<8){authMsg("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।");return;}
      if(pw!==String(fd.get("password2")||"")){authMsg("দুই জায়গার পাসওয়ার্ড মেলেনি।");return;}
      authMsg("পাসওয়ার্ড সেট হচ্ছে…");
      updatePassword(state.recoveryToken,state.recoveryRefresh,pw)
        .then(function(out){
          if(!out.x.ok){authMsg(resetErrText(out.x));return;}
          var tok=out.token,ref=out.refresh,u=out.x.d;
          state.recoveryToken="";state.recoveryRefresh="";state.authView="login";
          if(u&&u.email&&adoptSession({access_token:tok,refresh_token:ref,user:u}))return;
          paintDrawer();authMsg("পাসওয়ার্ড সেট হয়েছে। এখন লগইন করুন।");
        })
        .catch(function(){authMsg("নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।");});
    });
    var so=body.querySelector("#baSignOut"); if(so)so.addEventListener("click",signOut);
    var ac=body.querySelector("#baAdminCard"); if(ac)ac.addEventListener("click",function(){ try{ if(state.auth&&state.auth.access_token)localStorage.setItem("ba_admin_session",JSON.stringify({access_token:state.auth.access_token,refresh_token:state.auth.refresh_token||null,expires_at:Math.floor(Date.now()/1000)+3600})); }catch(e){} });
  }
    
  function authMsg(text) { var el = document.getElementById("baAuthMsg"); if (el) el.textContent = text; }
  function adoptSession(data, pendingName) {
    if (!data || !data.access_token) return false;
    /* Capture who the local state belonged to before replacing the
       session, so a different account cannot inherit it. */
    var prevOwner = ownerEmail() ||
      (user() && user().email ? String(user().email).toLowerCase() : "");
    state.auth = { access_token: data.access_token, refresh_token: data.refresh_token || null,
      user: data.user ? { id: data.user.id, email: data.user.email,
        name: String(pendingName||"").trim() || (data.user.user_metadata && (data.user.user_metadata.name || data.user.user_metadata.full_name)) || "" } : null };
    save(AUTH_KEY, state.auth);
    /* Shared login: shop sign-in is main-site sign-in too (same origin). */
    if (state.auth.user && state.auth.user.email) {
      var em = String(state.auth.user.email).toLowerCase();
      var old = load("boiAranyaAcct", null);
      var same = old && old.user && String(old.user.email || "").toLowerCase() === em;
      var nm = state.auth.user.name || (same && old.user.name) || em.split("@")[0];
      save("boiAranyaAcct", { user: { email: em, name: nm, given: (same && old.user.given) || nm.split(" ")[0], picture: (same && old.user.picture) || "" },
        dob: same ? (old.dob || "") : "", gender: same ? (old.gender || "") : "", savedAt: Date.now(),
        sessionToken: same ? (old.sessionToken || "") : "", sessionExp: same ? (old.sessionExp || 0) : 0,
        sessionIssuedAt: same ? (old.sessionIssuedAt || 0) : 0, supabase: true, profileVerified: same ? !!old.profileVerified : false });
    }
    if (state.auth.user && state.auth.user.email) {
      var newEm = String(state.auth.user.email).toLowerCase();
      if (prevOwner && prevOwner !== newEm) clearAccountState(false);
      else if (!prevOwner && state.profile.email &&
               String(state.profile.email).toLowerCase() !== newEm)
        clearAccountState(true);
      save(OWNER_KEY, newEm);
      if (String(state.profile.email || "").toLowerCase() !== newEm) {
        state.profile.email = state.auth.user.email;
        if (state.auth.user.name) state.profile.name = state.auth.user.name;
        save(PROFILE_KEY, state.profile);
      } else if (state.auth.user.name && !state.profile.name) {
        state.profile.name = state.auth.user.name;
        save(PROFILE_KEY, state.profile);
      }
    }
    state.orders = null; state.ordersState = "idle"; state.role=null; state.roleFor=null;
    fetchAdminRole();
    syncBasicInfo(String(pendingName||"").trim());
    paintWishButtons();
    fetchAccountCartMerge().then(paintDrawer);
    paintDrawer();
    if (window.__baSyncShopContact) window.__baSyncShopContact();
    return true;
  }
  /* Name/phone/dob/gender: Supabase profile row is the account copy,
     local caches are the fast copy for main + shop. Private fields
     never render publicly. */
  function syncBasicInfo(pendingName) {
    var u=user(); if(!u||!u.id||!state.auth.access_token)return;
    var em=String(u.email||"").toLowerCase();
    fetch(SUPABASE_URL+"/rest/v1/profiles?select=full_name,phone,dob,gender&id=eq."+encodeURIComponent(u.id),{headers:authHeaders()})
      .then(function(r){return r.ok?r.json():[];})
      .then(function(rows){
        if(!user()||user().id!==u.id)return;
        var row=rows&&rows[0]||null;
        var nm=pendingName||u.name||(row&&row.full_name)||state.profile.name||"";
        if(nm){state.profile.name=nm; if(state.auth.user)state.auth.user.name=nm; save(AUTH_KEY,state.auth);}
        if(row){
          if(row.phone&&!state.profile.phone)state.profile.phone=row.phone;
          if(row.dob)state.profile.dob=row.dob;
          if(row.gender)state.profile.gender=row.gender;
        }
        state.profile.email=u.email; save(PROFILE_KEY,state.profile);
        var rec=load("boiAranyaAcct",null);
        if(rec&&rec.user&&String(rec.user.email||"").toLowerCase()===em){
          if(nm){rec.user.name=nm;rec.user.given=nm.split(" ")[0];}
          if(state.profile.phone)rec.phone=state.profile.phone;
          if(state.profile.dob)rec.dob=state.profile.dob;
          if(state.profile.gender)rec.gender=state.profile.gender;
          save("boiAranyaAcct",rec);
        }
        var jobs=[];
        if(pendingName)jobs.push(fetch("/api/auth/user",{method:"PUT",headers:authHeaders(),body:JSON.stringify({data:{name:pendingName,full_name:pendingName}})}).catch(function(){}));
        if(nm&&(!row||row.full_name!==nm))jobs.push(fetch(SUPABASE_URL+"/rest/v1/profiles",{method:"POST",headers:authHeaders({Prefer:"resolution=merge-duplicates,return=minimal"}),body:JSON.stringify({id:u.id,full_name:nm})}).catch(function(){}));
        return Promise.all(jobs);
      }).then(function(){paintDrawer();}).catch(function(){});
  }
  function authRedirect() { return location.origin + "/shop/?auth=1"; }
  function emailAuth(mode, fd, formEl) {
    var email = String(fd.get("email") || "").trim().toLowerCase();
    var password = String(fd.get("password") || "");
    var name = String(fd.get("name") || "").trim().replace(/\s+/g, " ").slice(0, 80);
    state.authEmail = email;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { authMsg("সঠিক ইমেইল দিন।"); return; }
    if (mode === "signup" && password.length < 8) { authMsg("পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।"); return; }
    if (mode === "signup") {
      if (name.length < 2) { authMsg("নাম ঠিক করে দিন।"); return; }
      if (password !== String(fd.get("password2") || "")) { authMsg("দুই জায়গার পাসওয়ার্ড মেলেনি।"); return; }
    }
    var btn = formEl && formEl.querySelector('button[type="submit"]');
    if (btn && btn.disabled) return;
    if (btn) btn.disabled = true;
    authMsg("অপেক্ষা করুন…");
    var url = mode === "signup"
      ? "/api/auth/signup?redirect_to=" + encodeURIComponent(authRedirect())
      : "/api/auth/token?grant_type=password";
    var body = { email: email, password: password };
    if (mode === "signup") body.data = { name: name, full_name: name };
    fetch(url, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function(){return {};}).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (x) {
        if (btn) btn.disabled = false;
        if (mode === "signup" && x.ok && !x.d.access_token) {
          state.authName = name; state.authCodeType = "signup";
          state.authResendAt = Date.now() + 60000; state.authView = "code";
          paintDrawer(); return;
        }
        if (mode === "signup" && x.ok && x.d.access_token) {
          try{localStorage.setItem("baPasswordSetV1",email);}catch(e){}
        }
        if (x.ok && adoptSession(x.d, mode === "signup" ? name : "")) return;
        var msg = String((x.d && (x.d.msg || x.d.message || x.d.error_description)) || "");
        if (x.status === 429) authMsg("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।");
        else if (/email not confirmed/i.test(msg)) {
          state.authCodeType = "signup"; state.authResendAt = Date.now() + 60000;
          fetch("/api/auth/resend", { method: "POST", headers: authHeaders(),
            body: JSON.stringify({ type: "signup", email: email,
              options: { email_redirect_to: authRedirect() } }) })
            .then(function(){ state.authView = "code"; paintDrawer(); })
            .catch(function(){ state.authView = "code"; paintDrawer(); });
        }
        else if (/invalid login credentials/i.test(msg))
          authMsg("পাসওয়ার্ড মিলছে না, অথবা এখনো পাসওয়ার্ড সেট করা হয়নি। নিচের পাসওয়ার্ড সেট / ভুলে গেছেন থেকে কোড দিয়ে সেট করুন।");
        else authMsg(mode === "signup" ? "অ্যাকাউন্ট খোলা যায়নি। আবার চেষ্টা করুন।" : "ঢোকা যায়নি। আবার চেষ্টা করুন।");
      })
      .catch(function () { if (btn) btn.disabled = false; authMsg("নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।"); });
  }
  function authPost(path, body) {
    return fetch(path.replace("/auth/v1/","/api/auth/"), { method: "POST", headers: authHeaders(), body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function(){return {};}).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); });
  }

  function resetErrText(x) {
    var msg = String((x && x.d && (x.d.msg || x.d.message || x.d.error_description || x.d.error)) || "");
    if (x && x.status === 429) return "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।";
    if (/same password|different from.*old|should be different/i.test(msg)) return "আগের পাসওয়ার্ডই দেওয়া হয়েছে। নতুন আলাদা পাসওয়ার্ড দিন।";
    if (/weak|pwned|compromised|password.*(short|least|characters|requirements)/i.test(msg)) return "এই পাসওয়ার্ড চলবে না। কমপক্ষে ৮ অক্ষরের আরেকটু শক্ত পাসওয়ার্ড দিন।";
    if (/nonce|reauth|re-auth/i.test(msg)) return "নিরাপত্তার জন্য আবার কোড দিয়ে যাচাই করে পাসওয়ার্ড সেট করুন।";
    if ((x && x.status === 401) || (/jwt|session|token/i.test(msg) && /expired|invalid/i.test(msg))) return "সেশনের মেয়াদ শেষ। আবার কোড নিয়ে পাসওয়ার্ড সেট করুন।";
    return "পাসওয়ার্ড সেট হয়নি। আবার চেষ্টা করুন।";
  }
  function updatePassword(token, refresh, pw) {
    function attempt(t) {
      return fetch("/api/auth/user",{method:"PUT",
        headers:{apikey:PUBLISHABLE,"Content-Type":"application/json",Authorization:"Bearer "+t},
        body:JSON.stringify({password:pw})})
        .then(function(r){return r.json().catch(function(){return {};}).then(function(d){return{ok:r.ok,status:r.status,d:d};});});
    }
    return attempt(token).then(function(x){
      var msg=String((x.d&&(x.d.msg||x.d.message||x.d.error_description||x.d.error))||"");
      if(x.ok||!(x.status===401||(/jwt|session|token/i.test(msg)&&/expired|invalid/i.test(msg))))return{x:x,token:token,refresh:refresh||""};
      if(!refresh)return{x:x,token:token,refresh:""};
      return authPost("/auth/v1/token?grant_type=refresh_token",{refresh_token:refresh}).then(function(y){
        if(!(y.ok&&y.d&&y.d.access_token))return{x:x,token:token,refresh:refresh};
        return attempt(y.d.access_token).then(function(z){return{x:z,token:y.d.access_token,refresh:y.d.refresh_token||refresh};});
      });
    }).then(function(out){
      if(out.x.ok)fetch("/api/auth/user",{method:"PUT",
        headers:{apikey:PUBLISHABLE,"Content-Type":"application/json",Authorization:"Bearer "+out.token},
        body:JSON.stringify({data:{ba_password_set:true}})}).catch(function(){});
      return out;
    });
  }
  function sendAuthCode(mode, email) {
    email = String(email || "").trim().toLowerCase();
    state.authEmail = email;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { authMsg("সঠিক ইমেইল দিন।"); return; }
    authMsg("কোড পাঠানো হচ্ছে…");
    var req = authPost("/auth/v1/recover?redirect_to=" + encodeURIComponent(authRedirect()), { email: email });
    req.then(function (x) {
      if (x.status === 429) { authMsg("অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।"); return; }
      state.authCodeType = "recovery";
      state.authResendAt = Date.now() + 60000; state.authView = "code"; paintDrawer();
    }).catch(function () {
      authMsg("কোড পাঠানো যায়নি। নেট দেখে আবার চেষ্টা করুন।");
    });
  }
  function resendAuthCode() {
    var type = state.authCodeType || "recovery", email = state.authEmail;
    if (type === "signup") return authPost("/auth/v1/resend", { type: "signup", email: email, options: { email_redirect_to: authRedirect() } });
    if (type === "recovery") return authPost("/auth/v1/recover?redirect_to=" + encodeURIComponent(authRedirect()), { email: email });
    return authPost("/auth/v1/recover?redirect_to=" + encodeURIComponent(authRedirect()), { email: email });
  }
  function verifyAuthCode(code) {
    code = String(code || "").replace(/\D/g, "");
    if (code.length !== 6) { authMsg("মেইলের ৬ সংখ্যার কোড ঠিক করে দিন।"); return; }
    var type = state.authCodeType || "recovery", email = state.authEmail;
    authMsg("যাচাই হচ্ছে…");
    authPost("/auth/v1/verify", { email: email, token: code, type: type })
      .then(function (x) {
        if (!(x.ok && x.d && x.d.access_token)) {
          authMsg(x.status === 429 ? "অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।"
            : "কোড মেলেনি বা মেয়াদ শেষ। মেইলের নতুন কোড দিন, না পেলে আবার পাঠান।");
          return;
        }
        if (type === "recovery") {
          state.recoveryToken = x.d.access_token; state.recoveryRefresh = x.d.refresh_token || "";
          state.authView = "reset"; paintDrawer(); return;
        }
        if (type === "signup") { try{localStorage.setItem("baPasswordSetV1",email);}catch(e){} }
        var noPw = !(x.d.user && x.d.user.user_metadata && x.d.user.user_metadata.ba_password_set);
        if (adoptSession(x.d, state.authName || "") && type === "email" && noPw) {
          try{localStorage.setItem("baPwPopupAfterOtp",email);}catch(e){}
          state.authView = "setpw"; paintDrawer();
        }
      })
      .catch(function () { authMsg("নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।"); });
  }
  function signOut() {
    /* Logout: reader book cache must not survive for the next user. */
    try { localStorage.removeItem("baReaderCacheMetaV1"); } catch(e){}
    if ("caches" in window) caches.keys().then(function(keys){
      return Promise.all(keys.filter(function(k){
        return k.indexOf("ba-reader-books-") === 0;
      }).map(function(k){ return caches.delete(k); }));
    }).catch(function(){});
    /* Explicit logout: nothing account-bound stays on this browser.
       The account cart itself is safe on the server and merges back
       on the next sign-in with the same account. */
    clearAccountState(false);
    state.auth = null; save(AUTH_KEY, null); try{localStorage.removeItem("boiAranyaAcct")}catch(e){}
    try{localStorage.removeItem(OWNER_KEY)}catch(e){}
    state.orders = null; state.ordersState = "idle"; state.role=null; state.roleFor=null;
    try{localStorage.removeItem("ba_admin_session")}catch(e){}
    paintWishButtons();
    paintDrawer(); paintBadges();
    if (window.__baSyncShopContact) window.__baSyncShopContact();
  }
  function adoptHashSession() {
    if (!location.hash || location.hash.length < 2) return;
    var params;
    try { params = new URLSearchParams(location.hash.slice(1)); } catch (e) { return; }
    var token = params.get("access_token") || "";
    var type = params.get("type") || "";
    var errDesc = params.get("error_description") || "";
    if (!token && !errDesc) return;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (errDesc) {
      state.authView = "forgot"; state.tab = "profile";
      setTimeout(function(){ openDrawer("profile");
        authMsg("লিংকের মেয়াদ শেষ বা লিংকটি আগেই ব্যবহার হয়েছে। নতুন কোড নিন।"); }, 300);
      return;
    }
    if (type === "recovery") {
      state.recoveryToken = token;
      state.recoveryRefresh = params.get("refresh_token") || "";
      state.authView = "reset"; state.tab = "profile";
      setTimeout(function(){ openDrawer("profile"); }, 300);
      return;
    }
    fetch("/api/auth/user",
      { headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (u) {
        if (u) adoptSession({ access_token: token,
          refresh_token: params.get("refresh_token") || "", user: u });
      }).catch(function () {});
  }

  /* ---------- orders (truthful, Supabase only) ---------- */
  var refreshingSession = null;
  function refreshSession() {
    if (refreshingSession) return refreshingSession;
    var rt = state.auth && state.auth.refresh_token;
    if (!rt) return Promise.resolve(false);
    refreshingSession = fetch("/api/auth/token?grant_type=refresh_token",
      { method: "POST", headers: { apikey: PUBLISHABLE, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: rt }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        refreshingSession = null;
        if (!d || !d.access_token) return false;
        var prevUser = user();
        state.auth = { access_token: d.access_token,
          refresh_token: d.refresh_token || rt,
          user: d.user ? { id: d.user.id, email: d.user.email,
            name: (d.user.user_metadata && (d.user.user_metadata.name || d.user.user_metadata.full_name)) || (prevUser && prevUser.name) || "" } : prevUser };
        save(AUTH_KEY, state.auth);
        return true;
      })
      .catch(function () { refreshingSession = null; return false; });
    return refreshingSession;
  }
  function freshSession() {
    var t = state.auth && state.auth.access_token, exp = 0;
    if (!t) return Promise.resolve();
    try { exp = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000; } catch (e) {}
    if (!exp || exp - Date.now() > 120000) return Promise.resolve();
    return Promise.race([refreshSession(), new Promise(function (res) { setTimeout(res, 4000); })]);
  }
  function fetchMyOrders() {
    return fetch(SUPABASE_URL + "/rest/v1/rpc/ba_my_orders",
      { method: "POST", headers: authHeaders(), body: "{}" })
      .then(function (r) {
        if (r.ok) return r.json();
        var err = new Error("orders " + r.status); err.status = r.status;
        throw err;
      });
  }
  function loadOrders() {
    if (!user()) { state.ordersState = "guest"; if (state.tab === "orders") paintDrawer(); return; }
    if (state.ordersState === "loading" || state.ordersState === "done") return;
    state.ordersState = "loading";
    fetchMyOrders()
      .catch(function (err) {
        /* Stale access token: refresh once and retry. The direct
           orders table is admin/salesman RLS only, so customers
           must use ba_my_orders (own email match, sanitized). */
        if (err && err.status === 401) {
          return refreshSession().then(function (ok) {
            if (!ok) throw err;
            return fetchMyOrders();
          });
        }
        throw err;
      })
      .then(function (rows) {
        state.orders = Array.isArray(rows) ? rows : [];
        state.ordersState = "done";
        if (state.tab === "orders") paintDrawer();
      })
      .catch(function () {
        state.orders = null; state.ordersState = "error";
        if (state.tab === "orders") paintDrawer();
      });
  }

  function orderStatus(o){ return String(o.order_status||o.status||"pending").toLowerCase(); }
  function lookupHtml() {
    var L = state.lookup;
    return '<section class="ba-lookup"><h2 class="ba-section-title">অর্ডার খুঁজুন</h2>' +
      '<p class="ba-drawer-note">অর্ডার নম্বর আর অর্ডারের সময় দেওয়া মোবাইল নম্বর দিলে অর্ডারের অবস্থা দেখতে পাবেন। লগইন লাগবে না।</p>' +
      '<form class="ba-drawer-form" id="baLookupForm">' +
      '<label>অর্ডার নম্বর<input name="order_number" required autocomplete="off" placeholder="BA-XXXXXXXX" value="' + esc(L.number) + '"></label>' +
      '<label>মোবাইল নম্বর<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="' + esc(L.phone) + '"></label>' +
      '<button type="submit" class="ba-shop-btn ba-drawer-wide"' + (L.state === "loading" ? " disabled" : "") + '>' +
      (L.state === "loading" ? "খোঁজা হচ্ছে…" : "অর্ডার দেখুন") + '</button></form>' +
      (L.error ? '<p class="ba-field-error" role="alert">' + esc(L.error) + '</p>' : '') +
      (L.result ? BaOrderLookup.resultHtml(L.result, BaOrderLookup.normalizePhone(L.phone)) : '') +
      '</section>';
  }
  function ordersHtml() {
    if (!user()) return lookupHtml() + '<div class="ba-auth-empty"><h2>আমার অর্ডার</h2><p>সব অর্ডারের হিসাব একসাথে দেখতে লগইন করুন।</p><button type="button" class="ba-shop-btn ba-drawer-wide" data-go-profile>লগইন বা অ্যাকাউন্ট খুলুন</button></div>';
    var tabs=[["all","সব"],["pending","অপেক্ষমাণ"],["confirmed","নিশ্চিত"],["delivered","পৌঁছেছে"],["cancelled","বাতিল"]];
    var head=lookupHtml()+'<h2 class="ba-section-title">আমার অর্ডার</h2><label class="ba-order-search">অর্ডার খুঁজুন<input id="baOrderSearch" type="search" placeholder="অর্ডার নম্বর" value="'+esc(state.orderQuery)+'"></label><div class="ba-order-tabs">'+tabs.map(function(x){return '<button type="button" data-order-filter="'+x[0]+'" class="'+(state.orderFilter===x[0]?'is-active':'')+'">'+x[1]+'</button>';}).join("")+'</div>';
    if (state.ordersState==="loading"||state.ordersState==="idle") return head+'<p class="ba-drawer-note">অর্ডার লোড হচ্ছে…</p>';
    if (state.ordersState==="error") return head+'<p class="ba-drawer-note">অর্ডার এখন দেখা যাচ্ছে না।</p><button type="button" class="ba-shop-btn secondary ba-drawer-wide" id="baOrdersRetry">আবার দেখুন</button>';
    var rows=(state.orders||[]).filter(function(o){ var st=orderStatus(o), code=String(o.order_code||o.code||o.id||""); return (state.orderFilter==="all"||st.indexOf(state.orderFilter)>=0)&&(!state.orderQuery||code.toLowerCase().indexOf(state.orderQuery.toLowerCase())>=0); });
    if(!rows.length) return head+'<div class="ba-auth-empty"><strong>এই অবস্থায় কোনো অর্ডার নেই</strong><p>পছন্দের বই কিনলে অর্ডারের হিসাব এখানে থাকবে।</p><a class="ba-shop-btn ba-drawer-wide" href="/shop/">বই দেখুন</a></div>';
    return head+rows.map(function(o){ var code=o.order_code||o.code||o.id||"", total=o.total!=null?o.total:(o.grand_total!=null?o.grand_total:o.total_amount), when=o.created_at?new Date(o.created_at).toLocaleDateString("bn-BD"):"";
      /* Show the coupon line when there is one, with subtotal and
         delivery, so the total visibly reconciles. Rows from an
         older RPC without coupon fields show no breakdown. */
      var disc=Math.max(0,Number(o.coupon_discount!=null?o.coupon_discount:o.discount)||0);
      var lines=(disc>0&&o.subtotal!=null)?'<small class="ba-order-lines">বই '+bn(o.subtotal)+'<br><span class="ba-order-coupon">কুপন ছাড়'+(o.coupon_code?' ('+esc(o.coupon_code)+')':'')+' −'+bn(disc)+'</span>'+(o.delivery_charge!=null?'<br>ডেলিভারি '+bn(o.delivery_charge):'')+'</small>':'';
      return '<article class="ba-order-card"><div><strong>'+esc(code)+'</strong>'+(when?'<small>'+esc(when)+'</small>':'')+lines+'</div><span class="ba-shop-badge">'+esc(orderStatus(o))+'</span>'+(total!=null?'<strong>'+bn(total)+'</strong>':'')+'</article>';}).join("");
  }
  function bindOrders(body) {
    var lf=body.querySelector("#baLookupForm");
    if(lf)lf.addEventListener("submit",function(e){e.preventDefault();
      var fd=new FormData(lf);
      state.lookup.number=String(fd.get("order_number")||"").trim();
      state.lookup.phone=String(fd.get("phone")||"").trim();
      state.lookup.state="loading";state.lookup.error="";state.lookup.result=null;paintDrawer();
      BaOrderLookup.lookup(state.lookup.number,state.lookup.phone)
        .then(function(o){state.lookup.state="done";state.lookup.result=o;paintDrawer();})
        .catch(function(err){state.lookup.state="error";state.lookup.error=err.message;paintDrawer();});
    });
    body.querySelectorAll("[data-ba-copy-tracking]").forEach(function(b){
      b.addEventListener("click",function(){
        var id=b.dataset.baCopyTracking;
        function done(){b.textContent="কপি হয়েছে ✓";}
        if(navigator.clipboard&&navigator.clipboard.writeText)
          navigator.clipboard.writeText(id).then(done).catch(function(){});
        else{var t=document.createElement("textarea");t.value=id;document.body.appendChild(t);
          t.select();try{document.execCommand("copy");done();}catch(e){}t.remove();}
      });
    });
    var gp=body.querySelector("[data-go-profile]"); if(gp)gp.addEventListener("click",function(){state.tab="profile";paintDrawer();});
    var rt=body.querySelector("#baOrdersRetry"); if(rt)rt.addEventListener("click",function(){state.ordersState="idle";loadOrders();paintDrawer();});
    body.querySelectorAll("[data-order-filter]").forEach(function(b){b.addEventListener("click",function(){state.orderFilter=b.dataset.orderFilter;paintDrawer();});});
    var q=body.querySelector("#baOrderSearch"); if(q)q.addEventListener("input",function(){state.orderQuery=q.value; var pos=q.selectionStart; paintDrawer(); var n=document.getElementById("baOrderSearch"); if(n){n.focus();n.setSelectionRange(pos,pos);}});
  }
  function wishlistHtml(){
    if(!state.wishlist.length) return '<div class="ba-auth-empty"><h2>পছন্দের বই</h2><strong>এখনো কোনো বই রাখা হয়নি</strong><p>বইয়ের কার্ডে 🤍 বোতামে চাপ দিলে বইটা এখানে থাকবে, পরে সহজে খুঁজে পাবেন।</p><a class="ba-shop-btn ba-drawer-wide" href="/shop/">বই দেখুন</a></div>';
    return '<h2 class="ba-section-title">পছন্দের বই</h2>'+state.wishlist.map(function(w,i){
      var canCart = Number(w.price)>0 && Number(w.stock)>0;
      return '<article class="ba-order-card ba-wish-card"><div class="ba-wish-info"><a class="ba-wish-title" href="/shop/'+esc(w.slug)+'/"><strong>'+esc(w.title||w.slug)+'</strong></a><small>'+esc(w.author||"")+'</small>'+(Number(w.price)>0?'<small>'+bn(w.price)+'</small>':'')+'</div><div class="ba-wish-actions">'+(canCart?'<button type="button" class="ba-shop-btn secondary ba-wish-cart" data-ba-add="'+esc(w.slug)+'" data-copy-type="'+esc(w.copy_type||"new")+'" data-title="'+esc(w.title||"")+'" data-author="'+esc(w.author||"")+'" data-cover="'+esc(w.cover||"")+'" data-price="'+Number(w.price)+'" data-stock="'+Number(w.stock)+'">কার্টে যোগ করুন</button>':'<a class="ba-shop-btn secondary ba-wish-cart" href="/shop/'+esc(w.slug)+'/">বইটি দেখুন</a>')+'<button type="button" class="ba-drawer-link" data-wish-remove="'+i+'" aria-label="পছন্দের বই থেকে সরান">সরান</button></div></article>';
    }).join("");
  }
  function paintWishButtons(){
    document.querySelectorAll("[data-ba-wish]").forEach(function(btn){
      var on = state.wishlist.some(function(w){ return w && w.slug===btn.dataset.baWish; });
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      var label = on ? "পছন্দের বই থেকে সরান" : "পছন্দের বইয়ে রাখুন";
      btn.setAttribute("aria-label", label); btn.title = label;
      var heart = btn.querySelector(".ba-wish-heart"); if(heart) heart.textContent = (on || btn.classList.contains("ba-wish-btn-detail")) ? "❤️" : "🤍";
    });
  }
  function toggleWishlist(btn){
    var slug = btn.dataset.baWish;
    var idx = -1;
    state.wishlist.forEach(function(w,i){ if(w && w.slug===slug) idx=i; });
    if(idx>=0) state.wishlist.splice(idx,1);
    else state.wishlist.push({ slug: slug, title: btn.dataset.title||"", author: btn.dataset.author||"", cover: btn.dataset.cover||"", price: Number(btn.dataset.price)||0, stock: Number(btn.dataset.stock)||0, copy_type: btn.dataset.copyType||"new" });
    save("baShopWishlistV1", state.wishlist);
    BaInterest.bump(slug, "wish", idx < 0);
    paintWishButtons();
    if(state.tab==="wishlist" && document.getElementById("baDrawerBody")) paintDrawer();
  }
  function bindWishlist(body){ body.querySelectorAll("[data-wish-remove]").forEach(function(b){b.addEventListener("click",function(){var gone=state.wishlist.splice(Number(b.dataset.wishRemove),1)[0];save("baShopWishlistV1",state.wishlist);if(gone)BaInterest.bump(gone.slug,"wish",false);paintWishButtons();paintDrawer();});}); }

  /* ---------- info form ---------- */

  function addressCardsHtml(){
    var list=state.addresses.length?state.addresses:(state.profile.address?[{id:"default",label:"বাসা",name:state.profile.name||"",phone:state.profile.phone||"",address:state.profile.address,location:state.location}]:[]);
    if(!list.length) return '<div class="ba-auth-empty"><strong>কোনো ঠিকানা সেভ নেই</strong><p>বাসা বা অফিসের ঠিকানা রাখলে অর্ডারের সময় দ্রুত বসবে।</p></div>';
    return list.map(function(a,i){return '<article class="ba-address-card"><div><span class="ba-shop-badge">'+esc(a.label||"বাসা")+'</span><strong>'+esc(a.name||"")+'</strong><small>'+esc(a.phone||"")+'</small><p>'+esc(a.address||"")+'</p></div><button type="button" class="ba-drawer-link" data-address-edit="'+i+'">বদলান</button><button type="button" class="ba-drawer-link" data-address-delete="'+i+'">মুছুন</button></article>';}).join("");
  }
  function infoHtml() {
    var p=state.profile,u=user(),legacy=legacyUser(),dis=state.editingInfo?"":" disabled";
    return '<h2 class="ba-section-title">প্রোফাইল</h2><form class="ba-drawer-form" id="baInfoForm">' +
      '<section class="ba-profile-section"><div class="ba-section-head"><h3>ব্যক্তিগত তথ্য</h3>'+(state.editingInfo?'':'<button type="button" class="ba-drawer-link" id="baInfoChange">বদলান</button>')+'</div>' +
      '<label>নাম<input name="name" autocomplete="name" maxlength="80" value="'+esc(p.name||displayName()||"")+'"'+dis+'></label>' +
      '<label>জন্মতারিখ (ঐচ্ছিক)<input name="dob" type="date" value="'+esc(p.dob||"")+'"'+dis+'></label>' +
      '<label>লিঙ্গ (ঐচ্ছিক)<select name="gender"'+dis+'><option value=""'+(!p.gender?' selected':'')+'>বলতে চাই না</option><option value="female"'+(p.gender==="female"?' selected':'')+'>নারী</option><option value="male"'+(p.gender==="male"?' selected':'')+'>পুরুষ</option><option value="other"'+(p.gender==="other"?' selected':'')+'>অন্য</option></select></label>' +
      '<p class="ba-field-help">মোবাইল, জন্মতারিখ আর লিঙ্গ private, public profile-এ দেখাবে না।</p></section>' +
      '<section class="ba-profile-section"><h3>যোগাযোগ</h3><label>মোবাইল<input name="phone" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="'+esc(p.phone||"")+'"'+dis+'><small class="ba-field-error" data-error-for="phone"></small></label>' +
      '<label>ইমেইল<input name="email" type="email" autocomplete="email" value="'+esc((u&&u.email)||p.email||(legacy&&legacy.email)||"")+'"'+(u?" readonly":dis)+'></label>'+(u?'<p class="ba-field-help">সাইন ইন ইমেইল এখান থেকে বদলানো যাবে না।</p>':'')+'</section>' +
      (state.editingInfo?'<div class="ba-drawer-row"><button type="button" class="ba-shop-btn secondary" id="baInfoCancel">বাতিল</button><button type="submit" class="ba-shop-btn">সেভ করুন</button></div>':'')+'<p id="baInfoMsg" role="status"></p></form>' +
      '<section class="ba-profile-section"><div class="ba-section-head"><h3>ঠিকানার বই</h3><button type="button" class="ba-drawer-link" id="baAddressAdd">নতুন ঠিকানা</button></div><div id="baAddressList">'+addressCardsHtml()+'</div><div id="baAddressEditor"></div></section>' +
      (u?'<section class="ba-profile-section"><h3>🔑 পাসওয়ার্ড</h3><p class="ba-field-help">নিরাপত্তা ও গোপনীয়তার জন্য পাসওয়ার্ড সেট বা বদল করুন। পছন্দের যেকোনো পাসওয়ার্ড, কমপক্ষে ৮ অক্ষর। এরপর লগইনে আর ইমেইল কোড লাগবে না।</p><form class="ba-drawer-form" id="baShopPwForm"><label>নতুন পাসওয়ার্ড<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="কমপক্ষে ৮ অক্ষর"></label><label>পাসওয়ার্ড আবার লিখুন<input name="password2" type="password" required minlength="8" autocomplete="new-password" placeholder="কমপক্ষে ৮ অক্ষর"></label><button type="submit" class="ba-shop-btn">পাসওয়ার্ড সেট করুন</button><p id="baShopPwMsg" role="status"></p></form></section>':'') +
      '<p class="ba-drawer-note">তথ্য এই ফোনে সেভ থাকবে'+(u?' এবং অ্যাকাউন্টেও সেভ হবে।':'। সাইন ইন করলে অ্যাকাউন্টেও সেভ হবে।')+'</p>';
  }
  function addressEditorHtml(a){
    a=a||{label:"বাসা",name:state.profile.name||"",phone:state.profile.phone||"",address:"",location:state.location};
    return '<form class="ba-address-sheet" id="baAddressForm"><h3>'+(a.id?'ঠিকানা বদলান':'নতুন ঠিকানা')+'</h3><input type="hidden" name="id" value="'+esc(a.id||"")+'">' +
      '<div class="ba-segmented"><label><input type="radio" name="label" value="বাসা"'+(a.label!=="অফিস"?" checked":"")+'> বাসা</label><label><input type="radio" name="label" value="অফিস"'+(a.label==="অফিস"?" checked":"")+'> অফিস</label></div>' +
      '<label>নাম<input name="name" required value="'+esc(a.name||"")+'"><small class="ba-field-error" data-error-for="name"></small></label>' +
      '<label>মোবাইল<input name="phone" inputmode="tel" required placeholder="01XXXXXXXXX" value="'+esc(a.phone||"")+'"><small class="ba-field-error" data-error-for="phone"></small></label>' +
      window.BaLocation.html(Object.assign({}, a.location || {}, {address_detail:(a.location&&a.location.address_detail)||a.address_detail||""})) +
      '<div class="ba-drawer-row"><button type="button" class="ba-shop-btn secondary" id="baAddressCancel">বাতিল</button><button type="submit" class="ba-shop-btn">ঠিকানা সেভ করুন</button></div></form>';
  }
  function bindInfo(body) {
    var pwf=body.querySelector("#baShopPwForm");
    if(pwf)pwf.addEventListener("submit",function(e){e.preventDefault();
      var fd=new FormData(pwf),pw=String(fd.get("password")||"");
      var msg=body.querySelector("#baShopPwMsg");
      if(pw.length<8){msg.textContent="পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।";return;}
      if(pw!==String(fd.get("password2")||"")){msg.textContent="দুই জায়গার পাসওয়ার্ড মেলেনি।";return;}
      var auth=load(AUTH_KEY,null);
      if(!auth||!auth.access_token){msg.textContent="আগে লগইন করুন।";return;}
      msg.textContent="সেট হচ্ছে…";
      updatePassword(auth.access_token,auth.refresh_token,pw)
        .then(function(out){ if(!out.x.ok){msg.textContent=resetErrText(out.x);return;}
          auth.access_token=out.token;auth.refresh_token=out.refresh;save(AUTH_KEY,auth);state.auth=auth;
          try{localStorage.setItem("baPasswordSetV1",String(user().email||"").toLowerCase())}catch(x){}
          msg.textContent="পাসওয়ার্ড সেট হয়েছে। পরের বার এই পাসওয়ার্ড দিয়েই লগইন করবেন।";
          pwf.reset(); })
        .catch(function(){msg.textContent="নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।";});
    });
    var form=body.querySelector("#baInfoForm");
    var ch=body.querySelector("#baInfoChange"); if(ch)ch.addEventListener("click",function(){state.editingInfo=true;paintDrawer();});
    var ca=body.querySelector("#baInfoCancel"); if(ca)ca.addEventListener("click",function(){state.editingInfo=false;paintDrawer();});
    if(form)form.addEventListener("submit",function(e){e.preventDefault();var fd=new FormData(form),phone=String(fd.get("phone")||"").trim();
      var err=body.querySelector('[data-error-for="phone"]'); if(phone&&!/^01[3-9]\d{8}$/.test(phone.replace(/[\s-]/g,""))){err.textContent="সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।";return;} err.textContent="";
      var dob=/^\d{4}-\d{2}-\d{2}$/.test(String(fd.get("dob")||""))?String(fd.get("dob")):"";
      var gender=["female","male","other"].indexOf(fd.get("gender"))>=0?fd.get("gender"):"";
      state.profile=Object.assign({},state.profile,{name:String(fd.get("name")||"").trim().replace(/\s+/g," ").slice(0,80),phone:phone.replace(/[\s-]/g,""),dob:dob,gender:gender,email:String(fd.get("email")||"").trim()});
      save(PROFILE_KEY,state.profile);persist();
      var rec=load("boiAranyaAcct",null);
      if(rec&&rec.user&&user()&&String(rec.user.email||"").toLowerCase()===String(user().email||"").toLowerCase()){
        rec.user.name=state.profile.name;rec.user.given=state.profile.name.split(" ")[0]||"";
        rec.phone=state.profile.phone;rec.dob=dob;rec.gender=gender;save("boiAranyaAcct",rec);
      }
      if(state.auth&&state.auth.user){state.auth.user.name=state.profile.name;save(AUTH_KEY,state.auth);}
      var msg=body.querySelector("#baInfoMsg");
      if(!user()){state.editingInfo=false;paintDrawer();return;}
      if(msg)msg.textContent="সেভ হচ্ছে…";
      Promise.all([
        fetch("/api/auth/user",{method:"PUT",headers:authHeaders(),body:JSON.stringify({data:{name:state.profile.name,full_name:state.profile.name}})}).then(function(r){return r.ok;}).catch(function(){return false;}),
        fetch(SUPABASE_URL+"/rest/v1/profiles",{method:"POST",headers:authHeaders({Prefer:"resolution=merge-duplicates,return=minimal"}),body:JSON.stringify({id:user().id,full_name:state.profile.name,phone:state.profile.phone||null,dob:dob||null,gender:gender||null,address:state.profile.address||null})}).then(function(r){return r.ok;}).catch(function(){return false;})
      ]).then(function(x){
        state.editingInfo=false;paintDrawer();
        var m=document.getElementById("baInfoMsg");
        if(m)m.textContent=(x[0]||x[1])?"তথ্য সেভ হয়েছে।":"এই ফোনে সেভ হয়েছে, অ্যাকাউন্টে সেভ হয়নি। আবার চেষ্টা করুন।";
      });
    });
    function openEditor(a){ var ed=body.querySelector("#baAddressEditor"); ed.innerHTML=addressEditorHtml(a); bindAddressEditor(body,ed); ed.scrollIntoView({behavior:"smooth",block:"nearest"}); }
    var add=body.querySelector("#baAddressAdd"); if(add)add.addEventListener("click",function(){openEditor(null);});
    body.querySelectorAll("[data-address-edit]").forEach(function(b){b.addEventListener("click",function(){openEditor(state.addresses[Number(b.dataset.addressEdit)]||{id:"default",label:"বাসা",name:state.profile.name,phone:state.profile.phone,address:state.profile.address,location:state.location});});});
    body.querySelectorAll("[data-address-delete]").forEach(function(b){b.addEventListener("click",function(){
      if(!window.confirm("এই ঠিকানা মুছে ফেলবেন?"))return;
      var ix=Number(b.dataset.addressDelete), removed=state.addresses[ix]||null;
      if(removed)state.addresses.splice(ix,1);
      save("baShopAddressesV1",state.addresses);
      var wasDefault=!removed||state.profile.address===removed.address;
      if(wasDefault){
        var next=state.addresses[0]||null;
        if(next){state.profile=Object.assign({},state.profile,{phone:next.phone||state.profile.phone,address:next.address,location:next.location||null});state.location=next.location||null;state.area=next.area||(next.location&&next.location.delivery_zone)||"";}
        else{state.profile=Object.assign({},state.profile,{address:"",location:null});state.location=null;state.area="";}
        save(PROFILE_KEY,state.profile);
      }
      persist();paintDrawer();
    });});
  }
  function bindAddressEditor(body,ed){
    var form=ed.querySelector("#baAddressForm"); if(!form)return;
    ed.querySelector("#baAddressCancel").addEventListener("click",function(){ed.innerHTML="";}); window.BaLocation.bind(form);
    form.addEventListener("submit",function(e){e.preventDefault();var fd=new FormData(form);
      var loc=window.BaLocation.validate(form);
      var a={id:String(fd.get("id")||"")||("addr-"+Date.now()),label:String(fd.get("label")||"বাসা"),name:String(fd.get("name")||"").trim(),phone:String(fd.get("phone")||"").trim(),address:loc.address,address_detail:loc.address_detail,location:loc,area:loc.delivery_zone};
      var bad=!loc.ok; [["name",a.name,"নাম দিন।"]].forEach(function(x){var el=form.querySelector('[data-error-for="'+x[0]+'"]');el.textContent=x[1]?"":x[2];if(!x[1])bad=true;});
      var pe=form.querySelector('[data-error-for="phone"]'); if(!/^01[3-9]\d{8}$/.test(a.phone.replace(/[\s-]/g,""))){pe.textContent="সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।";bad=true;}else pe.textContent="";
      if(bad)return;
      var ix=state.addresses.findIndex(function(x){return x.id===a.id;}); if(ix>=0)state.addresses[ix]=a;else state.addresses.push(a);
      save("baShopAddressesV1",state.addresses);
      /* Address name is the recipient for that address, not the
         account name: keep it in the address book only. */
      state.profile=Object.assign({},state.profile,{phone:a.phone,address:a.address,location:loc}); state.location=loc; state.area=loc.delivery_zone; save(PROFILE_KEY,state.profile);persist();
      if(user())fetch(SUPABASE_URL+"/rest/v1/profiles?id=eq."+encodeURIComponent(user().id),{method:"PATCH",headers:authHeaders({Prefer:"return=minimal"}),body:JSON.stringify({phone:a.phone,address:a.address})}).catch(function(){});
      paintDrawer();
    });
  }

  /* ---------- cart ---------- */
  function cartHtml() {
    if (!state.items.length)
      return '<p class="ba-drawer-note">কার্ট খালি। বইয়ের নিচে কার্টে যোগ করুন চাপলেই এখানে আসবে।</p>' +
        '<a class="ba-shop-btn ba-drawer-wide" href="/shop/">বই দেখুন</a>';
    /* Saved Dhaka location must price delivery into the very first
       paint, not only after the cascade reloads and fires onChange. */
    if (!state.area && state.location)
      state.area = BaLocationCore.zoneForDistrict(state.location.district_id) ||
        state.location.delivery_zone || state.location.area || "";
    var t = core.totals(state.items, state.area);
    var items = state.items.map(function (it) {
      var k = core.key(it);
      return '<article class="ba-cart-item">' +
        (it.cover ? '<img src="' + esc(it.cover) + '" alt="">' : "") +
        '<div class="ba-cart-item-main"><strong>' + esc(it.title) + '</strong>' +
        '<p>' + esc(it.author) + ' · ' + (it.copy_type === "used" ? "পুরান" : "নতুন") + '</p>' +
        '<p>' + bn(it.price_snapshot) + (it.stock_snapshot <= 0 ? ' · স্টক শেষ' : "") + '</p>' +
        '<div class="ba-cart-qty"><button type="button" data-dec="' + esc(k) + '" aria-label="কমান">−</button>' +
        '<span>' + bnum(it.qty) + '</span>' +
        '<button type="button" data-inc="' + esc(k) + '" aria-label="বাড়ান">+</button>' +
        '<button type="button" class="ba-cart-remove" data-remove="' + esc(k) + '">বাদ দিন</button></div>' +
        '</div><strong>' + bn(it.price_snapshot * it.qty) + '</strong></article>';
    }).join("");
    var p = Object.assign({}, state.profile, state.checkoutDraft || {}), legacy = legacyUser();
    var step = Math.min(4, Math.max(1, state.checkoutStep || 1));
    var labels = ["কার্ট", "ঠিকানা", "কুপন", "পেমেন্ট"];
    var progress = '<ol class="ba-checkout-steps" aria-label="অর্ডারের ধাপ">' + labels.map(function (x, i) {
      var n = i + 1;
      return '<li class="' + (n === step ? "is-active" : n < step ? "is-done" : "") + '"' +
        (n === step ? ' aria-current="step"' : "") + '><span>' + (n < step ? "✓" : bnum(n)) + '</span>' + x + '</li>';
    }).join("") + '</ol>';
    var lines = '<p class="ba-cart-lines" data-ba-cart-lines>বই ' + bn(t.subtotal) + '<br>ডেলিভারি ' + (t.delivery ? bn(t.delivery) : "জেলা সিলেক্ট করলে বসবে") + (t.discount ? '<br>কুপন ছাড় −' + bn(t.discount) : "") +
      '<br><strong>মোট ' + bn(t.total) + '</strong></p>';
    function nav(back, next, nextLabel) {
      return '<div class="ba-checkout-nav">' +
        (back ? '<button type="button" class="ba-shop-btn secondary" data-ba-step-go="' + back + '">← পেছনে</button>' : '<span></span>') +
        (next ? '<button type="button" class="ba-shop-btn" data-ba-step-go="' + next + '">' + nextLabel + ' →</button>' : '') + '</div>';
    }
    return progress +
      '<section data-ba-checkout-step="1"' + (step === 1 ? "" : " hidden") + '>' + items +
      '<div class="ba-cart-foot"><p class="ba-cart-lines">বই ' + bn(t.subtotal) + '</p>' +
      nav(0, 2, "ঠিকানা দিন") + '</div></section>' +
      '<form class="ba-drawer-form" id="baCartCheckoutForm" novalidate>' +
      '<section data-ba-checkout-step="2"' + (step === 2 ? "" : " hidden") + '>' +
      '<h3 class="ba-checkout-title">ডেলিভারির ঠিকানা</h3>' +
      '<label>নাম<input name="name" required autocomplete="name" value="' + esc(p.name || displayName() || "") + '"></label>' +
      '<label>মোবাইল<input name="phone" required inputmode="tel" placeholder="01XXXXXXXXX" value="' + esc(p.phone || "") + '"></label>' +
      '<label>ইমেইল<input name="email" type="email" autocomplete="email" value="' +
        esc(p.email || (user() && user().email) || (legacy && legacy.email) || "") + '"></label>' +
      window.BaLocation.html(state.location ? Object.assign({}, state.location, { address_detail: (state.checkoutDraft && state.checkoutDraft.address_detail) || state.location.address_detail }) : (state.checkoutDraft && state.checkoutDraft.address_detail ? { address_detail: state.checkoutDraft.address_detail } : undefined)) + lines +
      '<p class="ba-checkout-error" data-ba-step-error role="alert"></p>' + nav(1, 3, "কুপনে যান") + '</section>' +
      '<section data-ba-checkout-step="3"' + (step === 3 ? "" : " hidden") + '>' +
      '<h3 class="ba-checkout-title">কুপন থাকলে বসান</h3>' +
      (window.BaCoupon.html() || '<p class="ba-drawer-note">এখন কোনো কুপন চালু নেই।</p>') + lines +
      '<p class="ba-drawer-note">কুপন না থাকলে সরাসরি পেমেন্টে যান।</p>' + nav(2, 4, "পেমেন্টে যান") + '</section>' +
      '<section data-ba-checkout-step="4"' + (step === 4 ? "" : " hidden") + '>' +
      '<h3 class="ba-checkout-title">পেমেন্ট ও অর্ডার</h3>' + lines +
      (t.cod_allowed ? "" : '<p class="ba-drawer-note">এই কার্টে পুরান বই আছে, টাকা আগে Bangla QR এ পাঠাতে হবে, COD হবে না।</p>') +
      '<label>পেমেন্ট<select name="payment_method">' +
      (t.cod_allowed ? '<option value="cod">ক্যাশ অন ডেলিভারি (COD)</option>' : "") +
      ((window.__baShopSettings || {}).qr_enabled === false && t.cod_allowed ? "" :
        '<option value="bkash">Bangla QR স্ক্যান করে পেমেন্ট</option>') + '</select></label>' +
      '<div id="baCartQr" hidden><img src="/assets/donation-qr.png" alt="Bangla QR পেমেন্ট" width="200">' +
      '<p class="ba-drawer-note">QR স্ক্যান করে মোট টাকা পাঠান, তারপর Transaction ID দিন।</p></div>' +
      '<label id="baCartTrx" hidden>Transaction ID<input name="payment_reference" aria-required="false"><small class="ba-field-error" data-error-for="payment_reference"></small></label>' +
      '<button type="submit" class="ba-shop-btn ba-drawer-wide" id="baCartOrderBtn">অর্ডার করুন · ' + bn(t.total) + '</button>' +
      nav(3, 0, "") +
      '<p id="baCartMsg" role="status"></p></section></form>';
  }
  function bindCart(body) {
    body.querySelectorAll("[data-inc]").forEach(function (b) {
      b.addEventListener("click", function () {
        var it = state.items.filter(function (x) { return core.key(x) === b.dataset.inc; })[0];
        if (it) { state.items = core.setQty(state.items, b.dataset.inc, it.qty + 1); persist(); paintDrawer(); }
      });
    });
    body.querySelectorAll("[data-dec]").forEach(function (b) {
      b.addEventListener("click", function () {
        var it = state.items.filter(function (x) { return core.key(x) === b.dataset.dec; })[0];
        if (it) { state.items = core.setQty(state.items, b.dataset.dec, it.qty - 1); cartInterestSync(it.slug); persist(); paintDrawer(); }
      });
    });
    body.querySelectorAll("[data-remove]").forEach(function (b) {
      b.addEventListener("click", function () {
        var gone = state.items.filter(function (x) { return core.key(x) === b.dataset.remove; })[0];
        state.items = state.items.filter(function (x) { return core.key(x) !== b.dataset.remove; });
        if (gone) cartInterestSync(gone.slug);
        persist(); paintDrawer();
      });
    });
    window.BaLocation.bind(body, { saved: state.location || undefined, onChange: function (loc) {
      state.location = loc.district_id ? loc : state.location;
      state.area = loc.delivery_zone ||
        BaLocationCore.zoneForDistrict(loc.district_id) || "";
      persist();
      var t = core.totals(state.items, state.area), btn = body.querySelector("#baCartOrderBtn");
      body.querySelectorAll("[data-ba-cart-lines]").forEach(function (lines) {
        lines.innerHTML = "বই " + bn(t.subtotal) + "<br>ডেলিভারি " + (t.delivery ? bn(t.delivery) : "জেলা সিলেক্ট করলে বসবে") + (t.discount ? "<br>কুপন ছাড় −" + bn(t.discount) : "") + "<br><strong>মোট " + bn(t.total) + "</strong>";
      });
      if (btn) btn.textContent = "অর্ডার করুন · " + bn(t.total);
    } });
    function captureDraft() {
      var f = body.querySelector("#baCartCheckoutForm"); if (!f) return;
      var detail = f.querySelector('[data-ba-loc="address_detail"]');
      state.checkoutDraft = { name: f.elements.name.value, phone: f.elements.phone.value,
        email: f.elements.email.value, address_detail: detail ? detail.value : "" };
    }
    body.querySelectorAll("[data-ba-step-go]").forEach(function (b) {
      b.addEventListener("click", function () {
        var to = Number(b.dataset.baStepGo), from = state.checkoutStep || 1;
        if (to > from && from === 2) {
          var f2 = body.querySelector("#baCartCheckoutForm");
          var err = body.querySelector("[data-ba-step-error]");
          var name = String(f2.elements.name.value || "").trim();
          var phone = String(f2.elements.phone.value || "").replace(/\D/g, "");
          if (phone.indexOf("880") === 0) phone = phone.slice(2);
          if (name.length < 2) { if (err) err.textContent = "নাম ঠিক করে দিন।"; f2.elements.name.focus(); return; }
          if (!/^01[3-9]\d{8}$/.test(phone)) { if (err) err.textContent = "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।"; f2.elements.phone.focus(); return; }
          var locCheck = window.BaLocation.validate(f2);
          if (!locCheck.ok) { if (err) err.textContent = "বিভাগ, জেলা, থানা ও বিস্তারিত ঠিকানা দিন।"; return; }
          state.location = locCheck; state.area = locCheck.delivery_zone; persist();
        }
        captureDraft(); state.checkoutStep = to; paintDrawer();
        var db = document.getElementById("baDrawerBody"); if (db) db.scrollTop = 0;
      });
    });
    var form = body.querySelector("#baCartCheckoutForm");
    if (!form) return;
    var pay = form.elements.payment_method;
    function paintQr() {
      var hide = !pay || pay.value === "cod";
      var qr = body.querySelector("#baCartQr"), trx = body.querySelector("#baCartTrx");
      if (qr) qr.hidden = hide;
      if (trx) { trx.hidden = hide; var inp = trx.querySelector("input"); if (inp) { inp.required = !hide; inp.setAttribute("aria-required", hide ? "false" : "true"); } }
    }
    if (pay) pay.addEventListener("change", paintQr);
    paintQr();
    var couponBtn = form.querySelector("[data-ba-coupon-apply]");
    if (couponBtn) couponBtn.addEventListener("click", function () {
      var inp = form.elements.coupon_code, cmsg = form.querySelector(".ba-coupon-msg");
      var t = core.totals(state.items, state.area);
      window.BaCoupon.quote(inp.value, t.subtotal, t.delivery).then(function (r) {
        if (r && r.ok) {
          window.BaCoupon.set({ code: r.code, discount_type: r.discount_type,
            discount_value: r.discount_value, max_discount: r.max_discount,
            min_subtotal: r.min_subtotal });
          captureDraft(); paintDrawer();
        } else {
          window.BaCoupon.set(null);
          if (cmsg) { cmsg.textContent = window.BaCoupon.errorText(r, t.subtotal);
            cmsg.classList.remove("is-success"); cmsg.classList.add("is-error");
            cmsg.setAttribute("role", "alert"); }
        }
      });
    });
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if ((window.__baShopSettings || {}).shop_open === false) {
        var m = body.querySelector("#baCartMsg");
        if (m) m.textContent = "দোকান সাময়িক বন্ধ আছে। একটু পরে আবার চেষ্টা করুন।";
        return;
      }
      submitCartOrder(form, body);
    });
  }
  function cartFieldErrorText(d) {
    var map = { payment_reference: "QR পেমেন্টের Transaction ID দিন।", name: "নাম ঠিক করে দিন।", phone: "সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন।", email: "সঠিক ইমেইল ঠিকানা দিন।", address: "বিস্তারিত ঠিকানা দিন।", location: "বিভাগ, জেলা ও থানা সিলেক্ট করুন।", area: "ঠিকানা অনুযায়ী ডেলিভারি এলাকা মিলছে না।", payment_method: "পেমেন্টের ধরন সিলেক্ট করুন।", quantity: "বইয়ের সংখ্যা ঠিক করুন।", items: "কার্টে বই যোগ করুন।" };
    var fields = d && Array.isArray(d.fields) ? d.fields : [];
    var msgs = fields.map(function (f) { return map[f]; }).filter(Boolean);
    return msgs.length ? msgs.join(" ") : "";
  }
  function submitCartOrder(form, body) {
    var fd = new FormData(form);
    var msg = body.querySelector("#baCartMsg");
    var btn = body.querySelector("#baCartOrderBtn");
    if (fd.get("payment_method") !== "cod" && String(fd.get("payment_reference") || "").trim().length < 4) {
      var trxErr = form.querySelector('[data-error-for="payment_reference"]');
      if (trxErr) trxErr.textContent = "QR পেমেন্টের Transaction ID দিন।";
      if (msg) msg.textContent = "QR পেমেন্টের Transaction ID দিন।";
      var trxInp = form.elements.payment_reference; if (trxInp) trxInp.focus();
      return;
    }
    var loc = window.BaLocation.validate(form);
    if (!loc.ok) return;
    state.location = loc; state.area = loc.delivery_zone; persist();
    var payload = {
      customer: { name: fd.get("name"), phone: fd.get("phone"), email: fd.get("email"),
        address: loc.address, address_detail: loc.address_detail,
        division_id: loc.division_id, division: loc.division,
        district_id: loc.district_id, district: loc.district,
        thana_id: loc.thana_id, thana: loc.thana,
        area: loc.delivery_zone, delivery_zone: loc.delivery_zone },
      items: state.items.map(function (it) {
        return { slug: it.slug, copy_type: it.copy_type, used_copy_id: it.used_copy_id,
          quantity: it.qty, source_type: it.source_type };
      }),
      payment_method: fd.get("payment_method"),
      payment_reference: fd.get("payment_reference") || null,
      coupon_code: (window.BaCoupon.get() || {}).code || null,
      idempotency_key: window.__baStableIdemKey(JSON.stringify([state.items,fd.get("phone"),fd.get("email"),loc.district_id,loc.thana_id,fd.get("payment_method"),fd.get("payment_reference")||"", (window.BaCoupon.get() || {}).code || ""])),
      mode: (state.auth && state.auth.access_token) ? "account" : "guest",
      website: ""
    };
    btn.disabled = true; msg.textContent = "অর্ডার পাঠানো হচ্ছে…";
    var headers = { "Content-Type": "application/json" };
    var kill = null;
    freshSession().then(function () {
      if (state.auth && state.auth.access_token) headers.Authorization = "Bearer " + state.auth.access_token;
      var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      kill = ctl ? setTimeout(function () { ctl.abort(); }, 10000) : null;
      return fetch("/api/shop/cart-order", { method: "POST", headers: headers, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined });
    })
      .then(function (r) { if (kill) clearTimeout(kill); return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (x) {
        if (x.ok) {
          saveProfileFromForm(fd, loc);
          var o = (x.d && x.d.order) || {};
          var orderedSlugs = state.items.map(function (it) { return it.slug; });
          state.items = []; state.checkoutStep = 1; state.checkoutDraft = {}; window.BaCoupon.set(null);
          orderedSlugs.forEach(function (slug) { cartInterestSync(slug); });
          persist();
          state.orders = null; state.ordersState = "idle";
          body.innerHTML = '<p class="ba-drawer-note"><strong>অর্ডার নেওয়া হয়েছে।</strong>' +
            ((o.reference || o.order_code || o.code) ? ' অর্ডার নম্বর: ' + esc(o.reference || o.order_code || o.code) : "") +
            ' আমরা যাচাই করে ইমেইল ও ফোনে নিশ্চিত করব।</p>' +
            '<button type="button" class="ba-shop-btn ba-drawer-wide" id="baAfterOrder">আমার অর্ডার দেখুন</button>';
          var ao = body.querySelector("#baAfterOrder");
          if (ao) ao.addEventListener("click", function () { state.tab = "orders"; paintDrawer(); loadOrders(); });
          paintBadges();
          return;
        }
        btn.disabled = false;
        msg.textContent = (x.status === 404 || x.status === 501)
          ? "একসাথে অনেক বইয়ের অর্ডার এখনো চালু হয়নি। আপাতত একটা বইয়ের কিনুন থেকে অর্ডার করুন, কার্ট এখানেই থাকবে।"
          : (cartFieldErrorText(x.d) || window.BaCoupon.orderErrorText(x.d) || "অর্ডার নেওয়া যায়নি। স্টক বা তথ্য আবার যাচাই করুন।");
      })
      .catch(function () {
        if (kill) clearTimeout(kill);
        btn.disabled = false;
        msg.textContent = "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।";
      });
  }
  /* Order mobile/address auto-save (29 Dec): signed-in orders save
     the delivery mobile + address to the profile (local caches +
     Supabase profiles row + address book) so the next order and
     profile show them. The recipient name never overwrites the
     account name (gift/QA orders); it only fills an empty name.
     Guest orders only fill guest prefill blanks and never touch
     any account. */
  function saveProfileFromForm(fd, loc) {
    var phone = String(fd.get("phone") || "").replace(/[\s-]/g, "");
    if (phone.indexOf("+880") === 0) phone = "0" + phone.slice(4);
    else if (phone.indexOf("880") === 0 && phone.length === 13) phone = "0" + phone.slice(3);
    var address = (loc && loc.address) || (state.location && state.location.address) || "";
    var location2 = loc || state.location || null;
    var p = Object.assign({}, state.profile);
    if (!user()) {
      if (!p.name) p.name = String(fd.get("name") || "").trim();
      if (!p.email) p.email = String(fd.get("email") || "").trim();
      if (!p.phone && phone) p.phone = phone;
      if (address) p.address = address;
      if (location2) p.location = location2;
      state.profile = p;
      save(PROFILE_KEY, state.profile);
      return;
    }
    if (phone) p.phone = phone;
    if (address) p.address = address;
    if (location2) p.location = location2;
    if (!p.name) p.name = String(fd.get("name") || "").trim();
    p.email = user().email;
    state.profile = p;
    save(PROFILE_KEY, state.profile);
    if (location2) { state.location = location2; state.area = location2.delivery_zone || state.area; }
    /* Address book: one auto-saved default, replaced on next order. */
    if (address) {
      var auto = { id: "auto-order", label: "বাসা",
        name: String(fd.get("name") || "").trim() || p.name || "",
        phone: phone || p.phone || "", address: address,
        address_detail: (location2 && location2.address_detail) || "",
        location: location2, area: (location2 && location2.delivery_zone) || "" };
      state.addresses = [auto].concat((state.addresses || []).filter(function (a) {
        return a && a.id !== "auto-order" && a.address !== address;
      }));
      save("baShopAddressesV1", state.addresses);
    }
    var rec = load("boiAranyaAcct", null);
    if (rec && rec.user && String(rec.user.email || "").toLowerCase() ===
        String(user().email || "").toLowerCase()) {
      if (phone) rec.phone = phone;
      save("boiAranyaAcct", rec);
    }
    persist();
    fetch(SUPABASE_URL + "/rest/v1/profiles", { method: "POST",
      headers: authHeaders({ Prefer: "resolution=merge-duplicates,return=minimal" }),
      body: JSON.stringify({ id: user().id, phone: phone || p.phone || null,
        address: address || p.address || null }) }).catch(function () {});
  }
  window.__baSaveCheckoutProfile = saveProfileFromForm;

  /* ---------- add to cart from cards/detail ---------- */
  function cartInterestSync(slug) {
    /* People, not copies: present while any copy type of the book
       is in cart; qty changes alone send no delta. */
    BaInterest.bump(slug, "cart",
      state.items.some(function (x) { return x.slug === slug; }));
  }
  var toastTimer = null;
  function cartToast(text, ok) {
    var el = document.getElementById("baCartToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "baCartToast";
      el.className = "ba-cart-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.innerHTML = '<span>' + esc(text) + '</span>' +
      (ok ? '<button type="button" id="baToastCartBtn">কার্ট দেখুন</button>' : '');
    el.classList.toggle("is-warn", !ok);
    el.classList.add("show");
    var b = document.getElementById("baToastCartBtn");
    if (b) b.addEventListener("click", function () {
      el.classList.remove("show"); openDrawer("cart");
    });
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }
  function badgePop() {
    ["baCartCount", "baStickyCartCount"].forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || el.hidden) return;
      el.classList.remove("ba-count-pop");
      void el.offsetWidth;
      el.classList.add("ba-count-pop");
    });
  }
  function addResultToast(r, raw) {
    if (r && r.added) {
      badgePop();
      cartToast("✓ কার্টে যোগ হয়েছে" + (raw && raw.title ? ": " + raw.title : ""), true);
    } else {
      cartToast(r && r.reason === "stock_cap"
        ? "স্টকে যত কপি আছে, কার্টে ততই আছে।" : "এই বই এখন স্টকে নেই।", false);
    }
  }
  function addToCart(raw) {
    if (window.BaCart && window.BaCart.add && window.BaCart !== window.BaProfileCart) {
      var r0 = window.BaCart.add(raw);
      state.items = (load(CART_KEY, []) || []).map(core.normalize).filter(Boolean);
      if (raw && raw.slug) cartInterestSync(raw.slug);
      paintBadges();
      addResultToast(r0, raw);
      return r0;
    }
    var r = core.add(state.items, raw);
    state.items = r.items;
    if (raw && raw.slug) cartInterestSync(raw.slug);
    persist();
    addResultToast(r, raw);
    return r;
  }
  document.addEventListener("click", function (e) {
    var wishBtn = e.target.closest && e.target.closest("[data-ba-wish]");
    if (wishBtn) { e.preventDefault(); e.stopPropagation(); toggleWishlist(wishBtn); return; }
    var btn = e.target.closest && e.target.closest("[data-ba-add]");
    if (!btn) {
      if (e.target.closest && e.target.closest("a,button")) return;
      var card = e.target.closest && e.target.closest("[data-ba-card]");
      if (card) location.href = "/shop/" + encodeURIComponent(card.dataset.baCard) + "/";
      return;
    }
    e.preventDefault(); e.stopPropagation();
    addToCart({ slug: btn.dataset.baAdd, copy_type: btn.dataset.copyType || "new",
      used_copy_id: btn.dataset.usedCopyId || null, title: btn.dataset.title || "",
      author: btn.dataset.author || "", cover: btn.dataset.cover || "",
      price_snapshot: Number(btn.dataset.price) || 0,
      stock_snapshot: Number(btn.dataset.stock) || 0,
      source_type: btn.dataset.sourceType || "own_stock", qty: 1 });
  });

  document.addEventListener("keydown", function (e) {
    var card = e.target.closest && e.target.closest("[data-ba-card]");
    if (!card || e.target !== card) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); location.href = "/shop/" + encodeURIComponent(card.dataset.baCard) + "/"; }
  });

  /* Prefill single-book checkout from saved profile. */
  function prefillCheckout() {
    var form = document.getElementById("baCheckout");
    if (!form || form.dataset.baPrefilled) return;
    form.dataset.baPrefilled = "1";
    var p = state.profile, legacy = legacyUser();
    var vals = { name: p.name || displayName(), phone: p.phone,
      email: (user() && user().email) || p.email || (legacy && legacy.email),
      };
    Object.keys(vals).forEach(function (k) {
      if (form.elements[k] && vals[k] && !form.elements[k].value) form.elements[k].value = vals[k];
    });
    /* Location cascade reads saved profile/address itself. */
  }
  var moQueued=false;
  new MutationObserver(function () {
    if(moQueued)return;
    var needHeader=!document.getElementById("baProfileBtn")&&!!document.querySelector(".ba-shop-top");
    var form=document.getElementById("baCheckout");
    var needPrefill=!!(form&&!form.dataset.baPrefilled);
    if(!needHeader&&!needPrefill)return;
    moQueued=true;
    requestAnimationFrame(function(){moQueued=false;if(needHeader)ensureHeader();if(needPrefill)prefillCheckout();});
  }).observe(document.body||document.documentElement, { childList: true, subtree: true });

  window.baAppOpenProfile = function () { openDrawer("profile"); };
  window.baAppOpenShelf = function () { location.href = "/?shelf=1"; };
  window.BaProfileCart = { add: addToCart, open: openDrawer,
    items: function () { return state.items.slice(); },
    totals: function (area) { return core.totals(state.items, area || state.area); },
    auth: function () { return state.auth; }, core: core };
  if (!window.BaCart) window.BaCart = window.BaProfileCart;

  function init() { ensureHeader(); ensureDrawer(); paintBadges(); paintWishButtons(); adoptHashSession();
    var compatProfile = document.getElementById("profileBtn");
    if (compatProfile && !compatProfile.dataset.baBound) {
      compatProfile.dataset.baBound = "1";
      compatProfile.addEventListener("click", function () { openDrawer("profile"); });
    }
    try {
      var openTab = new URLSearchParams(location.search).get("open");
      if (["profile", "orders", "cart", "wishlist", "info"].indexOf(openTab) >= 0)
        setTimeout(function () { openDrawer(openTab); }, 250);
    } catch (e) {}
    if (user()) fetchAdminRole();
    else { var adm = load("ba_admin_session", null);
      if (adm && adm.access_token) fetch("/api/auth/user", { headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + adm.access_token } })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (u) { if (u && u.email) adoptSession({ access_token: adm.access_token, refresh_token: adm.refresh_token || "", user: u }); })
        .catch(function () {}); }
    BaInterest.syncPresent("cart", state.items.map(function (x) { return x.slug; }));
    BaInterest.syncPresent("wish", state.wishlist.map(function (w) { return w && w.slug; })); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
