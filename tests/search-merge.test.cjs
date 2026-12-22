const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const html = require("fs").readFileSync("index.html","utf8");
test("empty or incomplete live search preserves exact titles and formats with updated links",()=>{
  const ctx=vm.createContext({
    authorOf:()=>"",
    fmtOfBook:(n)=>{const m=String(n||"").toLowerCase().match(/\.(pdf|epub|mobi)$/);return m?m[1].toUpperCase():"";},
    isVolumeSeg:(s)=>/^(খণ্ড|খন্ড|পর্ব|ভাগ|Part|Vol\.?|Volume)([\s,–\-]|$)/i.test(String(s||"").trim())&&/[০-৯0-9IVX]/.test(String(s||""))
  });
  vm.runInContext(html.slice(html.indexOf("  var searchAliases"),html.indexOf("  function searchEditionGroups")),ctx);
  const pdf={name:"সাতকাহন - লেখক.pdf",read:"old"};
  const epub={name:"সাতকাহন - লেখক.epub"};
  const latest={...pdf,read:"new"};
  const partial={name:"সাতকাহন দ্বিতীয় পর্ব.pdf"};
  assert.deepEqual([...ctx.mergeSearchMatches([partial,latest],[pdf,epub],"satkahon")],[epub,latest,partial]);
  assert.deepEqual([...ctx.mergeSearchMatches([],[pdf],"satkahon")],[pdf]);
  const v1={name:"সাতকাহন - খণ্ড ১.pdf"};
  const v2={name:"সাতকাহন - খণ্ড ২.epub"};
  assert.deepEqual([...ctx.mergeSearchMatches([v1,v2],[],"satkahon")],[v1,v2]);
});
