(function () {
  "use strict";
  // Orders & payment panel: previously a static placeholder that never fetched
  // anything, so real orders in Supabase never appeared in admin.
  // Lazy: only loads when the orders tab is opened (keeps admin initial load light).
  var SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
  var cachedKey = null;
  var loaded = false;
  var loading = false;
  var allOrders = [];
  var activeFilter = "pending"; // default: new, unconfirmed orders

  // Reuse the publishable key already shipped in admin.js (no second copy to drift).
  async function publishableKey() {
    if (cachedKey) return cachedKey;
    var r = await fetch("/assets/admin.js", { cache: "no-cache" });
    var text = await r.text();
    var m = text.match(/sb_publishable_[A-Za-z0-9_-]+/);
    cachedKey = m && m[0];
    return cachedKey;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function token() {
    try {
      var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null");
      return s && s.access_token;
    } catch (e) { return null; }
  }
  function panel() { return document.querySelector('[data-panel="orders"]'); }
  function setMsg(text) {
    var p = panel();
    if (!p) return;
    var m = p.querySelector("[data-orders-msg]");
    if (!m) {
      m = document.createElement("p");
      m.setAttribute("data-orders-msg", "");
      p.appendChild(m);
    }
    m.textContent = text;
  }

  function statusOf(o) { return String(o.order_status || o.status || "pending").toLowerCase(); }
  function paymentDone(o) {
    var pay = String(o.payment_status || "pending").toLowerCase();
    if (["verified", "paid", "completed", "done"].indexOf(pay) >= 0) return true;
    var method = String(o.payment_method || "").toLowerCase();
    return statusOf(o) === "delivered" && (method.indexOf("cod") >= 0 || method.indexOf("cash") >= 0);
  }
  function matchesFilter(o, filter) {
    var st = statusOf(o);
    if (filter === "pending") return st === "pending";
    if (filter === "done") return ["confirmed", "processing", "shipped", "delivered"].indexOf(st) >= 0;
    if (filter === "payment-done") return st !== "cancelled" && paymentDone(o);
    if (filter === "payment-due") return st !== "cancelled" && !paymentDone(o);
    return true;
  }
  var FILTER_LABELS = { "pending": "Pending (নতুন, confirm হয়নি)", "done": "Done (confirm হয়েছে)", "payment-due": "Payment due", "payment-done": "Payment done" };
  function syncTabs() {
    var p = panel(); if (!p) return;
    ["pending", "done", "payment-due", "payment-done"].forEach(function (f) {
      var c = p.querySelector('[data-order-count="' + f + '"]');
      if (c && loaded) c.textContent = "(" + allOrders.filter(function (o) { return matchesFilter(o, f); }).length + ")";
      var b = p.querySelector('[data-order-filter="' + f + '"]');
      if (b) { b.classList.toggle("is-active", f === activeFilter); b.setAttribute("aria-selected", f === activeFilter ? "true" : "false"); }
    });
  }
  function render() {
    var p = panel(); if (!p) return;
    syncTabs();
    var list = allOrders.filter(function (o) { return matchesFilter(o, activeFilter); });
    var table = p.querySelector("table");
    if (!table) { table = document.createElement("table"); p.appendChild(table); }
    var rows = list.map(function (o) {
      var items = (o.order_items || []).map(function (i) { return esc(i.title_snapshot) + " ×" + esc(i.quantity); }).join("<br>") || "-";
      var pay = esc(o.payment_method || "") + " · " + esc(o.payment_status || "") + (o.payment_reference ? "<br>" + esc(o.payment_reference) : "");
      var when = o.created_at ? new Date(o.created_at).toLocaleString("bn-BD") : "";
      var statuses = ["pending", "confirmed", "processing", "shipped", "delivered", "cancelled"];
      var cur = statusOf(o);
      var opts = statuses.map(function (x) { return '<option value="' + x + '"' + (x === cur ? " selected" : "") + ">" + x + "</option>"; }).join("");
      var courier = '<div class="ba-admin-courier" data-order-id="' + esc(o.id) + '">' +
        '<select data-courier-status aria-label="অর্ডার স্ট্যাটাস">' + opts + "</select>" +
        '<input data-courier-name placeholder="কুরিয়ার নাম (Steadfast/Pathao/RedX)" value="' + esc(o.courier_name || "") + '">' +
        '<input data-courier-tracking placeholder="ট্র্যাকিং আইডি" value="' + esc(o.tracking_id || "") + '">' +
        '<button type="button" data-courier-save>কুরিয়ার সেভ</button>' +
        (o.courier_status ? "<small>কুরিয়ার: " + esc(o.courier_status) + (o.courier_location ? " · " + esc(o.courier_location) : "") + "</small>" : "") + "</div>";
      return '<tr data-order-status="' + esc(cur) + '"><td data-label="অর্ডার"><strong>' + esc(o.reference || o.order_number || o.id) + "</strong><br>" + esc(when) +
        '</td><td data-label="গ্রাহক">' + [o.customer_name, o.customer_phone, o.customer_email, o.customer_address].filter(Boolean).map(esc).join("<br>") +
        '</td><td data-label="বই">' + items + '</td><td data-label="মোট">' + esc(o.total) + '৳</td><td data-label="পেমেন্ট">' + pay +
        '</td><td data-label="স্ট্যাটাস">' + esc(o.order_status) + (o.stock_reserved ? "<br>stock reserved" : "") + courier + "</td></tr>";
    }).join("");
    table.innerHTML = "<thead><tr><th>অর্ডার</th><th>গ্রাহক</th><th>বই</th><th>মোট</th><th>পেমেন্ট</th><th>স্ট্যাটাস</th></tr></thead><tbody>" +
      (rows || '<tr><td colspan="6" data-label="">' + FILTER_LABELS[activeFilter] + ' এ কোনো অর্ডার নেই।</td></tr>') + "</tbody>";
    table.querySelectorAll("[data-courier-save]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        var box = btn.closest("[data-order-id]"); var id = box && box.getAttribute("data-order-id"); if (!id) return;
        btn.disabled = true; btn.textContent = "সেভ হচ্ছে…";
        try {
          var key2 = await publishableKey();
          var body = { order_status: box.querySelector("[data-courier-status]").value,
            courier_name: box.querySelector("[data-courier-name]").value.trim() || null,
            tracking_id: box.querySelector("[data-courier-tracking]").value.trim() || null,
            courier_updated_at: new Date().toISOString() };
          var rr = await fetch(SUPABASE_URL + "/rest/v1/orders?id=eq." + encodeURIComponent(id), {
            method: "PATCH", headers: { apikey: key2, Authorization: "Bearer " + token(), "Content-Type": "application/json", Prefer: "return=representation" },
            body: JSON.stringify(body) });
          var rows2 = await rr.json().catch(function () { return null; });
          if (!rr.ok || !rows2 || !rows2.length) throw new Error((rows2 && rows2.message) || ("HTTP " + rr.status));
          btn.textContent = "সেভ হয়েছে ✓"; setMsg("কুরিয়ার তথ্য সেভ হয়েছে। ক্রেতা অর্ডার খুঁজুনে দেখতে পাবেন।");
        } catch (e2) { btn.textContent = "কুরিয়ার সেভ"; setMsg("কুরিয়ার সেভ হয়নি: " + e2.message); }
        btn.disabled = false;
      });
    });
    setMsg(FILTER_LABELS[activeFilter] + ": " + list.length + "টি অর্ডার (সর্বশেষ " + allOrders.length + "টির মধ্যে)।");
  }

  async function load(force) {
    if (loading || (loaded && !force)) return;
    var p = panel();
    if (!p) return;
    var t = token();
    if (!t) { setMsg("অর্ডার দেখতে অ্যাডমিন লগইন করুন।"); return; }
    loading = true;
    setMsg("অর্ডার লোড হচ্ছে…");
    try {
      var key = await publishableKey();
      if (!key) throw new Error("Supabase key not found");
      var q = "select=*,order_items(title_snapshot,quantity,unit_price)&order=created_at.desc&limit=50";
      var r = await fetch(SUPABASE_URL + "/rest/v1/orders?" + q, {
        headers: { apikey: key, Authorization: "Bearer " + t },
        cache: "no-store"
      });
      var data = await r.json().catch(function () { return null; });
      if (!r.ok) throw new Error((data && (data.message || data.hint)) || ("HTTP " + r.status));
      allOrders = data || [];
      render();
      loaded = true;
      var pending = (data || []).filter(function (o) { return String(o.order_status || o.status || "pending").toLowerCase() === "pending"; }).length;
      var ob = document.querySelector('[data-home-count="orders"]');
      if (ob) ob.textContent = pending ? pending + "টি নতুন অর্ডার বাকি" : "নতুন অর্ডার নেই";
      var oa = document.querySelector("[data-alert-orders]");
      if (oa) oa.textContent = pending ? pending + "টি নতুন অর্ডার এসেছে" : "নতুন অর্ডার নেই";
    } catch (e) {
      setMsg("অর্ডার লোড করা যায়নি: " + e.message + "। রিফ্রেশ বোতামে আবার চেষ্টা করুন।");
    }
    loading = false;
  }

  function syncLockedBanner() {
    // The "locked" banner stayed visible after a successful admin login.
    var internal = document.getElementById("baAdminInternal");
    if (!internal) return;
    var visible = !internal.hidden && internal.offsetParent !== null;
    document.querySelectorAll("p,div").forEach(function (el) {
      if (el.classList.contains("ba-admin-note") && el.textContent.indexOf("লক করা আছে") === 0) {
        el.style.display = visible ? "none" : "";
      }
    });
  }

  function init() {
    var btn = document.querySelector('[data-tab="orders"]');
    if (btn) btn.addEventListener("click", function () { load(false); });
    var p = panel();
    if (p && !p.dataset.orderTabsBound) {
      p.dataset.orderTabsBound = "1";
      // Delegation: switching still works if the panel content is re-rendered.
      p.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("[data-order-filter]") : null;
        if (!b || !p.contains(b)) return;
        activeFilter = b.getAttribute("data-order-filter");
        syncTabs(); // switch visibly at once, even before orders finish loading
        if (loaded) render(); else load(false);
      });
    }
    if (p && !p.querySelector("[data-orders-refresh]")) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = "রিফ্রেশ";
      b.setAttribute("data-orders-refresh", "");
      b.className = "ba-orders-refresh";
      b.addEventListener("click", function () { load(true); });
      var tabs = p.querySelector(".ba-order-tabs");
      if (tabs) tabs.insertAdjacentElement("afterend", b); else p.appendChild(b);
    }
    var internal = document.getElementById("baAdminInternal");
    if (internal && window.MutationObserver) {
      new MutationObserver(syncLockedBanner).observe(internal, { attributes: true, attributeFilter: ["hidden", "style", "class"] });
    }
    syncLockedBanner();
    if (p && !p.hidden && p.offsetParent !== null) load(false);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

