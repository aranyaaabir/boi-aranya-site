// Boi Aranya — direct Google Drive API book serving (IDEAS #8).
// Serves book bytes straight from the Drive API with HTTP Range
// passthrough, so pdf.js can stream the first page immediately and
// files over the Apps Script ~50 MB ceiling open normally.
//
// Auth: a service account (Viewer on the Books folder). Its JSON key
// lives ONLY in the Cloudflare secret BOI_SA_KEY — never in this repo
// in usable form, never sent to visitors. File IDs stay server-side:
// callers pass the already-unsealed ID, and no Drive URL or ID ever
// appears in a response.
//
// Every function here returns null on ANY problem (no secret, bad
// key, token exchange failure, Drive error) so the caller can fall
// back to the Apps Script proxy path — nothing regresses if the
// secret is absent or Drive is having a bad day.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const GRANT_TYPE = "urn:ietf:params:oauth:grant-type:jwt-bearer";

// In-isolate caches: the imported RSA key and the minted access
// token are reused across requests in the same Worker isolate.
let saCache = null;    // { email, keyPromise } keyed by the raw secret
let tokenCache = null; // { token, expiresAt } (ms epoch)

function b64urlEncode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function pemToDer(pem) {
  const b64 = pem
    .replace(/-----BEGIN [^-]+-----/, "")
    .replace(/-----END [^-]+-----/, "")
    .replace(/\s+/g, "");
  const bin = atob(b64);
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  return der;
}

// Parse the SA JSON secret and prepare its signing key (cached).
// Returns null when the secret is missing or unusable.
function loadServiceAccount(env) {
  const raw = env && env.BOI_SA_KEY;
  if (!raw) return null;
  if (saCache && saCache.raw === raw) return saCache;
  try {
    const sa = JSON.parse(raw);
    if (!sa.client_email || !sa.private_key) return null;
    const entry = {
      raw,
      email: sa.client_email,
      keyPromise: crypto.subtle.importKey(
        "pkcs8", pemToDer(sa.private_key),
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"])
    };
    // A bad key must not poison the cache with a rejected promise
    // that every later request re-awaits: drop the entry on failure.
    entry.keyPromise.catch(() => { if (saCache === entry) saCache = null; });
    saCache = entry;
    return entry;
  } catch (e) {
    return null;
  }
}

// Mint (or reuse) an OAuth access token for the service account via
// the JWT bearer grant, signed RS256 with WebCrypto. Null on failure.
export async function getDriveAccessToken(env) {
  const now = Date.now();
  if (tokenCache && tokenCache.expiresAt - 60000 > now) return tokenCache.token;
  const sa = loadServiceAccount(env);
  if (!sa) return null;
  try {
    const key = await sa.keyPromise;
    const iat = Math.floor(now / 1000);
    const header = b64urlEncode(new TextEncoder().encode(
      JSON.stringify({ alg: "RS256", typ: "JWT" })));
    const claims = b64urlEncode(new TextEncoder().encode(JSON.stringify({
      iss: sa.email,
      scope: DRIVE_SCOPE,
      aud: TOKEN_URL,
      iat,
      exp: iat + 3600
    })));
    const signingInput = header + "." + claims;
    const sig = await crypto.subtle.sign(
      { name: "RSASSA-PKCS1-v1_5" }, key,
      new TextEncoder().encode(signingInput));
    const assertion = signingInput + "." + b64urlEncode(new Uint8Array(sig));
    const body = new URLSearchParams({
      grant_type: GRANT_TYPE,
      assertion
    });
    const tctl = new AbortController();
    const tkill = setTimeout(() => tctl.abort(), 10000);
    const resp = await fetch(TOKEN_URL, {
      signal: tctl.signal,
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    clearTimeout(tkill);
    if (!resp.ok) return null;
    const data = await resp.json();
    if (!data || !data.access_token) return null;
    const ttl = (typeof data.expires_in === "number" && data.expires_in > 0)
      ? data.expires_in : 3600;
    tokenCache = { token: data.access_token, expiresAt: now + ttl * 1000 };
    return tokenCache.token;
  } catch (e) {
    return null;
  }
}

// Fetch a file's bytes (or a byte range of them) from the Drive API.
// Redirects are followed manually: Drive answers alt=media with a
// redirect to a signed download URL, and the Authorization header
// must NOT be forwarded to that host — only the Range header is.
// Returns the upstream Response for 200/206, or null on any failure.
export async function fetchDriveFile(env, id, range) {
  const token = await getDriveAccessToken(env);
  if (!token) return null;
  const url = "https://www.googleapis.com/drive/v3/files/" +
    encodeURIComponent(id) + "?alt=media&supportsAllDrives=true";
  try {
    const headers = { Authorization: "Bearer " + token };
    if (range) headers.Range = range;
    const dctl = new AbortController();
    const dkill = setTimeout(() => dctl.abort(), 15000);
    let resp = await fetch(url, { headers, redirect: "manual", signal: dctl.signal });
    clearTimeout(dkill);
    let hops = 0;
    while (resp.status >= 300 && resp.status < 400 &&
           resp.headers.get("location") && hops < 3) {
      const h = {};
      if (range) h.Range = range;
      resp = await fetch(resp.headers.get("location"),
        { headers: h, redirect: "manual" });
      hops++;
    }
    if (resp.status === 401 && tokenCache && tokenCache.token === token) tokenCache = null;
    if (resp.status === 200 || resp.status === 206) return resp;
    return null;
  } catch (e) {
    return null;
  }
}

// True when a usable service-account secret is configured, so the
// caller can skip straight to the fallback without trying.
export function driveConfigured(env) {
  return !!(env && env.BOI_SA_KEY);
}
