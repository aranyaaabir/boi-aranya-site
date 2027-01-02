/* Boi Aranya admin auth. Supabase Auth REST, publishable key only.
   Sale stays off elsewhere; this file only gates the admin shell. */
(function () {
  "use strict";
  var SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var SESSION_KEY = "ba_admin_session";

  function isAdminRole(role) { return ["admin","salesman","inventory"].indexOf(role) >= 0; }
  function panelsForRole(role,isSuper){ if(isSuper||role==="admin") return ["books","add-stock","orders","broker","settings","sections"].concat(isSuper?["roles"]:[]); if(role==="salesman") return ["orders"]; if(role==="inventory") return ["books","add-stock"]; return []; }
  function parseHash(hash) {
    var out = {};
    String(hash || "").replace(/^#/, "").split("&").forEach(function (part) {
      if (!part) return;
      var i = part.indexOf("=");
      if (i > 0) out[decodeURIComponent(part.slice(0, i))] = decodeURIComponent(part.slice(i + 1));
    });
    return out;
  }
  /* Model code -> phone name (common Bangladesh models). Unknown
     codes fall back to brand + code, never a guessed name. */
  var PHONE_MODELS = {
    "SM-A127F": "Samsung Galaxy A12 Nacho", "SM-A125F": "Samsung Galaxy A12",
    "SM-A135F": "Samsung Galaxy A13", "SM-A145F": "Samsung Galaxy A14",
    "SM-A155F": "Samsung Galaxy A15", "SM-A165F": "Samsung Galaxy A16",
    "SM-A055F": "Samsung Galaxy A05", "SM-A065F": "Samsung Galaxy A06",
    "SM-A325F": "Samsung Galaxy A32", "SM-A525F": "Samsung Galaxy A52",
    "SM-A536B": "Samsung Galaxy A53 5G", "SM-A536E": "Samsung Galaxy A53 5G",
    "SM-A546B": "Samsung Galaxy A54 5G", "SM-A556B": "Samsung Galaxy A55 5G",
    "SM-A356B": "Samsung Galaxy A35 5G", "SM-A256E": "Samsung Galaxy A25 5G",
    "SM-M127F": "Samsung Galaxy M12", "SM-M325F": "Samsung Galaxy M32",
    "SM-S911B": "Samsung Galaxy S23", "SM-S916B": "Samsung Galaxy S23+",
    "SM-S918B": "Samsung Galaxy S23 Ultra", "SM-S921B": "Samsung Galaxy S24",
    "SM-S926B": "Samsung Galaxy S24+", "SM-S928B": "Samsung Galaxy S24 Ultra",
    "SM-S901B": "Samsung Galaxy S22", "SM-S908B": "Samsung Galaxy S22 Ultra",
    "SM-G991B": "Samsung Galaxy S21", "SM-G998B": "Samsung Galaxy S21 Ultra",
    "SM-F721B": "Samsung Galaxy Z Flip4", "SM-F731B": "Samsung Galaxy Z Flip5",
    "SM-F936B": "Samsung Galaxy Z Fold4", "SM-F946B": "Samsung Galaxy Z Fold5",
    "21061119AG": "Redmi 10", "2201117TG": "Redmi Note 11",
    "22120RN86G": "Redmi 12C", "23021RAAEG": "Redmi Note 12 4G",
    "22111317G": "Redmi Note 12 5G", "22111317PG": "POCO X5 5G",
    "22101320G": "POCO X5 Pro 5G", "23049PCD8G": "POCO F5",
    "23122PCD1G": "POCO X6 5G", "2311DRK48G": "POCO X6 Pro",
    "RMX3830": "Realme C53", "RMX3710": "Realme C55",
    "RMX3430": "Realme C35", "RMX3933": "Realme Note 50"
  };
  function phoneName(model) {
    var code = model.replace(/\/(DS|DSN)$/i, "");
    if (PHONE_MODELS[code]) return PHONE_MODELS[code] + " (" + code + ")";
    var m;
    /* Samsung A/M/F series: SM-A135F -> Galaxy A13 (first 2 digits) */
    if ((m = code.match(/^SM-([AMF])(\d\d)\d/))) return "Samsung Galaxy " + m[1] + m[2] + " (" + code + ")";
    if (/^SM-/.test(code)) return "Samsung " + code;
    if (/^Pixel/.test(code)) return "Google " + code;
    if (/^RMX/.test(code)) return "Realme " + code;
    if (/^CPH/.test(code)) return "Oppo " + code;
    if (/^V\d{4}/.test(code)) return "Vivo " + code;
    if (/^X\d{4}/.test(code)) return "Infinix " + code;
    return code;
  }
  function prettyUa(ua, version) {
    ua = String(ua || "");
    var parts = [], m;
    var hint = ua.match(/\[model=([^;\]]*);os=([^\]]*)\]/);
    if ((m = ua.match(/Android ([0-9.]+)/))) parts.push("Android " + ((hint && hint[2] && m[1] === "10") ? hint[2].split(".")[0] : m[1]));
    else if (/iPhone/.test(ua)) parts.push("iPhone");
    else if (/iPad/.test(ua)) parts.push("iPad");
    else if (/Windows/.test(ua)) parts.push("Windows");
    else if (/Macintosh|Mac OS/.test(ua)) parts.push("Mac");
    else if (/Linux/.test(ua)) parts.push("Linux");
    if ((m = ua.match(/;\s*([^;)]+?)\s+Build\//))) {
      parts.push(phoneName(m[1].trim()) + " phone");
    } else if (hint && hint[1].trim()) {
      parts.push(phoneName(hint[1].trim()) + " phone");
    }
    if ((m = ua.match(/BoiAranyaApp\/([0-9.]+)/))) parts.push("Boi Aranya app v" + m[1]);
    else if (version) parts.push("version " + version);
    if ((m = ua.match(/Chrome\/([0-9]+)/))) parts.push((/; wv\)/.test(ua) ? "Chrome WebView " : "Chrome ") + m[1]);
    else if ((m = ua.match(/Firefox\/([0-9]+)/))) parts.push("Firefox " + m[1]);
    else if ((m = ua.match(/Version\/([0-9.]+).*Safari/))) parts.push("Safari " + m[1]);
    return parts.length ? parts.join(", ") : "Device জানা নেই";
  }
  if (typeof globalThis !== "undefined") globalThis.BaAdminAuth = { isAdminRole: isAdminRole, panelsForRole: panelsForRole, parseHash: parseHash, prettyUa: prettyUa, phoneName: phoneName };
  if (typeof document === "undefined") return;

  var tabs = document.querySelectorAll(".ba-admin-tabs button");
  var panels = document.querySelectorAll(".ba-admin-panel");
  var internal = document.getElementById("baAdminInternal");
  var loginCard = document.getElementById("baAdminLogin");
  var logoutBtn = document.getElementById("baLogout");
  var home = document.getElementById("baAdminHome");
  /* sajano30: dashboard card home. One tap opens one section only,
     back button returns. Hidden tab buttons stay for other scripts
     that click [data-tab] (orders load, edit book). */
  function showHome() {
    panels.forEach(function (p) { p.hidden = true; });
    tabs.forEach(function (x) { x.classList.remove("on"); });
    if (home) home.hidden = false;
    window.scrollTo({ top: 0 });
    loadAppUsers();
  }
  function loadAppUsers() {
    var badge = document.querySelector('[data-home-count="appusers"]');
    if (!badge) return;
    var session = null;
    try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) {}
    if (!session || !session.access_token) { badge.textContent = "লগইন লাগবে"; return; }
    fetch(SUPABASE_URL + "/rest/v1/app_devices?select=*&order=last_seen.desc&limit=500", {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + session.access_token }
    }).then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) {
      if (!rows) { badge.textContent = "হিসাব আসেনি"; return; }
      var app = rows.filter(function (x) { return x.platform === "android-app"; }).length;
      var pwa = rows.length - app;
      var week = Date.now() - 7 * 24 * 3600 * 1000;
      var active = rows.filter(function (x) { return Date.parse(x.last_seen) > week; }).length;
      badge.textContent = "মোট " + rows.length + " জন · অ্যাপ " + app + " · PWA " + pwa + " · ৭ দিনে সক্রিয় " + active + " · বিস্তারিত দেখতে ক্লিক করুন";
      var card = badge.closest(".home-card") || badge.parentElement;
      if (card && !card.dataset.appUsersBound) { card.dataset.appUsersBound = "1"; card.style.cursor = "pointer";
        card.addEventListener("click", function () {
          var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"]/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); };
          var fmt = function (v) { return v ? new Date(v).toLocaleString("bn-BD") : "-"; };
          var html = rows.map(function (x, i) {
            return "<div style='border-bottom:1px solid #ddd;padding:10px 0'><b>" + (i + 1) + ". " + esc(x.email || "লগইন করা নেই") + "</b><br>" +
              (x.platform === "android-app" ? "Android অ্যাপ" : "PWA") + "<br>" +
              "এলাকা: " + esc([x.city, x.country].filter(Boolean).join(", ") || "জানা নেই") + "<br>" +
              "প্রথম: " + fmt(x.first_seen) + " · শেষ: " + fmt(x.last_seen) + "<br>" +
              "<small style='color:#444' title='" + esc(x.ua || "") + "'>📱 " + esc(prettyUa(x.ua, x.version)) + "</small></div>";
          }).join("") || "এখনো কোনো app user নেই";
          var d = document.createElement("div");
          d.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px";
          d.innerHTML = "<div style='background:#fff;color:#111;max-width:640px;width:100%;max-height:85vh;overflow:auto;border-radius:16px;padding:18px'><div style='display:flex;justify-content:space-between;align-items:center'><h3 style='margin:0'>📱 অ্যাপ ব্যবহারকারী (" + rows.length + ")</h3><button style='font-size:20px;background:none;border:0;cursor:pointer'>✕</button></div>" + html + "</div>";
          d.querySelector("button").onclick = function () { d.remove(); };
          d.onclick = function (e) { if (e.target === d) d.remove(); };
          document.body.appendChild(d);
        });
      }
    }).catch(function () { badge.textContent = "হিসাব আসেনি"; });
  }
  var allowedPanels = null; // set by checkRole; null = not checked yet
  function openPanel(name) {
    if (allowedPanels && allowedPanels.indexOf(name) < 0) { showHome(); return false; }
    var found = false;
    panels.forEach(function (p) { p.hidden = p.dataset.panel !== name; if (!p.hidden) found = true; });
    tabs.forEach(function (x) { x.classList.toggle("on", x.dataset.tab === name); });
    if (home) home.hidden = found;
    window.scrollTo({ top: 0 });
    return found;
  }
  if (typeof globalThis !== "undefined") globalThis.BaAdminHome = { showHome: showHome, openPanel: openPanel };
  tabs.forEach(function (btn) {
    btn.addEventListener("click", function () { openPanel(btn.dataset.tab); });
  });
  document.querySelectorAll("[data-open-panel]").forEach(function (card) {
    card.addEventListener("click", function () {
      var name = card.getAttribute("data-open-panel");
      var tab = document.querySelector('[data-tab="' + name + '"]');
      if (tab) tab.click(); else openPanel(name);
    });
  });
  document.querySelectorAll("[data-back-home]").forEach(function (btn) {
    btn.addEventListener("click", showHome);
  });
  var homeSearch = document.getElementById("baHomeSearch");
  if (homeSearch) homeSearch.addEventListener("input", function () {
    var q = homeSearch.value.trim().toLowerCase();
    var shown = 0;
    document.querySelectorAll(".ba-home-card").forEach(function (card) {
      var hay = (card.textContent + " " + (card.getAttribute("data-keywords") || "")).toLowerCase();
      var allowed = !allowedPanels ||
        allowedPanels.indexOf(card.getAttribute("data-open-panel")) >= 0;
      card.hidden = !allowed || (!!q && hay.indexOf(q) < 0);
      if (!card.hidden) shown++;
    });
    var none = document.getElementById("baHomeNoResult");
    if (none) none.hidden = shown > 0;
  });
  function setMsg(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }
  function lock(message) {
    if (loginCard) loginCard.hidden = false;
    if (internal) internal.hidden = true;
    panels.forEach(function (p) { p.hidden = true; });
    if (message) setMsg("baLoginMsg", message);
  }
  function unlock() {
    if (loginCard) loginCard.hidden = true;
    if (internal) internal.hidden = false;
    showHome();
    setMsg("baLoginMsg", "লগইন হয়েছে।");
  }
  function jwtExp(t){try{var b=String(t).split(".")[1].replace(/-/g,"+").replace(/_/g,"/");while(b.length%4)b+="=";return JSON.parse(atob(b)).exp||0}catch(e){return 0}}
  function saveSession(s) {
    if (!s || !s.access_token) return;
    /* Real JWT expiry, never now+1h: a copied main-site session may
       already be expired, and faking expiry skipped refresh, then
       checkRole failed and admin asked login again. */
    s.expires_at = jwtExp(s.access_token) || s.expires_at || Math.floor(Date.now() / 1000) + (Number(s.expires_in) || 3600);
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
    /* Shared login: admin sign-in is shop + main sign-in too. */
    try {
      var prev = JSON.parse(localStorage.getItem("baShopAuthV1") || "null");
      var usr = s.user || (prev && prev.user) || null;
      localStorage.setItem("baShopAuthV1", JSON.stringify({ access_token: s.access_token, refresh_token: s.refresh_token || "", user: usr }));
      if (usr && usr.email) {
        var em = String(usr.email).toLowerCase();
        var old = JSON.parse(localStorage.getItem("boiAranyaAcct") || "null");
        var same = old && old.user && String(old.user.email || "").toLowerCase() === em;
        var nm = (usr.user_metadata && (usr.user_metadata.name || usr.user_metadata.full_name)) || usr.name || (same && old.user.name) || em.split("@")[0];
        localStorage.setItem("boiAranyaAcct", JSON.stringify({ user: { email: em, name: nm, given: nm.split(" ")[0], picture: (same && old.user.picture) || "" },
          dob: same ? (old.dob || "") : "", gender: same ? (old.gender || "") : "", savedAt: Date.now(),
          sessionToken: same ? (old.sessionToken || "") : "", sessionExp: same ? (old.sessionExp || 0) : 0,
          sessionIssuedAt: same ? (old.sessionIssuedAt || 0) : 0, supabase: true, profileVerified: same ? !!old.profileVerified : false }));
      }
    } catch (e) {}
    if (logoutBtn) logoutBtn.hidden = false;
  }
  function loadSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function clearSession(all) {
    try { localStorage.removeItem(SESSION_KEY); localStorage.removeItem("ba_admin_role");
      if (all) { localStorage.removeItem("baShopAuthV1"); localStorage.removeItem("boiAranyaAcct"); } } catch (e) {}
    if (logoutBtn) logoutBtn.hidden = true;
  }
  function api(path, options) {
    options = options || {};
    var headers = { "apikey": SUPABASE_ANON_KEY, "Content-Type": "application/json" };
    if (options.token) headers.Authorization = "Bearer " + options.token;
    return fetch(path.indexOf("/auth/v1/")===0 ? path.replace("/auth/v1/","/api/auth/") : SUPABASE_URL + path, {
      method: options.method || "GET",
      headers: headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var err = new Error(data.msg || data.message || data.error_description || data.error || ("HTTP " + res.status));
          err.data = data; err.status = res.status; throw err;
        }
        return data;
      });
    });
  }
  function configReady(msgId) {
    if (SUPABASE_ANON_KEY) return true;
    setMsg(msgId, "লগইন এখনো চালু হয়নি। একটু পরে আবার চেষ্টা করুন।");
    return false;
  }
  function checkRole(session) {
    return api("/auth/v1/user", { token: session.access_token }).then(function (user) {
      var id = user && user.id;
      if (!id) throw new Error("no user");
      return api("/rest/v1/profiles?select=role,is_super_admin&id=eq." + encodeURIComponent(id), { token: session.access_token })
        .catch(function(){ return []; })
        .then(function (rows) {
          var role = rows && rows[0] && rows[0].role;
          var isSuper = !!(rows && rows[0] && rows[0].is_super_admin) || String(user.email||"").toLowerCase()==="itsmbillah@gmail.com";
          if (isSuper) role = "admin";
          saveSession(Object.assign({}, session, { user: user }));
          if (isAdminRole(role)) {
            var allowed = panelsForRole(role,isSuper);
            allowedPanels = allowed;
            document.querySelectorAll("[data-open-panel]").forEach(function(c){ c.hidden = allowed.indexOf(c.getAttribute("data-open-panel")) < 0; });
            document.querySelectorAll("[data-super-only]").forEach(function(c){ c.hidden = !isSuper; });
            try{localStorage.setItem("ba_admin_role",JSON.stringify({role:role,is_super_admin:isSuper,email:user.email||""}));}catch(e){}
            unlock(); return true;
          }
          lock("এই অ্যাকাউন্টের (" + (user.email||"") + ") অ্যাডমিন অনুমোদন এখনো হয়নি। অ্যাডমিন ইমেইল দিয়ে লগইন করুন।");
          return false;
        });
    });
  }
  function refresh(session) {
    if (!session || !session.refresh_token) return Promise.reject(new Error("no session"));
    var exp=jwtExp(session.access_token)||session.expires_at||0; if (exp > Math.floor(Date.now() / 1000) + 60) return Promise.resolve(session);
    return api("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", body: { refresh_token: session.refresh_token }
    }).then(function (s) { saveSession(s); return s; });
  }
  // Access tokens last about an hour; the other panels read the stored one.
  setInterval(function () {
    var s = loadSession();
    if (s && s.refresh_token && s.expires_at < Math.floor(Date.now() / 1000) + 300) {
      s.expires_at = 0; refresh(s).catch(function () {});
    }
  }, 60000);
  function restore() {
    var hash = parseHash(location.hash);
    if (hash.access_token) {
      saveSession({ access_token: hash.access_token, refresh_token: hash.refresh_token, expires_in: hash.expires_in });
      history.replaceState(null, "", location.pathname + location.search);
    }
    var session = loadSession();
    if ((!session || !session.access_token)) { try { var sh = JSON.parse(localStorage.getItem("baShopAuthV1") || "null"); if (sh && sh.access_token) { saveSession(sh); session = loadSession(); } } catch (e) {} }
    if (!session || !SUPABASE_ANON_KEY) { lock(); return; }
    if (logoutBtn) logoutBtn.hidden = false;
    refresh(session).then(checkRole).catch(function () { clearSession(); lock(); });
  }
  var loginForm = document.getElementById("baLoginForm");
  if (loginForm) loginForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!configReady("baLoginMsg")) return;
    var fd = new FormData(loginForm);
    setMsg("baLoginMsg", "লগইন হচ্ছে...");
    api("/auth/v1/token?grant_type=password", {
      method: "POST", body: { email: fd.get("email"), password: fd.get("password") }
    }).then(function (s) { saveSession(s); return checkRole(s); })
      .catch(function (err) {
        var m = String(err && err.message || "");
        if (/confirm/i.test(m)) setMsg("baLoginMsg", "আগে ইমেইল confirm করুন, তারপর লগইন করুন।");
        else setMsg("baLoginMsg", "লগইন হয়নি। ইমেইল ও পাসওয়ার্ড ঠিক আছে কি না দেখুন।");
        lock();
      });
  });
  var signupForm = document.getElementById("baSignupForm");
  if (signupForm) signupForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!configReady("baSignupMsg")) return;
    var fd = new FormData(signupForm);
    if (String(fd.get("password") || "").length < 8) {
      setMsg("baSignupMsg", "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।"); return;
    }
    setMsg("baSignupMsg", "অ্যাকাউন্ট হচ্ছে...");
    api("/auth/v1/signup", {
      method: "POST", body: { email: fd.get("email"), password: fd.get("password"),
        options: { email_redirect_to: location.origin + "/admin/" } }
    }).then(function (s) {
      if (s && s.access_token) { saveSession(s); return checkRole(s); }
      var u = s && (s.user || s);
      if (u && Array.isArray(u.identities) && !u.identities.length) {
        setMsg("baSignupMsg", "এই ইমেইলে আগেই অ্যাকাউন্ট আছে। লগইন করুন।"); return;
      }
      setMsg("baSignupMsg", "অ্যাকাউন্ট হয়েছে। ইমেইল confirm করুন, তারপর অ্যাডমিন অনুমোদনের জন্য অপেক্ষা করুন।");
    }).catch(function () {
      setMsg("baSignupMsg", "অ্যাকাউন্ট হয়নি। এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট থাকতে পারে, লগইন করে দেখুন।");
    });
  });
  var resendBtn = document.getElementById("baResend");
  if (resendBtn) resendBtn.addEventListener("click", function () {
    if (!configReady("baResendMsg")) return;
    var email = signupForm && signupForm.elements.email.value;
    if (!email) { setMsg("baResendMsg", "আগে উপরে ইমেইল লিখুন।"); return; }
    setMsg("baResendMsg", "Confirm mail পাঠানো হচ্ছে...");
    api("/auth/v1/resend", { method: "POST", body: { type: "signup", email: email,
      options: { email_redirect_to: location.origin + "/admin/" } } })
      .then(function () { setMsg("baResendMsg", "Confirm mail পাঠানো হয়েছে। Inbox দেখুন।"); })
      .catch(function () { setMsg("baResendMsg", "Mail পাঠানো যায়নি। একটু পরে আবার চেষ্টা করুন।"); });
  });
  if (logoutBtn) logoutBtn.addEventListener("click", function () {
    var session = loadSession();
    clearSession(true); lock("লগআউট হয়েছে।");
    // Reload so loaded orders and customer details leave the page.
    var done = function () { location.reload(); };
    if (session && SUPABASE_ANON_KEY) {
      api("/auth/v1/logout", { method: "POST", token: session.access_token }).then(done, done);
    } else done();
  });
  function gate(formId, msgId, text) {
    var form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault(); setMsg(msgId, text);
    });
  }
  var copyType = document.getElementById("baCopyType");
  function syncGroups() {
    var used = copyType.value === "used";
    [["baUsedFields", !used], ["baNewFields", used]].forEach(function (g) {
      var box = document.getElementById(g[0]); if (!box) return;
      box.hidden = g[1];
      // A hidden "required" input silently blocks submit unless disabled.
      box.querySelectorAll("input,select,textarea").forEach(function (x) { x.disabled = g[1]; });
    });
  }
  if (copyType) { copyType.addEventListener("change", syncGroups); syncGroups(); }
  /* baUsedForm wired below: existing-book stock update. */
  /* Settings form is wired in assets/admin-settings.js (shop_settings). */
  if (location.hash && /error|otp_expired/.test(location.hash)) {
    setMsg("baResendMsg", "Confirm link er meyad sesh ba link thik nei. Signup email likhe Confirm mail abar pathan button e click korun.");
    var rb = document.getElementById("baResend");
    if (rb) rb.scrollIntoView({ block: "center" });
  }
  restore();
})();
/* existing-book edit below */
(function () {
  "use strict";
  var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var panel = document.querySelector('[data-panel="books"]');
  if (!panel) return;
  var table = panel.querySelector("table");
  var tbody = table ? table.querySelector("tbody") : null;
  if (!table || !tbody) return;
  function bnNum(s) { var d = "০১২৩৪৫৬৭৮৯"; var n = String(s || "").replace(/[০-৯]/g, function (c) { return d.indexOf(c); }).match(/[0-9]+/); return n ? Number(n[0]) : 0; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function salePrice(list, disc) { return Math.round(Number(list || 0) * (1 - Number(disc || 0) / 100)); }
  function token() { try { var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null"); return s && s.access_token ? s.access_token : null; } catch (e) { return null; } }
  function api(path, opts) { opts = opts || {}; var h = { apikey: KEY, Authorization: "Bearer " + (token() || KEY), "Content-Type": "application/json" }; if (opts.prefer) h.Prefer = opts.prefer; return fetch(URL_ + path, { method: opts.method || "GET", headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined }).then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok) throw new Error((j && (j.message || j.hint)) || ("HTTP " + r.status)); return j; }); }); }
  var books = Array.prototype.map.call(tbody.querySelectorAll("tr"), function (tr) { var c = tr.querySelectorAll("td"); return { slug: null, title: c[0] ? c[0].textContent.trim() : "", list_price: bnNum(c[1] && c[1].textContent), discount_percent: bnNum(c[2] && c[2].textContent), sale_price: bnNum(c[3] && c[3].textContent), stock_quantity: bnNum(c[4] && c[4].textContent), status: c[5] ? c[5].textContent.trim() : "", copy_type: "new" }; });
  var fromDb = false;
  /* sajano29 card grid/search/dropdown; sajano31: show 5, see-more +5.
     Seed table stays in DOM only as fallback data; cards are the UI. */
  var bookState = { q: "", status: "", type: "", category: "", author: "", sort: "title-asc", shown: 5 };
  var selectedBooks = {};
  var expandedBook = -1;
  var tableWrap = table.parentNode;
  tableWrap.classList.add("ba-books-table-hidden");
  var source = document.createElement("p"); source.id = "baBooksSource"; source.setAttribute("aria-live", "polite"); tableWrap.parentNode.insertBefore(source, tableWrap);
  var toolbar = document.createElement("div"); toolbar.className = "ba-books-toolbar"; toolbar.id = "baBooksToolbar";
  toolbar.innerHTML =
    '<label class="ba-books-search">বই খুঁজুন<input id="baBooksSearch" type="search" placeholder="বই বা লেখকের নাম লিখুন" autocomplete="off"></label>' +
    '<label>অবস্থা<select id="baBooksStatus"><option value="">সব অবস্থা</option><option value="available">দোকানে আছে</option><option value="draft">ড্রাফট</option><option value="hidden">লুকানো</option><option value="out">স্টক শেষ</option></select></label>' +
    '<label>ধরন<select id="baBooksType"><option value="">সব ধরন</option><option value="new">নতুন বই</option><option value="used">পুরাতন বই</option></select></label>' +
    '<label>বিষয়<select id="baBooksCategory"><option value="">সব বিষয়</option></select></label>' +
    '<label>লেখক<select id="baBooksAuthor"><option value="">সব লেখক</option></select></label>' +
    '<label>সাজান<select id="baBooksSort"><option value="title-asc">নাম: অ থেকে য়</option><option value="title-desc">নাম: য় থেকে অ</option><option value="price-low">দাম: কম থেকে বেশি</option><option value="price-high">দাম: বেশি থেকে কম</option><option value="discount-high">ছাড়: বেশি আগে</option><option value="stock-low">স্টক: কম আগে</option><option value="stock-high">স্টক: বেশি আগে</option><option value="newest">নতুন যোগ আগে</option></select></label>' +
    '<button type="button" id="baBooksReset" class="ba-books-reset">ফিল্টার মুছুন</button>' +
    '<p id="baBooksCount" class="ba-books-count" aria-live="polite"></p>';
  tableWrap.parentNode.insertBefore(toolbar, tableWrap);
  var bulkBar = document.createElement("div"); bulkBar.className = "ba-books-bulk"; bulkBar.id = "baBooksBulk"; bulkBar.hidden = true;
  bulkBar.innerHTML = '<strong id="baBooksBulkCount"></strong>' +
    '<button type="button" id="baBooksBulkStockMinus">স্টক −১</button>' +
    '<button type="button" id="baBooksBulkStockPlus">স্টক +১</button>' +
    '<label>ছাড় %<input id="baBooksBulkDiscount" type="number" min="0" max="100" step="any" placeholder="20"></label>' +
    '<button type="button" id="baBooksBulkDiscountApply">ছাড় বসান</button>' +
    '<button type="button" id="baBooksBulkClear">বাছাই মুছুন</button>';
  tableWrap.parentNode.insertBefore(bulkBar, tableWrap);
  var grid = document.createElement("div"); grid.className = "ba-books-grid"; grid.id = "baBooksGrid";
  tableWrap.parentNode.insertBefore(grid, tableWrap);
  var pager = document.createElement("nav"); pager.className = "ba-books-pager"; pager.id = "baBooksPager"; pager.setAttribute("aria-label", "আরো বই দেখুন");
  tableWrap.parentNode.insertBefore(pager, tableWrap.nextSibling);
  var editForm = document.createElement("form"); editForm.id = "baEditBookForm"; editForm.hidden = true;
  editForm.innerHTML = '<h3>বই এডিট করুন</h3>' + '<label>বইয়ের নাম<input id="baEditTitle" required></label>' + '<label>কভারের ছবি বদলান<img id="baEditCoverPreview" class="ba-cover-preview" alt="কভার" hidden><input id="baEditCoverFile" type="file" accept="image/jpeg,image/png,image/webp"></label>' + '<label>কভারের লিংক<input id="baEditCover" type="url" placeholder="https://…"></label>' + '<label>তালিকা দাম (টাকা)<input id="baEditListPrice" type="number" min="0" step="1" required></label>' + '<label>ছাড় (%)<input id="baEditDiscount" type="number" min="0" max="100" step="any" required></label>' + '<label>বিক্রির দাম (টাকা)<input id="baEditSalePrice" type="number" readonly></label>' + '<label>স্টক<input id="baEditStock" type="number" min="0" step="1" required></label>' + '<div><button type="button" id="baEditStockMinus">স্টক −</button> <button type="button" id="baEditStockPlus">স্টক +</button></div>' + '<label>বইয়ের ধরন<select id="baEditCopyType"><option value="new">নতুন বই</option><option value="used">পুরাতন বই</option></select></label>' + '<button type="submit" id="baEditSave">এডিট সেভ করুন</button> <button type="button" id="baEditCancel">বাতিল</button>' + '<p id="baEditMsg" aria-live="polite"></p>';
  editForm.className = "ba-admin-form ba-book-editor";
  tableWrap.parentNode.insertBefore(editForm, pager.nextSibling);
  var editing = -1;
  function el(id) { return document.getElementById(id); }
  function syncSale() { el("baEditSalePrice").value = salePrice(el("baEditListPrice").value, el("baEditDiscount").value); }
  el("baEditListPrice").addEventListener("input", syncSale);
  el("baEditDiscount").addEventListener("input", syncSale);
  el("baEditStockMinus").addEventListener("click", function () { el("baEditStock").value = Math.max(0, Number(el("baEditStock").value || 0) - 1); });
  el("baEditStockPlus").addEventListener("click", function () { el("baEditStock").value = Number(el("baEditStock").value || 0) + 1; });
  el("baEditCancel").addEventListener("click", function () { editForm.hidden = true; editing = -1; expandedBook = -1; render(); });
  function openEdit(i) { var b = books[i]; if (!b) return; editing = i; expandedBook = i; render(); el("baEditTitle").value = b.title || ""; el("baEditListPrice").value = b.list_price || 0; el("baEditDiscount").value = b.discount_percent || 0; el("baEditStock").value = b.stock_quantity || 0; el("baEditCopyType").value = b.copy_type === "used" ? "used" : "new"; el("baEditCover").value = b.cover_url || ""; el("baEditCoverFile").value = ""; var cp = el("baEditCoverPreview"); if (b.cover_url) { cp.src = b.cover_url; cp.hidden = false; } else { cp.removeAttribute("src"); cp.hidden = true; } syncSale(); el("baEditMsg").textContent = fromDb ? "" : "ডাটাবেসের বই লোড হয়নি; সেভ করতে অ্যাডমিন লগইন ও books টেবিলের সারি লাগবে।"; editForm.hidden = false; }
  function patchBook(b, fields) { if (!b.slug) return Promise.reject(new Error("এই বইটি ডাটাবেসে পাওয়া যায়নি (slug নেই), তাই সেভ করা যাবে না।")); if (!token()) return Promise.reject(new Error("অ্যাডমিন লগইন নেই।")); fields = Object.assign({}, fields); if (fields.is_active == null) fields.is_active = b.is_active !== false; if (!fields.status) fields.status = b.status || "available"; if (fields.stock_quantity != null) { fields.stock = fields.stock_quantity; delete fields.stock_quantity; } delete fields.sale_price; if (fields.discount_percent != null) { fields.discount_price = salePrice(fields.list_price != null ? fields.list_price : b.list_price, fields.discount_percent); delete fields.discount_percent; } if (fields.list_price != null) fields.price = fields.list_price; var send = function (f) { var guard = f.stock != null ? "&stock=eq." + Number(b.stock_quantity || 0) : ""; return api("/rest/v1/books?slug=eq." + encodeURIComponent(b.slug) + guard, { method: "PATCH", body: f, prefer: "return=representation" }); }; return send(fields).catch(function (e) { if (/copy_type/.test(e.message) && fields.copy_type) { var f2 = Object.assign({}, fields); delete f2.copy_type; return send(f2); } throw e; }).then(function (rows) { if (!rows || !rows.length) { loadBooks(); throw new Error("সেভ হয়নি। স্টক ইতিমধ্যে বদলে থাকতে পারে অথবা অনুমতি নেই। তালিকা আবার লোড করা হলো, আরেকবার দেখে চেষ্টা করুন।"); } rows[0].stock_quantity = rows[0].stock; rows[0].sale_price = salePrice(rows[0].list_price, rows[0].discount_percent); return rows[0]; }); }
  function bookKey(b, i) { return b.slug || ("seed-" + i + "-" + b.title); }
  function bookCategory(b) { return b.category || "অন্যান্য"; }
  function statusLabel(b) {
    if (Number(b.stock_quantity || 0) <= 0 && b.status === "available") return "স্টক শেষ";
    return { available: "দোকানে আছে", draft: "ড্রাফট", hidden: "লুকানো", sold: "বিক্রি হয়েছে", reserved: "রিজার্ভ" }[b.status] || b.status || "অবস্থা নেই";
  }
  function filteredBooks() {
    var q = normSearch(bookState.q);
    var list = books.map(function (b, i) { return i; }).filter(function (i) {
      var b = books[i];
      if (q && normSearch([b.title, b.author, b.slug, bookCategory(b), b.publisher, b.isbn].join(" ")).indexOf(q) < 0) return false;
      if (bookState.status === "out") { if (Number(b.stock_quantity || 0) > 0) return false; }
      else if (bookState.status && b.status !== bookState.status) return false;
      if (bookState.type && (b.copy_type || "new") !== bookState.type) return false;
      if (bookState.category && bookCategory(b) !== bookState.category) return false;
      if (bookState.author && (b.author || "") !== bookState.author) return false;
      return true;
    });
    var by = {
      "title-asc": function (a, b) { return String(books[a].title).localeCompare(String(books[b].title), "bn"); },
      "title-desc": function (a, b) { return String(books[b].title).localeCompare(String(books[a].title), "bn"); },
      "price-low": function (a, b) { return salePrice(books[a].list_price, books[a].discount_percent) - salePrice(books[b].list_price, books[b].discount_percent); },
      "price-high": function (a, b) { return salePrice(books[b].list_price, books[b].discount_percent) - salePrice(books[a].list_price, books[a].discount_percent); },
      "discount-high": function (a, b) { return Number(books[b].discount_percent || 0) - Number(books[a].discount_percent || 0); },
      "stock-low": function (a, b) { return Number(books[a].stock_quantity || 0) - Number(books[b].stock_quantity || 0); },
      "stock-high": function (a, b) { return Number(books[b].stock_quantity || 0) - Number(books[a].stock_quantity || 0); },
      "newest": function (a, b) { return String(books[b].created_at || "").localeCompare(String(books[a].created_at || "")); }
    };
    return list.sort(by[bookState.sort] || by["title-asc"]);
  }
  function fillFilterOptions() {
    [["baBooksCategory", books.map(bookCategory), "সব বিষয়", bookState.category],
     ["baBooksAuthor", books.map(function (b) { return b.author || ""; }), "সব লেখক", bookState.author]].forEach(function (cfg) {
      var sel = el(cfg[0]); if (!sel) return;
      var counts = {};
      cfg[1].forEach(function (v) { if (v) counts[v] = (counts[v] || 0) + 1; });
      var values = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b, "bn"); });
      sel.innerHTML = '<option value="">' + cfg[2] + " (" + books.length + ')</option>' + values.map(function (v) {
        return '<option value="' + esc(v) + '">' + esc(v) + " (" + counts[v] + ")</option>";
      }).join("");
      sel.value = values.indexOf(cfg[3]) >= 0 ? cfg[3] : "";
      if (cfg[0] === "baBooksCategory") bookState.category = sel.value; else bookState.author = sel.value;
    });
  }
  function selectedIndexes() {
    return books.map(function (b, i) { return i; }).filter(function (i) { return selectedBooks[bookKey(books[i], i)]; });
  }
  function bulkPatch(makeFields, label) {
    var idx = selectedIndexes();
    if (!idx.length) return;
    if (!window.confirm(idx.length + "টি বইয়ে " + label + " করবেন?")) return;
    bulkBar.querySelectorAll("button,input").forEach(function (x) { x.disabled = true; });
    var done = 0, failed = 0;
    idx.reduce(function (chain, i) {
      return chain.then(function () {
        var fields = makeFields(books[i]);
        if (!fields) { failed++; return; }
        return patchBook(books[i], fields).then(function (row) {
          books[i] = Object.assign({}, books[i], row); done++;
        }).catch(function () { failed++; });
      });
    }, Promise.resolve()).then(function () {
      bulkBar.querySelectorAll("button,input").forEach(function (x) { x.disabled = false; });
      render(); fillStockBooks();
      source.textContent = label + ": " + done + "টি সেভ হয়েছে" + (failed ? ", " + failed + "টি হয়নি।" : "।");
    });
  }
  function render() {
    if (editForm.parentNode === grid || grid.contains(editForm)) tableWrap.parentNode.insertBefore(editForm, pager.nextSibling);
    fillFilterOptions();
    var list = filteredBooks();
    if (bookState.shown < 5) bookState.shown = 5;
    var pageList = list.slice(0, bookState.shown);
    el("baBooksCount").textContent = pageList.length + " / " + list.length + "টি বই দেখাচ্ছে";
    var badge = document.querySelector('[data-home-count="books"]');
    if (badge) badge.textContent = books.length + "টি বই আছে";
    var low = books.filter(function (b) { return Number(b.stock_quantity || 0) <= 2; }).length;
    var alertEl = document.querySelector("[data-alert-lowstock]");
    if (alertEl) alertEl.textContent = low ? low + "টি বইয়ের স্টক কম (২ বা তার কম)" : "স্টক ঠিক আছে";
    var selCount = selectedIndexes().length;
    bulkBar.hidden = !selCount;
    el("baBooksBulkCount").textContent = selCount + "টি বই বাছাই করা";
    grid.innerHTML = pageList.length ? pageList.map(function (i) {
      var b = books[i];
      var sale = b.sale_price != null ? b.sale_price : salePrice(b.list_price, b.discount_percent);
      var key = bookKey(b, i);
      var cover = b.cover_url
        ? '<img class="ba-book-card-cover" src="' + esc(b.cover_url) + '" alt="" loading="lazy" onerror="this.outerHTML=\'<span class=&quot;ba-book-card-icon&quot; aria-hidden=&quot;true&quot;>📚</span>\'">'
        : '<span class="ba-book-card-icon" aria-hidden="true">📚</span>';
      var card = '<article class="ba-book-card' + (expandedBook === i ? " is-open" : "") + '" data-i="' + i + '" tabindex="0" role="button" aria-expanded="' + (expandedBook === i) + '" aria-label="' + esc(b.title) + ' এডিট খুলুন">' +
        '<label class="ba-book-card-check" title="বাছাই করুন"><input type="checkbox" class="ba-book-select" data-i="' + i + '"' + (selectedBooks[key] ? " checked" : "") + '><span class="ba-sr">বাছাই করুন</span></label>' +
        cover +
        '<h3>' + esc(b.title) + '</h3>' +
        '<p class="ba-book-card-author">' + esc(b.author || "লেখক নেই") + '</p>' +
        '<p class="ba-book-card-meta"><span>স্টক ' + esc(b.stock_quantity) + '</span><span>' + esc(statusLabel(b)) + '</span><span>' + (b.copy_type === "used" ? "পুরাতন" : "নতুন") + '</span></p>' +
        '<p class="ba-book-card-price"><s>৳ ' + esc(b.list_price) + '</s> <strong>৳ ' + esc(sale) + '</strong>' + (Number(b.discount_percent) ? ' <em>−' + esc(b.discount_percent) + '%</em>' : "") + '</p>' +
        '<span class="ba-book-card-open">' + (expandedBook === i ? "বন্ধ করুন ▴" : "এডিট খুলুন ▾") + '</span></article>';
      if (expandedBook === i) {
        card += '<section class="ba-book-expanded" data-expanded="' + i + '"><div class="ba-book-expanded-head">' +
          (b.cover_url ? '<img src="' + esc(b.cover_url) + '" alt="">' : '<span class="ba-book-card-icon">📚</span>') +
          '<div><h3>' + esc(b.title) + '</h3><p>' + esc(b.author || "") + (b.category ? " · " + esc(b.category) : "") + '</p>' +
          '<p>স্টক ' + esc(b.stock_quantity) + " · " + esc(statusLabel(b)) + " · ৳ " + esc(sale) + '</p></div>' +
          '<div class="ba-book-quick"><button type="button" class="ba-stock-minus" data-i="' + i + '">স্টক −</button>' +
          '<button type="button" class="ba-stock-plus" data-i="' + i + '">স্টক +</button></div></div>' +
          '<div class="ba-book-editor-slot"></div></section>';
      }
      return card;
    }).join("") : '<p class="ba-books-empty">কোনো বই পাওয়া যায়নি। খোঁজ বা ফিল্টার বদলে দেখুন।</p>';
    var slot = grid.querySelector(".ba-book-editor-slot");
    if (slot && expandedBook >= 0) { slot.appendChild(editForm); editForm.hidden = editing !== expandedBook; }
    else editForm.hidden = true;
    pager.innerHTML = list.length > pageList.length
      ? '<button type="button" id="baBooksMore" class="ba-books-more">আরো বই দেখুন (' + (list.length - pageList.length) + 'টি বাকি)</button>'
      : "";
    var more = el("baBooksMore");
    if (more) more.addEventListener("click", function () { bookState.shown += 5; render(); });
    grid.querySelectorAll(".ba-book-card").forEach(function (card) {
      function toggle(ev) {
        if (ev.target.closest("button,input,select,label,a")) return;
        var i = Number(card.dataset.i);
        if (expandedBook === i) { expandedBook = -1; editing = -1; render(); }
        else openEdit(i);
      }
      card.addEventListener("click", toggle);
      card.addEventListener("keydown", function (ev) {
        if (ev.target === card && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); toggle(ev); }
      });
    });
    grid.querySelectorAll(".ba-book-select").forEach(function (box) {
      box.addEventListener("change", function () {
        var i = Number(box.dataset.i);
        selectedBooks[bookKey(books[i], i)] = box.checked;
        if (!box.checked) delete selectedBooks[bookKey(books[i], i)];
        render();
      });
    });
    [[".ba-stock-minus", -1], [".ba-stock-plus", 1]].forEach(function (pair) {
      grid.querySelectorAll(pair[0]).forEach(function (btn) {
        btn.addEventListener("click", function () {
          var i = Number(btn.dataset.i), b = books[i];
          var nextStock = Number(b.stock_quantity || 0) + pair[1];
          if (nextStock < 0) { source.textContent = "স্টক শূন্যের নিচে যাবে না।"; return; }
          if (!window.confirm(b.title + " — স্টক " + b.stock_quantity + " থেকে " + nextStock + " করবেন?")) return;
          patchBook(b, { stock_quantity: nextStock }).then(function (row) {
            books[i] = Object.assign({}, b, row); render(); fillStockBooks();
            source.textContent = "স্টক আপডেট হয়েছে: " + b.title + " = " + nextStock;
          }).catch(function (e) { source.textContent = "স্টক আপডেট হয়নি: " + e.message; });
        });
      });
    });
    source.textContent = fromDb ? "ডাটাবেস থেকে " + books.length + "টি বই লোড হয়েছে। কার্ডে চাপ দিলে এডিট খুলবে।" : "সিড তালিকা দেখাচ্ছে; ডাটাবেসের বই লোড হলে এডিট/স্টক সেভ হবে।";
  }
  [["baBooksSearch", "q", "input"], ["baBooksStatus", "status", "change"], ["baBooksType", "type", "change"],
   ["baBooksCategory", "category", "change"], ["baBooksAuthor", "author", "change"], ["baBooksSort", "sort", "change"]
  ].forEach(function (cfg) {
    el(cfg[0]).addEventListener(cfg[2], function () {
      bookState[cfg[1]] = this.value; bookState.shown = 5; render();
    });
  });
  el("baBooksReset").addEventListener("click", function () {
    bookState = { q: "", status: "", type: "", category: "", author: "", sort: "title-asc", shown: 5 };
    el("baBooksSearch").value = ""; el("baBooksStatus").value = ""; el("baBooksType").value = "";
    el("baBooksSort").value = "title-asc"; render();
  });
  el("baBooksBulkClear").addEventListener("click", function () { selectedBooks = {}; render(); });
  el("baBooksBulkStockPlus").addEventListener("click", function () {
    bulkPatch(function (b) { return { stock_quantity: Number(b.stock_quantity || 0) + 1 }; }, "স্টক +১");
  });
  el("baBooksBulkStockMinus").addEventListener("click", function () {
    bulkPatch(function (b) {
      var n = Number(b.stock_quantity || 0) - 1;
      return n < 0 ? null : { stock_quantity: n };
    }, "স্টক −১");
  });
  el("baBooksBulkDiscountApply").addEventListener("click", function () {
    var d = Number(el("baBooksBulkDiscount").value);
    if (!(d >= 0 && d <= 100)) { source.textContent = "ছাড় ০ থেকে ১০০ এর মধ্যে দিন।"; return; }
    bulkPatch(function () { return { discount_percent: d }; }, "ছাড় " + d + "%");
  });
  editForm.addEventListener("submit", function (ev) { ev.preventDefault(); var b = books[editing]; if (!b) return; var fields = { title: el("baEditTitle").value.trim(), list_price: Number(el("baEditListPrice").value), discount_percent: Number(el("baEditDiscount").value), stock_quantity: Number(el("baEditStock").value), copy_type: el("baEditCopyType").value }; fields.sale_price = salePrice(fields.list_price, fields.discount_percent); if (!fields.title || fields.list_price < 0 || fields.discount_percent < 0 || fields.discount_percent > 100 || fields.stock_quantity < 0) { el("baEditMsg").textContent = "নাম, দাম, ছাড় (০–১০০) ও স্টক ঠিক করে দিন।"; return; } el("baEditMsg").textContent = "সেভ হচ্ছে…"; var coverFile = el("baEditCoverFile").files && el("baEditCoverFile").files[0]; var coverReady = coverFile ? (window.BaAdminCover ? window.BaAdminCover.uploadCover(coverFile, b.slug).then(function (r) { fields.cover_url = r.url; }) : Promise.reject(new Error("কভার আপলোড লোড হয়নি।"))) : Promise.resolve().then(function () { fields.cover_url = el("baEditCover").value.trim() || null; }); coverReady.then(function () { return patchBook(b, fields); }).then(function (row) { books[editing] = Object.assign({}, b, row); render(); fillStockBooks(); el("baEditMsg").textContent = "সেভ হয়েছে।"; }).catch(function (e) { el("baEditMsg").textContent = "সেভ হয়নি: " + e.message; }); });
  var stockForm = el("baUsedForm"); var stockBook = null, stockQty = null, stockSearch = null, stockCount = null;
  function priceInputs() { return Array.prototype.filter.call(stockForm.querySelectorAll('input[type="number"]'), function (x) { return x.id !== "baStockQty"; }); }
  function normSearch(t) { return String(t || "").toLowerCase().normalize("NFC").replace(/[\u200c\u200d]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim(); }
  function fillStockBooks() { if (!stockBook) return; var cur = stockBook.value; var q = normSearch(stockSearch && stockSearch.value); var matches = books.map(function (b, i) { return i; }).filter(function (i) { return !q || normSearch(books[i].title + " " + (books[i].author || "")).indexOf(q) >= 0; }); stockBook.innerHTML = matches.length ? matches.map(function (i) { var b = books[i]; return '<option value="' + i + '">' + esc(b.title) + (b.author ? " — " + esc(b.author) : "") + " (স্টক " + esc(b.stock_quantity) + ")</option>"; }).join("") : '<option value="" disabled>কোনো বই পাওয়া যায়নি</option>'; if (stockCount) stockCount.textContent = matches.length + " / " + books.length + "টি বই"; if (cur !== "" && matches.indexOf(Number(cur)) >= 0) stockBook.value = cur; else if (matches.length) stockBook.value = String(matches[0]); syncStockForm(); }
  function syncStockForm() { if (!stockBook || !books[Number(stockBook.value)]) return; var b = books[Number(stockBook.value)]; var nums = priceInputs(); var type = el("baCopyType"); if (nums[0]) nums[0].value = b.list_price || ""; if (nums[1]) nums[1].value = b.discount_percent || 0; if (type) { type.value = b.copy_type === "used" ? "used" : "new"; type.dispatchEvent(new Event("change")); } }
  if (stockForm && !el("baStockBook")) {
    var wrap = document.createElement("div"); wrap.innerHTML = '<label>বই খুঁজুন<input id="baStockBookSearch" type="search" placeholder="বই বা লেখকের নাম লিখুন" autocomplete="off"></label><button type="button" id="baStockBookClear">খোঁজ মুছুন</button><p id="baStockBookCount" aria-live="polite"></p>' + '<label>আগের বই বেছে নিন<select id="baStockBook"></select></label>' + '<label>কয় কপি যোগ করবেন (কমাতে ঋণাত্মক সংখ্যা)<input id="baStockQty" type="number" step="1" value="1" required></label>'; stockForm.insertBefore(wrap, stockForm.firstChild); stockBook = el("baStockBook"); stockQty = el("baStockQty"); stockSearch = el("baStockBookSearch"); stockCount = el("baStockBookCount"); stockBook.addEventListener("change", syncStockForm); stockSearch.addEventListener("input", fillStockBooks); el("baStockBookClear").addEventListener("click", function () { stockSearch.value = ""; fillStockBooks(); stockSearch.focus(); });
    stockForm.addEventListener("submit", function (ev) { ev.preventDefault(); var b = books[Number(stockBook.value)]; var msg = el("baUsedMsg") || el("baStockMsg"); if (!b) { if (msg) msg.textContent = "আগে বই বেছে নিন।"; return; } var qty = Number(stockQty.value || 0); var next = Number(b.stock_quantity || 0) + qty; if (!qty || next < 0) { if (msg) msg.textContent = "পরিমাণ ঠিক করুন; স্টক শূন্যের নিচে যাবে না।"; return; } var nums = priceInputs(); var type = el("baCopyType"); var fields = { stock_quantity: next, copy_type: type ? type.value : (b.copy_type || "new") }; if (nums[0] && nums[0].value !== "") fields.list_price = Number(nums[0].value); if (nums[1] && nums[1].value !== "") fields.discount_percent = Number(nums[1].value); fields.sale_price = salePrice(fields.list_price != null ? fields.list_price : b.list_price, fields.discount_percent != null ? fields.discount_percent : b.discount_percent); if (msg) msg.textContent = "সেভ হচ্ছে…"; patchBook(b, fields).then(function (row) { books[Number(stockBook.value)] = Object.assign({}, b, row); render(); fillStockBooks(); if (msg) msg.textContent = "স্টক সেভ হয়েছে: " + b.title + " = " + next; }).catch(function (e) { if (msg) msg.textContent = "স্টক সেভ হয়নি: " + e.message; }); });
  }
  function loadBooks() {
    if (!token()) { render(); fillStockBooks(); return; }
    var selects = [
      "slug,title,author,category,publisher,isbn,cover_url,list_price,discount_percent,discount_price,stock,status,copy_type,created_at",
      "slug,title,author,cover_url,list_price,discount_percent,discount_price,stock,status,copy_type,created_at",
      "slug,title,author,list_price,discount_percent,stock,status,copy_type",
      "slug,title,author,list_price,discount_percent,stock,status"
    ];
    function attempt(i) {
      return api("/rest/v1/books?select=" + selects[i] + "&order=title.asc").catch(function (e) {
        if (i + 1 < selects.length) return attempt(i + 1);
        throw e;
      });
    }
    attempt(0).then(function (rows) {
      if (rows && rows.length) {
        books = rows.map(function (r) {
          r.stock_quantity = r.stock;
          if (r.discount_percent == null && r.list_price && r.discount_price != null)
            r.discount_percent = Math.round((1 - Number(r.discount_price) / Number(r.list_price)) * 10000) / 100;
          r.sale_price = r.discount_price != null ? Number(r.discount_price) : salePrice(r.list_price, r.discount_percent);
          return r;
        });
        fromDb = true;
      }
      render(); fillStockBooks();
      if (fromDb) source.textContent = "ডাটাবেস থেকে " + books.length + "টি বই লোড হয়েছে। কার্ডে চাপ দিলে এডিট খুলবে।";
    }).catch(function (e) {
      render(); fillStockBooks();
      source.textContent = "ডাটাবেসের বই লোড হয়নি: " + e.message;
    });
  }
  render(); fillStockBooks(); loadBooks();
  var internal = el("baAdminInternal");
  if (internal && window.MutationObserver) { new MutationObserver(function () { if (!internal.hidden) loadBooks(); }).observe(internal, { attributes: true, attributeFilter: ["hidden"] }); }
})();

