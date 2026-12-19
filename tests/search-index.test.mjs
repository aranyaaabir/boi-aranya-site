import { onRequest } from "../functions/book/[[slug]].js";
import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { buildSearchShards, searchBucket, searchShard, MAX_SHARD_BYTES, SEARCH_SHARDS,
  SEARCH_INDEX_VERSION, SEARCH_LIMIT, SUGGEST_LIMIT } from "../functions/_lib/search-index.mjs";
import { serveIndexedSearch } from "../functions/_lib/search-route.mjs";

function book(name, author, i) {
  return {name, folder:`Bangla/Collection/Novel/${author}`, read:`/api/book?t=book${i}&name=${encodeURIComponent(name)}`,
    dl:`/api/book?t=book${i}&dl=1&name=${encodeURIComponent(name)}`, cover:`/api/cover?t=cover${i}`};
}
const rows = [
  book("সাতকাহন - সমরেশ মজুমদার.pdf", "সমরেশ মজুমদার", 1),
  book("সাতকাহন - সমরেশ মজুমদার.epub", "সমরেশ মজুমদার", 2),
  book("সাতকাহন কীভাবে... - সমরেশ মজুমদার.pdf", "সমরেশ মজুমদার", 3),
  book("Miss Marple - Agatha Christie.epub", "Agatha Christie", 4),
  book("চার অধ্যায় - রবীন্দ্রনাথ ঠাকুর.pdf", "রবীন্দ্রনাথ ঠাকুর", 5),
  book("খেলার সাথী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ২.mobi", "রবীন্দ্রনাথ ঠাকুর", 6),
  {...book("সাতকাহন - Unsafe.pdf", "Unsafe", 7), read:"https://source.invalid/file"},
  book("telegra.ph.epub", "Noise", 8),
  book("Other.cfg", "Noise", 9)
];
const {count,shards} = buildSearchShards(rows, [["সমরেশ মজুমদার","Samaresh Majumdar"],
  ["রবীন্দ্রনাথ ঠাকুর","Rabindranath Tagore"],["আগাথা ক্রিস্টি","Agatha Christie"]]);
const search = (q, suggest) => searchShard(shards[searchBucket(q)] || [], q, suggest);

