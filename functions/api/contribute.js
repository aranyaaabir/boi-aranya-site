// Boi Aranya — contribution upload. Validates and allowlists its own
// fields, then forwards ONLY a rebuilt { action: "contribute", ... }
// payload. A contributor email, when supplied, must be a single valid
// address (otherwise it is dropped and the upload still proceeds);
// the backend's thank-you mail uses a fixed subject and body.
import { relayJson, validEmail, oneLine } from "../_shared.js";

export async function onRequestPost(context) {
  return relayJson(context, 40 * 1024 * 1024, function (b) {
    const title = oneLine(b.title, 200);
    const author = oneLine(b.author, 150);
    const contributor = oneLine(b.contributor, 100);
    const rawEmail = String(b.contributorEmail || "").trim();
    const contributorEmail = rawEmail ? validEmail(rawEmail) : "";
    const filename = oneLine(b.filename, 200);
    const data = typeof b.data === "string" ? b.data : "";
    if (!title) return { error: "title required" };
    if (!author) return { error: "author required" };
    if (!filename) return { error: "filename required" };
    if (!data) return { error: "file data required" };
    return { payload: { action: "contribute", title, author, contributor, contributorEmail, filename, data } };
  });
}
