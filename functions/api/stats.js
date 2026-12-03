// Boi Aranya — live counts relay. Proxies the backend's ?stats=1 and
// returns totals (books by format), category counts and writer counts.
// Edge-cached for an hour so the backend is not hit on every visit.
import { EXEC } from "../_shared.js";

export async function onRequestGet() {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=3600"
  };
  try {
    const up = await fetch(EXEC + "?stats=1", { redirect: "follow" });
    const text = await up.text();
    return new Response(text, { status: 200, headers });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false }), { status: 200, headers });
  }
}
