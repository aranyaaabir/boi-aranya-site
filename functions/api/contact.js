import { sendOfficialMail, OFFICIAL_MAIL } from "../_lib/official-mail.mjs";
// Boi Aranya — contact form. Validates and allowlists its own fields,
// then forwards ONLY a rebuilt { action: "contact", ... } payload.
// The backend mails the owner (fixed address, fixed subject) and sends
// the sender a fixed acknowledgement that does NOT echo their message,
// so this endpoint cannot be used to mail arbitrary text to an
// arbitrary address.
import { relayJson, validEmail, oneLine, multiLine } from "../_shared.js";

export async function onRequestPost(context) {
  return relayJson(context, 64 * 1024, function (b) {
    const name = oneLine(b.name, 100);
    const email = validEmail(b.email);
    const subject = oneLine(b.subject, 150);
    const message = multiLine(b.message, 5000);
    if (!name) return { error: "name required" };
    // Echoed in the acknowledgement mail: refuse links.
    if (/(https?:|www\.)/i.test(name)) return { error: "links not allowed" };
    if (!email) return { error: "valid email required" };
    if (!message) return { error: "message required" };
    return { payload: { action: "contact", name, email, subject, message, suppressMail: true } };
  }, async (p, env) => {
    await sendOfficialMail(env,{to:[OFFICIAL_MAIL],replyTo:p.email,subject:"[বই অরণ্য] নতুন বার্তা: "+(p.subject||"(বিষয় নেই)"),text:"নাম: "+p.name+"\nইমেইল: "+p.email+"\nবিষয়: "+(p.subject||"—")+"\n\n"+p.message});
    await sendOfficialMail(env,{to:[p.email],subject:"আপনার বার্তা পেয়েছি — বই অরণ্য",text:p.name+", বই অরণ্যে আপনার বার্তার জন্য ধন্যবাদ। আমরা পড়ে দরকার হলে এই ইমেইলেই উত্তর দেব।\n\nবই অরণ্য\nhttps://boi-aranya.pages.dev/"});
  });
}
