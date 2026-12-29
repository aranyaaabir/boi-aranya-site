/* Admin bulk book import: CSV paste/upload, preview, sequential insert. */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) { root.BaBulkImport = api; if (root.document) api.init(root.document); }
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  var COLUMNS = ["title","author","subtitle","translator","publisher","isbn","list_price","sale_price","stock","copy_type","cover_url"];
  var TEMPLATE = COLUMNS.join(",") + "\n" +
    '"Rich Dad Poor Dad","Robert T. Kiyosaki",,,,9781612680194,300,240,5,new,\n' +
    '"সালাত","শাইখ আহমাদ মূসা জিবরীল","নবীজির শেষ আদেশ","শাফায়াত উল্লাহ","সত্যয়ন প্রকাশন",978-984-99080-1-2,১২৫,১১৩,১,new,/assets/covers/cover-salat.jpg\n';

  function asciiDigits(v) {
    return String(v == null ? "" : v).replace(/[০-৯]/g, function (d) { return "০১২৩৪৫৬৭৮৯".indexOf(d); });
  }
  function parseCsv(text) {
    var rows = [], row = [], field = "", quoted = false, s = String(text || "").replace(/^\uFEFF/, "");
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (quoted) {
        if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
        else field += c;
      } else if (c === '"') quoted = true;
      else if (c === ",") { row.push(field); field = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && s[i + 1] === "\n") i++;
        row.push(field); field = "";
        if (row.some(function (x) { return String(x).trim() !== ""; })) rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field);
    if (row.some(function (x) { return String(x).trim() !== ""; })) rows.push(row);
    if (!rows.length) return { headers: [], records: [] };
    var headers = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var records = rows.slice(1).map(function (r) {
      var o = {};
      headers.forEach(function (h, j) { o[h] = r[j] == null ? "" : String(r[j]).trim(); });
      return o;
    });
    return { headers: headers, records: records };
  }
  function baTranslit(t){var C={"ক":"k","খ":"kh","গ":"g","ঘ":"gh","ঙ":"ng","চ":"ch","ছ":"chh","জ":"j","ঝ":"jh","ঞ":"n","ট":"t","ঠ":"th","ড":"d","ঢ":"dh","ণ":"n","ত":"t","থ":"th","দ":"d","ধ":"dh","ন":"n","প":"p","ফ":"f","ব":"b","ভ":"bh","ম":"m","য":"j","র":"r","ল":"l","শ":"sh","ষ":"sh","স":"s","হ":"h","ৎ":"t"},V={"অ":"o","আ":"a","ই":"i","ঈ":"i","উ":"u","ঊ":"u","ঋ":"ri","এ":"e","ঐ":"oi","ও":"o","ঔ":"ou"},S={"া":"a","ি":"i","ী":"i","ু":"u","ূ":"u","ৃ":"ri","ে":"e","ৈ":"oi","ো":"o","ৌ":"ou","ং":"ng","ঃ":"h","ঁ":""},D={"০":"0","১":"1","২":"2","৩":"3","৪":"4","৫":"5","৬":"6","৭":"7","৮":"8","৯":"9"};var s=String(t||"").normalize("NFC"),out="";for(var i=0;i<s.length;i++){var c=s[i];if(c==="়"){out=out.replace(/j$/,"y").replace(/d$/,"r");continue;}if(D[c])out+=D[c];else if(V[c])out+=V[c];else if(S[c]!==undefined)out+=S[c];else if(c==="্"){}else if(C[c]){out+=C[c];if(C[s[i+1]])out+="o";}else out+=c.toLowerCase();}return out.replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,80).replace(/-+$/,"");}
  function slugify(title, author) {
    var base = baTranslit(title);
    if (!base) {
      var src = String(title || "") + "|" + String(author || ""), h = 5381;
      for (var i = 0; i < src.length; i++) h = ((h * 33) ^ src.charCodeAt(i)) >>> 0;
      base = "book-" + h.toString(36);
    }
    return base.slice(0, 110).replace(/-+$/, "");
  }
  function num(v) {
    var t = asciiDigits(v).replace(/[৳,\s]/g, "");
    return t === "" ? NaN : Number(t);
  }
  function validateRows(records, existing) {
    existing = existing || [];
    var usedSlug = {}, seenTitle = {};
    existing.forEach(function (b) {
      if (b.slug) usedSlug[b.slug] = 1;
      if (b.title) seenTitle[String(b.title).trim().toLowerCase() + "|" + String(b.author || "").trim().toLowerCase()] = 1;
    });
    return records.map(function (r, idx) {
      var errors = [], warnings = [];
      var title = String(r.title || "").trim(), author = String(r.author || "").trim();
      var list = num(r.list_price), sale = String(r.sale_price || "").trim() === "" ? list : num(r.sale_price);
      var stock = String(r.stock || "").trim() === "" ? 1 : num(r.stock);
      var copy = String(r.copy_type || "new").trim().toLowerCase() || "new";
      var cover = String(r.cover_url || "").trim();
      if (!title) errors.push("title নেই");
      if (!isFinite(list) || list < 0) errors.push("list_price ঠিক নয়");
      if (!isFinite(sale) || sale < 0 || (isFinite(list) && sale > list)) errors.push("sale_price ঠিক নয়");
      if (!isFinite(stock) || stock < 0 || Math.floor(stock) !== stock) errors.push("stock ঠিক নয়");
      if (copy !== "new" && copy !== "used") errors.push("copy_type new/used হতে হবে");
      if (cover && !(/^https:\/\//i.test(cover) || /^\/assets\/covers\//.test(cover))) errors.push("cover_url https বা /assets/covers/ হতে হবে");
      var slug = slugify(title, author), baseSlug = slug, n = 2;
      if (usedSlug[slug]) warnings.push("slug আগে আছে, নতুন slug দেওয়া হলো");
      while (usedSlug[slug]) slug = baseSlug + "-" + (n++);
      usedSlug[slug] = 1;
      var tk = title.toLowerCase() + "|" + author.toLowerCase();
      if (title && seenTitle[tk]) warnings.push("একই title+author আগে আছে");
      seenTitle[tk] = 1;
      return { line: idx + 2, errors: errors, warnings: warnings, payload: {
        slug: slug, title: title, subtitle: String(r.subtitle || "").trim() || null,
        author: author || null, translator: String(r.translator || "").trim() || null,
        publisher: String(r.publisher || "").trim() || null,
        isbn: String(r.isbn || "").trim() || null,
        price: list, list_price: list, discount_price: sale,
        stock: stock, copy_type: copy, status: "available", cover_url: cover || null
      } };
    });
  }

  function init(doc) {
    var panel = doc.querySelector('[data-panel="add-stock"]') || doc.querySelector('[data-panel="books"]');
    if (!panel || doc.getElementById("baBulkImport")) return;
    var URL_ = "https://abupzbefkpcwziiponql.supabase.co";
    var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
    function token() { try { var s = JSON.parse(localStorage.getItem("ba_admin_session") || "null"); return s && s.access_token; } catch (e) { return null; } }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
    var box = doc.createElement("section");
    box.id = "baBulkImport";
    box.innerHTML = "<h3>একসাথে অনেক বই যোগ করুন (CSV)</h3>" +
      "<p>Columns: " + COLUMNS.join(", ") + "</p>" +
      '<button type="button" id="baBulkTemplate">CSV template download</button> ' +
      '<label>CSV file <input type="file" id="baBulkFile" accept=".csv,text/csv"></label>' +
      '<label>অথবা CSV paste করুন<textarea id="baBulkText" rows="6" style="width:100%"></textarea></label>' +
      '<button type="button" id="baBulkPreview">Preview দেখুন</button> ' +
      '<button type="button" id="baBulkInsert" disabled>Valid বইগুলো যোগ করুন</button>' +
      '<p id="baBulkMsg" aria-live="polite"></p><div id="baBulkTable"></div><div id="baBulkReport"></div>';
    panel.appendChild(box);
    var rows = [];
    function el(id) { return doc.getElementById(id); }
    el("baBulkTemplate").addEventListener("click", function () {
      var a = doc.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\uFEFF" + TEMPLATE], { type: "text/csv;charset=utf-8" }));
      a.download = "boi-aranya-books-template.csv"; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
    el("baBulkFile").addEventListener("change", function () {
      var f = el("baBulkFile").files[0]; if (!f) return;
      f.text().then(function (t) { el("baBulkText").value = t; preview(); });
    });
    function existingBooks() {
      if (!token()) return Promise.resolve([]);
      return fetch(URL_ + "/rest/v1/books?select=slug,title,author", {
        headers: { apikey: KEY, Authorization: "Bearer " + token() }
      }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
    }
    function preview() {
      var parsed = parseCsv(el("baBulkText").value);
      if (!parsed.records.length) { el("baBulkMsg").textContent = "CSV তে বইয়ের row নেই।"; return; }
      existingBooks().then(function (existing) {
        rows = validateRows(parsed.records, existing);
        var valid = rows.filter(function (r) { return !r.errors.length; }).length;
        el("baBulkMsg").textContent = rows.length + "টি row, valid " + valid + "টি, error " + (rows.length - valid) + "টি।";
        el("baBulkInsert").disabled = !valid;
        el("baBulkTable").innerHTML = "<table><thead><tr><th>Line</th><th>Title</th><th>Slug</th><th>দাম</th><th>Stock</th><th>ধরন</th><th>Error/Warning</th></tr></thead><tbody>" +
          rows.map(function (r) {
            return "<tr><td>" + r.line + "</td><td>" + esc(r.payload.title) + "</td><td>" + esc(r.payload.slug) +
              "</td><td>" + esc(r.payload.list_price) + "→" + esc(r.payload.discount_price) + "</td><td>" + esc(r.payload.stock) +
              "</td><td>" + esc(r.payload.copy_type) + "</td><td>" + esc(r.errors.concat(r.warnings).join("; ")) + "</td></tr>";
          }).join("") + "</tbody></table>";
      });
    }
    el("baBulkPreview").addEventListener("click", preview);
    el("baBulkInsert").addEventListener("click", function () {
      if (!token()) { el("baBulkMsg").textContent = "অ্যাডমিন লগইন নেই।"; return; }
      var valid = rows.filter(function (r) { return !r.errors.length; });
      if (!valid.length) return;
      el("baBulkInsert").disabled = true;
      var done = 0, ok = 0, fails = [];
      function next() {
        if (done >= valid.length) {
          el("baBulkMsg").textContent = "শেষ: সফল " + ok + "/" + valid.length + ", ব্যর্থ " + fails.length + "।";
          el("baBulkReport").innerHTML = fails.length
            ? "<ul>" + fails.map(function (f) { return "<li>Line " + f.line + " " + esc(f.title) + ": " + esc(f.error) + "</li>"; }).join("") + "</ul>"
            : "<p>সব valid বই যোগ হয়েছে। তালিকা দেখতে page reload করুন।</p>";
          return;
        }
        var r = valid[done];
        el("baBulkMsg").textContent = "যোগ হচ্ছে " + (done + 1) + "/" + valid.length + ": " + r.payload.title;
        fetch(URL_ + "/rest/v1/books", { method: "POST",
          headers: { apikey: KEY, Authorization: "Bearer " + token(), "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify(r.payload) })
          .then(function (res) { return res.text().then(function (t) {
            var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) {}
            if (!res.ok || !j || !j.length) throw new Error((j && (j.message || j.hint || j.details)) || ("HTTP " + res.status));
            ok++;
          }); })
          .catch(function (e) { fails.push({ line: r.line, title: r.payload.title, error: e.message }); })
          .then(function () { done++; next(); });
      }
      next();
    });
  }
  return { COLUMNS: COLUMNS, TEMPLATE: TEMPLATE, parseCsv: parseCsv, slugify: slugify, validateRows: validateRows, init: init };
});
