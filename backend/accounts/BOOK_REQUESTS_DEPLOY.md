# Book requests and download-rule audit

This extends the **existing Boi Aranya Accounts Apps Script**. The repository's legacy
`accounts-backend.gs` is not a byte-for-byte copy of the deployed script. Do not
replace the live project with it. Guests still use the existing `/api/request`
form; their records remain in the original registry and are not silently linked
to readers with matching email addresses.

## Accounts project setup

1. Confirm the existing deployment and current script version. Keep that version
   available for roll-back. Add `book-requests.gs` as a new Script file in the existing
   project. Use the same existing executing account and verified login configuration.
2. In `doPost(e)`, immediately after `var action = String(body.action || "");`, add:

   ```javascript
   if ([
     "submitBookRequest", "myBookRequests", "adminBookRequests",
     "adminBookRequestUpdate", "adminBookDownloadAudit"
   ].indexOf(action) !== -1) return baBookReqRoute_(action, body);
   ```

3. In the **existing verified-admin** `baAcct_actionSetBlockRule_`, replace only
   its successful write/return pair with the following. Do not change token handling,
   who counts as admin, existing rule matching, or the current block rules:

   ```javascript
   var changed = kept.length !== rules.length || kept.some(function (r, i) {
     return r.type !== rules[i].type || String(r.value || "") !== String(rules[i].value || "");
   });
   baAcct_setBlockRules_(kept);
   var auditRecorded = !changed || baBookReqAuditRule_(who.email, type, value, blocked);
   return baAcct_json_({ ok: true, rules: kept, blocked: baAcct_readBlocked_(), auditRecorded: auditRecorded });
   ```

   The audit covers author/category/catalogue rules, not individual book toggles.
   If audit storage fails, the admin receives an explicit warning; the already-saved
   rule is not described as rolled back.

The Accounts script creates two extra tabs in its existing backing spreadsheet
only when written: `BookRequestsV1` and `DownloadAuditV1`. Do not expose those tabs
publicly. Profile responses are filtered by the Google-verified account; admin
responses omit requester email. Status emails use the verified owner address,
are separate from the existing guest acknowledgment, and are attempted once per
actual transition. A mail failure does not undo the saved status and is shown
in the admin UI. Audit actors are visible to site admins only.

## Verification and activation

- Run `node --test tests/book-requests.test.cjs` from the repository root.
- In a non-production Apps Script deployment with an isolated test spreadsheet
  (and test mail recipients), test signed-out, two different reader accounts, and
  an administrator. Test New → Looking → Added, repeated submission, duplicate
  status update, live valid book URL, invalid URL, and download-rule confirmation.
  Do not use production secrets or send test email to actual readers.
- Once the test deployment has passed, publish a **new version of the existing
  Accounts deployment**, retaining the existing URL. Then merge the website
  changes and verify the signed-in reader view plus the admin nav. If rollback
  is needed, restore the previous deployment version; do not delete either sheet.
