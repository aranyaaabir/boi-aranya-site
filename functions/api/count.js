// Boi Aranya — per-book count relay. Proxies POST { action: "count", token, kind }
// to the backend, which increments reads/downloads/shares in the BookCounts sheet.
import { EXEC } from "../_shared.js";

export async function onRequestPost(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  };
  try {
    const body = await context.request.text();
    if (!body || body.length > 64 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: "bad request" }), { status: 400, headers });
    }
    const up = await fetch(EXEC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      redirect: "follow"
    });
    const text = await up.text();
    return new Response(text, { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), { status: 200, headers });
  }
}
