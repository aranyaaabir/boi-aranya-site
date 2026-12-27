const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const BaMostSearched = require("../assets/most-searched.js");

test("ten instant Most Searched cards retain verified real covers", () => {
  const cards = BaMostSearched.staticCards();
  assert.equal(cards.length, 10);
  cards.forEach((card) => {
    assert.match(card.cover, /^\/assets\/covers\//);
    assert.equal(fs.existsSync(path.resolve(__dirname, "..", card.cover.slice(1))), true);
  });
});

test("a coverless popular result cannot displace an instant covered card", () => {
  const result = BaMostSearched.mergeCards([{
    term: "Unknown title",
    row: { name: "Unknown title", author: "Unknown author" },
    rows: [{ name: "Unknown title", author: "Unknown author" }],
    variants: [],
    cover: ""
  }], BaMostSearched.staticCards());
  assert.equal(result.length, 10);
  assert.ok(result.every((card) => !!card.cover));
  assert.ok(result.every((card) => card.row.name !== "Unknown title"));
});

test("a same-title result by another author cannot borrow the static cover", () => {
  const result = BaMostSearched.mergeCards([{
    term: "উপন্যাস সমগ্র ৬",
    row: { name: "উপন্যাস সমগ্র ৬", author: "অন্য লেখক" },
    rows: [{ name: "উপন্যাস সমগ্র ৬", author: "অন্য লেখক" }],
    variants: [],
    cover: ""
  }], BaMostSearched.staticCards());
  assert.ok(result.every((card) => !!card.cover));
  assert.notEqual(result[0].row.author, "অন্য লেখক");
});

test("curated listen eligibility remains exact rather than substring-based", () => {
  const registry = [{ title: "Tuesdays with Morrie", author: "Mitch Albom" }];
  assert.equal(BaMostSearched.audioHit(registry, ["Tuesdays with Morrie"]), true);
  assert.equal(BaMostSearched.audioHit(registry, ["Tuesdays with"]), false);
});

test("homepage Most Searched avoids full audio registry and adds real download links", () => {
  const source = fs.readFileSync("assets/most-searched.js", "utf8");
  assert.doesNotMatch(source, /fetchJson\(["']audio\.json/);
  assert.match(source, /baAppendDlChips\(actions, downloadable, row\)/);
});
