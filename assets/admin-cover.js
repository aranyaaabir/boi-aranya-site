/* Boi Aranya admin cover upload.
   Staff-only: requires a Supabase Auth access token whose profiles.role is
   admin or salesman. Uploads to Storage bucket "covers", then saves the
   public URL to books.cover_url. No service-role key in browser. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BaAdminCover = api;
})(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  var SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
  var PUBLISHABLE_KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var BUCKET = "covers";
  var MAX_BYTES = 5 * 1024 * 1024;
  var TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  var STAFF_ROLES = { admin: true, salesman: true, inventory: true, super: true };
  var OWNER_EMAILS = { "itsmbillah@gmail.com": true, "aranyaaabir@gmail.com": true, "boiaranyabd@gmail.com": true };
  var META_FIELDS = ["subtitle", "publisher", "translator", "isbn"];

  function validateFile(file) {
    if (!file) return { ok: false, error: "কভার ছবি বেছে নিন।" };
    if (!TYPES[file.type]) return { ok: false, error: "শুধু JPG, PNG বা WebP ছবি দেওয়া যাবে।" };
    if (!file.size || file.size > MAX_BYTES) return { ok: false, error: "ছবি সর্বোচ্চ ৫ MB হতে পারবে।" };
    return { ok: true, ext: TYPES[file.type] };
  }
  function slugify(value) {
    return String(value || "book").toLowerCase().normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, 80) || "book";
  }
  function coverPath(slug, file, now) {
    var v = validateFile(file);
    if (!v.ok) throw new Error(v.error);
    return slugify(slug) + "/" + (now || Date.now()) + "-cover." + v.ext;
  }
  function publicUrl(path, base) {
    return (base || SUPABASE_URL) + "/storage/v1/object/public/" + BUCKET + "/" +
      String(path).split("/").map(encodeURIComponent).join("/");
  }
  function sessionToken(storage) {
    try {
      storage = storage || (typeof localStorage !== "undefined" ? localStorage : null);
      if (!storage) return "";
      for (var i = 0; i < storage.length; i++) {
        var key = storage.key(i);
        if (!(/^(sb-.*-auth-token|ba_admin_session)$/.test(key || ""))) continue;
        var raw = JSON.parse(storage.getItem(key) || "null");
        var token = raw && (raw.access_token || (raw.currentSession && raw.currentSession.access_token));
        if (token) return token;
      }
    } catch (e) {}
    return "";
  }
  function headers(token, extra) {
    var h = { apikey: PUBLISHABLE_KEY, Authorization: "Bearer " + token };
    Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  async function jsonOrThrow(res, label) {
    var text = await res.text();
    var data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) {}
    if (!res.ok) {
      var msg = (data && (data.message || data.error_description || data.error)) || text || res.status;
      var err = new Error(label + " ব্যর্থ: " + msg);
      err.status = res.status; err.data = data;
      throw err;
    }
    return data;
  }
  async function requireStaff(opts) {
    opts = opts || {};
    var token = opts.accessToken || sessionToken(opts.storage);
    if (!token) throw new Error("আগে অ্যাডমিন লগইন করুন।");
    var fetchFn = opts.fetch || fetch.bind(window);
    var base = opts.supabaseUrl || SUPABASE_URL;
    var user = await jsonOrThrow(await fetchFn("/api/auth/user", {
      headers: headers(token)
    }), "লগইন যাচাই");
    var rows = await jsonOrThrow(await fetchFn(
      base + "/rest/v1/profiles?select=role,is_super_admin&id=eq." + encodeURIComponent(user.id),
      { headers: headers(token) }), "স্টাফ যাচাই");
    var role = rows && rows[0] && rows[0].role;
    var isOwner = OWNER_EMAILS[String(user.email || "").toLowerCase()];
    if (!STAFF_ROLES[role] && !(rows && rows[0] && rows[0].is_super_admin) && !isOwner) throw new Error("শুধু admin বা salesman কভার আপলোড করতে পারবেন।");
    return { token: token, user: user, role: role, fetch: fetchFn, base: base };
  }
  async function uploadCover(file, slug, opts) {
    var staff = await requireStaff(opts);
    var path = coverPath(slug, file, opts && opts.now);
    await jsonOrThrow(await staff.fetch(
      staff.base + "/storage/v1/object/" + BUCKET + "/" + path.split("/").map(encodeURIComponent).join("/"),
      { method: "POST", headers: headers(staff.token, {
          "Content-Type": file.type, "x-upsert": "false", "cache-control": "31536000"
        }), body: file }), "কভার আপলোড");
    return { path: path, url: publicUrl(path, staff.base), role: staff.role };
  }
  function bookPayload(input, coverUrl, includeMeta) {
    var price = Number(input.price || input.list_price || 0);
    var sale = Number(input.discount_price || 0);
    var payload = {
      slug: slugify(input.slug || input.title),
      title: String(input.title || "").trim(),
      author: String(input.author || "").trim(),
      author_id: input.author_id || null,
      cover_url: coverUrl || input.cover_url || null,
      price: price, list_price: price,
      discount_price: sale || null,
      
      stock: Math.max(0, parseInt(input.stock || 0, 10) || 0),
      status: input.status || "available",
      copy_type: input.copy_type === "used" ? "used" : "new"
    };
    if (includeMeta) META_FIELDS.forEach(function (f) {
      payload[f] = String(input[f] || "").trim() || null;
    });
    return payload;
  }
  async function saveBook(input, coverUrl, opts) {
    var staff = await requireStaff(opts);
    var isEdit = !!(input && input.id);
    var url = staff.base + "/rest/v1/books" + (isEdit ? "?id=eq." + encodeURIComponent(input.id) : "");
    async function send(includeMeta) {
      return staff.fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: headers(staff.token, {
          "Content-Type": "application/json", Prefer: "return=representation"
        }),
        body: JSON.stringify(bookPayload(input, coverUrl, includeMeta))
      });
    }
    var res = await send(true);
    if (!res.ok) {
      var cloneText = "";
      try { cloneText = await res.clone().text(); } catch (e) {}
      if (/duplicate key|books_slug_key/i.test(cloneText)) { url = staff.base + "/rest/v1/books?slug=eq." + encodeURIComponent(bookPayload(input, coverUrl, true).slug); isEdit = true; res = await send(true); } else if (/author_id/.test(cloneText)) {
        var noAuthor = Object.assign({}, input); delete noAuthor.author_id;
        var retryA = await staff.fetch(url, { method: isEdit ? "PATCH" : "POST",
          headers: headers(staff.token, { "Content-Type": "application/json", Prefer: "return=representation" }),
          body: JSON.stringify(bookPayload(noAuthor, coverUrl, true)) });
        var rowsA = await jsonOrThrow(retryA, "বই সেভ");
        return { book: rowsA && rowsA[0], metaSaved: true,
          warning: "বই সেভ হয়েছে, লেখক link হয়নি। authors SQL migration চালান।" };
      } else if (/subtitle|publisher|translator|isbn|PGRST204|column/i.test(cloneText)) {
        var retry = await send(false);
        var rows = await jsonOrThrow(retry, "বই সেভ");
        return { book: rows && rows[0], metaSaved: false,
          warning: "বই সেভ হয়েছে, কিন্তু publisher/subtitle/translator/ISBN কলাম এখনো নেই। SQL migration চালান।" };
      }
    }
    var saved = await jsonOrThrow(res, "বই সেভ");
    return { book: saved && saved[0], metaSaved: true, warning: "" };
  }
  async function uploadAndSave(file, input, opts) {
    var coverUrl = input.cover_url || "";
    if (file) coverUrl = (await uploadCover(file, input.slug || input.title, opts)).url;
    return saveBook(input, coverUrl, opts);
  }
  function bindCoverInput(input, preview, msg) {
    if (!input) return;
    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      var v = validateFile(file);
      if (msg) msg.textContent = file && !v.ok ? v.error : "";
      if (!file || !v.ok) { if (preview) preview.hidden = true; return; }
      if (preview && typeof URL !== "undefined" && URL.createObjectURL) {
        preview.src = URL.createObjectURL(file);
        preview.hidden = false;
      }
    });
  }
  return {
    SUPABASE_URL: SUPABASE_URL, BUCKET: BUCKET, MAX_BYTES: MAX_BYTES,
    validateFile: validateFile, slugify: slugify, coverPath: coverPath,
    publicUrl: publicUrl, sessionToken: sessionToken, requireStaff: requireStaff,
    uploadCover: uploadCover, bookPayload: bookPayload, saveBook: saveBook,
    uploadAndSave: uploadAndSave, bindCoverInput: bindCoverInput
  };
});
