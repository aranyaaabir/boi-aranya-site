# Official mail surfaces

Public mail everywhere: **boiaranyabd@gmail.com**
Rule: the personal owner address must not appear on any public surface,
in any public contact field, or in the From / Reply-To / recipient of
any customer or admin notification mail. Internal login identities
(owner account, super admin) stay internal only and are never shown
as contact mail.

## Verified in code / live text (28 Dec 2026)

- Main site `index.html`: footer contact, copyright takedown, chat
  contact, structured data email. Live homepage text shows
  boiaranyabd@gmail.com, no personal address in visible text.
- Shop `assets/shop.js`: footer help mail, side menu email contact.
  Live shop text shows boiaranyabd@gmail.com.
- `about.html`, `privacy.html`, `terms.html`: Bangla and English
  contact mail boiaranyabd@gmail.com. Live text verified.
- All `mailto:` links in site code: boiaranyabd@gmail.com only
  (12 links, 0 personal).
- Order mail `functions/_lib/order-mail.mjs`: sender locked to
  boiaranyabd@gmail.com, env MAIL_FROM ignored, Reply-To official,
  admin copy to official + super admin. Cloudflare MAIL_FROM set to
  official and redeployed 28 Dec.
- Request / contact / contribute / review mail
  (`functions/api/request.js`, `contact.js`, `contribute.js`,
  `reviews.js` + `functions/_lib/official-mail.mjs`): Brevo sender
  and Reply-To boiaranyabd@gmail.com, admin copy to official inbox,
  Apps Script mail suppressed (`suppressMail: true`).
- Apps Script book-search backend `backend/book-search-api/Code.js`:
  `baMail_` is now always suppressed. No MailApp send remains, so a
  direct backend call can no longer mail from the script owner's
  personal address.
- Accounts backend birthday mail and book-request status mail
  (`backend/accounts/accounts-backend.gs`,
  `backend/accounts/book-requests.gs`): now send through Brevo with
  sender and Reply-To boiaranyabd@gmail.com via
  `baAcct_sendOfficialMail_`. No MailApp fallback.
- Supabase auth mail: custom SMTP sender boiaranyabd@gmail.com
  verified in Brevo logs 28 Dec.
- Brevo sender Boi Aranya <boiaranyabd@gmail.com> verified.
  Gmail freemail cannot DKIM-authenticate, so the header may still
  show a brevosend.com domain until a custom domain exists. The
  personal address no longer appears in From.
- Repo docs (`HANDOVER.md`, backend deploy notes, duplicate-cleanup
  comments): personal address removed, public contact corrected to
  boiaranyabd@gmail.com. Important while the repo is public.

## Internal exceptions, never public contact

- `index.html` admin allowlist and
  `backend/accounts/accounts-backend.gs` owner constant still name
  the internal owner login so admin UI and download-block control
  keep working. These are auth identities, not contact mail, and do
  not render as visible page text. Removing them would break owner
  admin access; replace only with a server-side role check.
- GitHub / Pinterest account handles and the Instagram handle are
  account names, not mail addresses. They cannot be replaced in
  code; rename only in those accounts if the user orders it.

## Deploy still needed (parent browser)

1. GitHub main: `functions/_lib/official-mail.mjs`,
   `functions/api/request.js`, `functions/api/contact.js`,
   `functions/api/contribute.js`, `functions/api/reviews.js`,
   `backend/book-search-api/Code.js` (repo copy),
   `backend/accounts/accounts-backend.gs`,
   `backend/accounts/book-requests.gs`, `HANDOVER.md`, backend
   deploy notes, duplicate-cleanup comments, this doc and tests.
2. Apps Script book-search project: paste updated `Code.js`,
   redeploy web app. Until then the live script can still MailApp
   from the personal address if called without suppressMail.
   Cloudflare request/contact/contribute/review already suppress.
3. Apps Script accounts project: paste updated
   `accounts-backend.gs` + `book-requests.gs`, set Script
   Properties `MAIL_API_URL` and `MAIL_API_KEY` to the same Brevo
   values as Cloudflare Pages env (never in chat or code), redeploy.
   Until properties are set, birthday and request-status mail fail
   closed instead of leaking the personal From.
4. Live verify after deploy: submit one book request, one contact
   message and check official inbox From shows
   boiaranyabd@brevosend.com or boiaranyabd@gmail.com, never the
   personal address; requester acknowledgement Reply-To official.

## Social and account surfaces, verify live in browser

- Facebook Page বই অরণ্য: Page email set to boiaranyabd@gmail.com
  27 Dec. Re-verify public About shows official mail and business
  number 01623321524, no personal mail.
- Instagram @aranya.abir: contact options email
  boiaranyabd@gmail.com, phone/WhatsApp 01623321524. Not yet
  verified live.
- YouTube বই অরণ্য: About business email boiaranyabd@gmail.com.
  Not yet verified live.
- Telegram channel/group description: official mail only if mail
  is shown there at all. Not yet verified live.
- Pinterest profile: check public profile/contact shows no
  personal mail. Not yet verified live.
- WhatsApp Business profile on 01623321524: email
  boiaranyabd@gmail.com. Depends on WhatsApp activation.
- LinkedIn: restricted pending user verification; set official
  contact mail after restore.
- Brevo account: invite boiaranyabd@gmail.com as user/admin so the
  account is not only reachable through personal Google login.
  Do not create a duplicate Brevo account; SMTP key would change.
