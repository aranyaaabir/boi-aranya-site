import assert from "node:assert/strict";
import test from "node:test";
import { onRequest } from "../functions/api/_middleware.js";

const preview="https://review-7.boi-aranya.pages.dev";
const site="https://boi-aranya.pages.dev";
const call=(path, options={}, origin=preview, env={})=>onRequest({
  request:new Request(origin+path,options), env, next:()=>new Response("local",{status:202})
});

test("only public GETs on secretless Pages previews, keeping fast search local",async t=>{
  t.mock.method(globalThis,"fetch",()=>assert.fail("unexpected external request"));
  for(const host of [site,preview+".invalid","https://example.com"]){
    assert.equal((await call("/api/search?q=hello",{},host)).status,202);
  }
  for(const env of [{BOI_EXEC_URL:"fixture"},{BOI_TOKEN_KEY:"fixture"}]){
    assert.equal((await call("/api/search?q=hello",{},preview,env)).status,202);
  }
  for(const path of ["/api/search?q=abc&fast=1","/api/search?q=abc&suggest=1",
    "/api/request","/api/count","/api/chat","/api/contact","/api/anything"]){
    assert.equal((await call(path)).status,202);
  }
  for(const method of ["POST","PUT","DELETE","HEAD"])assert.equal((await call("/api/all",{method})).status,202);
  assert.equal((await call("/api/cover?id=private")).status,400);
  assert.equal((await call("/api/book?t=opaque&name=x.epub")).status,403);
});

test("public catalog GETs cannot forward credentials, unrelated parameters or redirects",async t=>{
  const sent=[];
  t.mock.method(globalThis,"fetch",async (url,init)=>{
    sent.push(url);
    assert.equal(init.method,"GET");
    assert.equal(init.redirect,"manual");
    assert.deepEqual([...init.headers],[]);
    return new Response("ok",{headers:{"Set-Cookie":"private"}});
  });
  for(const path of ["/api/search?q=satkahon&nocount=1","/api/search?popular=1",
    "/api/search?recent=1","/api/cover?t=opaque","/api/resolve?t=opaque","/api/all"]){
    const input=path.replace("&nocount=1","")+(path.includes("?")?"&":"?")+"target=https://other.invalid&nocount=0&id=private";
    const response=await call(input,{headers:{Authorization:"fixture",Cookie:"fixture"}});
    assert.equal(sent.pop(),site+path);
    assert.equal(response.headers.get("Set-Cookie"),null);
  }
  globalThis.fetch.mock.mockImplementation(async()=>Response.redirect("https://other.invalid"));
  assert.equal((await call("/api/all")).status,502);
});

test("reader passes range or EPUB header only, never reclassifies downloads, preserves 403",async t=>{
  t.mock.method(globalThis,"fetch",async(url,init)=>{
    const target=new URL(url);
    assert.equal(target.origin,site);
    assert.equal(target.pathname,"/api/book");
    if(target.searchParams.has("dl")){
      assert.equal(target.searchParams.get("dl"),"1");
      assert.deepEqual([...init.headers],[]);
      return new Response("Blocked",{status:403});
    }
    if(target.searchParams.get("name")==="x.epub"){
      assert.equal(init.headers.get("X-Boi-Reader"),"1");
      return new Response("epub");
    }
    assert.equal(init.headers.get("Range"),"bytes=0-3");
    return new Response("%PDF",{status:206,headers:{"Content-Range":"bytes 0-3/100"}});
  });
  const pdf="/api/book?t=opaque&name=x.pdf";
  const r=await call(pdf,{headers:{Range:"bytes=0-3"}});
  assert.equal(r.status,206);
  assert.equal(r.headers.get("Content-Range"),"bytes 0-3/100");
  assert.equal((await call(pdf+"&dl=1",{headers:{Range:"bytes=0-3"}})).status,403);
  assert.equal((await call(pdf,{headers:{"Sec-Fetch-Dest":"document"}})).status,403);
  assert.equal((await call("/api/book?t=opaque&name=x.epub",{headers:{"X-Boi-Reader":"1"}})).status,200);
});
