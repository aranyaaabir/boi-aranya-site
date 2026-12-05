# HANDOVER — বই অরণ্য + Portfolio: everything an operator needs

_Last updated: 2026-12-05. Owner account for everything: **aranyaaabir@gmail.com** (GitHub user `aranyaaabir`). All repos are PRIVATE. This document names every component, how it deploys, and where each secret lives (locations only — secret values are never written here)._

## 1. The pieces

| Piece | What it is | Where the code lives |
|---|---|---|
| Portfolio site | https://aranyaaabir.pages.dev — the writer's portfolio | GitHub repo `aranyaaabir/aranya-portfolio-site` (static site, push to `main` → Cloudflare Pages auto-deploys) |
| বই অরণ্য site | https://boi-aranya.pages.dev — searchable book library (~4,000+ books) | GitHub repo `aranyaaabir/boi-aranya-site` (this repo): `index.html` = the whole frontend; `functions/` = Cloudflare Pages Functions (server API) |
| Book Search API | Google Apps Script backend: builds the book index from Drive, serves book files, handles request/contact/review forms | Apps Script project `11uqIqpparuWwnG6mi84P6CtFX9Zt8eWrglwtzoZfFZyzLzZDa_JBk9xC`; source copy in this repo under `backend/book-search-api/` |
| GA Reporter | Google Apps Script that returns the site's Google Analytics numbers (last 7 days) as JSON | Apps Script project `1auwthPsn6txd8Nab1pGuCg85ScZlZ4tCM50_XNzWWWVrqUAX0nYeqkfW`; source copy in this repo under `backend/ga-reporter/` |
| Accounts (sign-in) | Google Apps Script backend for reader accounts: reading positions + shelf sync across devices | Source in this repo: `backend/accounts/accounts-backend.gs`; runs as its OWN Apps Script project (created from that file), own spreadsheet named **Boi Aranya Accounts** — completely separate from the Book Search API |

## 2. How the বই অরণ্য site works

- The frontend (`index.html`) calls the site's own `/api/*` routes (Cloudflare Pages Functions in `functions/`). The functions call the Book Search API's web-app `/exec` URL on the server side; visitors never see Drive links or file IDs. Book links use sealed tokens (`?book=<token>` and `/api/book?t=<token>`): the token is AES-GCM encrypted with a key that exists only in `functions/_shared.js` (server-side code, never shipped to browsers). A tampered token is rejected (400).
- `functions/_shared.js` contains the backend `/exec` URL and the seal key. **Keep this repo private.** If the key ever leaks: rotate it in `_shared.js` and redeploy (old share links will break; book cards regenerate new ones from the index).
- Deploy: edit files, push to `main` (or upload via the GitHub web UI) → Cloudflare Pages redeploys in about a minute. Verify with `curl -s https://boi-aranya.pages.dev/ | wc -c` against the local file size.
- GA measurement ID (site): `G-NETG4V8BWY`. Portfolio GA: `G-32CZX64QR7`.

## 3. Book Search API (Apps Script backend)

- Project: `11uqIqpparuWwnG6mi84P6CtFX9Zt8eWrglwtzoZfFZyzLzZDa_JBk9xC`, deployed as a web app (Execute as: owner; access: anyone with the link). The site functions hold its `/exec` URL (see `_shared.js`).
- **Triggers** (in the Apps Script editor under Triggers):
  - `refreshIndex` — every 30 minutes. Incremental sync via the Drive Changes API: at most **100 changes per run**, page token saved after each batch. Index is stored as JSON chunks in Script Cache.
  - `rebuildIndexFull` — weekly, Sundays 02:00–03:00. Full re-crawl (resumable, chunked).
- **Hard rules baked into the design**: the script NEVER generates or extracts book covers/thumbnails (covers are added manually as pictures). Files around ~50 MB or larger cannot be served through the Apps Script proxy (the site reader will fail on them; compress such PDFs before filing).
- **Forms storage**: request/contact/review handlers write to ONE workbook, script property `BOOK_REGISTRY_ID` = `1wAnt7lsyoQPQyUmTaOkJAzugJnGPh1nxr_VYKLBrHts` ("Book Registry — বই অরণ্য"; tabs: বইয়ের অনুরোধ / যোগাযোগ / Reviews). If `openById` fails, the handlers create a fresh workbook of the same name and update the property. Book-request submissions also email the requester a confirmation, and a second "availability" email is sent manually when a requested book is added.
- **Drive folders** (all owned by aranyaaabir@gmail.com):
  - Books (the organised library): `1ESLTxznDkDevdIgXH9JCEJX0qmPeStxZ`
  - Books - Raw (unfiled uploads land here): `1oiZ75m0LGwdKInikCKkIWrxZELG_kCb9`
  - নতুন জমা (New Uploads) — files visitors contribute through the site: `1TKYiwvxg-CxsGaIsmIDDwrv9CWElz4ra`
  - Coordination sheet shared with the second operator (Avro): `1B7KKlTqWgMO9UAFXFNJFUZynPY8xqk3juNeVPGpfGcc`
