// Boi Aranya — per-book count relay. Proxies ONLY a validated
// { action: "count", token, kind } payload to the backend, which
// increments reads/downloads/shares in the BookCounts sheet.
import { relayJson, oneLine } from "../_shared.js";

export async function onRequestPost(context) {
  return relayJson(context, 64 * 1024, function (b) {
    const token = oneLine(b.token, 500);
    const kind = oneLine(b.kind, 20).toLowerCase();
    if (!token) return { error: "token required" };
    if (kind !== "read" && kind !== "download" && kind !== "share" && kind !== "listen") {
      return { error: "invalid kind" };
    }
    return { payload: { action: "count", token, kind } };
  });
}
