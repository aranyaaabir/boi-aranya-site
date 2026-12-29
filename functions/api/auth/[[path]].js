// Boi Aranya same-origin Supabase Auth proxy.
// Browser/WebView direct fetch to supabase.co intermittently failed with
// "Network problem" on password login (29 Dec 2026, app + desktop), while
// the auth endpoint itself was reachable. Routing auth through our own
// origin removes cross-origin DNS/TLS/CORS variables. Only allowlisted
// auth endpoints are forwarded; no secrets are logged or stored.
const UPSTREAM = "https://abupzbefkpcwziiponql.supabase.co/auth/v1/";
const ALLOWED = {
  token: ["POST"],
  signup: ["POST"],
  recover: ["POST"],
  resend: ["POST"],
  verify: ["POST"],
  otp: ["POST"],
  user: ["GET", "PUT"],
  logout: ["POST"]
};

export async function onRequest(context) {
  const { request, params } = context;
  const parts = Array.isArray(params.path) ? params.path : [params.path].filter(Boolean);
  const endpoint = parts.join("/");
  const methods = ALLOWED[endpoint];
  if (!methods) {
    return new Response(JSON.stringify({ msg: "Not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
  if (!methods.includes(request.method)) {
    return new Response(JSON.stringify({ msg: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
  const url = new URL(request.url);
  const dest = UPSTREAM + endpoint + url.search;
  const headers = new Headers();
  for (const name of ["apikey", "content-type", "authorization"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Preserve the real client IP for Supabase rate limiting.
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) headers.set("x-forwarded-for", ip);
  let body;
  if (request.method !== "GET") {
    body = await request.text();
    if (body && body.length > 16384) {
      return new Response(JSON.stringify({ msg: "Request too large" }), {
        status: 413,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
      });
    }
  }
  try {
    const up = await fetch(dest, {
      method: request.method,
      headers,
      body: body || undefined,
      redirect: "manual"
    });
    const text = await up.text();
    return new Response(text, {
      status: up.status,
      headers: {
        "Content-Type": up.headers.get("content-type") || "application/json",
        "Cache-Control": "no-store"
      }
    });
  } catch (e) {
    return new Response(JSON.stringify({ msg: "Auth service unreachable" }), {
      status: 502,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
}
