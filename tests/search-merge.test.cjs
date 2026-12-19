const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const html = require("fs").readFileSync("index.html","utf8");
test("empty or incomplete live search preserves exact titles and formats with updated links",()=>{
  const ctx=vm.createContext({authorOf:()=>""});
  vm.runInContext(html.slice(html.indexOf("  var searchAliases"),html.indexOf("  function searchEditionGroups")),ctx);
  const pdf={name:"সাতকাহন - লেখক.pdf",read:"old"};
  const epub={name:"সাতকাহন - লেখক.epub"};
  const latest={...pdf,read:"new"};
  const partial={name:"সাতকাহন দ্বিতীয় পর্ব.pdf"};
  assert.deepEqual([...ctx.mergeSearchMatches([partial,latest],[pdf,epub],"satkahon")],[latest,epub,partial]);
  assert.deepEqual([...ctx.mergeSearchMatches([],[pdf],"satkahon")],[pdf]);
});
