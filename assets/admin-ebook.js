/* Paid ebook admin: manual PDF upload, price/discount, series/group.
   Full PDF -> Cloudflare R2 private bucket full/<slug>.pdf (via
   /api/ebook, admin token checked server-side; Supabase Storage
   upload 403'd and free storage is only 1 GB, R2 free is 10 GB).
   Preview (first N pages, default 7) -> R2 preview/<slug>.pdf, public.
   Product row in public.books: format ebook | ebook_bundle.
   Bundle = full series/group price; volumes share series_slug. */
(function () {
  "use strict";
  var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var form = document.getElementById("baNewBookForm");
  if (!form || document.getElementById("baEbookFields")) return;
  function el(id) { return document.getElementById(id); }
  function token() {
    try { var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null");
      return s && s.access_token; } catch (e) { return null; }
  }
  function slugify(t) {
    return String(t || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || ("ebook-" + Date.now().toString(36));
  }
  var box = document.createElement("fieldset");
  box.className = "ba-group";
  box.id = "baEbookFields";
  box.innerHTML = "<legend>৫ · পেইড ই-বুক (PDF)</legend>" +
    '<label>বইয়ের ফরম্যাট<select id="baBookFormat">' +
    '<option value="print">ছাপা বই</option>' +
    '<option value="ebook">পেইড ই-বুক (এক খণ্ড)</option>' +
    '<option value="ebook_bundle">পেইড ই-বুক পুরো সিরিজ/গ্রুপ</option></select></label>' +
    '<div id="baEbookOnly" hidden>' +
    '<label>সিরিজের নাম (থাকলে)<input id="baSeriesTitle" placeholder="যেমন: ছায়াসাম্রাজ্য"></label>' +
    '<label>সিরিজ slug<input id="baSeriesSlug" placeholder="chhayasamrajya"></label>' +
    '<label>খণ্ড নম্বর<input id="baVolumeNo" type="number" min="0" step="1" value="0"></label>' +
    '<label>PDF ফাইল (পুরো বই)<input id="baEbookPdf" type="file" accept="application/pdf"></label>' +
    '<label>প্রিভিউ কয় পৃষ্ঠা<input id="baPreviewPages" type="number" min="1" max="20" step="1" value="7"></label>' +
    '<label>কে পড়তে পারবে<select id="baEbookAccess">' +
    '<option value="paid">কিনে পেমেন্ট যাচাই হলে</option>' +
    '<option value="account">অ্যাকাউন্ট থাকলেই ফ্রি</option></select></label>' +
    '<label><input id="baEbookAllowDownload" type="checkbox"> ডাউনলোড চালু (বন্ধ থাকলে শুধু পড়া যাবে)</label>' +
    '<p class="ba-admin-muted">দাম ও ছাড় উপরের দামের ঘরে দিন। পুরো সিরিজের জন্য ফরম্যাটে পুরো সিরিজ বেছে মোট দাম দিন, PDF লাগবে না। ' +
    'প্রিভিউ প্রথম পৃষ্ঠাগুলো নিজে তৈরি হবে। ডাউনলোড বন্ধ থাকলে কেউ ডাউনলোড করতে পারবে না, শুধু পড়তে পারবে।</p>' +
    '<p id="baEbookMsg" aria-live="polite"></p></div>' +
    '<div id="baEbookToggle"><p class="ba-admin-muted">আগের ই-বুকের access বদলান:</p>' +
    '<label>বইয়ের slug<input id="baToggleSlug" placeholder="book-my8mwteg"></label>' +
    '<label>কে পড়তে পারবে<select id="baToggleAccess">' +
    '<option value="paid">কিনে পেমেন্ট যাচাই হলে</option>' +
    '<option value="account">অ্যাকাউন্ট থাকলেই ফ্রি</option></select></label>' +
    '<label><input id="baToggleDownload" type="checkbox"> ডাউনলোড চালু</label>' +
    '<button type="button" id="baToggleSave" class="ba-shop-btn">Access সেভ করুন</button>' +
    '<p id="baToggleMsg" aria-live="polite"></p></div>';
  var savebar = form.querySelector(".ba-savebar");
  if (savebar) form.insertBefore(box, savebar); else form.appendChild(box);
  el("baBookFormat").addEventListener("change", function () {
    el("baEbookOnly").hidden = el("baBookFormat").value === "print";
  });
  el("baSeriesTitle").addEventListener("input", function () {
    if (!el("baSeriesSlug").dataset.touched)
      el("baSeriesSlug").value = slugify(el("baSeriesTitle").value);
  });
  el("baSeriesSlug").addEventListener("input", function () {
    el("baSeriesSlug").dataset.touched = "1";
  });
  el("baToggleSave").addEventListener("click", function () {
    var slug = el("baToggleSlug").value.trim();
    var msg = el("baToggleMsg");
    if (!slug) { msg.textContent = "slug দিন।"; return; }
    if (!token()) { msg.textContent = "অ্যাডমিন লগইন নেই।"; return; }
    msg.textContent = "সেভ হচ্ছে…";
    fetch(URL_ + "/rest/v1/books?slug=eq." + encodeURIComponent(slug), {
      method: "PATCH",
      headers: { apikey: KEY, Authorization: "Bearer " + token(),
        "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({
        ebook_access: el("baToggleAccess").value,
        ebook_allow_download: el("baToggleDownload").checked
      })
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok) throw new Error((j && (j.message || j.hint)) ||
          t.slice(0, 200) || ("HTTP " + r.status + " — SQL 28 চালানো হয়েছে কিনা দেখুন"));
        if (!j || !j.length) throw new Error("এই slug-এর বই পাওয়া যায়নি।");
        msg.textContent = "সেভ হয়েছে: " + j[0].title + " · access=" +
          j[0].ebook_access + " · download=" +
          (j[0].ebook_allow_download ? "চালু" : "বন্ধ");
      });
    }).catch(function (e) { msg.textContent = "হয়নি: " + e.message; });
  });

  function upload(kind, slug, body) {
    return fetch("/api/ebook?action=upload&kind=" + kind +
      "&slug=" + encodeURIComponent(slug), {
      method: "POST",
      headers: { Authorization: "Bearer " + token(),
        "Content-Type": "application/pdf" },
      body: body
    }).then(function (r) {
      return r.text().then(function (t) {
        var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (!r.ok || !j || !j.ok)
          throw new Error((kind === "full" ? "PDF" : "প্রিভিউ") +
            " আপলোড হয়নি: " + ((j && j.error) || t.slice(0, 200) ||
            ("HTTP " + r.status)));
      });
    });
  }
  function loadPdfLib() {
    if (window.PDFLib) return Promise.resolve(window.PDFLib);
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js";
      s.onload = function () { res(window.PDFLib); };
      s.onerror = function () { rej(new Error("preview তৈরি করা যায়নি (pdf-lib লোড হয়নি)")); };
      document.head.appendChild(s);
    });
  }
  function makePreview(file, pages) {
    return loadPdfLib().then(function (PDFLib) {
      return file.arrayBuffer().then(function (buf) {
        return PDFLib.PDFDocument.load(buf, { ignoreEncryption: true });
      }).then(function (src) {
        return PDFLib.PDFDocument.create().then(function (out) {
          var n = Math.min(pages, src.getPageCount());
          var idx = [];
          for (var i = 0; i < n; i++) idx.push(i);
          return out.copyPages(src, idx).then(function (copied) {
            copied.forEach(function (p) { out.addPage(p); });
            return out.save();
          });
        });
      });
    });
  }

  document.addEventListener("submit", function (ev) {
    if (ev.target !== form) return;
    var format = el("baBookFormat").value;
    if (format === "print") return;
    ev.preventDefault(); ev.stopPropagation();
    var msg = el("baEbookMsg");
    var title = el("baNewTitle").value.trim();
    var list = Number(el("baNewListPrice").value);
    var sale = Number(el("baNewSalePrice").value);
    var slug = slugify(el("baNewSlug").value || title);
    var file = el("baEbookPdf").files && el("baEbookPdf").files[0];
    var access = el("baEbookAccess").value;
    if (!title || (access !== "account" && !(list > 0))) {
      msg.textContent = "নাম ও আসল দাম দিন।"; return; }
    if (!token()) { msg.textContent = "অ্যাডমিন লগইন নেই।"; return; }
    if (format === "ebook" && !file) { msg.textContent = "PDF ফাইল বেছে নিন।"; return; }
    if (file && file.type !== "application/pdf") { msg.textContent = "শুধু PDF দেওয়া যাবে।"; return; }
    var pages = Math.min(20, Math.max(1, Number(el("baPreviewPages").value) || 7));
    msg.textContent = "আপলোড হচ্ছে…";
    var jobs = Promise.resolve();
    if (format === "ebook") {
      jobs = upload("full", slug, file)
        .then(function () {
          msg.textContent = "প্রিভিউ তৈরি হচ্ছে…";
          return makePreview(file, pages);
        })
        .then(function (bytes) {
          return upload("preview", slug,
            new Blob([bytes], { type: "application/pdf" }));
        });
    }
    jobs.then(function () {
      var payload = {
        slug: slug, title: title,
        author: el("baNewAuthor").value.trim() || null,
        author_id: (el("baAuthorId") && el("baAuthorId").value) || null,
        cover_url: el("baNewCover").value.trim() || null,
        price: list, list_price: list,
        discount_price: sale > 0 && sale < list ? sale : null,
        stock: 9999, copy_type: "new",
        status: el("baNewStatus").value,
        is_active: el("baNewStatus").value === "available",
        format: format,
        series_slug: el("baSeriesSlug").value.trim() || null,
        series_title: el("baSeriesTitle").value.trim() || null,
        volume_no: Number(el("baVolumeNo").value) || null,
        ebook_path: format === "ebook" ? "full/" + slug + ".pdf" : null,
        preview_path: format === "ebook" ? "preview/" + slug + ".pdf" : null,
        preview_pages: pages,
        ebook_access: access,
        ebook_allow_download: el("baEbookAllowDownload").checked
      };
      return fetch(URL_ + "/rest/v1/books", {
        method: "POST",
        headers: { apikey: KEY, Authorization: "Bearer " + token(),
          "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(payload)
      }).then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
          if (!r.ok) throw new Error((j && (j.message || j.hint)) || t.slice(0, 200) ||
            ("HTTP " + r.status + " — SQL 26 চালানো হয়েছে কিনা দেখুন"));
          return j;
        });
      });
    }).then(function (rows) {
      msg.textContent = "পেইড ই-বুক যোগ হয়েছে: " + (rows && rows[0] && rows[0].title) +
        " · শপ লিংক: /shop/" + slug + "/";
    }).catch(function (e) {
      msg.textContent = "হয়নি: " + e.message;
    });
  }, true);
})();
