/* Boi Aranya Turnstile gate (2 Jan 2027).
   One visible widget per form. The widget's iframe lives in a closed
   shadow root, so never test for it with querySelector("iframe"):
   state is kept on the form element instead. */
(function () {
  "use strict";
  if (window.__baTurnstile) return;
  var SITE_KEY = "0x4AAAAAAHMU6kC4c2GP0djJ";
  var FORMS = "#baAuthForm,#baForgotForm,#baCodeForm,#baSaForm,#baVfStart," +
    "#baLoginForm,#baSignupForm";
  var PATHS = ["/api/request", "/api/contact", "/api/reviews",
    "/api/shop/order", "/api/shop/cart-order"];
  var TICK = "আগে যাচাই বাক্সে টিক দিন, তারপর আবার বোতাম চাপুন।";
  var FAIL = "আপনি মানুষ কিনা যাচাই করা যায়নি। আবার চেষ্টা করুন।";
  var states = [], lastForm = null, scriptPromise = null, timer = null;

  function loadScript() {
    if (window.turnstile) return Promise.resolve(true);
    if (scriptPromise) return scriptPromise;
    scriptPromise = new Promise(function (resolve) {
      var s = document.createElement("script"), started = Date.now();
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true;
      function end(ok) {
        clearInterval(poll);
        if (!ok) { scriptPromise = null; s.remove(); }
        resolve(ok);
      }
      var poll = setInterval(function () {
        if (window.turnstile) end(true);
        else if (Date.now() - started > 20000) end(false);
      }, 100);
      s.onerror = function () { end(false); };
      document.head.appendChild(s);
    });
    return scriptPromise;
  }

  function visible(el) {
    return el.isConnected && el.offsetWidth > 0 &&
      window.getComputedStyle(el).visibility !== "hidden";
  }

  function hint(st, text) {
    if (st && st.note.textContent !== text) st.note.textContent = text;
  }

  function render(st) {
    hint(st, "মানুষ যাচাই বাক্স আসছে…");
    loadScript().then(function (ok) {
      if (states.indexOf(st) < 0 || !st.slot.isConnected) return;
      if (!ok) { broken(st, ""); return; }
      hint(st, "");
      try {
        st.id = window.turnstile.render(st.box, {
          sitekey: SITE_KEY,
          theme: "light",
          language: "auto",
          size: st.box.clientWidth && st.box.clientWidth < 300 ? "compact" : "flexible",
          "response-field": false,
          "refresh-expired": "auto",
          callback: function (token) { st.token = token; st.at = Date.now(); st.box.style.display = "none"; st.slot.style.margin = "4px 0"; hint(st, "মানুষ যাচাই হয়েছে ✓"); },
          "expired-callback": function () { st.token = ""; st.box.style.display = ""; hint(st, ""); },
          "timeout-callback": function () { st.token = ""; st.box.style.display = ""; hint(st, ""); },
          "error-callback": function (code) {
            st.token = ""; st.box.style.display = "";
            hint(st, "যাচাই হয়নি (কোড " + code + ")। ইন্টারনেট দেখে পেজ রিলোড করুন।");
            return true;
          },
          "unsupported-callback": function () {
            hint(st, "এই ব্রাউজারে যাচাই চলছে না। Chrome বা Safari তে খুলুন।");
          }
        });
      } catch (e) { broken(st, String(e && e.message || "")); }
    });
  }

  function broken(st, why) {
    hint(st, "যাচাই বাক্স লোড হয়নি। " + why);
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = "আবার চেষ্টা করুন";
    b.onclick = function () { b.remove(); render(st); };
    st.note.appendChild(b);
  }

  function mount(form) {
    var slot = document.createElement("div");
    var box = document.createElement("div");
    var note = document.createElement("div");
    slot.className = "ba-turnstile";
    slot.style.cssText = "width:100%;margin:12px 0;text-align:center";
    box.style.cssText = "width:100%;min-height:65px";
    note.setAttribute("role", "status");
    note.style.cssText = "font-size:13px;line-height:1.5";
    slot.appendChild(box);
    slot.appendChild(note);
    var st = { form: form, slot: slot, box: box, note: note, id: null, token: "", at: 0 };
    if (form) {
      var submit = form.querySelector("button:not([type=button]),input[type=submit]");
      if (submit) submit.parentNode.insertBefore(slot, submit);
      else form.appendChild(slot);
      form.__baTurnstileState = st;
    } else {
      slot.style.cssText = "position:fixed;left:50%;bottom:80px;transform:translateX(-50%);" +
        "z-index:100000;width:320px;max-width:96vw;background:#fff;color:#222;" +
        "padding:8px;border-radius:12px;text-align:center;box-shadow:0 4px 18px rgba(0,0,0,.35)";
      document.body.appendChild(slot);
    }
    states.push(st);
    render(st);
    return st;
  }

  function destroy(st) {
    var i = states.indexOf(st);
    if (i >= 0) states.splice(i, 1);
    if (st.id !== null && window.turnstile) {
      try { window.turnstile.remove(st.id); } catch (e) {}
    }
    st.slot.remove();
  }

  function reset(st) {
    st.token = ""; st.box.style.display = ""; st.slot.style.margin = st.form ? "12px 0" : st.slot.style.margin; hint(st, "");
    if (!st.form || !st.form.isConnected) { destroy(st); return; }
    if (st.id !== null && window.turnstile) {
      try { window.turnstile.reset(st.id); } catch (e) {}
    }
  }

  function fresh(st) {
    if (st.token && Date.now() - st.at > 290000) reset(st);
    return !!st.token;
  }

  function scan() {
    timer = null;
    states.slice().forEach(function (st) {
      if (st.form && !st.form.isConnected) destroy(st);
    });
    document.querySelectorAll(FORMS).forEach(function (form) {
      if (!form.__baTurnstileState && visible(form)) mount(form);
    });
  }
  function schedule() { if (!timer) timer = setTimeout(scan, 80); }

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true, subtree: true, attributes: true,
    attributeFilter: ["class", "hidden", "style"]
  });
  document.addEventListener("DOMContentLoaded", schedule);
  schedule();

  /* Capture phase runs before every form handler: no token, no submit. */
  document.addEventListener("submit", function (e) {
    var form = e.target;
    if (!form.matches || !form.matches(FORMS)) return;
    lastForm = form;
    var st = form.__baTurnstileState || mount(form);
    if (fresh(st)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!st.note.firstElementChild) hint(st, TICK);
  }, true);

  function pick(isAuth, floating) {
    if (!isAuth) return floating();
    var own = lastForm && lastForm.isConnected && lastForm.__baTurnstileState;
    if (own) return own;
    var open = states.filter(function (s) { return s.form && visible(s.form); });
    if (open.length) return open[open.length - 1];
    var domForm = document.querySelector(FORMS);
    if (domForm) return domForm.__baTurnstileState || mount(domForm);
    return floating();
  }

  function takeToken(isAuth, signal) {
    return new Promise(function (resolve) {
      var float = null, started = Date.now();
      function floating() {
        if (!float || states.indexOf(float) < 0) float = mount(null);
        return float;
      }
      (function wait() {
        if (signal && signal.aborted) { if (float) destroy(float); return resolve(null); }
        var st = pick(isAuth, floating);
        if (fresh(st)) {
          var token = st.token;
          st.token = "";
          return resolve({ token: token, st: st });
        }
        if (Date.now() - started > 90000) {
          if (float) destroy(float);
          return resolve(null);
        }
        setTimeout(wait, 200);
      })();
    });
  }

  function protectedPath(url, method) {
    if (String(method || "GET").toUpperCase() !== "POST") return null;
    var u;
    try { u = new URL(url, location.href); } catch (e) { return null; }
    if (u.origin !== location.origin) return null;
    if (PATHS.indexOf(u.pathname) >= 0) return { auth: false };
    if (u.pathname.indexOf("/api/auth/") !== 0 || u.pathname === "/api/auth/logout") return null;
    if (u.pathname === "/api/auth/token" &&
        u.searchParams.getAll("grant_type").join() === "refresh_token") return null;
    return { auth: true };
  }

  var origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && (input.url || input.href)) || "";
    var rule = protectedPath(url, (init && init.method) || (input && input.method));
    if (!rule) return origFetch(input, init);
    var signal = (init && init.signal) || (input && input.signal);
    return takeToken(rule.auth, signal).then(function (got) {
      if (!got) {
        if (signal && signal.aborted) return origFetch(input, init);
        return new Response(JSON.stringify({
          error: "captcha_required", message: FAIL, msg: FAIL
        }), { status: 403, headers: { "Content-Type": "application/json" } });
      }
      var opts = Object.assign({}, init || {});
      var headers = new Headers(opts.headers || (input && input.headers) || {});
      headers.set("x-turnstile-token", got.token);
      opts.headers = headers;
      /* A token works once. Success or failure, get a new one. */
      return origFetch(input, opts).then(function (r) {
        if (!got.st.form) destroy(got.st); else reset(got.st);
        if (r.status === 403) {
          r.clone().json().then(function (j) {
            if (j && j.error === "captcha_required") hint(got.st, FAIL);
          }).catch(function () {});
        }
        return r;
      }, function (e) { if (!got.st.form) destroy(got.st); else reset(got.st); throw e; });
    });
  };
  window.__baTurnstile = { siteKey: SITE_KEY, header: "x-turnstile-token" };
})();
