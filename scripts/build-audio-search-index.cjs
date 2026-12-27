const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "audio.json");
const outputPath = path.join(root, "audio-search.json");
const keys = [
  "search_key", "youtube_id", "title", "author", "channel", "rights", "source",
  "matched_name", "matched_book_id", "parts"
];

const source = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
const books = Array.isArray(source) ? source : source.books;
if (!Array.isArray(books)) throw new Error("audio.json has no books array");

const compact = books.map((book, index) => keys.map((key) => {
  if (key === "search_key") return "r" + index;
  if (key === "parts") return Array.isArray(book.parts) ? book.parts.length : 0;
  return book[key] == null ? "" : book[key];
}));
const output = JSON.stringify({ version: 1, keys, books: compact });

if (process.argv.includes("--check")) {
  const current = fs.existsSync(outputPath)
    ? fs.readFileSync(outputPath, "utf8").trim()
    : "";
  if (current !== output) {
    console.error("audio-search.json is stale; run scripts/build-audio-search-index.cjs");
    process.exitCode = 1;
  }
} else {
  fs.writeFileSync(outputPath, output + "\n");
  console.log(`Wrote ${books.length} audio search records (${Buffer.byteLength(output)} bytes).`);
}
