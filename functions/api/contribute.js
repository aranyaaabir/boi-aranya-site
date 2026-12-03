// Boi Aranya — contribution relay. The site's upload form posts here;
// this forwards the JSON to the backend server-side, so the backend
// address never appears on the public site.
import { EXEC } from "../_shared.js";

export async function onRequestPost(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  };
  try {
    const body = await context.request.text();
    if (body.length > 40 * 1024 * 1024) {
      return new Response(JSON.stringify({ ok: false, error: "too big" }), { status: 200, headers });
    }
    const up = await fetch(EXEC, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      redirect: "follow"
    });
    const text = await up.text();
    return new Response(text, { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: "relay failed" }), { status: 200, headers });
  }
}
