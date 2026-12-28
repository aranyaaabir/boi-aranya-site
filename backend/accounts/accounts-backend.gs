/***************************************************************/
/*  Boi Aranya — Reader Accounts backend (STANDALONE project)  */
/*                                                             */
/*  This is a completely separate Apps Script project from     */
/*  the Book Search API. It has its own spreadsheet, its own   */
/*  script properties and its own deployment. Do not paste     */
/*  Book Search API code in here, and do not paste this into   */
/*  the Book Search API project.                               */
/*                                                             */
/*  Deploy: Deploy > New deployment > Web app                  */
/*    Execute as: Me                                           */
/*    Who has access: Anyone                                   */
/*  Then put the web app URL + the OAuth client id into the    */
/*  site's index.html (BOI_ACCOUNTS_ENDPOINT /                 */
/*  BOI_OAUTH_CLIENT_ID) and into baAcct_CLIENT_ID below.     */
/*                                                             */
/*  Run baAcct_setup() once from the editor before deploying   */
/*  (it creates the "Boi Aranya Accounts" spreadsheet).        */
/***************************************************************/

/* ==================== CONFIG — edit these ==================== */
var baAcct_CLIENT_ID = "164645126107-fllh192c4hq08usridlhro7n1dqnirhn.apps.googleusercontent.com";      // Google OAuth 2.0 Web client id used by the site's sign-in button
var baAcct_SPREADSHEET_NAME = "Boi Aranya Accounts"; // storage spreadsheet (created by baAcct_setup if missing)
var baAcct_USERS_TAB = "users";                      // sheet tab: email | dataJSON | updatedAt
var baAcct_PROP_SHEET_ID = "BA_ACCT_SHEET_ID";       // script property holding the spreadsheet id
var baAcct_OWNER_EMAIL_ = "aranyaaabir@gmail.com";     // the ONLY account that may change the download block list
var baAcct_PROP_BLOCKED_ = "DOWNLOAD_BLOCKED";         // script property: JSON array of blocked book tokens
var baAcct_BLOCKED_CAP_ = 1000;                       // max blocked books
/* ================== end CONFIG ============================== */

/* Public mail must always come from the official mailbox. MailApp
   would show this script owner's personal address in From, so route
   through Brevo instead. Set Script Properties MAIL_API_URL and
   MAIL_API_KEY (same values as Cloudflare Pages env; never in code).
   No MailApp fallback: if Brevo is not configured, fail closed
   rather than leak the personal address. */
var baAcct_OFFICIAL_MAIL_ = "boiaranyabd@gmail.com";
function baAcct_sendOfficialMail_(to, subject, body) {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty("MAIL_API_URL");
  var key = props.getProperty("MAIL_API_KEY");
  if (!url || !key || !to) throw new Error("official mail not configured");
  var res = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    headers: { "api-key": key, "Accept": "application/json" },
    payload: JSON.stringify({
      sender: { name: "Boi Aranya", email: baAcct_OFFICIAL_MAIL_ },
      replyTo: { name: "Boi Aranya", email: baAcct_OFFICIAL_MAIL_ },
      to: [{ email: to }],
      subject: subject,
      textContent: body
    }),
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code < 200 || code >= 300) throw new Error("official mail failed " + code);
  return true;
}

/* Note: doGet / doPost are the fixed entry-point names Apps Script
   requires for web apps, so they cannot carry the baAcct_ prefix.
   Every other function in this file is prefixed baAcct_. */

function doGet(e) {
  return baAcct_json_({ ok: true, service: "Boi Aranya Accounts" });
}

function doPost(e) {
  try {
    var body = baAcct_parseBody_(e);
    var action = String(body.action || "");
    if (action === "getState") return baAcct_actionGetState_(body);
    if (action === "savePosition") return baAcct_actionSavePosition_(body);
    if (action === "saveShelf") return baAcct_actionSaveShelf_(body);
    if (action === "saveMarks") return baAcct_actionSaveMarks_(body);
    if (action === "saveDob") return baAcct_actionSaveDob_(body);
    if (action === "getBlocked") return baAcct_actionGetBlocked_();
    if (action === "setBlocked") return baAcct_actionSetBlocked_(body);
    return baAcct_json_({ ok: false, error: "bad_action" });
  } catch (err) {
    return baAcct_json_({ ok: false, error: "server", detail: String(err && err.message || err) });
  }
}

