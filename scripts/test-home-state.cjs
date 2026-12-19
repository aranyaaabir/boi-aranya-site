// Fast dependency-free smoke tests. For browser/computed-style tests, use test-mobile-home.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(process.argv[2] || path.join(__dirname,'../index.html'),'utf8');
for (const [i, m] of Array.from(html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)).entries()){
  if (m[1].includes('application/ld+json')) continue;
  new vm.Script(m[2],{filename:`inline-script-${i}.js`});
}
const elements = new Map();
class Node {
  constructor(){this.children=[];this.events={}; this.hidden=true; this._text='';}
  appendChild(el){this.children.push(el);}
  addEventListener(action,fn){this.events[action]=fn;}
  get textContent(){return this._text + this.children.map(e=>e.textContent).join('');}
  set textContent(s){this._text=String(s);this.children=[];}
}
const state = {user:null,positions:{same:{page:99,title:'Guest data never used'}}};
let locale='en';
let pendingResolve;
let called=0;
let opened;
const window = new Node();
const context = vm.createContext({
  document: {getElementById(id){if (!elements.has(id)) elements.set(id,new Node()); return elements.get(id);},createElement:()=>new Node()},
  window, changeReaderScope(){}, baAcctSignOut(){state.user=null;run('refreshHomeReadingIdentity(null)');}, baAcct:state, baAcctState:()=>state, baAcctHideNotice:()=>{},
  BA_SESS_KEY:'boiAranyaAcct', t:(bn,en)=>locale==='bn'?bn:en,
  fmtNum:n=>n.toLocaleString(locale==='bn'?'bn-BD':'en-US'),
  shelfCleanTitle:s=>String(s||'').replace(/\.(pdf|epub)$/i,''),
  allBooks:null, readerOpenSeq:0, bookToken:r=>r.token,
  fetch:async function(){called++; return new Promise(r=>{pendingResolve=()=>r({ok:true,json:async()=>({ok:true,result:{token:'same',read:'/api/book?t=same'}})});});},
  openReader:(name,url,opts)=>{opened={url,page:opts.homeResume.position.page};},
  isVolumeSeg:s=>/^(?:খণ্ড |Vol )/.test(s),
  authorOf:book=>book.author,
  authorKey:s=>s.trim().toLowerCase()
});
const range=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to));
vm.runInContext(range('  var homeReading = null,','  function baAcctSessionSave(){'), context);
vm.runInContext(range('  function appendCardName(', '  // --- Format filter chips'),context);
const run=s=>vm.runInContext(s,context);
const el=id=>context.document.getElementById(id);

async function test(){
  run('refreshHomeReadingIdentity(null)');
  assert.equal(el('homeContinue').hidden,true);
  state.user={email:'first@example.test'}; run('refreshHomeReadingIdentity(baAcctState().user); var firstScope=homeReading; firstScope.sync=1;');
  state.user={email:'second@example.test'}; run('refreshHomeReadingIdentity(baAcctState().user); var secondScope=homeReading; secondScope.sync=1;');
  run('homeReadingSync(firstScope,1,{wrong:{page:17,title:"Other account.pdf"}})');
  assert.equal(el('homeContinueBook').textContent,'');
  run('homeReadingSync(secondScope,1,{same:{page:15,pages:46,title:"Right account.pdf",updated:"2026-01-02T00:00:00Z"},old:{page:7,title:"Older.epub",updated:"2026-01-01T00:00:00Z"},deleted:{page:0,title:"Deleted.pdf",updated:"2026-01-03T00:00:00Z"}})');
  assert.equal(el('homeContinue').hidden,false);
  assert.equal(el('homeContinueBook').textContent,'Right account');
  assert.equal(el('homeContinuePage').textContent,'Page 15 / 46');
  assert.equal(called,0);
  el('homeContinueOpen').events.click();
  assert.equal(called,1);
  pendingResolve();
  await new Promise(setImmediate);
  assert.deepEqual(opened,{url:'/api/book?t=same',page:15});
  locale='bn'; run('renderHomeContinue()');
  assert.equal(el('homeContinuePage').textContent,'পৃষ্ঠা ১৫ / ৪৬');
  run('homeReadingSave("current",{page:23,title:"Current book.epub",updated:"2026-01-04T00:00:00Z"},secondScope)');
  assert.equal(el('homeContinueBook').textContent,'Current book');
  run('homeReadingSave("current",{page:0,title:"Current book.epub",updated:"2026-01-04T00:00:01Z"},secondScope)');
  assert.equal(el('homeContinueBook').textContent,'Right account');
  opened=null;
  el('homeContinueOpen').events.click();
  window.events.storage({key:'boiAranyaAcct',newValue:null});
  pendingResolve();
  await new Promise(setImmediate);
  assert.equal(opened,null);
  assert.equal(el('homeContinue').hidden,true);
  assert.equal(el('homeContinueBook').textContent,'');
  run('homeReadingSync(secondScope,1,{same:{page:17,title:"Should remain hidden"}})');
  assert.equal(el('homeContinueBook').textContent,'');
  context.label=new Node();
  context.book={name:'সাতকাহন - সমরেশ মজুমদার - খণ্ড ২.pdf',author:'সমরেশ মজুমদার'};
  run('appendCardName(label, book)');
  assert.deepEqual(context.label.children.map(e=>[e.className,e.textContent]),[
    ['card-desktop-name', context.book.name], ['card-mobile-name','সাতকাহন'], ['card-mobile-volume','খণ্ড ২'], ['fmt','PDF']
  ]);
  console.log('Passed JS syntax, private account state, resume lookup, language, and book title/volume smoke tests.');
}
test().catch(err=>{console.error(err);process.exitCode=1;});
