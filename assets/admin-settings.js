/* Admin settings + daily sales.
   Settings live in public.shop_settings (migration 09). Only non-secret
   values go there: delivery charges, free-delivery threshold, COD/QR
   on/off and the shop notice. Payment numbers are never stored in this
   public-read table; checkout shows the existing Bangla QR image. */
(function () {
  "use strict";

  function dhakaDate(value) {
    var d = value instanceof Date ? value : new Date(value);
    if (isNaN(d)) return "";
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(d);
    var out = {};
    parts.forEach(function (p) { out[p.type] = p.value; });
    return out.year + "-" + out.month + "-" + out.day;
  }
  function orderTotal(o) {
    var v = o.total != null ? o.total
      : o.total_amount != null ? o.total_amount : o.grand_total;
    return Math.max(0, Number(v) || 0);
  }
  function orderStatus(o) {
    return String(o.order_status || o.status || "").toLowerCase();
  }
  function isCod(o) {
    return String(o.payment_method || "").toLowerCase() === "cod";
  }
  function isVerified(o) {
    return ["verified", "paid", "payment_verified"].indexOf(
      String(o.payment_status || "").toLowerCase()) >= 0;
  }
  /* Sale date: delivered/verified timestamp when the row has one,
     otherwise last update, otherwise order creation. */
  function saleDate(o, kind) {
    var v = kind === "cod"
      ? (o.delivered_at || o.courier_updated_at || o.updated_at || o.created_at)
      : (o.payment_verified_at || o.verified_at || o.updated_at || o.created_at);
    return dhakaDate(v);
  }
  function dailySales(orders, date) {
    var out = {
      date: date,
      cod: { count: 0, amount: 0 },
      prepaid: { count: 0, amount: 0 }
    };
    (orders || []).forEach(function (o) {
      if (!o || orderStatus(o) === "cancelled") return;
      if (isCod(o) && orderStatus(o) === "delivered" &&
          saleDate(o, "cod") === date) {
        out.cod.count += 1;
        out.cod.amount += orderTotal(o);
      } else if (!isCod(o) && isVerified(o) &&
          saleDate(o, "prepaid") === date) {
        out.prepaid.count += 1;
        out.prepaid.amount += orderTotal(o);
      }
    });
    out.total = {
      count: out.cod.count + out.prepaid.count,
      amount: out.cod.amount + out.prepaid.amount
    };
    return out;
  }
  function settingsRows(v) {
    var now = new Date().toISOString();
    return [
      { key: "delivery_inside", value: Number(v.delivery_inside), updated_at: now },
      { key: "delivery_outside", value: Number(v.delivery_outside), updated_at: now },
      { key: "free_delivery_threshold", value: Number(v.free_delivery_threshold || 0), updated_at: now },
      { key: "cod_enabled", value: !!v.cod_enabled, updated_at: now },
      { key: "qr_enabled", value: !!v.qr_enabled, updated_at: now },
      { key: "shop_notice", value: String(v.shop_notice || "").trim(), updated_at: now }
    ];
  }
  function validateSettings(v) {
    if (!(Number(v.delivery_inside) >= 0) || !(Number(v.delivery_outside) >= 0) ||
        !(Number(v.free_delivery_threshold || 0) >= 0)) {
      return "ডেলিভারি চার্জ ০ বা তার বেশি হতে হবে।";
    }
    if (!v.cod_enabled && !v.qr_enabled) {
      return "COD আর Bangla QR, অন্তত একটি পেমেন্ট চালু রাখুন।";
    }
    return "";
  }
  if (typeof globalThis !== "undefined") {
    globalThis.BaAdminSettings = {
      dhakaDate: dhakaDate, dailySales: dailySales,
      settingsRows: settingsRows, validateSettings: validateSettings
    };
  }
  if (typeof document === "undefined") return;

  var panel = document.querySelector('[data-panel="settings"]');
  var form = document.getElementById("baSettingsForm");
  if (!panel || !form) return;
  var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var loaded = false;

  function token() {
    try {
      var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null");
      return s && s.access_token;
    } catch (e) { return null; }
  }
  function bn(n) {
    return String(Math.round(Number(n) || 0)).replace(/[0-9]/g, function (d) {
      return "০১২৩৪৫৬৭৮৯"[d];
    }).replace(/\B(?=([০-৯]{3})+(?![০-৯]))/g, ",");
  }
  function msg(text) {
    var el = document.getElementById("baSettingsMsg");
    if (el) el.textContent = text;
  }
  function api(path, opts) {
    opts = opts || {};
    var h = { apikey: KEY, Authorization: "Bearer " + (token() || KEY),
      "Content-Type": "application/json" };
    if (opts.prefer) h.Prefer = opts.prefer;
    return fetch(URL_ + path, { method: opts.method || "GET", headers: h,
      body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null;
          try { j = t ? JSON.parse(t) : null; } catch (e) {}
          if (!r.ok) {
            var m = (j && (j.message || j.hint)) || ("HTTP " + r.status);
            if (/shop_settings/.test(m) || /relation .* does not exist/.test(m)) {
              m = "সেটিংসের টেবিল তৈরি হয়নি। Supabase SQL editor-এ " +
                "backend/supabase/20261227_09_shop_sections.sql চালান, তারপর আবার আসুন।";
            }
            throw new Error(m);
          }
          return j;
        });
      });
  }
  function fill(settings) {
    var s = settings || {};
    form.elements.delivery_inside.value =
      s.delivery_inside != null ? s.delivery_inside : 60;
    form.elements.delivery_outside.value =
      s.delivery_outside != null ? s.delivery_outside : 120;
    form.elements.free_delivery_threshold.value =
      s.free_delivery_threshold != null ? s.free_delivery_threshold : 0;
    form.elements.cod_enabled.checked = s.cod_enabled !== false;
    form.elements.qr_enabled.checked = s.qr_enabled !== false;
    form.elements.shop_notice.value = s.shop_notice || "";
  }
  function renderSales(result, orderCount) {
    var box = document.getElementById("baDailySales");
    if (!box) return;
    box.innerHTML =
      "<h3>দৈনিক বিক্রি</h3>" +
      "<p class=\"ba-admin-muted\">তারিখ ধরা হয়েছে বাংলাদেশ সময় (Asia/Dhaka) অনুযায়ী। " +
      "COD বিক্রি ধরা হয় ডেলিভারি হলে, QR বিক্রি ধরা হয় পেমেন্ট যাচাই হলে।</p>" +
      "<div class=\"ba-sales-grid\">" +
      "<div class=\"ba-sales-card\"><span>COD ডেলিভারি হয়েছে</span><strong>৳ " +
        bn(result.cod.amount) + "</strong><small>" + bn(result.cod.count) + "টি অর্ডার</small></div>" +
      "<div class=\"ba-sales-card\"><span>QR পেমেন্ট যাচাই হয়েছে</span><strong>৳ " +
        bn(result.prepaid.amount) + "</strong><small>" + bn(result.prepaid.count) + "টি অর্ডার</small></div>" +
      "<div class=\"ba-sales-card\"><span>মোট বিক্রি</span><strong>৳ " +
        bn(result.total.amount) + "</strong><small>" + bn(result.total.count) + "টি অর্ডার</small></div>" +
      "</div>" +
      (orderCount === 0
        ? "<p class=\"ba-admin-muted\">এখনো কোনো অর্ডার নেই, তাই বিক্রি ০ দেখাচ্ছে।</p>"
        : "");
  }
  function loadSales() {
    var dateInput = document.getElementById("baSalesDate");
    var date = (dateInput && dateInput.value) || dhakaDate(new Date());
    if (dateInput && !dateInput.value) dateInput.value = date;
    var box = document.getElementById("baDailySales");
    if (box) box.innerHTML = "<h3>দৈনিক বিক্রি</h3><p>হিসাব হচ্ছে…</p>";
    return api("/rest/v1/orders?select=*&order=created_at.desc&limit=1000")
      .then(function (orders) {
        renderSales(dailySales(orders || [], date), (orders || []).length);
      })
      .catch(function (e) {
        if (box) box.innerHTML = "<h3>দৈনিক বিক্রি</h3><p role=\"alert\">বিক্রির হিসাব আনা যায়নি: " +
          String(e.message || e).replace(/[<>&]/g, "") + "</p>";
      });
  }
  function load() {
    if (!token()) { msg("সেটিংস দেখতে অ্যাডমিন লগইন করুন।"); return; }
    msg("সেটিংস লোড হচ্ছে…");
    api("/rest/v1/shop_settings?select=key,value")
      .then(function (rows) {
        var s = {};
        (rows || []).forEach(function (x) { s[x.key] = x.value; });
        fill(s);
        loaded = true;
        msg("সেটিংস লোড হয়েছে। বদলে সেভ করলেই শপে চলবে।");
      })
      .catch(function (e) { msg("সেটিংস লোড হয়নি: " + e.message); });
    loadSales();
  }
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!token()) { msg("আগে অ্যাডমিন লগইন করুন।"); return; }
    var fd = new FormData(form);
    var values = {
      delivery_inside: fd.get("delivery_inside"),
      delivery_outside: fd.get("delivery_outside"),
      free_delivery_threshold: fd.get("free_delivery_threshold"),
      cod_enabled: !!fd.get("cod_enabled"),
      qr_enabled: !!fd.get("qr_enabled"),
      shop_notice: fd.get("shop_notice")
    };
    var problem = validateSettings(values);
    if (problem) { msg(problem); return; }
    msg("সেভ হচ্ছে…");
    api("/rest/v1/shop_settings", { method: "POST", body: settingsRows(values),
      prefer: "resolution=merge-duplicates,return=minimal" })
      .then(function () {
        loaded = true;
        msg("সেটিংস সেভ হয়েছে। শপে নতুন ডেলিভারি চার্জ ও পেমেন্ট অপশন চলবে।");
      })
      .catch(function (e) { msg("সেভ হয়নি: " + e.message); });
  });
  var dateInput = document.getElementById("baSalesDate");
  if (dateInput) {
    dateInput.value = dhakaDate(new Date());
    dateInput.addEventListener("change", loadSales);
  }
  var refreshBtn = document.getElementById("baSalesRefresh");
  if (refreshBtn) refreshBtn.addEventListener("click", loadSales);
  document.querySelectorAll('[data-open-panel="settings"], [data-tab="settings"]')
    .forEach(function (el) {
      el.addEventListener("click", function () { setTimeout(load, 0); });
    });
  if (!panel.hidden) load();
})();
