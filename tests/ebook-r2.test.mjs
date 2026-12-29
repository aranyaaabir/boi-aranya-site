import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../", import.meta.url);
const fn = readFileSync(new URL("functions/api/ebook.js", root), "utf8");
const admin = readFileSync(new URL("assets/admin-ebook.js", root), "utf8");
const shop = readFileSync(new URL("assets/shop.js", root), "utf8");
const wrangler = readFileSync(new URL("wrangler.toml", root), "utf8");

test("paid ebook files live in private R2, not Supabase Storage", () => {
  assert.match(wrangler, /\[\[r2_buckets\]\][\s\S]*binding = "PAID_EBOOKS"[\s\S]*bucket_name = "paid-ebooks"/);
  assert.match(fn, /env\.PAID_EBOOKS\.put\(key/);
  assert.match(fn, /ba_ebook_entitled/);
  assert.doesNotMatch(admin, /storage\/v1\/object/);
  assert.doesNotMatch(shop, /storage\/v1\/object\/(sign\/paid-ebooks|public\/covers)/);
  assert.match(admin, /\/api\/ebook\?action=upload/);
  assert.match(shop, /\/api\/ebook\?action=preview/);
  assert.match(shop, /\/api\/ebook\?action=download/);
});
