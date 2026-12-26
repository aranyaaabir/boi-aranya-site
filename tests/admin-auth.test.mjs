import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const admin = readFileSync(new URL("admin/index.html", root), "utf8");
const js = readFileSync(new URL("assets/admin.js", root), "utf8");

test("signup and login forms exist, admin internal hidden", () => {
  assert.match(admin, /id="baLoginForm"/);
  assert.match(admin, /id="baSignupForm"/);
  assert.match(admin, /autocomplete="new-password"/);
  assert.match(admin, /id="baAdminInternal" hidden/);
  assert.match(admin, /id="baLogout"/);
  assert.match(admin, /id="baResend"/);
  assert.match(admin, /id="baAdminLogin"/);
  assert.match(admin, /id="baCopyType"/);
  assert.doesNotMatch(admin, /data-tab="used"/);
});

test("auth endpoints and role gate are wired, no secret", () => {
  assert.match(js, /\/auth\/v1\/signup/);
  assert.match(js, /grant_type=password/);
  assert.match(js, /grant_type=refresh_token/);
  assert.match(js, /\/auth\/v1\/logout/);
  assert.match(js, /email_redirect_to: location\.origin/);
  assert.match(js, /\/auth\/v1\/resend/);
  assert.match(js, /otp_expired/);
  assert.match(js, /loginCard\.hidden = true/);
  assert.match(js, /loginCard\.hidden = false/);
  assert.match(js, /\/rest\/v1\/profiles\?select=role/);
  assert.match(js, /role === "admin"/);
  assert.doesNotMatch(js, /service[_-]?role|sb_secret_|SUPABASE_SECRET/i);
});

test("confirm pending and denied states are explicit", () => {
  assert.match(js, /ইমেইল confirm করুন/);
  assert.match(js, /অ্যাডমিন অনুমোদন এখনো হয়নি/);
});