/* ------------------------- actions ------------------------- */

function baAcct_actionGetState_(body) {
  var who = baAcct_verifyToken_(body.idToken);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  var sheet = baAcct_getUsersSheet_();
  var rec = baAcct_readUser_(sheet, who.email);
  return baAcct_json_({ ok: true, email: who.email, data: rec ? rec.data : baAcct_emptyData_() });
}

function baAcct_actionSavePosition_(body) {
  var who = baAcct_verifyToken_(body.idToken);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  var token = String(body.bookToken || "");
  var pos = body.position || {};
  var page = parseInt(pos.page, 10);
  if (!token || isNaN(page) || page < 0) return baAcct_json_({ ok: false, error: "bad_position" });
  var entry = {
    page: page,
    pages: Math.max(0, parseInt(pos.pages, 10) || 0),
    title: String(pos.title || "").slice(0, 300),
    updated: new Date().toISOString()
  };
  return baAcct_withLock_(function () {
    var sheet = baAcct_getUsersSheet_();
    var rec = baAcct_readUser_(sheet, who.email);
    var data = rec ? rec.data : baAcct_emptyData_();
    if (!data.positions || typeof data.positions !== "object") data.positions = {};
    data.positions[token] = entry;
    baAcct_writeUser_(sheet, who.email, data, rec ? rec.row : 0);
    return baAcct_json_({ ok: true });
  });
}

function baAcct_actionSaveShelf_(body) {
  var who = baAcct_verifyToken_(body.idToken);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  var shelfIn = (body.shelf && typeof body.shelf === "object") ? body.shelf : {};
  var shelf = {};
  Object.keys(shelfIn).forEach(function (k) {
    var v = shelfIn[k];
    if (v === "want" || v === "read") shelf[k] = v;
  });
  return baAcct_withLock_(function () {
    var sheet = baAcct_getUsersSheet_();
    var rec = baAcct_readUser_(sheet, who.email);
    var data = rec ? rec.data : baAcct_emptyData_();
    data.shelf = shelf; // wholesale replace, per API contract
    baAcct_writeUser_(sheet, who.email, data, rec ? rec.row : 0);
    return baAcct_json_({ ok: true });
  });
}

/* Reader marks: quote highlights + bookmarks, stored as
   data.marks = { bookToken: [ {id, kind, text, page, color, ts,
   title} ] }. Mirrors saveShelf: the client sends its whole merged
   map and it replaces the stored one. Sanitized hard here (kind,
   color whitelist, length caps, 200 marks per reader total, newest
   kept) so a bad client cannot bloat the sheet. */
var baAcct_MARK_COLORS_ = ["#ffd54a", "#a5d6a7", "#f8bbd0"];
var baAcct_MARKS_CAP_ = 200;

function baAcct_actionSaveMarks_(body) {
  var who = baAcct_verifyToken_(body.idToken);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  var marks = baAcct_sanitizeMarks_(body.marks);
  return baAcct_withLock_(function () {
    var sheet = baAcct_getUsersSheet_();
    var rec = baAcct_readUser_(sheet, who.email);
    var data = rec ? rec.data : baAcct_emptyData_();
    data.marks = marks; // wholesale replace, per API contract
    baAcct_writeUser_(sheet, who.email, data, rec ? rec.row : 0);
    return baAcct_json_({ ok: true });
  });
}

