const SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
const PUBLISHABLE = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
export async function onRequestPost({ request }) {
  const cf = request.cf || {};
  let body;
  try { body = await request.json(); } catch { return Response.json({ ok: false }, { status: 400 }); }
  const device_id = String(body.device_id || "").slice(0, 64);
  if (!device_id) return Response.json({ ok: false }, { status: 400 });
  const platform = ["android-app", "pwa"].includes(body.platform) ? body.platform : "pwa";
  const version = String(body.version || "").slice(0, 20);
  const row = { device_id, platform, version, email: String(body.email || "").slice(0, 120) || null, city: cf.city || null, country: cf.country || null, ua: String(request.headers.get("user-agent") || "").slice(0, 300), last_seen: new Date().toISOString() };
  const headers = { apikey: PUBLISHABLE, Authorization: "Bearer " + PUBLISHABLE, "Content-Type": "application/json", Prefer: "return=minimal" };
  let r = await fetch(SUPABASE_URL + "/rest/v1/app_devices", { method: "POST", headers, body: JSON.stringify(row) });
  if (r.status === 409) {
    const { device_id: _id, ...patch } = row;
    r = await fetch(SUPABASE_URL + "/rest/v1/app_devices?device_id=eq." + encodeURIComponent(device_id), { method: "PATCH", headers, body: JSON.stringify(patch) });
  }
  return Response.json({ ok: r.ok }, { status: r.ok ? 200 : 502 });
}