/* Add new book (Books & Stock): grouped fast entry, insert into public.books. */
(function () {
  "use strict";
  var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var panel = document.querySelector('[data-panel="add-stock"]') || document.querySelector('[data-panel="books"]');
  if (!panel || document.getElementById("baNewBookForm")) return;
  function el(id) { return document.getElementById(id); }
  function token() { try { var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null"); return s && s.access_token; } catch (e) { return null; } }
  function sale(list, disc) { return Math.round(Number(list || 0) * (1 - Number(disc || 0) / 100)); }
  function slugify(t) { var s = String(t || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); return s || ("book-" + Date.now().toString(36)); }
  var form = document.createElement("form");
  form.id = "baNewBookForm";
  form.className = "ba-admin-form ba-new-book";
  form.innerHTML = '<h3>নতুন বই যোগ করুন</h3><p class="ba-admin-muted">কভার, নাম, দাম আর স্টক দিলেই হবে। বাকি তথ্য চাইলে নিচে খুলুন।</p>' +
    '<fieldset class="ba-group"><legend>১ · কভার</legend><div id="baCoverSlot"></div>' +
    '<label>কভারের লিংক (থাকলে)<input id="baNewCover" type="url" placeholder="https://…"></label></fieldset>' +
    '<fieldset class="ba-group"><legend>২ · বই</legend><div class="ba-grid2">' +
    '<label>বইয়ের নাম *<input id="baNewTitle" required placeholder="বইয়ের নাম লিখুন"></label>' +
    '<label>লেখক খুঁজুন<input id="baNewAuthor" placeholder="লেখকের নাম লিখুন" autocomplete="off"></label></div>' +
    '<label>লেখক বেছে নিন<select id="baAuthorSelect"><option value="">লেখক লোড হচ্ছে…</option></select></label>' +
    '<input type="hidden" id="baAuthorId">' +
    '<p class="ba-admin-muted" id="baAuthorBioPreview" aria-live="polite"></p>' +
    '<details id="baNewWriter"><summary>নতুন লেখক যোগ করুন</summary>' +
    '<label>লেখক সম্পর্কে (bio)<textarea id="baNewWriterBio" rows="3" placeholder="২-৩ লাইনে লেখক সম্পর্কে লিখুন। একবার লিখলেই এই লেখকের সব বইয়ে নিজে আসবে।"></textarea></label>' +
    '<label>লেখকের ছবির লিংক (ঐচ্ছিক)<input id="baNewWriterPhoto" type="url" placeholder="https://…"></label></details></fieldset>' +
    '<fieldset class="ba-group"><legend>৩ · দাম</legend><div class="ba-grid3">' +
    '<label>আসল দাম (টাকা) *<input id="baNewListPrice" type="number" min="0" step="1" inputmode="numeric" required placeholder="650"></label>' +
    '<label>ছাড় (%)<input id="baNewDiscount" type="number" min="0" max="100" step="any" inputmode="decimal" value="0" required></label>' +
    '<label>বিক্রির দাম (টাকা)<input id="baNewSalePrice" type="number" min="0" step="1" inputmode="numeric" placeholder="442"></label></div>' +
    '<p class="ba-admin-muted">ছাড় বা বিক্রির দাম, যেকোনো একটা বদলালে অন্যটা নিজে হিসাব হবে।</p></fieldset>' +
    '<fieldset class="ba-group"><legend>৪ · স্টক</legend><div class="ba-grid3">' +
    '<label>স্টক (কপি) *<input id="baNewStock" type="number" min="0" step="1" inputmode="numeric" value="3" required></label>' +
    '<label>বইয়ের ধরন<select id="baNewCopyType"><option value="new">নতুন বই</option><option value="used">পুরাতন বই</option></select></label>' +
    '<label>অবস্থা<select id="baNewStatus"><option value="available">দোকানে দেখাবে</option><option value="draft">ড্রাফট (দেখাবে না)</option></select></label></div></fieldset>' +
    '<details class="ba-group ba-optional"><summary>আরো তথ্য (ঐচ্ছিক)</summary><div id="baOptionalSlot"></div>' +
    '<label>Slug (নিজে তৈরি হয়)<input id="baNewSlug"></label></details>' +
    '<div class="ba-savebar"><button type="submit" id="baNewBookSave" class="ba-admin-btn">বই সেভ করুন</button>' +
    '<p id="baNewBookMsg" aria-live="polite"></p></div>';
  var stockForm = el("baUsedForm");
  if (stockForm && stockForm.parentNode) stockForm.parentNode.insertBefore(form, stockForm);
  else panel.appendChild(form);
  function sync() {
    el("baNewSalePrice").value = sale(el("baNewListPrice").value, el("baNewDiscount").value);
    if (!el("baNewSlug").dataset.touched) el("baNewSlug").value = el("baNewTitle").value ? slugify(el("baNewTitle").value) : "";
  }
  ["baNewTitle", "baNewListPrice", "baNewDiscount"].forEach(function (id) { el(id).addEventListener("input", sync); });
  el("baNewSalePrice").addEventListener("input", function () { var list = Number(el("baNewListPrice").value), salePrice = Number(el("baNewSalePrice").value); if (list > 0 && salePrice >= 0) el("baNewDiscount").value = Math.round((1 - salePrice / list) * 10000) / 100; });
  el("baNewSlug").addEventListener("input", function () { el("baNewSlug").dataset.touched = "1"; });
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var msg = el("baNewBookMsg");
    var title = el("baNewTitle").value.trim();
    var list = Number(el("baNewListPrice").value);
    var disc = Number(el("baNewDiscount").value);
    var stock = Number(el("baNewStock").value);
    if (!title || !(list >= 0) || disc < 0 || disc > 100 || stock < 0) { msg.textContent = "নাম, আসল দাম, ছাড় (০–১০০) ও স্টক ঠিক করে দিন।"; return; }
    if (!token()) { msg.textContent = "অ্যাডমিন লগইন নেই।"; return; }
    msg.textContent = "সেভ হচ্ছে…";
    var ensureAuthor = window.BaAuthors ? window.BaAuthors.ensure() : Promise.resolve(null);
    ensureAuthor.then(function (authorId) {
    var payload = { slug: slugify(el("baNewSlug").value || title), title: title, author: el("baNewAuthor").value.trim() || null, author_id: authorId || null, cover_url: el("baNewCover").value.trim() || null, price: list, list_price: list, discount_price: sale(list, disc), stock: stock, copy_type: el("baNewCopyType").value, status: el("baNewStatus").value, is_active: el("baNewStatus").value === "available" };
    fetch(URL_ + "/rest/v1/books", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + token(), "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {} if (!r.ok && /author_id/.test(t || "") && payload.author_id) { var p2 = Object.assign({}, payload); delete p2.author_id; return fetch(URL_ + "/rest/v1/books", { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + token(), "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(p2) }).then(function (r2) { return r2.json(); }); } if (!r.ok) throw new Error((j && (j.message || j.hint || j.details)) || ("HTTP " + r.status)); return j; }); })
      .then(function (rows) {
        if (!rows || !rows.length) throw new Error("সেভ হয়নি: অনুমতি (RLS) নেই।");
        msg.textContent = "নতুন বই যোগ হয়েছে: " + rows[0].title + " (" + rows[0].status + ")";
        form.reset(); delete el("baNewSlug").dataset.touched; el("baNewDiscount").value = 0; el("baNewStock").value = 3; sync();
        setTimeout(function () { location.reload(); }, 800);
      })
      .catch(function (e) { msg.textContent = "নতুন বই যোগ হয়নি: " + e.message; });
    });
  });
})();