function baAcct_sanitizeMarks_(marksIn) {
  var out = {};
  if (!marksIn || typeof marksIn !== "object") return out;
  var all = [];
  Object.keys(marksIn).forEach(function (token) {
    var list = marksIn[token];
    if (!Array.isArray(list)) return;
    list.forEach(function (m) {
      if (!m || typeof m !== "object") return;
      var id = String(m.id || "").slice(0, 64);
      var text = String(m.text || "").slice(0, 600);
      if (!id || !text) return;
      if (m.kind !== "hl" && m.kind !== "bm") return;
      var color = String(m.color || "");
      if (baAcct_MARK_COLORS_.indexOf(color) < 0) color = baAcct_MARK_COLORS_[0];
      var page = parseInt(m.page, 10);
      var clean = {
        id: id,
        kind: m.kind,
        text: text,
        page: isNaN(page) || page < 0 ? 0 : page,
        color: color,
        ts: Number(m.ts) || 0,
        title: String(m.title || "").slice(0, 300)
      };
      all.push({ token: String(token).slice(0, 512), mark: clean });
    });
  });
  // Bound storage: keep only the newest baAcct_MARKS_CAP_ marks.
  all.sort(function (a, b) { return a.mark.ts - b.mark.ts; });
  if (all.length > baAcct_MARKS_CAP_) all = all.slice(all.length - baAcct_MARKS_CAP_);
  all.forEach(function (r) {
    if (!out[r.token]) out[r.token] = [];
    out[r.token].push(r.mark);
  });
  return out;
}

/* The reader's date of birth — optional, entered by the reader
   themselves in the profile menu (Google sign-in does not provide
   it). Stored as data.dob = "YYYY-MM-DD". Used only to send a
   birthday wish mail (see baAcct_birthdayCheck_). */
function baAcct_actionSaveDob_(body) {
  var who = baAcct_verifyToken_(body.idToken);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  var dob = String(body.dob || "");
  if (dob !== "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return baAcct_json_({ ok: false, error: "bad_dob" });
    var yr = parseInt(dob.slice(0, 4), 10);
    var nowYr = parseInt(Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy"), 10);
    if (isNaN(yr) || yr < 1900 || yr > nowYr) return baAcct_json_({ ok: false, error: "bad_dob" });
  }
  return baAcct_withLock_(function () {
    var sheet = baAcct_getUsersSheet_();
    var rec = baAcct_readUser_(sheet, who.email);
    var data = rec ? rec.data : baAcct_emptyData_();
    if (dob) data.dob = dob; else delete data.dob;
    baAcct_writeUser_(sheet, who.email, data, rec ? rec.row : 0);
    return baAcct_json_({ ok: true, dob: data.dob || "" });
  });
}

/* ------------------------- auth ------------------------- */

/* Download block list (owner admin dashboard, 2026-12-07).
   getBlocked is a PUBLIC read — every visitor's page needs the list
   to hide download buttons. setBlocked is OWNER-ONLY: the Google ID
   token must verify AND the email must be exactly the owner address;
   anything else is rejected before any write. Stored as a JSON array
   of book tokens in a Script Property, so it survives redeploys and
   needs no sheet. */
function baAcct_readBlocked_() {
  var out = [];
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(baAcct_PROP_BLOCKED_);
    var parsed = JSON.parse(raw || "[]");
    if (Array.isArray(parsed)) {
      parsed.forEach(function (tk) {
        var s = String(tk || "").slice(0, 512);
        if (s && out.indexOf(s) < 0) out.push(s);
      });
    }
  } catch (err) { /* unreadable property -> treat as empty */ }
  return out.slice(0, baAcct_BLOCKED_CAP_);
}

function baAcct_actionGetBlocked_() {
  return baAcct_json_({ ok: true, blocked: baAcct_readBlocked_() });
}

function baAcct_actionSetBlocked_(body) {
  var who = baAcct_verifyToken_(body.idToken);
  if (!who || who.email !== baAcct_OWNER_EMAIL_) return baAcct_json_({ ok: false, error: "forbidden" });
  var token = String(body.token || "").slice(0, 512);
  if (!token) return baAcct_json_({ ok: false, error: "bad_token" });
  var blocked = body.blocked === true;
  return baAcct_withLock_(function () {
    var list = baAcct_readBlocked_();
    var at = list.indexOf(token);
    if (blocked && at < 0) list.push(token);
    if (!blocked && at >= 0) list.splice(at, 1);
    PropertiesService.getScriptProperties().setProperty(baAcct_PROP_BLOCKED_, JSON.stringify(list.slice(0, baAcct_BLOCKED_CAP_)));
    return baAcct_json_({ ok: true, blocked: list });
  });
}

