// Boi Aranya — book-request form. Validates and allowlists its own
// fields, then forwards ONLY a rebuilt { action: "request", ... }
// payload. "contact" is free text (many requesters give a phone
// number, not an email); the backend only sends an acknowledgement
// when it is a valid email address, with a fixed subject and a fixed
// body that never echoes the caller's note.
import { relayJson, oneLine, multiLine } from "../_shared.js";

export async function onRequestPost(context) {
  return relayJson(context, 64 * 1024, function (b) {
    const title = oneLine(b.title, 200);
    const author = oneLine(b.author, 150);
    const name = oneLine(b.name, 100);
    const contact = oneLine(b.contact, 150);
    const note = multiLine(b.note, 2000);
    if (!title) return { error: "title required" };
    // These fields are echoed in the acknowledgement mail: refuse links.
    if (/(https?:|www\.)/i.test(title + " " + author + " " + name)) return { error: "links not allowed" };
    return { payload: { action: "request", title, author, name, contact, note } };
  });
}
