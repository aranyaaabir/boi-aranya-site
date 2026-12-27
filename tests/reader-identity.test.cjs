const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const html = require("fs").readFileSync("index.html","utf8");
const block = (a,b) => html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
test("switch, pending retry, cross-tab sign out and legacy local data", async () => {
  const noop = () => {}, storage = new Map([["boiAranyaPositions",'{"private":{"page":3}}']]);
  let retry, storageChange, calls=0;
  const context = vm.createContext({
    document:{querySelectorAll:()=>[]},window:{addEventListener:(key,f)=>storageChange=f},
    clearTimeout, setTimeout:f=>retry=f, localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    GUEST_MODE:false, BOI_ACCOUNTS_ENDPOINT:"fixture", BA_POS_KEY:"boiAranyaPositions",
    fetch:async()=>{calls++;return {json:async()=>({ok:false,error:"busy"})}},
    renderShelfExtras:noop, exitShelf:noop, renderHomeContinue:noop, shelfHealSeq:0,
    baAcctPaintDob:noop, baAcctPaintGender:noop, baAcctPaintUser:()=>run("refreshHomeReadingIdentity(baAcct.user)")
  });
  const run = s=>vm.runInContext(s,context);
  run(block("  function readerKey(","  var SHELF_KEY")+
    block("  var baAcct = null;","  function renderHomeContinue(")+
    block("  function baAcctApi(","  // --- Sign-in UI")+
    block("  function baAcctSignOut(","  // --- Sync:"));
  assert.equal(run("Object.keys(baAcctState().positions).length"),0);
  const login = id=>run('baAcct.user={email:"'+id+'@example.test"};baAcctPaintUser()');
  login("first");
  run('baAcct.positions.secret={page:7};baAcctPositionsSave()');
  const pending=run('baAcctApi({action:"savePosition"})');
  await new Promise(setImmediate);
  login("second");
  retry();
  assert.equal((await pending).error,"account_changed");
  assert.equal(calls,1);
  assert.equal(run("baAcct.positions.secret"),undefined);
  run("baAcct.positions.second={page:3}");
  storageChange({key:"boiAranyaAcct",newValue:null});
  assert.equal(run("baAcct.user"),null);
  assert.equal(run("Object.keys(baAcct.positions).length"),0);
  assert.equal(storage.size,1);
});
