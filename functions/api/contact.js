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
    if (!email) return { error: "valid email required" };
    if (!message) return { error: "message required" };
    return { payload: { action: "contact", name, email, subject, message } };
  });
}