/* Admin cover upload: merges cover file + extra book fields into the existing new-book form, preserving login/orders/settings/stock wiring. */
(function(){
"use strict";
var form=document.getElementById("baNewBookForm");
if(!form||document.getElementById("baCoverFile"))return;
var box=document.createElement("div");
box.innerHTML='<input type="hidden" id="baBookId" name="id">'
+'<label class="ba-drop" id="baCoverDrop"><img id="baCoverPreview" class="ba-cover-preview" alt="কভার" hidden>'
+'<span class="ba-drop-text">কভারের ছবি এখানে টেনে আনুন<br>অথবা চাপ দিয়ে বেছে নিন</span>'
+'<input id="baCoverFile" name="cover_file" type="file" accept="image/jpeg,image/png,image/webp"></label>'
+'<p id="baBookMsg" aria-live="polite"></p>';
var opt=document.createElement("div");opt.className="ba-grid2";
opt.innerHTML='<label>উপশিরোনাম<input id="baNewSubtitle" name="subtitle" type="text"></label>'
+'<label>অনুবাদক<input id="baNewTranslator" name="translator" type="text"></label>'
+'<label>প্রকাশনী<input id="baNewPublisher" name="publisher" type="text"></label>'
+'<label>ISBN<input id="baNewIsbn" name="isbn" type="text" inputmode="numeric"></label>';
var submitBtn=form.querySelector('button[type="submit"]')||form.querySelector("button");
var slot=document.getElementById("baCoverSlot"),optSlot=document.getElementById("baOptionalSlot");
if(slot)slot.appendChild(box);else form.insertBefore(box,submitBtn);
if(optSlot)optSlot.appendChild(opt);else form.insertBefore(opt,submitBtn);
var drop=document.getElementById("baCoverDrop");
if(drop){["dragover","dragenter"].forEach(function(e){drop.addEventListener(e,function(ev){ev.preventDefault();drop.classList.add("over");});});
["dragleave","drop"].forEach(function(e){drop.addEventListener(e,function(ev){ev.preventDefault();drop.classList.remove("over");});});
drop.addEventListener("drop",function(ev){var f=ev.dataTransfer&&ev.dataTransfer.files&&ev.dataTransfer.files[0];var inp=document.getElementById("baCoverFile");if(f&&inp){try{var dt=new DataTransfer();dt.items.add(f);inp.files=dt.files;inp.dispatchEvent(new Event("change",{bubbles:true}));}catch(e){}}});}
var file=document.getElementById("baCoverFile"),preview=document.getElementById("baCoverPreview"),msg=document.getElementById("baBookMsg"),coverUrl=document.getElementById("baNewCover");
if(coverUrl){coverUrl.name="cover_url";coverUrl.addEventListener("input",function(){if(coverUrl.value){preview.src=coverUrl.value;preview.hidden=false;}else if(!file.files.length){preview.hidden=true;}});}
if(window.BaAdminCover&&window.BaAdminCover.bindCoverInput)window.BaAdminCover.bindCoverInput(file,preview,msg);
function v(id){var e=document.getElementById(id);return e?String(e.value||"").trim():"";}
function num(id){return v(id)===""?null:Number(v(id));}
function slug(s){return s.toLowerCase().trim().replace(/[^a-z0-9\u0980-\u09FF]+/g,"-").replace(/^-+|-+$/g,"");}
window.baEditBook=function(b){b=b||{};var map={baBookId:b.id,baNewTitle:b.title,baNewSubtitle:b.subtitle,baNewAuthor:b.author,baNewTranslator:b.translator,baNewPublisher:b.publisher,baNewIsbn:b.isbn,baNewSlug:b.slug,baNewListPrice:(b.list_price!=null?b.list_price:b.price),baNewStock:b.stock,baNewCopyType:b.copy_type,baNewStatus:b.status,baNewCover:b.cover_url};Object.keys(map).forEach(function(k){var e=document.getElementById(k);if(e&&map[k]!=null)e.value=map[k];});if(b.list_price&&b.discount_price){var d=document.getElementById("baNewDiscount");if(d)d.value=Math.max(0,Math.round((1-Number(b.discount_price)/Number(b.list_price))*100));}if(b.cover_url){preview.src=b.cover_url;preview.hidden=false;}if(window.BaAuthors)window.BaAuthors.setByName(b.author,b.author_id);var tab=document.querySelector('[data-tab="add-stock"]');if(tab)tab.click();form.scrollIntoView({behavior:"smooth"});};
document.addEventListener("submit",function(ev){
if(ev.target!==form)return;
var f=file.files&&file.files[0];
var extra=v("baBookId")||v("baNewSubtitle")||v("baNewTranslator")||v("baNewPublisher")||v("baNewIsbn");
if(!f&&!extra)return;
if(!window.BaAdminCover||!window.BaAdminCover.uploadAndSave)return;
ev.preventDefault();ev.stopPropagation();
var list=num("baNewListPrice"),sale=num("baNewSalePrice");
var data={title:v("baNewTitle"),subtitle:v("baNewSubtitle")||null,author:v("baNewAuthor"),author_id:v("baAuthorId")||null,translator:v("baNewTranslator")||null,publisher:v("baNewPublisher")||null,isbn:v("baNewIsbn")||null,slug:v("baNewSlug")||slug(v("baNewTitle")),price:list,list_price:list,discount_price:sale,stock:num("baNewStock")||0,copy_type:v("baNewCopyType")||"new",status:v("baNewStatus")||"available",is_active:(v("baNewStatus")||"available")==="available",cover_url:v("baNewCover")||null};
if(v("baBookId"))data.id=v("baBookId");
if(submitBtn)submitBtn.disabled=true;
msg.textContent="Saving book...";
(window.BaAuthors?window.BaAuthors.ensure():Promise.resolve(null)).then(function(aid){if(aid)data.author_id=aid;return window.BaAdminCover.uploadAndSave(f||null,data);}).then(function(r){var book=(r&&r.book)||r||{};if(book.id)document.getElementById("baBookId").value=book.id;if(book.cover_url&&coverUrl){coverUrl.value=book.cover_url;preview.src=book.cover_url;preview.hidden=false;}msg.textContent="Book saved."+((r&&r.warning)?" "+r.warning:"");}).catch(function(e){msg.textContent="Save failed: "+((e&&e.message)||e);}).finally(function(){if(submitBtn)submitBtn.disabled=false;});
},true);
})();

