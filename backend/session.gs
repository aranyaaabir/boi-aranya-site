/**************************************************************/
/*  Boi Aranya — long-lived reader sessions (2026-12-23)      */
/*                                                            */
/*  Paste this as a NEW file (session.gs) in the SAME Apps    */
/*  Script project as accounts-backend.gs / book-requests.gs. */
/*  It reuses baAcct_getSpreadsheet_, baAcct_withLock_,       */
/*  baAcct_verifyToken_ and baAcct_json_ from that project.   */
/*                                                            */
/*  Why: the Google ID token lives ~1 hour and GSI silent     */
/*  renewal is often suppressed on mobile, so readers (and    */
/*  the admin) kept hitting "আবার সাইন ইন করুন" after leaving */
/*  the site. After a real Google sign-in the client calls    */
/*  action "sessionStart" and receives a 180-day session      */
/*  token. Only its SHA-256 hash is stored (SessionsV1 tab),  */
/*  so a leaked sheet does not leak usable tokens. The        */
/*  client rotates it (sessionRefresh) when older than 7      */
/*  days, which revokes the old token and resets the 180      */
/*  days, so an active reader effectively never expires.     */
/*  Explicit sign-out calls sessionRevoke.                    */
/*                                                            */
/*  Lost device / suspected leak: run                         */
/*    baSess_revokeAll_("reader@example.com")                 */
/*  once from the editor; every session of that account dies  */
/*  and the next visit needs a fresh Google sign-in.          */
/**************************************************************/

var BA_SESS_TAB_ = "SessionsV1";
var BA_SESS_DAYS_ = 180;
var BA_SESS_MAX_PER_USER_ = 10;   // devices; oldest revoked beyond this
var BA_SESS_ROTATE_GRACE_MS_ = 120 * 1000; // old token grace after rotation (other tabs)

/* ------------------------- dispatcher actions ------------------------- */
/* Add these three lines to doPost next to the other actions:
     if (action === "sessionStart") return baSess_actionStart_(body);
     if (action === "sessionRefresh") return baSess_actionRefresh_(body);
     if (action === "sessionRevoke") return baSess_actionRevoke_(body);
   And in EVERY action file (Code.gs, book-requests.gs, admin code)
   replace each call
     baAcct_verifyToken_(body.idToken)
   with
     baAcct_verifyAuth_(body)
   so a valid session token authenticates exactly like a fresh
   Google ID token (admin email checks downstream are unchanged).
   Do NOT replace the call inside baSess_actionStart_ below:
   starting a session must always prove a fresh Google sign-in. */

function baSess_actionStart_(body) {
  var who = baAcct_verifyToken_(body.idToken);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  var issued = baSess_issue_(who.email);
  if (!issued || !issued.token) return baAcct_json_({ ok: false, error: "busy" });
  return baAcct_json_({
    ok: true, email: who.email,
    sessionToken: issued.token, sessionExpiresAt: issued.expiresAt
  });
}

function baSess_actionRefresh_(body) {
  var who = baSess_verify_(body.sessionToken);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  baSess_revoke_(body.sessionToken, true); // rotated: short grace for other tabs
  var issued = baSess_issue_(who.email);
  if (!issued || !issued.token) return baAcct_json_({ ok: false, error: "busy" });
  return baAcct_json_({
    ok: true, email: who.email,
    sessionToken: issued.token, sessionExpiresAt: issued.expiresAt
  });
}

function baSess_actionRevoke_(body) {
  baSess_revoke_(body.sessionToken, false); // sign-out: dies immediately
  return baAcct_json_({ ok: true });
}

/* Authenticate a request body by session token and/or Google ID
   token. Returns { email } or null, same shape as
   baAcct_verifyToken_. If BOTH are present and valid but belong to
   different accounts (stale tab after an account switch), the fresh
   Google credential wins. An expired ID token next to a valid
   session token is fine: the session carries the call. */
function baAcct_verifyAuth_(body) {
  body = body || {};
  var bySession = body.sessionToken ? baSess_verify_(body.sessionToken) : null;
  var byId = body.idToken ? baAcct_verifyToken_(body.idToken) : null;
  if (byId && bySession && byId.email !== bySession.email) return byId;
  return bySession || byId;
}

/* ------------------------- token lifecycle ------------------------- */

