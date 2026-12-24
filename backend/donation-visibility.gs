/**************************************************************/
/*  Boi Aranya: donation QR visibility toggle (2026-12-24)    */
/*                                                            */
/*  Paste this as a NEW file (donation-visibility.gs) in the  */
/*  SAME Accounts Apps Script project                         */
/*  1QETZ4sZUbwIlW4p4D2ZbPyyU3-QLXFmI0qT3ar0qUZMBMqvjA-NrpuI4 */
/*  It reuses baAcct_json_, baAcct_verifyAuth_ and            */
/*  baAcct_isAdmin_ already in that project.                  */
/*                                                            */
/*  Add these two lines in doPost next to the other actions:  */
/*    if (action === "getSiteSettings")                       */
/*      return baDonation_actionGetSiteSettings_();           */
/*    if (action === "adminSetDonationVisible")               */
/*      return baDonation_actionAdminSetVisible_(body);       */
/*                                                            */
/*  Then Manage deployments, existing deployment              */
/*  AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-  */
/*  20L_ulW9UzFf7xST6MQ, New version. NOT a new deployment.   */
/*                                                            */
/*  Default is HIDDEN: the script property starts unset and   */
/*  unset means false, so the QR stays hidden until the       */
/*  admin turns it on from site Settings. No new OAuth scope. */
/**************************************************************/

var baDonation_PROP_VISIBLE_ = "DONATION_VISIBLE";

function baDonation_visible_() {
  var raw = PropertiesService.getScriptProperties()
    .getProperty(baDonation_PROP_VISIBLE_);
  return raw === "true";
}

/* Public read: every visitor's page asks whether to show the
   donation section, QR and popup. */
function baDonation_actionGetSiteSettings_() {
  return baAcct_json_({ ok: true, donationVisible: baDonation_visible_() });
}

/* Admin-only write, same auth path as every other admin action
   (session token or fresh Google ID token, then admin check). */
function baDonation_actionAdminSetVisible_(body) {
  var who = baAcct_verifyAuth_(body);
  if (!who) return baAcct_json_({ ok: false, error: "auth" });
  if (!baAcct_isAdmin_(who.email)) {
    return baAcct_json_({ ok: false, error: "forbidden" });
  }
  var visible = body.visible === true;
  PropertiesService.getScriptProperties()
    .setProperty(baDonation_PROP_VISIBLE_, visible ? "true" : "false");
  return baAcct_json_({ ok: true, donationVisible: baDonation_visible_() });
}
