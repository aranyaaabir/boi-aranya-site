const test = require("node:test");
const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const path = require("node:path");

global.window = {};
const mostSearched = require("../assets/most-searched.js");

test("ten instant most-searched cards have local covers", () => {
  assert.equal(mostSearched.STATIC_CARDS.length, 10);
  for (const card of mostSearched.STATIC_CARDS) {
    assert.equal(existsSync(path.resolve(__dirname, "..", card.cover.slice(1))), true, card.cover);
  }
});

test("cover fill requires matching title and author", () => {
  const resolved = { row: { name: "Shared title", author: "Author B" } };
  const otherAuthor = { row: { name: "Shared title", author: "Author A" }, cover: "/wrong-cover.jpg" };
  mostSearched.mergeCards([resolved], [otherAuthor]);
  assert.equal(resolved.cover, "");
});

test("coverless popular results keep the instant cover-ready fallback", () => {
  const cards = mostSearched.mergeCards(
    [{ row: { name: "Unmapped title", author: "Unknown author" } }],
    mostSearched.staticCards()
  );
  assert.equal(cards.length, 10);
  assert.equal(cards.every((card) => !!card.cover), true);
});

test("homepage listen hints match exact available titles only", () => {
  assert.equal(mostSearched.hasAudioTitle(["Tuesdays with Morrie"]), true);
  assert.equal(mostSearched.hasAudioTitle(["Tuesdays with Morrie biography"]), false);
});
