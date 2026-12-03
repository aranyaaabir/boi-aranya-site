// Boi Aranya — same-origin book proxy for the in-site reader.
const EXEC = "https://script.google.com/macros/s/AKfycbw0EZE6brQOmhdtcTQ4MjfcsekQQwYevawZDUYzkTTvLsfOVQWUuaLKhOAXEv_-V0DmDQ/exec";

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return new Response("Missing id", { status: 400 });
  }
  let upstream;
  try {
    upstream = await fetch(EXEC + "?read=" + encodeURIComponent(id), { redirect: "follow" });
  } catch (e) {
    return new Response("Book unavailable", { status: 502 });
  }
  if (!upstream.ok) {
    return new Response("Book unavailable", { status: 502 });
  }
  const headers = new Headers();
  headers.set("Content-Type", upstream.headers.get("Content-Type") || "application/pdf");
  headers.set("Cache-Control", "public, max-age=86400");
  return new Response(upstream.body, { status: 200, headers });
}
