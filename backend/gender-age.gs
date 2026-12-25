/**************************************************************/
/*  Boi Aranya: optional gender + age-group reader stats      */
/*  (2026-12-25, owner order: "Profile e optional gender      */
/*  field add koro" + "Age ber kora gele aro valo")           */
/*                                                            */
/*  Paste this as a NEW file (gender-age.gs) in the SAME      */
/*  Accounts Apps Script project                              */
/*  1QETZ4sZUbwIlW4p4D2ZbPyyU3-QLXFmI0qT3ar0qUZMBMqvjA-     */
/*  NrpuI4. It reuses baAcct_json_, baAcct_verifyAuth_,       */
/*  baAcct_isAdmin_, baAcct_withLock_ and                     */
/*  baAcct_getUsersSheet_ already in that project.            */
/*                                                            */
/*  Add these two lines in doPost next to the other actions:  */
/*    if (action === "saveGender")                           */
/*      return baGenderAge_actionSaveGender_(body);           */
/*    if (action === "adminGenderAgeStats")                   */
/*      return baGenderAge_actionAdminStats_(body);           */
/*                                                            */
/*  IMPORTANT, one line in Code.gs: if baAcct_readUser_       */
/*  copies fields one by one (whitelist style), add next to   */
/*  the dob line:                                             */
/*    if (parsed.gender === "female" ||                      */
/*        parsed.gender === "male" ||                        */
/*        parsed.gender === "other")                         */
/*      data.gender = parsed.gender;                          */
/*  Without it, getState would not return the saved gender    */
/*  and the next saveShelf/savePosition/saveMarks/saveDob     */
/*  write would erase it. If baAcct_readUser_ returns the     */
/*  whole parsed object, nothing is needed there.             */
/*                                                            */
/*  Then Manage deployments, existing deployment              */
/*  AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-  */
/*  20L_ulW9UzFf7xST6MQ, New version. NOT a new deployment.   */
/*                                                            */
/*  Privacy: gender is optional, chosen by the reader only,   */
/*  stored as data.gender in their own users-row dataJSON,    */
/*  never shown on any public profile, never inferred from    */
/*  name, email or photo. Age comes only from the optional    */
/*  date of birth the reader already may give. The admin      */
/*  action returns aggregate counts only, no names or         */
/*  emails. No new OAuth scope.                               */
/**************************************************************/

var baGenderAge_ALLOWED_ = ["", "female", "male", "other"];

/* Strict allowlist. Returns the clean value, or null when the
   input is not one of "", "female", "male", "other". */
function baGenderAge_cleanGender_(v) {
  if (typeof v !== "string") return null;
  return baGenderAge_ALLOWED_.indexOf(v) >= 0 ? v : null;
}

/* Age group from an optional "YYYY-MM-DD" date of birth, against
   a "YYYY-MM-DD" today (Asia/Dhaka). Anything missing, malformed,
   in the future or implausibly old is "unknown": missing values
   are never guessed. */
function baGenderAge_ageGroup_(dob, todayStr) {
  if (typeof dob !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return "unknown";
  var y = parseInt(dob.slice(0, 4), 10);
  var m = parseInt(dob.slice(5, 7), 10);
  var d = parseInt(dob.slice(8, 10), 10);
  var ty = parseInt(todayStr.slice(0, 4), 10);
  var tm = parseInt(todayStr.slice(5, 7), 10);
  var td = parseInt(todayStr.slice(8, 10), 10);
  if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 12 || d < 1 || d > 31) return "unknown";
  var age = ty - y;
  if (tm < m || (tm === m && td < d)) age--;
  if (age < 0 || age > 120) return "unknown";
  if (age < 18) return "under18";
  if (age <= 24) return "age18_24";
  if (age <= 34) return "age25_34";
  if (age <= 44) return "age35_44";
  return "age45plus";
}

/* Save or clear the signed-in reader's own optional gender.
   Reads the raw dataJSON and writes the whole object back with
   only the gender key changed, so positions, shelf, marks,
   reading, name, dob and every other field survive untouched
   whatever baAcct_readUser_ whitelists. "" (Prefer not to say)
   removes the key. */
function baGenderAge_actionSaveGender_(body) {
  var who = baAcct_verifyAuth_(body);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  var gender = baGenderAge_cleanGender_(body.gender);
  if (gender === null) return baAcct_json_({ ok: false, error: "bad_gender" });
  return baAcct_withLock_(function () {
    var sheet = baAcct_getUsersSheet_();
    var last = sheet.getLastRow();
    var row = 0;
    var data = {};
    if (last >= 2) {
      var rows = sheet.getRange(2, 1, last - 1, 2).getValues();
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][0]).toLowerCase() === who.email) {
          row = i + 2;
          try {
            var parsed = JSON.parse(rows[i][1] || "{}");
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed;
          } catch (err) { data = {}; }
          break;
        }
      }
    }
    if (gender) data.gender = gender; else delete data.gender;
    var values = [[who.email, JSON.stringify(data), new Date().toISOString()]];
    if (row > 0) sheet.getRange(row, 1, 1, 3).setValues(values);
    else sheet.appendRow(values[0]);
    return baAcct_json_({ ok: true, gender: gender });
  });
}

/* Admin-only aggregate counts. Reads every users row once and
   returns totals only: no email, name, dob or per-reader row
   leaves the server. Age groups use the Asia/Dhaka date. */
function baGenderAge_actionAdminStats_(body) {
  var who = baAcct_verifyAuth_(body);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  if (!baAcct_isAdmin_(who.email)) {
    return baAcct_json_({ ok: false, error: "forbidden" });
  }
  var todayStr = Utilities.formatDate(new Date(), "Asia/Dhaka", "yyyy-MM-dd");
  var out = {
    ok: true,
    total: 0,
    dobPresent: 0,
    gender: { female: 0, male: 0, other: 0, unspecified: 0 },
    ageGroups: {
      under18: 0, age18_24: 0, age25_34: 0,
      age35_44: 0, age45plus: 0, unknown: 0
    }
  };
  var sheet = baAcct_getUsersSheet_();
  var last = sheet.getLastRow();
  if (last >= 2) {
    var rows = sheet.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      var email = String(rows[i][0] || "").trim();
      if (!email) continue;
      out.total++;
      var data = null;
      try { data = JSON.parse(rows[i][1] || "{}"); } catch (err) { data = null; }
      if (!data || typeof data !== "object") data = {};
      var g = baGenderAge_cleanGender_(data.gender);
      if (g === "female" || g === "male" || g === "other") out.gender[g]++;
      else out.gender.unspecified++;
      if (typeof data.dob === "string" && data.dob) out.dobPresent++;
      out.ageGroups[baGenderAge_ageGroup_(data.dob, todayStr)]++;
    }
  }
  return baAcct_json_(out);
}
