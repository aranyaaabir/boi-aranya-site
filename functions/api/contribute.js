import { sendOfficialMail, OFFICIAL_MAIL } from "../_lib/official-mail.mjs";
// Boi Aranya — contribution upload. Validates and allowlists its own
// fields, then forwards ONLY a rebuilt { action: "contribute", ... }
// payload. A contributor email, when supplied, must be a single valid
// address (otherwise it is dropped and the upload still proceeds);
// the backend's thank-you mail uses a fixed subject and body.
import { relayJson, validEmail, oneLine } from "../_shared.js";

export async function onRequestPost(context) {
  // Apps Script/Drive accepts contribution files up to 25 MiB. Base64
  // expands binary content by roughly 4/3, so cap the JSON envelope at
  // 34 MiB and the decoded payload at 25 MiB before forwarding it.
  return relayJson(context, 34 * 1024 * 1024, function (b) {
    const title = oneLine(b.title, 200);
    const author = oneLine(b.author, 150);
    const contributor = oneLine(b.contributor, 100);
    const rawEmail = String(b.contributorEmail || "").trim();
    const contributorEmail = rawEmail ? validEmail(rawEmail) : "";
    const filename = oneLine(b.filename, 200);
    const data = typeof b.data === "string" ? b.data : "";
    if (!title) return { error: "title required" };
    // Echoed in the acknowledgement mail: refuse links.
    if (/(https?:|www\.)/i.test(title + " " + author + " " + contributor)) return { error: "links not allowed" };
    if (!author) return { error: "author required" };
    if (!filename) return { error: "filename required" };
    if (!data) return { error: "file data required" };
    const encoded = data.replace(/^data:[^,]*;base64,/i, "").replace(/\s/g, "");
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
      return { error: "invalid file data" };
    }
    const decodedBytes = Math.floor(encoded.length * 3 / 4) - (encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0);
    if (decodedBytes > 25 * 1024 * 1024) return { error: "file too big" };
    return { payload: { action: "contribute", title, author, contributor, contributorEmail, filename, data, suppressMail: true } };
  }, async (p, env) => {
    await sendOfficialMail(env,{to:[OFFICIAL_MAIL],subject:"বই অরণ্য — নতুন বই জমা: "+p.title,text:"বই: "+p.title+"\nলেখক: "+p.author+"\nপাঠিয়েছেন: "+(p.contributor||"unknown")+"\nইমেইল: "+(p.contributorEmail||"")});
    if(p.contributorEmail) await sendOfficialMail(env,{to:[p.contributorEmail],subject:"ধন্যবাদ, বই অরণ্যে বই পাঠানোর জন্য",text:"আসসালামু আলাইকুম"+(p.contributor?" "+p.contributor:"")+",\n\nবই অরণ্যে বই পাঠানোর জন্য ধন্যবাদ।\n\nবই: "+p.title+"\nলেখক: "+p.author+"\n\nযাচাই করে সংগ্রহে যোগ করার চেষ্টা করছি।\n\nবই অরণ্য\nhttps://boi-aranya.pages.dev/"});
  });
}
