const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const marker = "/* Boi Aranya duplicate grouping core";
const start = html.indexOf("(function (root) {", html.indexOf(marker));
const endMarker = '})(typeof window !== "undefined" ? window : this);';
const end = html.indexOf(endMarker, start) + endMarker.length;
const groupingContext = { window: {}, module: { exports: {} } };
vm.runInNewContext(html.slice(start, end), groupingContext);

const window = { BoiGroup: groupingContext.module.exports };
const context = {
  window,
  document: { readyState: "loading", addEventListener() {} },
  URLSearchParams
};
vm.runInNewContext(fs.readFileSync("audio.js", "utf8"), context);
const audio = window.__baAudioDedupe;

test("audio search keeps one Bangla and one English choice, preferring Boi Aranya", () => {
  const kept = audio.bestAudioPerLanguage([
    {
      title: "Rich Dad Poor Dad | Bangla Audio Book",
      author: "Robert Kiyosaki",
      channel: "External audiobook",
      youtube_id: "external-bn",
      rights: "external"
    },
    {
      title: "Rich Dad Poor Dad | Bangla Audio Book",
      author: "Robert Kiyosaki",
      channel: "Boi Aranya",
      rights: "own",
      drive_file_id: "owner-bn"
    },
    {
      title: "Rich Dad Poor Dad | English Audiobook",
      author: "Robert Kiyosaki",
      channel: "External audiobook",
      youtube_id: "external-en",
      rights: "external"
    }
  ]);
  assert.deepEqual(Array.from(kept, (item) => item.lang), ["bn", "en"]);
  assert.equal(kept[0].entry.channel, "Boi Aranya");
  assert.equal(kept[1].entry.youtube_id, "external-en");
});

test("homepage audiobook search defers the full registry until playback", () => {
  const source = fs.readFileSync("audio.js", "utf8");
  assert.match(source, /fetch\("audio-search\.json\?v=round2"/);
  assert.match(source, /isDeepLink \? loadRegistry\(\) : loadSearchRegistry\(\)/);
});
