const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const root = path.resolve(__dirname, "..");
const original = JSON.parse(fs.readFileSync(path.join(root, "audio.json"), "utf8"));
const compactText = fs.readFileSync(path.join(root, "audio-search.json"), "utf8");
const compact = JSON.parse(compactText);
const fields = [
  "search_key", "youtube_id", "title", "author", "channel", "rights",
  "source", "matched_name", "matched_book_id", "parts"
];

test("search catalog is reproducible and has one row for every audio record", () => {
  execFileSync(process.execPath, [
    path.join(root, "scripts", "build-audio-search-index.cjs"), "--check"
  ]);
  const sourceBooks = Array.isArray(original) ? original : original.books;
  assert.deepEqual(compact.keys, fields);
  assert.equal(compact.books.length, sourceBooks.length);
  assert.equal(compact.books.length, 11069);
});

test("search catalog keeps ranking/matching metadata but no playback URLs", () => {
  const sourceBooks = Array.isArray(original) ? original : original.books;
  const positions = Object.fromEntries(compact.keys.map((key, i) => [key, i]));
  compact.books.forEach((row, i) => {
    const source = sourceBooks[i];
    assert.equal(row[positions.search_key], "r" + i);
    assert.equal(row[positions.title], source.title || "");
    assert.equal(row[positions.author], source.author || "");
    assert.equal(row[positions.matched_name], source.matched_name || "");
    assert.equal(row[positions.parts], (source.parts || []).length);
  });
  ["embed_url", "stream_url", "original_url", "drive_file_id"].forEach((key) => {
    assert.equal(compact.keys.includes(key), false);
  });
});

test("search catalog reduces cold payload and JSON parse work", () => {
  const sourceBytes = fs.readFileSync(path.join(root, "audio.json"));
  const compactBytes = Buffer.from(compactText);
  assert.ok(compactBytes.length < sourceBytes.length * 0.6);
  assert.ok(zlib.gzipSync(compactBytes).length <
    zlib.gzipSync(sourceBytes).length);
});