- **Book filing scheme**: Language → Country → Category → Writer → book. File name: `Title - Author (Year)`. Year = the book's FIRST publication year as evidenced inside the book (a translation takes that translation's first year); update-dependent books (IELTS, BCS/job/admission prep, English spoken, GK/current affairs) take the LATEST edition year in hand; no evidenced year → omit it, never guess. Bangla tree uses Bengali script for Bengali titles/authors. EPUBs go in an existing `EPUB` subfolder beside the PDFs (never create a new one). Same-format + same-language duplicates only are duplicates (keep the larger). File ONLY into the Books tree, never create folders inside Books - Raw.

## 4. GA Reporter (Apps Script)

- Project: `1auwthPsn6txd8Nab1pGuCg85ScZlZ4tCM50_XNzWWWVrqUAX0nYeqkfW`. A token-gated `/exec` endpoint returns `{activeUsers, sessions, views, events}` for the last 7 days.
- Backed by GCP project **boi-aranya-analytics** (number `164645126107`), Analytics Data API enabled; service account `ga-reader@boi-aranya-analytics.iam.gserviceaccount.com` is a Viewer on GA4 property **567096532**.
- **The endpoint URL + access token are NOT in this repo.** On Muse's server they live in `~/.config/boi-ga/endpoint.json` (chmod 600). To recover them without Muse: open the Apps Script project — the deployed web-app URL is under Deployments, and the token is a script property / constant inside that project.

## 5. Accounts / sign-in backend

- Source: `backend/accounts/accounts-backend.gs` in this repo. Deploy it as a SEPARATE Apps Script project (never merge it into the Book Search API project): run `baAcct_setup()` once (creates the **Boi Aranya Accounts** spreadsheet), then deploy as a web app (Execute as: Me, access: Anyone).
- It verifies Google ID tokens server-side against the site's OAuth Web client ID (the same client ID is configured in `index.html` as `BOI_OAUTH_CLIENT_ID` — a client ID is a public identifier, not a secret). The web-app `/exec` URL goes into `index.html` as `BOI_ACCOUNTS_ENDPOINT`. Writes use LockService. Storage: one row per reader email in the spreadsheet's `users` tab (positions + shelf as JSON).
- OAuth client: created in GCP project boi-aranya-analytics, authorized JavaScript origin `https://boi-aranya.pages.dev`.

## 6. Secrets map (locations only)

| Secret | Lives in |
|---|---|
| Book Search API `/exec` URL + token seal key | `functions/_shared.js` in this repo (server-side only) |
| GA Reporter endpoint + token | Operator's secret store (Muse server: `~/.config/boi-ga/endpoint.json`); recoverable from the GA Reporter Apps Script project itself |
| Google account / GitHub credentials | The owner's own password vault — never in any repo |
| OAuth client ID | `index.html` + accounts script CONFIG (public identifier, safe to store) |

## 7. Related assets

- বই অরণ্য Facebook Page: https://www.facebook.com/profile.php?id=61597190281410 (run day-to-day by the second operator, Avro)
- Site contact email shown to visitors: aranyaaabir@gmail.com
- Rule for future changes: **whenever any code changes, update the copy in GitHub in the same session** (this repo for the book site + backends; the portfolio repo for the portfolio).

## Accounts (reader profiles) — config (added 2026-12-05)
- OAuth Web client "Boi Aranya Web", project boi-aranya-analytics:
  Client ID: 164645126107-fllh192c4hq08usridlhro7n1dqnirhn.apps.googleusercontent.com (public identifier)
  Authorized JS origin: https://boi-aranya.pages.dev ; scopes: openid, email, profile only.
  Consent screen app name: বই অরণ্য. Status at creation: Testing mode — publish AFTER the privacy page is live.
- Privacy policy page: privacy.html in this repo → https://boi-aranya.pages.dev/privacy.html (enter this URL on the consent screen Branding page, then Publish app).
- Backend: accounts-backend.gs (baAcct_ prefix) — fill baAcct_CLIENT_ID with the client ID above before deploying its web app; then fill BOI_ACCOUNTS_ENDPOINT + BOI_OAUTH_CLIENT_ID in index.html and deploy.
- DOB + birthdays (owner order 2026-12-05 23:39): readers can optionally save their date of birth in the profile menu (Google does not provide it). Backend action saveDob stores data.dob ("YYYY-MM-DD"). baAcct_birthdayCheck_ runs every 6h (install once via baAcct_installBirthdayTrigger()) and sends a birthday wish mail (site + Page links included) on the reader's birthday, Asia/Dhaka date, at most once per year (data.lastBdayMail).
- Accounts backend DEPLOYED (2026-12-06 00:04): Apps Script project "Boi Aranya Accounts", script ID 1QETZ4sZUbwIlW4p4D2ZbPyyU3-QLXFmI0qT3ar0qUZMBMqvjA-NrpuI4; web app /exec URL: https://script.google.com/macros/s/AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-20L_ulW9UzFf7xST6MQ/exec (Execute as Me, access Anyone). baAcct_setup ran; storage spreadsheet "Boi Aranya Accounts" + users tab created; script property BA_ACCT_SHEET_ID holds its ID. NOTE: the project file shares the spreadsheet's name — baAcct_setup's name-search fallback filters to spreadsheets only (fixed 2026-12-06). DOB code + birthday trigger were added to the local code AFTER this first deploy — the project must be updated to the latest accounts-backend.gs and redeployed as a NEW VERSION of the same deployment (URL unchanged), and baAcct_installBirthdayTrigger() run once.