/* Verify a Google ID token via Google's tokeninfo endpoint.
   Returns { email } on success, null on any failure. */
function baAcct_verifyToken_(idToken) {
  try {
    if (!idToken || typeof idToken !== "string") return null;
    var info = baAcct_tokenInfo_(idToken);
    if (!info || !info.email) return null;
    if (String(info.aud) !== String(baAcct_CLIENT_ID)) return null;
    if (String(info.email_verified) !== "true") return null;
    if (info.iss !== "accounts.google.com" && info.iss !== "https://accounts.google.com") return null;
    return { email: String(info.email).toLowerCase() };
  } catch (err) {
    return null;
  }
}

/* tokeninfo fetch with ONE retry. The endpoint occasionally answers
   a transient error for a perfectly good token; with a single attempt
   that surfaced as a random { error: "auth" } and a failed save for a
   signed-in reader (the intermittent save failure of 2026-12-06). A
   genuinely bad token fails both attempts, so nothing is weakened. */
function baAcct_tokenInfo_(idToken) {
  var url = "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(idToken);
  for (var attempt = 0; attempt < 2; attempt++) {
    try {
      var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (res.getResponseCode() === 200) return JSON.parse(res.getContentText());
    } catch (err) { /* transient fetch/parse failure -> use the retry */ }
    if (attempt === 0) Utilities.sleep(400);
  }
  return null;
}

/* ------------------------- storage ------------------------- */

function baAcct_emptyData_() {
  return { positions: {}, shelf: {}, marks: {} };
}

/* Run once from the editor: creates the spreadsheet + users tab if
   they do not exist yet and remembers the spreadsheet id. */
function baAcct_setup() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(baAcct_PROP_SHEET_ID);
  var ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (err) { ss = null; }
  }
  if (!ss) {
    // NOTE: the Apps Script PROJECT itself is also named
    // "Boi Aranya Accounts" — skip anything that is not a spreadsheet.
    var it = DriveApp.getFilesByName(baAcct_SPREADSHEET_NAME);
    while (it.hasNext()) {
      var f = it.next();
      if (f.getMimeType() === "application/vnd.google-apps.spreadsheet") { ss = SpreadsheetApp.open(f); break; }
    }
  }
  if (!ss) ss = SpreadsheetApp.create(baAcct_SPREADSHEET_NAME);
  props.setProperty(baAcct_PROP_SHEET_ID, ss.getId());
  baAcct_ensureUsersTab_(ss);
  return ss.getId();
}

function baAcct_getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(baAcct_PROP_SHEET_ID);
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (err) { /* fall through to setup */ }
  }
  var newId = baAcct_setup();
  return SpreadsheetApp.openById(newId);
}

function baAcct_ensureUsersTab_(ss) {
  var sheet = ss.getSheetByName(baAcct_USERS_TAB);
  if (!sheet) {
    sheet = ss.insertSheet(baAcct_USERS_TAB);
    sheet.getRange(1, 1, 1, 3).setValues([["email", "dataJSON", "updatedAt"]]);
  }
  return sheet;
}

function baAcct_getUsersSheet_() {
  return baAcct_ensureUsersTab_(baAcct_getSpreadsheet_());
}

/* Returns { row: <1-based sheet row>, data: <parsed dataJSON> } or null. */
function baAcct_readUser_(sheet, email) {
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var rows = sheet.getRange(2, 1, last - 1, 2).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).toLowerCase() === email) {
      var data = baAcct_emptyData_();
      try {
        var parsed = JSON.parse(rows[i][1] || "{}");
        if (parsed && typeof parsed === "object") {
          if (parsed.positions && typeof parsed.positions === "object") data.positions = parsed.positions;
          if (parsed.shelf && typeof parsed.shelf === "object") data.shelf = parsed.shelf;
          if (parsed.marks && typeof parsed.marks === "object") data.marks = parsed.marks;
          if (typeof parsed.dob === "string") data.dob = parsed.dob;
          if (parsed.lastBdayMail) data.lastBdayMail = parsed.lastBdayMail;
        }
      } catch (err) { /* corrupted row -> treat as empty state */ }
      return { row: i + 2, data: data };
    }
  }
  return null;
}

