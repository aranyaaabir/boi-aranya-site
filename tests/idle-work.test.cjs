const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const index = fs.readFileSync("index.html", "utf8");
const admin = fs.readFileSync("assets/admin.js", "utf8");
const openLibrary = fs.readFileSync("openlibrary.js", "utf8");

test("reader sync timeout runs only while the reader is open and visible", () => {
  assert.doesNotMatch(index, /setInterval\(tick,\s*5000\)/);
  assert.match(index, /function scheduleReaderTick\(\)[\s\S]*?if\(readerOpen\(\)\)readerTickTimer=setTimeout/);
  assert.match(index, /visibilitychange[\s\S]*?tick\(\);scheduleReaderTick\(\)/);
});

test("auth polling pauses while hidden and retains a bounded timeout", () => {
  assert.match(index, /function baWaitUntilVisible\([\s\S]*?if\(!document\.hidden\)timer=setTimeout/);
  assert.match(index, /deadlineTimer=setTimeout\(function\(\)\{finish\(false\)\},timeout\)/);
  assert.doesNotMatch(index, /setInterval\(function\(\)\s*\{\s*if\(window\.boiAcctAuthReady/);
});

test("admin token refresh has no hidden-tab interval", () => {
  assert.doesNotMatch(admin, /setInterval\(/);
  assert.match(admin, /if \(!document\.hidden\) tokenRefreshTimer = setTimeout/);
  assert.match(admin, /document\.addEventListener\("visibilitychange"/);
});

test("OpenLibrary rules request is deduplicated and has an abort timeout", () => {
  assert.match(openLibrary, /if \(olRulesFlight\) return olRulesFlight/);
  assert.match(openLibrary, /if \(document\.hidden\) return Promise\.resolve\(\)/);
  assert.match(openLibrary, /setTimeout\(function \(\) \{ ctl\.abort\(\); \}, 8000\)/);
});
