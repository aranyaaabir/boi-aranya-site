/* Admin: shop sections (custom collections, banners, coupons, toggles).
   Data: backend/supabase/20261227_09_shop_sections.sql. Admin token only;
   RLS enforces profiles.role='admin' on every write. If the migration has
   not run yet, the panel says so instead of failing silently. */
(function () {
  "use strict";
  function slugify(t) {
    var s = String(t || "").toLowerCase().trim()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    return s || ("section-" + Date.now().toString(36));
  }
  function normalizeCode(t) {
    return String(t || "").trim().toUpperCase().replace(/\s+/g, "-");
  }
  function couponDiscount(type, value, maxDiscount, subtotal, delivery) {
    var sub = Math.max(0, Number(subtotal) || 0);
    var del = Math.max(0, Number(delivery) || 0);
    var cap = maxDiscount ? Number(maxDiscount) : Infinity;
    var d = 0;
    if (type === "percent") d = Math.min(Math.round(sub * Number(value || 0) / 100), cap);
    else if (type === "fixed") d = Math.min(Number(value || 0), cap);
    else if (type === "free_delivery") d = del;
    return Math.max(0, Math.min(sub + del, d));
  }
  function inWindow(row, now) {
    var t = (now || new Date()).getTime();
    if (!row || !row.is_active) return false;
    if (row.starts_at && new Date(row.starts_at).getTime() > t) return false;
    if (row.ends_at && new Date(row.ends_at).getTime() <= t) return false;
    return true;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.BaAdminSections = { slugify: slugify, normalizeCode: normalizeCode,
      couponDiscount: couponDiscount, inWindow: inWindow };
  }
  if (typeof document === "undefined") return;
  var panel = document.querySelector('[data-panel="sections"]');
  if (!panel) return;

  var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  function token() {
    try { var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null");
      return s && s.access_token; } catch (e) { return null; }
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function api(path, opts) {
    opts = opts || {};
    var h = { apikey: KEY, Authorization: "Bearer " + (token() || KEY),
      "Content-Type": "application/json" };
    if (opts.prefer) h.Prefer = opts.prefer;
    return fetch(URL_ + path, { method: opts.method || "GET", headers: h,
      body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) { return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) {
          var m = (j && (j.message || j.hint)) || ("HTTP " + r.status);
          if (/shop_(collections|banners|coupons|settings)/.test(m) ||
              /relation .* does not exist/.test(m)) {
            m = "টেবিল তৈরি হয়নি। Supabase SQL editor-এ " +
              "backend/supabase/20261227_09_shop_sections.sql চালান, তারপর আবার আসুন।";
          }
          throw new Error(m);
        }
        return j;
      }); });
  }
  function dtLocal(v) {
    if (!v) return "";
    var d = new Date(v); if (isNaN(d)) return "";
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
      "T" + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  function dtIso(v) { return v ? new Date(v).toISOString() : null; }
  function plusDays(n) {
    var d = new Date(Date.now() + n * 86400000);
    return dtLocal(d.toISOString());
  }

  var state = { books: [], collections: [], banners: [], coupons: [],
    settings: {}, loaded: false };
  var root = document.createElement("div");
  root.id = "baSectionsRoot";
  panel.appendChild(root);

  function msg(text) {
    var el = document.getElementById("baSectionsMsg");
    if (el) el.textContent = text;
  }
  function toggleRow(key, label) {
    var on = state.settings[key] !== false;
    return '<label class="ba-sec-toggle"><input type="checkbox" data-setting="' +
      key + '"' + (on ? " checked" : "") + "> " + label + "</label>";
  }
  function bookPicker(selected) {
    var sel = {};
    (selected || []).forEach(function (s) { sel[s] = true; });
    return '<div class="ba-sec-books">' + state.books.map(function (b) {
      return '<label><input type="checkbox" data-book-slug="' + esc(b.slug) + '"' +
        (sel[b.slug] ? " checked" : "") + "> " + esc(b.title) +
        (b.author ? " · " + esc(b.author) : "") + "</label>";
    }).join("") + "</div>";
  }
  function windowFields(row) {
    return '<label>শুরু (ঐচ্ছিক)<input type="datetime-local" name="starts_at" value="' +
      dtLocal(row.starts_at) + '"></label>' +
      '<label>শেষ (ঐচ্ছিক)<input type="datetime-local" name="ends_at" value="' +
      dtLocal(row.ends_at) + '"></label>';
  }
  function collectionForm(c) {
    c = c || {};
    var slugs = (c.shop_collection_books || []).slice()
      .sort(function (a, b) { return a.sort_order - b.sort_order; })
      .map(function (x) { return x.book_slug; });
    return '<form class="ba-admin-form ba-sec-form" data-kind="collection" data-id="' +
      esc(c.id || "") + '">' +
      '<label>সেকশনের নাম *<input name="title" required value="' + esc(c.title || "") +
      '" placeholder="যেমন: নতুন কালেকশন / ঈদ অফার"></label>' +
      '<label>ছোট লেখা<input name="subtitle" value="' + esc(c.subtitle || "") + '"></label>' +
      '<div class="ba-grid3"><label>ক্রম<input name="sort_order" type="number" value="' +
      esc(c.sort_order || 0) + '"></label>' + windowFields(c) + "</div>" +
      '<label><input type="checkbox" name="is_active"' +
      (c.is_active ? " checked" : "") + "> শপে দেখাবে (on/off)</label>" +
      "<p class=\"ba-admin-muted\">বই বেছে নিন (" + slugs.length + "টি বেছে নেওয়া):</p>" +
      bookPicker(slugs) +
      '<button class="ba-admin-btn" type="submit">সেকশন সেভ করুন</button>' +
      (c.id ? ' <button type="button" data-del="collection">মুছে ফেলুন</button>' : "") +
      "</form>";
  }
  function bannerForm(b) {
    b = b || {};
    var opts = '<option value="">বই বেছে নিন (ঐচ্ছিক)</option>' + state.books.map(function (x) {
      return '<option value="' + esc(x.slug) + '"' +
        (b.book_slug === x.slug ? " selected" : "") + ">" + esc(x.title) + "</option>";
    }).join("");
    return '<form class="ba-admin-form ba-sec-form" data-kind="banner" data-id="' +
      esc(b.id || "") + '">' +
      '<label>ব্যানারের শিরোনাম *<input name="title" required value="' + esc(b.title || "") +
      '" placeholder="যেমন: বিশেষ বই এসেছে"></label>' +
      '<label>ছোট লেখা<input name="subtitle" value="' + esc(b.subtitle || "") + '"></label>' +
      '<label>ছবির লিংক<input name="image_url" type="url" value="' + esc(b.image_url || "") +
      '" placeholder="https://…"></label>' +
      '<label>ক্লিক করলে যাবে<input name="link_url" value="' + esc(b.link_url || "") +
      '" placeholder="/shop/বইয়ের-slug/ অথবা https://…"></label>' +
      '<label>বিশেষ বই<select name="book_slug">' + opts + "</select></label>" +
      '<div class="ba-grid3"><label>ক্রম<input name="sort_order" type="number" value="' +
      esc(b.sort_order || 0) + '"></label>' + windowFields(b) + "</div>" +
      '<label><input type="checkbox" name="is_active"' +
      (b.is_active ? " checked" : "") + "> শপে দেখাবে (on/off)</label>" +
      '<button class="ba-admin-btn" type="submit">ব্যানার সেভ করুন</button>' +
      (b.id ? ' <button type="button" data-del="banner">মুছে ফেলুন</button>' : "") +
      "</form>";
  }
  function couponForm(c) {
    c = c || {};
    var type = c.discount_type || "percent";
    function opt(v, label) {
      return '<option value="' + v + '"' + (type === v ? " selected" : "") +
        ">" + label + "</option>";
    }
    return '<form class="ba-admin-form ba-sec-form" data-kind="coupon" data-id="' +
      esc(c.id || "") + '">' +
      '<div class="ba-grid3"><label>কুপন কোড *<input name="code" required value="' +
      esc(c.code || "") + '" placeholder="EID10"></label>' +
      '<label>ধরন<select name="discount_type">' + opt("percent", "শতাংশ ছাড়") +
      opt("fixed", "টাকা ছাড়") + opt("free_delivery", "ডেলিভারি ফ্রি") +
      "</select></label>" +
      '<label>পরিমাণ (% বা টাকা)<input name="discount_value" type="number" min="0" value="' +
      esc(c.discount_value || 0) + '"></label></div>' +
      '<div class="ba-grid3"><label>সর্বনিম্ন অর্ডার (টাকা)<input name="min_subtotal" type="number" min="0" value="' +
      esc(c.min_subtotal || 0) + '"></label>' +
      '<label>সর্বোচ্চ ছাড় (টাকা, ঐচ্ছিক)<input name="max_discount" type="number" min="0" value="' +
      esc(c.max_discount || "") + '"></label>' +
      '<label>মোট কতবার চলবে (ঐচ্ছিক)<input name="usage_limit" type="number" min="1" value="' +
      esc(c.usage_limit || "") + '"></label></div>' +
      '<div class="ba-grid3"><label>এক মোবাইলে কতবার<input name="per_phone_limit" type="number" min="1" value="' +
      esc(c.per_phone_limit || 1) + '"></label>' + windowFields(c) + "</div>" +
      (c.id ? '<p class="ba-admin-muted">ব্যবহার হয়েছে: ' + esc(c.used_count || 0) + " বার</p>" : "") +
      '<label><input type="checkbox" name="is_active"' +
      (c.is_active ? " checked" : "") + "> কুপন চালু (on/off)</label>" +
      '<button class="ba-admin-btn" type="submit">কুপন সেভ করুন</button>' +
      (c.id ? ' <button type="button" data-del="coupon">মুছে ফেলুন</button>' : "") +
      "</form>";
  }
  function render() {
    root.innerHTML =
      '<p id="baSectionsMsg" role="status"></p>' +
      "<h3>শপের সেকশন on/off</h3>" +
      '<div class="ba-sec-toggles">' +
      toggleRow("deals_enabled", "সপ্তাহের অফার") +
      toggleRow("popular_enabled", "জনপ্রিয় বই") +
      toggleRow("banner_enabled", "ব্যানার") +
      toggleRow("coupon_enabled", "কুপন") +
      toggleRow("shop_open", "দোকান খোলা (off = অর্ডার বন্ধ, বই দেখা যাবে)") +
      toggleRow("cod_enabled", "COD") +
      toggleRow("qr_enabled", "Bangla QR পেমেন্ট") + "</div>" +
      '<form class="ba-admin-form ba-sec-form" id="baShopSettingsForm">' +
      "<h4>ডেলিভারি, নোটিশ ও সেকশনের ক্রম</h4>" +
      '<div class="ba-grid3">' +
      '<label>ঢাকার ভিতরে ডেলিভারি (টাকা)<input name="delivery_inside" type="number" min="0" value="' + esc(state.settings.delivery_inside != null ? state.settings.delivery_inside : 60) + '"></label>' +
      '<label>ঢাকার বাইরে ডেলিভারি (টাকা)<input name="delivery_outside" type="number" min="0" value="' + esc(state.settings.delivery_outside != null ? state.settings.delivery_outside : 120) + '"></label>' +
      '<label>কত টাকার উপরে ডেলিভারি ফ্রি (0 = বন্ধ)<input name="free_delivery_threshold" type="number" min="0" value="' + esc(state.settings.free_delivery_threshold || 0) + '"></label></div>' +
      '<label>শপের উপরে নোটিশ (খালি রাখলে দেখাবে না)<input name="shop_notice" value="' + esc(state.settings.shop_notice || "") + '" placeholder="যেমন: ঈদের অফার চলছে"></label>' +
      '<label>দোকান বন্ধ থাকলে লেখা<input name="maintenance_message" value="' + esc(state.settings.maintenance_message || "") + '"></label>' +
      '<div class="ba-grid3">' +
      '<label>ব্যানারের ক্রম<input name="banner_order" type="number" value="' + esc(state.settings.banner_order || 1) + '"></label>' +
      '<label>সপ্তাহের অফারের ক্রম<input name="deals_order" type="number" value="' + esc(state.settings.deals_order || 2) + '"></label>' +
      '<label>কালেকশনের ক্রম<input name="collections_order" type="number" value="' + esc(state.settings.collections_order || 3) + '"></label>' +
      '<label>জনপ্রিয় বইয়ের ক্রম<input name="popular_order" type="number" value="' + esc(state.settings.popular_order || 4) + '"></label></div>' +
      '<p class="ba-admin-muted">ছোট ক্রম আগে দেখাবে। সব বই সেকশন সবসময় শেষে।</p>' +
      '<button class="ba-admin-btn" type="submit">সেটিংস সেভ করুন</button></form>' +
      "<h3>নিজের কালেকশন সেকশন</h3>" +
      '<p class="ba-admin-muted">নাম দিন, বই বেছে নিন, on করলেই শপের হোমে সেকশন আসবে। তারিখ দিলে ওই সময়ের বাইরে নিজে বন্ধ থাকবে।</p>' +
      state.collections.map(collectionForm).join("") +
      "<h4>নতুন কালেকশন</h4>" + collectionForm(null) +
      "<h3>ব্যানার</h3>" +
      '<p class="ba-admin-muted">বিশেষ বই এলে ব্যানার on করুন, কয়দিন পর off করে দিন। ছবি না দিলেও লেখার ব্যানার দেখাবে।</p>' +
      state.banners.map(bannerForm).join("") +
      "<h4>নতুন ব্যানার</h4>" + bannerForm(null) +
      "<h3>কুপন অফার</h3>" +
      '<p class="ba-admin-muted">যেমন ৭ দিনের জন্য কোড বানান: শেষের তারিখ ৭ দিন পর দিন। ক্রেতা কার্টে কোড বসালে ছাড় দেখবে, অর্ডারে সার্ভার যাচাই করবে।</p>' +
      state.coupons.map(couponForm).join("") +
      "<h4>নতুন কুপন (৭ দিন)</h4>" +
      couponForm({ starts_at: new Date().toISOString(),
        ends_at: new Date(Date.now() + 7 * 86400000).toISOString(),
        is_active: true });
    bind();
  }
  function load() {
    if (!token()) { root.innerHTML = "<p>অ্যাডমিন লগইন লাগবে।</p>"; return; }
    root.innerHTML = "<p>লোড হচ্ছে…</p>";
    Promise.all([
      api("/rest/v1/books?select=slug,title,author&status=eq.available&order=title.asc"),
      api("/rest/v1/shop_collections?select=*,shop_collection_books(book_slug,sort_order)&order=sort_order.asc,created_at.asc"),
      api("/rest/v1/shop_banners?select=*&order=sort_order.asc,created_at.asc"),
      api("/rest/v1/shop_coupons?select=*&order=created_at.desc"),
      api("/rest/v1/shop_settings?select=key,value")
    ]).then(function (r) {
      state.books = r[0] || [];
      state.collections = r[1] || [];
      state.banners = r[2] || [];
      state.coupons = r[3] || [];
      state.settings = {};
      (r[4] || []).forEach(function (x) { state.settings[x.key] = x.value; });
      state.loaded = true;
      render();
    }).catch(function (e) {
      root.innerHTML = '<p role="alert">' + esc(e.message) + "</p>";
    });
  }
  function saveRow(table, id, body) {
    if (id) {
      return api("/rest/v1/" + table + "?id=eq." + encodeURIComponent(id),
        { method: "PATCH", body: body, prefer: "return=representation" });
    }
    return api("/rest/v1/" + table,
      { method: "POST", body: body, prefer: "return=representation" });
  }
  function bind() {
    root.querySelectorAll("[data-setting]").forEach(function (box) {
      box.addEventListener("change", function () {
        var key = box.dataset.setting;
        api("/rest/v1/shop_settings", { method: "POST",
          body: { key: key, value: box.checked, updated_at: new Date().toISOString() },
          prefer: "resolution=merge-duplicates,return=representation" })
          .then(function () { state.settings[key] = box.checked; msg("সেভ হয়েছে।"); })
          .catch(function (e) { box.checked = !box.checked; msg("সেভ হয়নি: " + e.message); });
      });
    });
    var setForm = document.getElementById("baShopSettingsForm");
    if (setForm) setForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var fd = new FormData(setForm);
      var nums = ["delivery_inside", "delivery_outside",
        "free_delivery_threshold", "banner_order", "deals_order",
        "collections_order", "popular_order"];
      var rows = nums.map(function (k) {
        return { key: k, value: Number(fd.get(k) || 0),
          updated_at: new Date().toISOString() };
      });
      rows.push({ key: "shop_notice",
        value: String(fd.get("shop_notice") || "").trim(),
        updated_at: new Date().toISOString() });
      rows.push({ key: "maintenance_message",
        value: String(fd.get("maintenance_message") || "").trim(),
        updated_at: new Date().toISOString() });
      msg("সেভ হচ্ছে…");
      api("/rest/v1/shop_settings", { method: "POST", body: rows,
        prefer: "resolution=merge-duplicates,return=minimal" })
        .then(function () { msg("সেটিংস সেভ হয়েছে।"); load(); },
          function (e) { msg("সেভ হয়নি: " + e.message); });
    });
    root.querySelectorAll("form[data-kind]").forEach(function (form) {
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var kind = form.dataset.kind, id = form.dataset.id;
        var fd = new FormData(form);
        msg("সেভ হচ্ছে…");
        var done = function () { msg("সেভ হয়েছে। শপে দেখতে রিফ্রেশ করুন।"); load(); };
        var fail = function (e) { msg("সেভ হয়নি: " + e.message); };
        if (kind === "collection") {
          var title = String(fd.get("title") || "").trim();
          var body = { title: title, subtitle: String(fd.get("subtitle") || "").trim() || null,
            slug: slugify(title), sort_order: Number(fd.get("sort_order") || 0),
            is_active: !!fd.get("is_active"),
            starts_at: dtIso(fd.get("starts_at")), ends_at: dtIso(fd.get("ends_at")),
            updated_at: new Date().toISOString() };
          if (id) delete body.slug;
          var slugs = Array.prototype.map.call(
            form.querySelectorAll("[data-book-slug]:checked"),
            function (x) { return x.dataset.bookSlug; });
          saveRow("shop_collections", id, body).then(function (rows) {
            var cid = (rows && rows[0] && rows[0].id) || id;
            return api("/rest/v1/shop_collection_books?collection_id=eq." +
              encodeURIComponent(cid), { method: "DELETE" }).then(function () {
              if (!slugs.length) return null;
              return api("/rest/v1/shop_collection_books", { method: "POST",
                body: slugs.map(function (s, i) {
                  return { collection_id: cid, book_slug: s, sort_order: i };
                }), prefer: "return=minimal" });
            });
          }).then(done, fail);
        } else if (kind === "banner") {
          saveRow("shop_banners", id, {
            title: String(fd.get("title") || "").trim(),
            subtitle: String(fd.get("subtitle") || "").trim() || null,
            image_url: String(fd.get("image_url") || "").trim() || null,
            link_url: String(fd.get("link_url") || "").trim() || null,
            book_slug: String(fd.get("book_slug") || "") || null,
            sort_order: Number(fd.get("sort_order") || 0),
            is_active: !!fd.get("is_active"),
            starts_at: dtIso(fd.get("starts_at")), ends_at: dtIso(fd.get("ends_at")),
            updated_at: new Date().toISOString()
          }).then(done, fail);
        } else if (kind === "coupon") {
          var num = function (n) {
            var v = fd.get(n); return v === "" || v == null ? null : Number(v);
          };
          saveRow("shop_coupons", id, {
            code: normalizeCode(fd.get("code")),
            discount_type: String(fd.get("discount_type") || "percent"),
            discount_value: Number(fd.get("discount_value") || 0),
            min_subtotal: Number(fd.get("min_subtotal") || 0),
            max_discount: num("max_discount"),
            usage_limit: num("usage_limit"),
            per_phone_limit: Number(fd.get("per_phone_limit") || 1),
            is_active: !!fd.get("is_active"),
            starts_at: dtIso(fd.get("starts_at")), ends_at: dtIso(fd.get("ends_at")),
            updated_at: new Date().toISOString()
          }).then(done, fail);
        }
      });
      var del = form.querySelector("[data-del]");
      if (del) del.addEventListener("click", function () {
        if (!window.confirm("মুছে ফেলবেন? শপ থেকে সঙ্গে সঙ্গে সরে যাবে।")) return;
        var table = { collection: "shop_collections", banner: "shop_banners",
          coupon: "shop_coupons" }[form.dataset.kind];
        api("/rest/v1/" + table + "?id=eq." + encodeURIComponent(form.dataset.id),
          { method: "DELETE" })
          .then(function () { msg("মুছে ফেলা হয়েছে।"); load(); },
            function (e) { msg("মুছতে পারিনি: " + e.message); });
      });
    });
  }
  var internal = document.getElementById("baAdminInternal");
  if (internal && window.MutationObserver) {
    new MutationObserver(function () {
      if (!internal.hidden && !state.loaded) load();
    }).observe(internal, { attributes: true, attributeFilter: ["hidden"] });
  }
  if (internal && !internal.hidden) load();
  window.BaAdminSectionsLoad = load;
})();