/* row > 0 updates that row; row = 0 appends a new one. */
function baAcct_writeUser_(sheet, email, data, row) {
  var values = [[email, JSON.stringify(data), new Date().toISOString()]];
  if (row > 0) sheet.getRange(row, 1, 1, 3).setValues(values);
  else sheet.appendRow(values[0]);
}

/* ------------------------- helpers ------------------------- */

function baAcct_withLock_(fn) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000); // was 10000: brief contention between a reader's own devices (position/shelf/marks saves) could outlast 10s and fail a save as "busy"
  } catch (err) {
    return baAcct_json_({ ok: false, error: "busy" });
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function baAcct_parseBody_(e) {
  if (!e || !e.postData || !e.postData.contents) return {};
  try { return JSON.parse(e.postData.contents) || {}; } catch (err) { return {}; }
}

function baAcct_json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------- birthdays ------------------------- */

/* Run baAcct_installBirthdayTrigger() ONCE from the editor: it sets
   baAcct_birthdayCheck_ to run every 6 hours. The check compares
   month+day in the Asia/Dhaka timezone and sends at most one wish
   mail per reader per year (data.lastBdayMail guards duplicates),
   so the 6-hour cadence is safe whatever the script timezone is. */
function baAcct_installBirthdayTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === "baAcct_birthdayCheck_") ScriptApp.deleteTrigger(triggers[i]);
  }
  ScriptApp.newTrigger("baAcct_birthdayCheck_").timeBased().everyHours(6).create();
}

function baAcct_birthdayCheck_() {
  var todayMD = Utilities.formatDate(new Date(), "Asia/Dhaka", "MM-dd");
  var year = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy");
  var sheet = baAcct_getUsersSheet_();
  var last = sheet.getLastRow();
  if (last < 2) return;
  var rows = sheet.getRange(2, 1, last - 1, 3).getValues();
  for (var i = 0; i < rows.length; i++) {
    var email = String(rows[i][0] || "").toLowerCase();
    if (!email) continue;
    var data = null;
    try { data = JSON.parse(rows[i][1] || "{}"); } catch (err) { data = null; }
    if (!data || typeof data.dob !== "string") continue;
    if (data.dob.slice(5) !== todayMD) continue;
    if (String(data.lastBdayMail || "") === year) continue;
    try {
      baAcct_sendOfficialMail_(email, "শুভ জন্মদিন! — বই অরণ্য", baAcct_birthdayMailBody_());
      data.lastBdayMail = year;
      sheet.getRange(i + 2, 2).setValue(JSON.stringify(data));
      sheet.getRange(i + 2, 3).setValue(new Date().toISOString());
    } catch (err) { /* one failed mail must not stop the rest */ }
  }
}

function baAcct_birthdayMailBody_() {
  return "আসসালামু আলাইকুম,\n\n"
    + "আজ আপনার জন্মদিন। বই অরণ্যের পক্ষ থেকে আপনাকে জানাই আন্তরিক শুভেচ্ছা, শুভ জন্মদিন!\n\n"
    + "নতুন বছরটা হোক বইয়ে ভরা, পছন্দের গল্পে ভরা। আজকের দিনে নিজের জন্য একটা ভালো বই তুলে নিন, আমাদের সংগ্রহে ৪,০০০-এর বেশি বই আপনার জন্য সাজানো আছে:\n"
    + "https://boi-aranya.pages.dev\n\n"
    + "আমাদের Facebook Page-এ নতুন বইয়ের খবর সবার আগে পাবেন। Page-টি follow করে পাশে থাকবেন। আপনার একটা follow আমাদের আরও এগিয়ে যেতে সাহায্য করে, অনুপ্রেরণা যোগায়।\n"
    + "https://www.facebook.com/profile.php?id=61597190281410\n\n"
    + "ভালো থাকবেন, পড়তে থাকবেন।\n"
    + "— বই অরণ্য";
}