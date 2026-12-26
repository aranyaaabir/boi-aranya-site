/* Admin preview shell. No Supabase write happens here.
   Live wiring requires Bro final schema/RPC/storage, owner signup and
   admin promotion, then Auth JWT + RLS checks for admin vs salesman. */
(function () {
  "use strict";
  var tabs = document.querySelectorAll(".ba-admin-tabs button");
  var panels = document.querySelectorAll(".ba-admin-panel");
  tabs.forEach(function (btn) {
    btn.addEventListener("click", function () {
      tabs.forEach(function (x) { x.classList.toggle("on", x === btn); });
      panels.forEach(function (p) { p.hidden = p.dataset.panel !== btn.dataset.tab; });
    });
  });
  function gate(formId, msgId, text) {
    var form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var msg = document.getElementById(msgId);
      if (msg) msg.textContent = text;
    });
  }
  gate("baLoginForm", "baLoginMsg",
    "প্রিভিউ শেল: Supabase Auth wiring ও admin promotion শেষ হলে লগইন চালু হবে। পাসওয়ার্ড কোথাও পাঠানো হয়নি।");
  gate("baUsedForm", "baUsedMsg",
    "প্রিভিউ শেল: used_copies backend, photo storage bucket আর admin role test শেষ হলে সেভ চালু হবে।");
  gate("baSettingsForm", "baSettingsMsg",
    "প্রিভিউ শেল: private settings backend শেষ হলে সেভ চালু হবে। পেমেন্ট নম্বর কোথাও পাঠানো হয়নি।");
})();
