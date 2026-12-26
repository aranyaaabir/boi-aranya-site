(function () {
  "use strict";
  // Orders & payment panel: previously a static placeholder that never fetched
  // anything, so real orders in Supabase never appeared in admin.
  // Lazy: only loads when the orders tab is opened (keeps admin initial load light).
  var SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
  var cachedKey = null;
  var loaded = false;
  var loading = false;

  // Reuse the publishable key already shipped in admin.js (no second copy to drift).
  async function publishableKey() {
    if (cachedKey) return cachedKey;
    var r = await fetch("/assets/admin.js", { cache: "force-cache" });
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
      p.insertBefore(m, p.querySelector("table"));
    }
    m.textContent = text;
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
      var q = "select=id,reference,customer_name,total,payment_method,payment_status,payment_reference,order_status,stock_reserved,created_at,order_items(title_snapshot,quantity,unit_price)&order=created_at.desc&limit=50";
      var r = await fetch(SUPABASE_URL + "/rest/v1/orders?" + q, {
        headers: { apikey: key, Authorization: "Bearer " + t },
        cache: "no-store"
      });
      var data = await r.json().catch(function () { return null; });
      if (!r.ok) throw new Error((data && (data.message || data.hint)) || ("HTTP " + r.status));
      var table = p.querySelector("table");
      if (!table) { table = document.createElement("table"); p.appendChild(table); }
      var rows = (data || []).map(function (o) {
        var items = (o.order_items || []).map(function (i) {
          return esc(i.title_snapshot) + " ×" + esc(i.quantity);
        }).join("<br>") || "—";
        var pay = esc(o.payment_method || "") + " · " + esc(o.payment_status || "") +
          (o.payment_reference ? "<br>" + esc(o.payment_reference) : "");
        var when = o.created_at ? new Date(o.created_at).toLocaleString("bn-BD") : "";
        return "<tr><td><strong>" + esc(o.reference || o.id) + "</strong><br>" + esc(when) +
          "</td><td>" + esc(o.customer_name) + "</td><td>" + items + "</td><td>" + esc(o.total) +
          "৳</td><td>" + pay + "</td><td>" + esc(o.order_status) +
          (o.stock_reserved ? "<br>stock reserved" : "") + "</td></tr>";
      }).join("");
      table.innerHTML = "<thead><tr><th>অর্ডার</th><th>গ্রাহক</th><th>বই</th><th>মোট</th><th>পেমেন্ট</th><th>স্ট্যাটাস</th></tr></thead><tbody>" +
        (rows || '<tr><td colspan="6">কোনো অর্ডার নেই।</td></tr>') + "</tbody>";
      loaded = true;
      setMsg("সর্বশেষ " + (data ? data.length : 0) + "টি অর্ডার দেখানো হচ্ছে।");
    } catch (e) {
      setMsg("অর্ডার লোড করা যায়নি: " + e.message + " — রিফ্রেশ বোতামে আবার চেষ্টা করুন।");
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
    if (p && !p.querySelector("[data-orders-refresh]")) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = "রিফ্রেশ";
      b.setAttribute("data-orders-refresh", "");
      b.addEventListener("click", function () { load(true); });
      p.insertBefore(b, p.querySelector("table"));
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
