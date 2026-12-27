const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const marker = "/* Boi Aranya duplicate grouping core";
const start = html.indexOf("(function (root) {", html.indexOf(marker));
const endMarker = '})(typeof window !== "undefined" ? window : this);';
const end = html.indexOf(endMarker, start) + endMarker.length;
const context = { window: {}, module: { exports: {} } };
vm.runInNewContext(html.slice(start, end), context);
const BoiGroup = context.module.exports;

function group(titles) {
  return BoiGroup.groupRows(titles.map((item) => ({
    title: item.title,
    author: item.author,
    format: "PDF"
  })), {
    mergeLanguages: true,
    title: (row) => row.title,
    author: (row) => row.author,
    format: (row) => row.format
  });
}

test("numeric volumes 10 and 11 keep separate identities", () => {
  assert.notEqual(
    BoiGroup.titleKey("A Shared Title 10", "Same Author"),
    BoiGroup.titleKey("A Shared Title 11", "Same Author")
  );
  assert.equal(group([
    { title: "A Shared Title 10", author: "Same Author" },
    { title: "A Shared Title 11", author: "Same Author" }
  ]).length, 2);
});

test("same title with different authors stays split; author subsets merge", () => {
  const entries = group([
    { title: "The Same Book", author: "Jane Austen" },
    { title: "The Same Book", author: "Austen" },
    { title: "The Same Book", author: "Mark Twain" }
  ]);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].copyCount, 2);
});

test("summary and marked adaptations remain separate from the full book", () => {
  const entries = group([
    { title: "The Same Book", author: "Jane Austen" },
    { title: "The Same Book - Abridged Summary", author: "Jane Austen" },
    { title: "The Same Book - Graphic Novel", author: "Jane Austen" },
    { title: "The Same Book - Workbook", author: "Jane Austen" },
    { title: "The Same Book - Companion", author: "Jane Austen" }
  ]);
  assert.equal(entries.length, 5);
});

test("2400 shared-title rows remain distinct without quadratic author scans", () => {
  const rows = Array.from({ length: 2400 }, (_, i) => ({
    title: "Shared Common Title",
    author: "SharedToken Person" + i,
    format: "PDF"
  }));
  const entries = BoiGroup.groupRows(rows, {
    mergeLanguages: true,
    title: (row) => row.title,
    author: (row) => row.author,
    format: (row) => row.format
  });
  assert.equal(entries.length, 2400);
});
