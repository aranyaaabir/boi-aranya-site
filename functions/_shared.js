// Shared helpers for Boi Aranya Pages Functions.
// The Apps Script backend URL and the token key live ONLY here, in
// server-side code (private repo) — never in the public page source.
// Book file IDs are handed to visitors as AES-GCM encrypted tokens,
// so nobody can see or guess where the books are actually stored.

export const EXEC = "https://script.google.com/macros/s/AKfycbw0EZE6brQOmhdtcTQ4MjfcsekQQwYevawZDUYzkTTvLsfOVQWUuaLKhOAXEv_-V0DmDQ/exec";

const KEY_MATERIAL = "boi-aranya-token-key-2026-aranya-abir";

let keyPromise = null;
function getKey() {
  if (!keyPromise) {
    keyPromise = (async () => {
      const raw = new TextEncoder().encode(KEY_MATERIAL);
      const digest = await crypto.subtle.digest("SHA-256", raw);
      return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    })();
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

export async function seal(id) {
  const key = await getKey();
  // Deterministic IV derived from the key material + the id itself:
  // the same book always seals to the SAME token, so tokens stored by
  // visitors (shelf marks, shared links, reading positions) keep
  // matching the catalogue across requests. A random IV here made
  // every /api/all response carry fresh tokens and silently broke
  // the shelf (bug found 2026-12-05). Forgery is still impossible:
  // the GCM tag requires the key, and unseal() is unchanged (old
  // random-IV tokens still decrypt fine).
  const ivDigest = await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(KEY_MATERIAL + "::iv::" + id));
  const iv = new Uint8Array(ivDigest).slice(0, 12);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv }, key, new TextEncoder().encode(id));
  const ctBytes = new Uint8Array(ct);
  const out = new Uint8Array(iv.length + ctBytes.length);
  out.set(iv, 0);
  out.set(ctBytes, iv.length);
  return b64urlEncode(out);
}

export async function unseal(token) {
  const key = await getKey();
  const all = b64urlDecode(token);
  const iv = all.slice(0, 12);
  const ct = all.slice(12);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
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
