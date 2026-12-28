import { sendOfficialMail, OFFICIAL_MAIL } from "../_lib/official-mail.mjs";
// Boi Aranya — book-request form. Validates and allowlists its own
// fields, then forwards ONLY a rebuilt { action: "request", ... }
// payload. "contact" is free text (many requesters give a phone
// number, not an email); the backend only sends an acknowledgement
// when it is a valid email address, with a fixed subject and a fixed
// body that never echoes the caller's note.
import { relayJson, oneLine, multiLine } from "../_shared.js";
import { isLoggedIn, loginRequired } from "../_authgate.js";

export async function onRequestPost(context) {
  // Login gate (2026-12-29, owner order): book requests need the
  // shared account, same as reading/downloading. Reject before any
  // relay or mail work so a direct POST cannot bypass the UI gate.
  if (!(await isLoggedIn(context.request, context.env))) return loginRequired();
  return relayJson(context, 64 * 1024, function (b) {
    const title = oneLine(b.title, 200);
    const author = oneLine(b.author, 150);
    const name = oneLine(b.name, 100);
    const contact = oneLine(b.contact, 150);
    const note = multiLine(b.note, 2000);
    if (!title) return { error: "title required" };
    // These fields are echoed in the acknowledgement mail: refuse links.
    if (/(https?:|www\.)/i.test(title + " " + author + " " + name)) return { error: "links not allowed" };
    return { payload: { action: "request", title, author, name, contact, note, suppressMail: true } };
  }, async (p, env) => {
    await sendOfficialMail(env,{to:[OFFICIAL_MAIL],subject:"বই অরণ্য — নতুন বইয়ের অনুরোধ: "+p.title,text:"বই: "+p.title+"\nলেখক: "+p.author+"\nনাম: "+p.name+"\nযোগাযোগ: "+p.contact+"\nমন্তব্য: "+p.note});
    if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.contact)) await sendOfficialMail(env,{to:[p.contact],subject:"আপনার বইয়ের অনুরোধ পেয়েছি — বই অরণ্য",text:"আসসালামু আলাইকুম"+(p.name?" "+p.name:"")+",\n\nআপনার অনুরোধ করা বই \""+p.title+"\" আমরা পেয়েছি। বইটা সংগ্রহ করে website-এ যোগ করার চেষ্টা করছি। যোগ হলে email করে জানিয়ে দেব।\n\nবই অরণ্য: https://boi-aranya.pages.dev\nTelegram: https://t.me/BoiAranyaChannel\nFacebook: https://www.facebook.com/profile.php?id=61597190281410"});
  });
}