/* Writer system: search/select an existing writer once, bio comes
   automatically on every book. New writer name+bio is saved to the
   authors table on book save (BaAuthors.ensure), then reused. */
(function () {
  "use strict";
  var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var input = document.getElementById("baNewAuthor");
  var select = document.getElementById("baAuthorSelect");
  var hidden = document.getElementById("baAuthorId");
  var preview = document.getElementById("baAuthorBioPreview");
  var bioEl = document.getElementById("baNewWriterBio");
  var photoEl = document.getElementById("baNewWriterPhoto");
  var details = document.getElementById("baNewWriter");
  if (!input || !select || !hidden) return;
  var authors = [];
  var loaded = false;
  function token() { try { var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null"); return s && s.access_token; } catch (e) { return null; } }
  function norm(t) { return String(t || "").toLowerCase().normalize("NFC").replace(/[\u200c\u200d]/g, "").replace(/\s+/g, " ").trim(); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function exact(name) {
    var n = norm(name);
    for (var i = 0; i < authors.length; i++) if (norm(authors[i].name) === n) return authors[i];
    return null;
  }
  function paint() {
    var q = norm(input.value);
    var list = authors.filter(function (a) { return !q || norm(a.name).indexOf(q) >= 0; });
    select.innerHTML = '<option value="">' + (loaded
      ? (list.length ? "লেখক বেছে নিন (" + list.length + " জন)" : "এই নামে লেখক নেই, নতুন যোগ করুন")
      : "লেখক তালিকা আসেনি, নাম লিখলেই হবে") + "</option>" +
      list.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name) + "</option>"; }).join("");
    if (hidden.value) select.value = hidden.value;
  }
  function choose(a) {
    if (!a) { hidden.value = ""; select.value = ""; if (preview) preview.textContent = ""; return; }
    hidden.value = a.id;
    input.value = a.name;
    select.value = a.id;
    if (preview) preview.textContent = a.bio ? "লেখক সম্পর্কে: " + a.bio : "এই লেখকের bio এখনো লেখা হয়নি।";
    if (details) details.open = false;
  }
  function load() {
    fetch(URL_ + "/rest/v1/authors?select=id,name,bio,photo_url&order=name.asc",
      { headers: { apikey: KEY, Authorization: "Bearer " + (token() || KEY) } })
      .then(function (r) { if (!r.ok) throw new Error("authors " + r.status); return r.json(); })
      .then(function (rows) {
        authors = Array.isArray(rows) ? rows : [];
        loaded = true;
        paint();
        var a = exact(input.value);
        if (a) choose(a);
      })
      .catch(function () { loaded = false; paint(); });
  }
  input.addEventListener("input", function () {
    var a = exact(input.value);
    if (a) { choose(a); paint(); return; }
    hidden.value = "";
    if (preview) preview.textContent = input.value.trim()
      ? "নতুন লেখক হলে নিচে bio লিখুন, বই সেভের সঙ্গে লেখকও সেভ হবে।" : "";
    paint();
  });
  select.addEventListener("change", function () {
    var a = authors.filter(function (x) { return x.id === select.value; })[0];
    choose(a || null);
  });
  function ensure() {
    if (hidden.value) return Promise.resolve(hidden.value);
    var name = input.value.trim();
    if (!name) return Promise.resolve(null);
    var a = exact(name);
    if (a) { choose(a); return Promise.resolve(a.id); }
    if (!token()) return Promise.resolve(null);
    var body = { name: name, bio: (bioEl && bioEl.value.trim()) || null,
                 photo_url: (photoEl && photoEl.value.trim()) || null };
    return fetch(URL_ + "/rest/v1/authors", {
      method: "POST",
      headers: { apikey: KEY, Authorization: "Bearer " + token(),
                 "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return null; }).then(function (j) {
      if (!r.ok || !j || !j[0]) throw new Error("author save");
      authors.push(j[0]); choose(j[0]); paint();
      return j[0].id;
    }); }).catch(function () {
      // Authors table not migrated yet or no admin role: the book
      // still saves with the typed author name, nothing is lost.
      if (preview) preview.textContent = "লেখক আলাদা করে সেভ হয়নি, বইয়ে নাম থাকবে।";
      return null;
    });
  }
  window.BaAuthors = {
    ensure: ensure,
    setByName: function (name, id) {
      var a = authors.filter(function (x) { return x.id === id; })[0] || exact(name || "");
      if (a) { choose(a); paint(); }
      else { hidden.value = id || ""; if (name) input.value = name; paint(); }
    },
    reload: load
  };
  load();
  var internal = document.getElementById("baAdminInternal");
  if (internal && window.MutationObserver) {
    new MutationObserver(function () { if (!internal.hidden && !loaded) load(); })
      .observe(internal, { attributes: true, attributeFilter: ["hidden"] });
  }
})();