function baSess_issue_(email) {
  email = String(email || "").toLowerCase();
  if (!email) return null;
  var result = baAcct_withLock_(function () {
    var sh = baSess_sheet_();
    var rows = baSess_rows_(sh);
    var now = Date.now();
    // Prune long-dead rows (bottom-up so row numbers stay valid).
    for (var i = rows.length - 1; i >= 0; i--) {
      if (rows[i].expiresAt < now - 30 * 86400000) sh.deleteRow(rows[i].row);
    }
    rows = baSess_rows_(sh);
    // Cap active sessions per reader: revoke the oldest beyond the cap.
    var active = rows.filter(function (r) {
      return r.email === email && !r.revokedAt && r.expiresAt > now;
    }).sort(function (a, b) { return a.createdAt - b.createdAt; });
    while (active.length >= BA_SESS_MAX_PER_USER_) {
      var old = active.shift();
      sh.getRange(old.row, 6).setValue(new Date(now).toISOString());
    }
    var token = baSess_newToken_();
    var expiresAt = now + BA_SESS_DAYS_ * 86400000;
    sh.appendRow([
      baSess_hash_(token), email,
      new Date(now).toISOString(), new Date(expiresAt).toISOString(),
      new Date(now).toISOString(), ""
    ]);
    return { token: token, expiresAt: expiresAt };
  });
  // baAcct_withLock_ returns a JSON busy response instead of the
  // callback value when the lock times out; that has no .token.
  return (result && result.token) ? result : null;
}

function baSess_verify_(token) {
  if (!token || typeof token !== "string" || token.length < 32) return null;
  var hash = baSess_hash_(token);
  var sh = baSess_sheet_();
  var rows = baSess_rows_(sh);
  var now = Date.now();
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (r.hash !== hash) continue;
    if (r.expiresAt <= now) return null;
    if (r.revokedAt) {
      // A just-rotated token stays valid for a 2-minute grace so a
      // second tab holding the old token does not bounce to sign-in
      // before the storage event hands it the new one. Sign-out
      // revocations carry no "rotated:" prefix and die at once.
      var m = /^rotated:(.+)$/.exec(r.revokedAt);
      if (!m || now - Date.parse(m[1]) > BA_SESS_ROTATE_GRACE_MS_) return null;
    }
    if (now - r.lastUsedAt > 86400000) {
      try { sh.getRange(r.row, 5).setValue(new Date(now).toISOString()); } catch (err) {}
    }
    return { email: r.email, expiresAt: r.expiresAt };
  }
  return null;
}

function baSess_revoke_(token, rotated) {
  if (!token || typeof token !== "string") return;
  var hash = baSess_hash_(token);
  baAcct_withLock_(function () {
    var sh = baSess_sheet_();
    var rows = baSess_rows_(sh);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].hash === hash && !rows[i].revokedAt) {
        sh.getRange(rows[i].row, 6).setValue(
          (rotated ? "rotated:" : "") + new Date().toISOString());
      }
    }
    return { ok: true };
  });
}

/* Run from the editor to kill every session of one account
   (lost phone, suspected leak, password change). */
function baSess_revokeAll_(email) {
  email = String(email || "").toLowerCase();
  var count = 0;
  baAcct_withLock_(function () {
    var sh = baSess_sheet_();
    var rows = baSess_rows_(sh);
    var now = new Date().toISOString();
    rows.forEach(function (r) {
      if (r.email === email && !r.revokedAt) {
        sh.getRange(r.row, 6).setValue(now);
        count++;
      }
    });
    return { ok: true };
  });
  return count;
}

/* ------------------------- storage helpers ------------------------- */

function baSess_sheet_() {
  var ss = baAcct_getSpreadsheet_();
  var sh = ss.getSheetByName(BA_SESS_TAB_);
  if (!sh) {
    sh = ss.insertSheet(BA_SESS_TAB_);
    sh.getRange(1, 1, 1, 6).setValues([[
      "tokenHash", "email", "createdAt", "expiresAt", "lastUsedAt", "revokedAt"
    ]]);
  }
  return sh;
}

function baSess_rows_(sh) {
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, 6).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var v = values[i];
    if (!v[0]) continue;
    out.push({
      row: i + 2,
      hash: String(v[0]),
      email: String(v[1] || "").toLowerCase(),
      createdAt: Date.parse(v[2]) || 0,
      expiresAt: Date.parse(v[3]) || 0,
      lastUsedAt: Date.parse(v[4]) || 0,
      revokedAt: String(v[5] || "")
    });
  }
  return out;
}

function baSess_newToken_() {
  // Two UUIDs = 64 hex chars (~244 bits of randomness).
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
}

function baSess_hash_(token) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, String(token), Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    var h = ((b + 256) % 256).toString(16);
    return h.length === 1 ? "0" + h : h;
  }).join("");
}
