const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const base = fs.readFileSync('backend/accounts/book-requests.gs','utf8');
const html = fs.readFileSync('index.html','utf8');
const ui = fs.readFileSync('assets/book-requests.js','utf8');
function rig(opts={}){
  const sheets=new Map(), mail=[], owners={a:'reader-a@example.test',b:'reader-b@example.test',admin:'admin@example.test'};
  const make=()=>({rows:[],appendRow(row){this.rows.push(row);},getLastRow(){return this.rows.length;},
    getRange(row,col,n=1,w=1){const sheet=this;return {getValues(){return sheet.rows.slice(row-1,row-1+n).map(r=>r.slice(col-1,col-1+w));},setValue(v){sheet.rows[row-1][col-1]=v;}};}});
  let serial=0;
  const ctx=vm.createContext({baAcct_json_:x=>x,
    baAcct_verifyToken_:x=>owners[x]?{email:owners[x]}:null,
    baAcct_isAdmin_:x=>x===owners.admin,
    baAcct_getSpreadsheet_:()=>({getSheetByName:k=>sheets.get(k),insertSheet:k=>{const t=make();sheets.set(k,t);return t;}}),
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    SpreadsheetApp:{flush(){}},
    Utilities:{getUuid:()=> `00000000-0000-4000-8000-${String(++serial).padStart(12,'0')}`},
    UrlFetchApp:{fetch:u=>({getResponseCode:()=>u.endsWith('/valid/')?200:404})},
    MailApp:{sendEmail:(...a)=>{if(opts.mailFail)throw Error('quota');mail.push(a);}}
  });
  new vm.Script(base).runInContext(ctx);
  const go=(action,idToken,p={})=>ctx.baBookReqRoute_(action,{idToken,...p});
  return {go,ctx,mail,sheets,owners};
}
test('guest cannot access account requests; reader sees only own requests; admins never leak owner email in results',()=>{
  const {go}=rig();
  assert.equal(go('submitBookRequest','none',{title:'A'}).error,'auth');
  assert.equal(go('adminBookRequests','a').error,'forbidden');
  const r=go('submitBookRequest','a',{title:' Satkahon ',author:' Author ',note:'Private notes',owner:'reader-b@example.test'});
  assert.equal(r.request.status,'new');
  assert.equal(go('myBookRequests','a').requests[0].note,'Private notes');
  assert.equal(go('myBookRequests','b').requests.length,0);
  const admin=go('adminBookRequests','admin');
  assert.equal(admin.requests.length,1);
  assert(!JSON.stringify(admin).includes('reader-a@example.test'));
});
test('normalized duplicate requests are reused per account, preserving distinct authors',()=>{
  const {go}=rig();
  const a=go('submitBookRequest','a',{title:'SATKAHON',author:' Author '});
  const b=go('submitBookRequest','a',{title:' satkahon ',author:'author'});
  assert.equal(a.request.id,b.request.id);
  assert.equal(b.duplicate,true);
  assert.equal(go('submitBookRequest','a',{title:'satkahon',author:'another'}).duplicate,undefined);
  assert.notEqual(go('submitBookRequest','b',{title:'SAТKAHON',author:'author'}).request.id,a.request.id);
});
test('only admins change status; validated site link only when added; one email per actual change',()=>{
  const {go,mail,owners}=rig();
  const r=go('submitBookRequest','a',{title:'Satkahon'}).request;
  const p={requestId:r.id,status:'looking',expectedStatus:'new'};
  assert.equal(go('adminBookRequestUpdate','a',p).error,'forbidden');
  assert.equal(go('adminBookRequestUpdate','admin',p).email,'sent');
  assert.equal(go('adminBookRequestUpdate','admin',p).unchanged,true);
  assert.equal(go('myBookRequests','a').requests[0].bookPath,'');
  const add={requestId:r.id,status:'added',expectedStatus:'looking'};
  assert.equal(go('adminBookRequestUpdate','admin',{...add,bookPath:'https://example.test/book/valid/'}).error,'invalid_book_url');
  assert.equal(go('adminBookRequestUpdate','admin',{...add,bookPath:'/book/missing/'}).error,'book_not_found');
  assert.equal(go('adminBookRequestUpdate','admin',{...add,bookPath:'/book/valid',expectedStatus:'new'}).error,'stale');
  assert.equal(go('adminBookRequestUpdate','admin',{...add,bookPath:'/book/valid'}).email,'sent');
  assert.equal(go('adminBookRequestUpdate','admin',{...add,bookPath:'/book/valid'}).unchanged,true);
  assert.equal(go('myBookRequests','a').requests[0].bookPath,'/book/valid/');
  assert.equal(mail.length,2); assert(mail.every(m=>m[0]===owners.a));
  assert(mail[1][2].includes('https://boi-aranya.pages.dev/book/valid/'));
});
test('notification failure does not roll back the saved status; ordinary users cannot read audit',()=>{
  const {go,ctx}=rig({mailFail:true});
  const r=go('submitBookRequest','a',{title:'A'}).request;
  assert.equal(go('adminBookRequestUpdate','admin',{requestId:r.id,expectedStatus:'new',status:'looking'}).email,'failed');
  assert.equal(go('myBookRequests','a').requests[0].status,'looking');
  assert.equal(ctx.baBookReqAuditRule_('admin@example.test','all','',false),true);
  assert.equal(go('adminBookDownloadAudit','a').error,'forbidden');
  assert.equal(go('adminBookDownloadAudit','admin').entries[0].blocked,false);
});
test('UI scripts parse; both account and guest paths remain; new controls have one ID each',()=>{
  new vm.Script(ui);
  for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(!/src=|application\/(?:ld\+)?json/.test(m[1]))new vm.Script(m[2]);
  }
  assert(html.includes('fetch("/api/request"'));assert(html.includes('window.baBookReqSubmit(title, author, note, st, btn)'));
  for(const id of ['acctMenuRequests','bookReqMine','bookReqStats','bookReqAdminList','bookReqAudit','bookReqConfirmCheck'])assert.equal(html.split('id="'+id+'"').length,2);
  assert(html.includes('!document.getElementById("bookReqConfirmCheck").checked'));
});

test('admin accepts Bengali slugs from pasted site links and rejects other destinations',()=>{
  const f=vm.runInNewContext(ui.slice(ui.indexOf("  function adminBookPath"),ui.indexOf("  function linkFor"))+";adminBookPath",{URL});
  const path='/book/সাতকাহন/';
  assert.equal(f(path),encodeURI(path));
  assert.equal(f("https://boi-aranya.pages.dev"+encodeURI(path)),encodeURI(path));
  assert.equal(f("https://other.example"+path),"");
});