/* Order actions: Confirm / Cancel (stock restore via RPC) / Payment verified / Delivered.
   Two-click inline confirmation prevents accidental clicks. */
(function () {
  "use strict";
  var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  function token() { try { var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null"); return s && s.access_token; } catch (e) { return null; } }
  function panel() { return document.querySelector('[data-panel="orders"]'); }
  function msg(t) { var p = panel(); if (!p) return; var m = p.querySelector("[data-orders-msg]"); if (!m) { m = document.createElement("p"); m.setAttribute("data-orders-msg", ""); p.appendChild(m); } m.textContent = t; }
  function api(path, opts) {
    opts = opts || {};
    return fetch(URL_ + path, { method: opts.method || "GET", headers: { apikey: KEY, Authorization: "Bearer " + token(), "Content-Type": "application/json", Prefer: "return=representation" }, body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store" })
      .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) throw new Error((j && (j.message || j.hint || j.details)) || ("HTTP " + r.status)); return j; }); });
  }
  // Never revive a cancelled order from a stale screen.
  function patchOrder(o, body) {
    return api("/rest/v1/orders?id=eq." + o.id + "&order_status=neq.cancelled", { method: "PATCH", body: body })
      .then(function (rows) { if (!rows || !rows.length) throw new Error("অর্ডারটি বাতিল হয়েছে বা অনুমতি নেই, রিফ্রেশ করুন"); return rows; });
  }
  var ACTIONS = [
    { key: "confirm", label: "Confirm (নিশ্চিত করুন)", run: function (o) { return patchOrder(o, { order_status: "confirmed" }); }, done: "অর্ডার confirmed হয়েছে।" },
    { key: "pay", label: "Payment verified (পেমেন্ট যাচাই)", run: function (o) { return api("/rest/v1/rpc/verify_shop_payment", { method: "POST", body: { p_order_id: o.id } }).then(function (r) { if (r && r.ok === false) throw new Error(r.error || "payment verify failed"); return r; }); }, done: "পেমেন্ট verified হয়েছে।" },
    { key: "deliver", label: "Delivered (ডেলিভারি হয়েছে)", run: function (o) { return patchOrder(o, { order_status: "delivered" }); }, done: "অর্ডার delivered হয়েছে।" },
    { key: "cancel", label: "Cancel (বাতিল + স্টক ফেরত)", run: function (o) { return api("/rest/v1/rpc/admin_cancel_order", { method: "POST", body: { p_order_id: o.id } }); }, done: "অর্ডার cancelled হয়েছে, স্টক ফেরত গেছে।" }
  ];
  function refresh() { var b = panel() && panel().querySelector("[data-orders-refresh]"); if (b) b.click(); }
  function decorate() {
    var p = panel(); if (!p || !token()) return;
    var table = p.querySelector("table"); if (!table) return;
    var rows = table.querySelectorAll("tbody tr");
    if (!rows.length || table.querySelector(".ba-order-actions")) return;
    api("/rest/v1/orders?select=id,reference,order_status,payment_status&order=created_at.desc&limit=50").then(function (orders) {
      var byRef = {}; (orders || []).forEach(function (o) { byRef[o.reference] = o; byRef[o.id] = o; });
      var head = table.querySelector("thead tr");
      if (head && !head.querySelector(".ba-action-th")) { var th = document.createElement("th"); th.className = "ba-action-th"; th.textContent = "কাজ (Admin action)"; head.appendChild(th); }
      Array.prototype.forEach.call(rows, function (tr) {
        if (tr.querySelector(".ba-order-actions")) return;
        var strong = tr.querySelector("strong"); var ref = strong ? strong.textContent.trim() : "";
        var o = byRef[ref]; var td = document.createElement("td"); td.className = "ba-order-actions"; td.setAttribute("data-label", "কাজ");
        if (!o) { td.textContent = "—"; tr.appendChild(td); return; }
        ACTIONS.forEach(function (a) {
          var btn = document.createElement("button"); btn.type = "button"; btn.textContent = a.label;
          btn.className = "ba-order-action"; btn.dataset.action = a.key; btn.dataset.ref = ref;
          if (o.order_status === "cancelled" || (o.order_status === "delivered" && a.key !== "pay")) btn.disabled = true;
          btn.addEventListener("click", function () {
            if (!btn.dataset.armed) { btn.dataset.armed = "1"; btn.dataset.label = a.label; btn.textContent = "নিশ্চিত? আবার ক্লিক করুন: " + a.label; setTimeout(function () { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = a.label; } }, 6000); return; }
            delete btn.dataset.armed; btn.disabled = true; btn.textContent = "কাজ হচ্ছে…";
            a.run(o).then(function () { msg(ref + ": " + a.done); setTimeout(refresh, 400); })
              .catch(function (e) { btn.disabled = false; btn.textContent = a.label; msg(ref + ": কাজ হয়নি: " + e.message); });
          });
          td.appendChild(btn); td.appendChild(document.createElement("br"));
        });
        tr.appendChild(td);
      });
    }).catch(function (e) { msg("অর্ডার action লোড হয়নি: " + e.message); });
  }
  function init() {
    var p = panel(); if (!p) return;
    var timer = null;
    new MutationObserver(function (muts) {
      var relevant = muts.some(function (m) {
        return Array.prototype.some.call(m.addedNodes, function (n) {
          return n.nodeType === 1 && !n.hasAttribute("data-orders-msg") &&
            !(n.classList && (n.classList.contains("ba-order-actions") || n.classList.contains("ba-action-th")));
        });
      });
      if (!relevant) return;
      clearTimeout(timer);
      timer = setTimeout(decorate, 300);
    }).observe(p, { childList: true, subtree: true });
    setTimeout(decorate, 800);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
