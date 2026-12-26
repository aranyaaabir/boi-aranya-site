/* Boi Aranya admin auth. Supabase Auth REST, publishable key only.
   Sale stays off elsewhere; this file only gates the admin shell. */
(function () {
  "use strict";
  var SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
  var SUPABASE_ANON_KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var SESSION_KEY = "ba_admin_session";

  function isAdminRole(role) { return role === "admin"; }
  function parseHash(hash) {
    var out = {};
    String(hash || "").replace(/^#/, "").split("&").forEach(function (part) {
      if (!part) return;
      var i = part.indexOf("=");
      if (i > 0) out[decodeURIComponent(part.slice(0, i))] = decodeURIComponent(part.slice(i + 1));
    });
    return out;
  }
  if (typeof globalThis !== "undefined") globalThis.BaAdminAuth = { isAdminRole: isAdminRole, parseHash: parseHash };
  if (typeof document === "undefined") return;

  var tabs = document.querySelectorAll(".ba-admin-tabs button");
  var panels = document.querySelectorAll(".ba-admin-panel");
  var internal = document.getElementById("baAdminInternal");
  var loginCard = document.getElementById("baAdminLogin");
  var logoutBtn = document.getElementById("baLogout");
  tabs.forEach(function (btn) {
    btn.addEventListener("click", function () {
      tabs.forEach(function (x) { x.classList.toggle("on", x === btn); });
      panels.forEach(function (p) { p.hidden = p.dataset.panel !== btn.dataset.tab; });
    });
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
    panels.forEach(function (p, i) { p.hidden = i !== 0; });
    tabs.forEach(function (x, i) { x.classList.toggle("on", i === 0); });
    setMsg("baLoginMsg", "লগইন হয়েছে।");
  }
  function saveSession(s) {
    if (!s || !s.access_token) return;
    s.expires_at = Math.floor(Date.now() / 1000) + (Number(s.expires_in) || 3600);
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
    if (logoutBtn) logoutBtn.hidden = false;
  }
  function loadSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { return null; }
  }
  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    if (logoutBtn) logoutBtn.hidden = true;
  }
  function api(path, options) {
    options = options || {};
    var headers = { "apikey": SUPABASE_ANON_KEY, "Content-Type": "application/json" };
    if (options.token) headers.Authorization = "Bearer " + options.token;
    return fetch(SUPABASE_URL + path, {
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
      return api("/rest/v1/profiles?select=role&id=eq." + encodeURIComponent(id), { token: session.access_token })
        .then(function (rows) {
          var role = rows && rows[0] && rows[0].role;
          if (isAdminRole(role)) { unlock(); return true; }
          lock("এই অ্যাকাউন্টের অ্যাডমিন অনুমোদন এখনো হয়নি।");
          return false;
        });
    });
  }
  function refresh(session) {
    if (!session || !session.refresh_token) return Promise.reject(new Error("no session"));
    if (session.expires_at && session.expires_at > Math.floor(Date.now() / 1000) + 60) return Promise.resolve(session);
    return api("/auth/v1/token?grant_type=refresh_token", {
      method: "POST", body: { refresh_token: session.refresh_token }
    }).then(function (s) { saveSession(s); return s; });
  }
  function restore() {
    var hash = parseHash(location.hash);
    if (hash.access_token) {
      saveSession({ access_token: hash.access_token, refresh_token: hash.refresh_token, expires_in: hash.expires_in });
      history.replaceState(null, "", location.pathname + location.search);
    }
    var session = loadSession();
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
    setMsg("baSignupMsg", "অ্যাকাউন্ট হচ্ছে...");
    api("/auth/v1/signup", {
      method: "POST", body: { email: fd.get("email"), password: fd.get("password"),
        options: { email_redirect_to: location.origin + "/admin/" } }
    }).then(function (s) {
      if (s && s.access_token) { saveSession(s); return checkRole(s); }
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
    clearSession(); lock("লগআউট হয়েছে।");
    if (session && SUPABASE_ANON_KEY) {
      api("/auth/v1/logout", { method: "POST", token: session.access_token }).catch(function () {});
    }
  });
  function gate(formId, msgId, text) {
    var form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault(); setMsg(msgId, text);
    });
  }
  var copyType = document.getElementById("baCopyType");
  if (copyType) copyType.addEventListener("change", function () {
    var used = copyType.value === "used";
    document.getElementById("baUsedFields").hidden = !used;
    document.getElementById("baNewFields").hidden = used;
  });
  gate("baUsedForm", "baUsedMsg", "এই অংশ এখনো চালু হয়নি।");
  gate("baSettingsForm", "baSettingsMsg", "এই অংশ এখনো চালু হয়নি।");
  if (location.hash && /error|otp_expired/.test(location.hash)) {
    setMsg("baResendMsg", "Confirm link er meyad sesh ba link thik nei. Signup email likhe Confirm mail abar pathan button e click korun.");
    var rb = document.getElementById("baResend");
    if (rb) rb.scrollIntoView({ block: "center" });
  }
  restore();
})();
