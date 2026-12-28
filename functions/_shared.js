// Shared helpers for Boi Aranya Pages Functions.
// Secrets live ONLY in Cloudflare Pages environment variables — never
// in this repo. The pattern matches _drive.js (BOI_SA_KEY) and chat.js
// (GROQ_API_KEY): read them from context.env on every request.
//   BOI_TOKEN_KEY - token-sealing key material (AES-GCM, SHA-256 derived)
//   BOI_EXEC_URL  : Apps Script backend /exec URL
// Book file IDs are handed to visitors as AES-GCM encrypted tokens,
// so nobody can see or guess where the books are actually stored.
// IMPORTANT: set BOI_TOKEN_KEY to the CURRENT key value when deploying
// this change, or every sealed token already stored by visitors (shelf
// marks, shared links, reading positions) stops decrypting. Rotate the
// value only with a dual-key migration plan; never commit it.

// Backend URL, from the environment. Empty string when unset: callers
// must fail closed (503 / backend error) instead of falling back to
// any baked-in URL.
export function execUrl(env) {
  const u = env && (env.BOI_EXEC_URL || env.EXEC_URL);
  return typeof u === "string" ? u.trim() : "";
}

let keyPromise = null;
let keyMaterial = null;
function getKey(env, materialOverride) {
  const material = materialOverride || (env && env.BOI_TOKEN_KEY);
  if (typeof material !== "string" || material.length < 16) {
    throw new Error("BOI_TOKEN_KEY not configured");
  }
  if (!keyPromise || keyMaterial !== material) {
    keyMaterial = material;
    keyPromise = (async () => {
      const raw = new TextEncoder().encode(material);
      const digest = await crypto.subtle.digest("SHA-256", raw);
      return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    })();
    // A bad key must not poison the cache with a rejected promise.
    keyPromise.catch(() => { if (keyMaterial === material) { keyPromise = null; keyMaterial = null; } });
  }
  return keyPromise;
}

function b64urlEncode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(str) {
  const b64 = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// env is context.env, threaded through from the request handler.
export async function seal(id, env, materialOverride) {
  const material = materialOverride || (env && env.BOI_TOKEN_KEY);
  if (typeof material !== "string" || material.length < 16) {
    throw new Error("BOI_TOKEN_KEY not configured");
  }
  const key = await getKey(env);
  // Deterministic IV derived from the key material + the id itself:
  // the same book always seals to the SAME token, so tokens stored by
  // visitors (shelf marks, shared links, reading positions) keep
  // matching the catalogue across requests. A random IV here made
  // every /api/all response carry fresh tokens and silently broke
  // the shelf (bug found 2026-12-05). Forgery is still impossible:
  // the GCM tag requires the key, and unseal() is unchanged (old
  // random-IV tokens still decrypt fine).
  const ivDigest = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(material + "::iv::" + id));
  const iv = new Uint8Array(ivDigest).slice(0, 12);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(id));
  const ctBytes = new Uint8Array(ct);
  const out = new Uint8Array(iv.length + ctBytes.length);
  out.set(iv, 0);
  out.set(ctBytes, iv.length);
  return b64urlEncode(out);
}

export async function unseal(token, env) {
  const materials = [env && env.BOI_TOKEN_KEY, env && env.BOI_TOKEN_KEY_OLD].filter(Boolean); // dual-key verify during rotation; seal uses BOI_TOKEN_KEY only
  const all = b64urlDecode(token);
  const iv = all.slice(0, 12);
  const ct = all.slice(12);
  let pt, lastError; for (const material of materials) { try { const key = await getKey(env, material); pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct); break; } catch (e) { lastError = e; } } if (!pt) throw lastError || new Error("backend not configured");
  return new TextDecoder().decode(pt);
}

export function decodeBase64(b64) {
  const clean = b64.replace(/\s+/g, "");
  const chunks = [];
  const CHUNK = 32768;
  for (let i = 0; i < clean.length; i += CHUNK) {
    const bin = atob(clean.slice(i, i + CHUNK));
    const bytes = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) bytes[j] = bin.charCodeAt(j);
    chunks.push(bytes);
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

// ---- Input validation for the mail-relay endpoints ---------------------
// These endpoints used to forward the caller's raw JSON verbatim to the
// Apps Script backend, so a caller could invoke ANY backend action
// (contact/request/review/count/contribute) from ANY relay URL, and the
// backend mailed an acknowledgement echoing the caller's free text to
// whatever address the caller put in the email field: an open
// email relay / MailApp quota drain. Each endpoint now parses the body
// itself, allowlists exactly its own fields, validates them, and
// forwards only a rebuilt payload with a fixed action. No handler
// anywhere reads a caller-supplied "to" / "recipient" / "cc" / "bcc"
// field, and the backend only ever mails the fixed owner address or
// the single validated sender address, with fixed subjects.

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

// Returns the cleaned address, or "" when it is not a single valid
// address. Rejects CR/LF (header injection), commas/semicolons
// (address lists) and anything over 254 chars.
export function validEmail(v) {
  const s = String(v || "").trim();
  if (!s || s.length > 254) return "";
  if (/[\r\n<>,;]/.test(s)) return "";
  return EMAIL_RE.test(s) ? s : "";
}

// Single-line text: CR/LF collapsed to a space (no header injection
// via subjects/titles), trimmed, capped.
export function oneLine(v, max) {
  return String(v || "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
}

// Multi-line body text: CR stripped, trimmed, capped. Newlines kept
// (they are legitimate in a message) but only inside the body.
export function multiLine(v, max) {
  return String(v || "").replace(/\r/g, "").trim().slice(0, max);
}

// Shared POST relay: parse + validate via pick(body), forward ONLY the
// rebuilt payload. pick returns { payload } or { error }.
export async function relayJson(context, maxBytes, pick, onSuccess) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  };
  const fail = (status, error) =>
    new Response(JSON.stringify({ ok: false, error }), { status, headers });
  let raw;
  try {
    raw = await context.request.text();
  } catch (e) {
    return fail(400, "bad request");
  }
  if (!raw || raw.length > maxBytes) {
    return fail(400, raw ? "too big" : "bad request");
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch (e) {
    return fail(400, "bad json");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail(400, "bad json");
  }
  const picked = pick(body);
  if (!picked || !picked.payload) {
    return fail(400, (picked && picked.error) || "invalid input");
  }
  const exec = execUrl(context.env);
  if (!exec) return fail(503, "backend not configured");
  try {
    const up = await fetch(exec, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(picked.payload),
      redirect: "follow"
    });
    const text = await up.text();
    let data=null; try{data=JSON.parse(text);}catch{}
    if(onSuccess && data && data.ok!==false){try{await onSuccess(picked.payload,context.env);}catch{}}
    return new Response(text, { status: 200, headers });
  } catch (e) {
    return fail(200, "relay failed");
  }
}