test("Latin aliases and Bengali variants find the correct title and all editions with unchanged links", () => {
  assert.equal(count, 6);
  for (const query of ["satkahon","shatkahon","সাতকাহন","\u200cসাতকাহন"]) {
    assert.deepEqual(search(query).slice(0,2),rows.slice(0,2));
    assert.equal(search(query).length,3);
  }
  assert.deepEqual(search("চার অধ্যায়"),[rows[4]]); // composed/decomposed Bangla
  assert.deepEqual(search("খণ্ড 2"),[rows[5]]); // Latin/Bengali numerals
});
test("metadata-only, deduplicated bilingual author and title suggestions", () => {
  for (const q of ["রবীন্দ্র","rabindranath","tagore"]) {
    assert.deepEqual(search(q, true).find(i=>i.kind==="author"),
      {text:"রবীন্দ্রনাথ ঠাকুর",detail:"",kind:"author"});
    assert.equal(search(q).length,2);
  }
  const titles = search("sat",true).filter(i=>i.kind==="title");
  assert.equal(titles.filter(i=>i.text==="সাতকাহন").length,1);
  assert.ok(!JSON.stringify(titles).includes("/api/"));
  assert.deepEqual(search("unmatched"),[]);
  assert.deepEqual(search("a",true),[]);
  assert.deepEqual(search("telegra"),[]);
});
test("bounded query, no production binding needed, staleness detected", async () => {
  let downloads = 0;
  const generate = Date.now();
  const context = (origin, generated) => ({request: new Request(origin), env: { ASSETS: {
    fetch() { downloads++; return new Response(JSON.stringify({v:SEARCH_INDEX_VERSION,generated,rows:shards[searchBucket("satkahon")]})); }
  }}});
  const preview = context("https://hash.preview.invalid/api/search", generate);
  const res = await serveIndexedSearch(preview,"satkahon",true);
  assert.equal(res.status,200);
  assert.match(res.headers.get("Server-Timing"),/^search-index;dur=/);
  assert.equal((await res.json()).suggestions[0].text,"সাতকাহন");
  const fast = await serveIndexedSearch(preview,"satkahon",false);
  assert.equal((await fast.json()).results[0].read,rows[0].read);
  assert.equal(downloads,1);
  const empty = await serveIndexedSearch(preview,"x".repeat(500),false);
  assert.equal((await empty.json()).indexed,false);
  assert.equal(downloads,1);
  const stale = await serveIndexedSearch(context("https://old.preview.invalid/api/search", generate - 32 * 864e5),"satkahon",false);
  assert.equal((await stale.json()).indexed,false);
  const missing = await serveIndexedSearch({request:new Request("https://missing.preview.invalid/api/search"), env:{}},"satkahon",true);
  assert.deepEqual(await missing.json(),{ok:true,indexed:false,suggestions:[]});
});
test("full generator with 50,013-book fixture emits bounded assets and keeps dynamic page files", async () => {
  const temp = mkdtempSync(join(tmpdir(),"boi-search-test-"));
  try {
    const file = new URL("../scripts/generate-book-pages.mjs", import.meta.url);
    const program = `
      const e=encodeURIComponent;
      const a="ABCDEFGHIJKLMNOPQRSTUVWXYZ";
      const words=["River","Seaside","Mystery","Desert","অরণ্য","ছায়া","কবিতা","জীবন","পাহাড়","নদী","বিজ্ঞান"];
      const results=Array.from({length:50013},(_,i)=>{
        const name=i===0?"চার অধ্যায় - রবীন্দ্রনাথ ঠাকুর.pdf":a[i%26]+a[Math.floor(i/26)%26]+" "+words[i%words.length]+" "+i+" - "+a[(4*i)%26]+"w Author "+(i%1415)+".pdf";
        return {name,folder:"Bangla/Col/Novel/"+(i===0?"রবীন্দ্রনাথ ঠাকুর":a[(4*i)%26]+"w Author "+(i%1415)),read:"/api/book?t=book"+i+"&name="+e(name),dl:"/api/book?t=book"+i+"&dl=1&name="+e(name),cover:"/api/cover?t=cover"+i};
      });
      globalThis.fetch=async()=>new Response(JSON.stringify({ok:true,results}));
      await import(${JSON.stringify(file.href)});
    `;
    const build=spawnSync(process.execPath,["--input-type=module","-e",program],{cwd:temp,encoding:"utf8"});
    assert.equal(build.status,0,build.stderr);
    const artifacts=readdirSync(temp);
    assert.equal(artifacts.filter(f=>f.endsWith(".html")).length,0);
    assert.equal(artifacts.filter(f=>/^sitemap-\d+\.xml$/.test(f)).length,51);
    assert.match(readFileSync(join(temp,"sitemap-1.xml"),"utf8"),/https:\/\/boi-aranya.pages.dev\/book\//);
    const shardsPaths=readdirSync(join(temp,"search-index"));
    assert.ok(shardsPaths.length > SEARCH_SHARDS);
    let maxBytes=0,totalBytes=0;
    for(const path of shardsPaths){
      const size=readFileSync(join(temp,"search-index",path)).length;
      assert.ok(size<=MAX_SHARD_BYTES);
      totalBytes+=size;
      maxBytes=Math.max(maxBytes,size);
    }
    const assets = {fetch: async url => {
      const path = new URL(url).pathname;
      return path.startsWith("/book/") ? new Response("", {status:404})
        : new Response(readFileSync(join(temp,path)));
    }};
    const deployment = {env:{ASSETS:assets},waitUntil(){}};
    const all = readdirSync(join(temp,"book-index")).flatMap(path=>{
      const file=readFileSync(join(temp,"book-index",path));
      assert.ok(file.length<2*1024*1024);
      return JSON.parse(file);
    });
    assert.equal(new Set(all.map(row=>row[0])).size,50013);
    const urls = artifacts.filter(f=>/^sitemap-\d+\.xml$/.test(f)).flatMap(f=>
      Array.from(readFileSync(join(temp,f),"utf8").matchAll(/<loc>(.+?)<\/loc>/g),m=>m[1]));
    assert.equal(new Set(urls).size,50014);
    const origin = "https://preview.invalid";
    const searchContext = {...deployment,request:new Request(origin+"/api/search")};
    assert.equal((await (await serveIndexedSearch(searchContext,"author",false)).json()).results.length,SEARCH_LIMIT);
    globalThis.caches = {default:{match:async()=>null,put:async()=>{}}};
    try {
      const page = slug=>onRequest({...deployment,request:new Request(origin+"/book/"+encodeURIComponent(slug)+"/")});
      for (const [slug] of [all[0],all.at(-1),all.find(r=>r[1]==="চার অধ্যায়")]){
        const response = await page(slug);
        assert.equal(response.status,200);
        const canonical = "https://boi-aranya.pages.dev/book/"+encodeURIComponent(slug)+"/";
        assert.ok(urls.includes(canonical));
        assert.ok((await response.text()).includes('rel="canonical" href="'+canonical+'"'));
      }
      assert.equal((await page("not-a-real-book")).status,404);
    } finally { delete globalThis.caches; }
    const timing=[];
    for(const q of ["চার অধ্যায়","author","ri","antimatter"]){
      const before=performance.now();
      const shard=JSON.parse(readFileSync(join(temp,"search-index",searchBucket(q)+".json"),"utf8"));
      const matches=searchShard(shard.rows,q,false), suggestions=searchShard(shard.rows,q,true);
      timing.push([q,+(performance.now()-before).toFixed(1)]);
      assert.ok(matches.length<=SEARCH_LIMIT && suggestions.length<=SUGGEST_LIMIT);
      if(q==="চার অধ্যায়")assert.equal(matches[0].name,"চার অধ্যায় - রবীন্দ্রনাথ ঠাকুর.pdf");
    }
    console.log("Fixture asset total / largest bytes:",totalBytes,maxBytes,"file reads + rank timings (ms):",timing);
    assert.equal(JSON.parse(readFileSync(join(temp,"book-index.json"),"utf8")).count,50013);
  }finally{rmSync(temp,{recursive:true,force:true});}
});
