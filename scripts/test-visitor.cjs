// Optional visitor smoke test. Install playwright-core, jszip@3.10.1 and
// pdfjs-dist@3.11.174 outside the deployment root. Set BROWSER_PATH.
// A preview URL uses its HTML and request UI only. Never forward API, sign-in
// or mail traffic. All users, books, requests and responses are synthetic.
const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const JSZip=require("jszip");

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const preview=process.argv[2], site=preview||"https://fixture.invalid";
const books=["pdf","epub"].map(ext=>({
  name:"সাতকাহন - সমরেশ মজুমদার."+ext,folder:"Bangla/Col/Novel/সমরেশ মজুমদার",
  read:"/api/book?t="+ext+"&name=title."+ext,dl:"/api/book?t="+ext+"&dl=1"
}));
async function main(){
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  try {
    const p=await browser.newPage({viewport:{width:390,height:840},serviceWorkers:"block"});
    p.setDefaultTimeout(6000);
    const zip=new JSZip();
    const pages=[1,2,3,4,5];
    await p.setContent(pages.map(n=>'<p style="break-after:page">Page '+n+'</p>').join(""));
    const pdf=await p.pdf();
    zip.file("META-INF/container.xml",'<rootfile full-path="b.opf"/>');
    zip.file("b.opf",'<package><manifest>'+pages.map(n=>'<item id="p'+n+'" href="'+n+'.html" media-type="text/html"/>').join("")+
      '</manifest><spine>'+pages.map(n=>'<itemref idref="p'+n+'"/>').join("")+'</spine></package>');
    for(const n of pages)zip.file(n+".html","<html><body><p>Chapter "+n+" content ".repeat(300)+"</p></body></html>");
    const epub=await zip.generateAsync({type:"nodebuffer"});
    const errors=[], submitted=[], requests=[];
    let audioLoads=0;
    p.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
    let full=true;
    await p.route("**/*",async route=>{
      const r=route.request(),u=new URL(r.url()),path=u.pathname;
      const json=obj=>route.fulfill({json:obj});
      if(r.method()==="POST"){
        let body={};
        try{body=r.postDataJSON()}catch{}
        if(body.action==="submitBookRequest"||path==="/api/request")submitted.push(body.title);
        if(body.action==="getState"){
          const id=JSON.parse(Buffer.from(body.idToken.split(".")[1],"base64url")).email[0];
          return json({ok:true,data:{positions:{[id]:{title:id+" private",page:2,pages:5}}}});
        }
        if(body.action==="myBookRequests")return json({ok:true,requests:[{status:"added",title:"Test",bookPath:"/book/sample/"}]});
        return json({ok:true});
      }
      if(path==="/audio.json"){audioLoads++;return json({books:[{title:"empty",youtube_id:"synthetic1"},{title:"সাতকাহন",youtube_id:"synthetic2"}]})}
      if(u.origin===site&&(path==="/"||path==="/audio.js"||path.startsWith("/assets/book-requests."))&&r.method()==="GET"){
        if(preview)return route.continue();
        return route.fulfill({path:path==="/"?"index.html":"."+path});
      }
      if(u.hostname==="cdnjs.cloudflare.com"){
        const lib=path.endsWith("jszip.min.js")?"jszip/dist/jszip.min.js":"pdfjs-dist/build/"+path.split("/").pop();
        return route.fulfill({path:require.resolve(lib),contentType:"application/javascript"});
      }
      if(path==="/api/book"){
        const isPdf=u.searchParams.get("t")==="pdf";
        assert.equal(u.searchParams.getAll("name").length,1);
        if(!isPdf)assert.equal(r.headers()["x-boi-reader"],"1");
        if(isPdf&&!full)return route.fulfill({status:206,headers:{"content-range":"bytes 0-"+(pdf.length-1)+"/"+pdf.length},body:pdf});
        return route.fulfill({body:isPdf?pdf:epub});
      }
      if(path==="/api/search"&&u.searchParams.has("q")){
        requests.push(u.search);
        const q=u.searchParams.get("q"), fast=u.searchParams.has("fast");
        if(u.searchParams.has("suggest"))return json({suggestions:[{kind:"title",text:"সাতকাহন"}]});
        if(q==="stale")await sleep(600);
        if(q==="offline"&&!fast)return route.fulfill({status:503});
        await sleep(fast?60:220);
        return json({ok:true,results:q==="empty"||(!fast&&q!=="stale")?[]:books});
      }
      if(path.startsWith("/api/"))return json({ok:true,results:[]});
      return route.abort();
    });
    await p.goto(site,{waitUntil:"domcontentloaded",timeout:40000});
    const input=p.locator("#q");
    async function submit(q){await input.fill(q);await input.press("Enter")}
    await input.focus();
    await input.dispatchEvent("compositionstart");
    await input.fill("সাত");await sleep(300);
    assert.equal(requests.length,0);
    assert.equal(audioLoads,0);
    await input.dispatchEvent("compositionend");
    await p.locator("#bookSuggestion-0").waitFor();
    await input.press("ArrowDown");
    assert.equal(await input.getAttribute("aria-activedescendant"),"bookSuggestion-0");
    await input.press("Enter");
    const read=p.locator("#results .read");
    await read.first().waitFor();
    await sleep(350);
    assert.equal(await read.count(),2);
    assert.equal(audioLoads,1);
    for(const width of [320,390,1280]){
      await p.setViewportSize({width,height:840});
      await read.first().scrollIntoViewIfNeeded();
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll("#results .actions > *")].every(x=>{
          const box=x.getBoundingClientRect();return box.x>=0 && box.right<=innerWidth && box.width>0;
        })));
    }
    await p.setViewportSize({width:390,height:840});
    await p.locator("#searchFmtRow button").nth(2).click();
    assert.equal(await read.count(),1);
    await p.locator("#searchFmtRow button").first().click();
    for (const [i,kind] of [[0,"pdf"],[1,"epub"],[0,"pdf"]]){
      await read.nth(i).click();
      await p.waitForFunction(k=>baAcctState().session?.kind===k,kind);
      assert.equal(await p.evaluate(()=>document.activeElement.id),"readerClose");
      if(kind==="pdf")full=false;
      await p.evaluate(()=>{const st=baAcctState();st.noticeTarget=3;baAcctJumpToSaved()});
      await p.waitForFunction(()=>baAcctComputePage()===3);
      await p.keyboard.press("Escape");
      await p.locator("#readerOverlay").waitFor({state:"hidden"});
      assert.ok(await read.nth(i).evaluate(x=>x===document.activeElement));
      await read.nth(i).click();
      await p.locator("#readerPosGo").click();
      await p.waitForFunction(()=>baAcctComputePage()===3);
      await p.locator("#readerClose").click();
    }
    await submit("offline");await p.locator("#searchRetry").waitFor();
    assert.equal(await read.count(),2);
    await p.evaluate(()=>{document.documentElement.lang="bn";curLang="bn"});
    await submit("stale");await submit("empty");
    await p.locator("[data-ba-audio]").first().waitFor();
    await p.locator("#searchRequestBook").click();await sleep(720);
    assert.equal(await p.locator("#rqTitle").inputValue(),"empty");
    assert.equal(await read.count(),0);
    assert.deepEqual(submitted,[]);
    await p.evaluate(()=>closeReq());
    const login=async id=>{
      await p.evaluate(id=>baAcctOnCredential({credential:"test."+btoa(JSON.stringify({email:id+"@example.test",exp:Date.now()/1000+3600}))+".fixture"}),id);
      await p.waitForFunction(id=>document.querySelector("#homeContinueBook").textContent===id+" private",id);
    };
    await login("a");
    await p.evaluate(()=>document.querySelector("#acctMenuRequests").click());
    await p.locator("#bookReqMineList a").waitFor({state:"visible"});
    await p.locator("#bookReqMineList a").click({trial:true});
    assert.equal(await p.locator("#bookReqMineList a").getAttribute("href"),"/book/sample/");
    await login("b");
    assert.deepEqual(await p.evaluate(()=>Object.keys(baAcctState().positions)),["b"]);
    assert.doesNotMatch(await p.locator("#shelfContinueList").textContent(),/a private/);
    await p.evaluate(()=>baAcctSignOut());
    assert.equal(await p.locator("#homeContinue").isHidden(),true);
    assert.doesNotMatch(await p.locator("#shelfContinueList").textContent(),/private/);
    assert.deepEqual(errors,[]);
    console.log("Passed",site,"IME, keyboard, filters, widths, PDF 200/206 + EPUB resume, offline/stale/empty, prefill, account switch, View, sign-out");
  } finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
