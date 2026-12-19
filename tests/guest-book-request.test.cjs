const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'), script=fs.readFileSync('assets/book-requests.js','utf8');
function fixture(){
  const nodes=new Map(), sent=[], focus=[];
  const el=id=>{
    if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false,readOnly:false,disabled:false,
      addEventListener(k,v){this[k]=v;},focus(){focus.push(id);},scrollIntoView(){},classList:{contains(){return true},remove(){}}});
    return nodes.get(id);
  };
  const document={getElementById:el,querySelector(){return el('main')},querySelectorAll(){return []}};
  let user=null, signIns=0, phone=0, accountSubmissions=[];
  const window={addEventListener(){},boiAcctUser:()=>user};
  const ctx=vm.createContext({window,document,MutationObserver:class{observe(){}},baAcctState:()=>({gsiReady:true}),
    baAcctSignInClick(){signIns++;},t:(a,b)=>b,track(){},
    fetch:(p,r)=>{sent.push([p,JSON.parse(r.body)]);return Promise.resolve({json:()=>Promise.resolve({ok:true})});},
    showEmailOnlyPopup(){phone++;}});
  vm.runInContext(script,ctx);
  const start=html.indexOf('  function looksLikePhone('),end=html.indexOf('  // --- Contact form',start);
  assert(start>0&&end>start);vm.runInContext(html.slice(start,end),ctx);
  const submit=window.baBookReqSubmit;
  window.baBookReqSubmit=(...a)=>accountSubmissions.push(a.slice(0,3));
  el('rqTitle').value='Fixture book';el('rqAuthor').value='Fixture author';el('rqNote').value='Keep this note';el('rqEmail').value='guest@example.test';
  window.baBookReqOpenForm();
  return {el,window,focus,sent,signIns:()=>signIns,phone:()=>phone,accountSubmissions,setUser(x){user=x;}, realSubmit:submit};
}
test('guest sees the invitation before a request or email is sent; guest choice submits once',async()=>{
  const x=fixture();x.el('rqSubmit').click();
  assert.equal(x.el('rqSignupOffer').hidden,false);assert.equal(x.sent.length,0);
  x.el('rqContinueGuest').click();x.el('rqContinueGuest').click();
  assert.equal(x.sent.length,1);assert.equal(x.sent[0][0],'/api/request');assert.equal(x.sent[0][1].contact,'guest@example.test');
  assert.equal(x.el('rqSignupOffer').hidden,true);await new Promise(setImmediate);
});
test('account option preserves the draft, displays verified email and waits for submit',()=>{
  const x=fixture();x.el('rqSubmit').click();x.el('rqSignupGoogle').click();
  assert.equal(x.signIns(),1);assert.equal(x.sent.length,0);
  x.setUser({email:'signed@example.test'});x.window.baBookReqIdentityChanged();
  assert.equal(x.el('rqEmail').value,'signed@example.test');assert.equal(x.el('rqEmail').readOnly,true);
  assert.equal(x.el('rqSignupOffer').hidden,true);assert.equal(x.el('rqDraftFields').hidden,true);
  assert.match(x.el('rqSummaryTitle').textContent,/Fixture book/);
  assert.equal(x.accountSubmissions.length,0);
  x.el('rqSubmit').click();
  assert.deepEqual(x.accountSubmissions[0],['Fixture book','Fixture author','Keep this note']);assert.equal(x.sent.length,0);
});
test('an invalid email does not show the sign-up offer or send anything',()=>{
  const x=fixture();x.el('rqEmail').value='not-an-email';x.el('rqSubmit').click();
  assert.equal(x.el('rqSignupOffer').hidden,true);assert.match(x.el('rqStatus').textContent,/valid email/);assert.equal(x.sent.length,0);
});
