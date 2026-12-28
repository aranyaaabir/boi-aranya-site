/* Boi Aranya shared account: main site + shop, one Supabase email-code account.
   Same origin localStorage keys both places:
   baShopAuthV1 = Supabase session (shop), boiAranyaAcct = reader profile/session.
   Legacy Google users keep shelf/positions: reader data is keyed by email in
   Apps Script; first code login with same email links, nothing is deleted.
   Legacy main-site users (reader profile present, no matching Supabase
   session) get a gentle "verify your profile" prompt: email OTP for the
   SAME email, then set a password. Same email = shelf, reading position,
   highlights and orders all stay attached to the one account. */
(function(){'use strict';if(typeof document==='undefined')return;
var URL='https://abupzbefkpcwziiponql.supabase.co';
var KEY='sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS';
var ACCT='https://script.google.com/macros/s/AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-20L_ulW9UzFf7xST6MQ/exec';
function load(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function isEn(){try{return document.documentElement.lang==='en'||localStorage.getItem('boiAranyaLang')==='en'}catch(e){return false}}
function L(bn,en){return isEn()?en:bn}
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function headers(t){var h={apikey:KEY,'Content-Type':'application/json'};if(t)h.Authorization='Bearer '+t;return h}
function cleanName(v){return String(v||'').trim().replace(/\s+/g,' ').slice(0,80)}
function metaName(u){return cleanName(u&&u.user_metadata&&(u.user.user_metadata.name||u.user.user_metadata.full_name))}
function profileFetch(token,id){
 return fetch(URL+'/rest/v1/profiles?select=full_name,phone,dob,gender&id=eq.'+encodeURIComponent(id),{headers:headers(token)})
  .then(function(r){return r.ok?r.json():[]}).then(function(rows){return rows&&rows[0]||null}).catch(function(){return null});
}
function profileUpsert(token,id,info){
 var body={id:id};['full_name','phone','dob','gender'].forEach(function(k){if(info[k]!==undefined)body[k]=info[k]||null});
 return fetch(URL+'/rest/v1/profiles',{method:'POST',headers:Object.assign(headers(token),{Prefer:'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify(body)})
  .then(function(r){return r.ok}).catch(function(){return false});
}
function metaSave(token,name){
 if(!name)return Promise.resolve(false);
 return fetch(URL+'/auth/v1/user',{method:'PUT',headers:headers(token),body:JSON.stringify({data:{name:name,full_name:name}})})
  .then(function(r){return r.ok}).catch(function(){return false});
}
/* Merge name/phone/dob/gender into both local caches (main + shop).
   Phone/DOB/gender stay private: local + own profile row only. */
function cacheBasic(email,info){
 var shop=load('baShopProfileV1')||{};
 if(String(shop.email||'').toLowerCase()!==email)shop={email:email};
 if(info.name)shop.name=info.name;
 if(info.phone!==undefined)shop.phone=info.phone;
 if(info.dob!==undefined)shop.dob=info.dob;
 if(info.gender!==undefined)shop.gender=info.gender;
 shop.email=email;save('baShopProfileV1',shop);save('baShopOwnerV1',email);
 var rec=load('boiAranyaAcct');
 if(rec&&rec.user&&String(rec.user.email||'').toLowerCase()===email){
  if(info.name){rec.user.name=info.name;rec.user.given=info.name.split(' ')[0]}
  if(info.phone!==undefined)rec.phone=info.phone;
  if(info.dob!==undefined)rec.dob=info.dob;
  if(info.gender!==undefined)rec.gender=info.gender;
  save('boiAranyaAcct',rec);
 }
 var auth=load('baShopAuthV1');
 if(auth&&auth.user&&String(auth.user.email||'').toLowerCase()===email&&info.name){auth.user.name=info.name;save('baShopAuthV1',auth)}
}
function saveBasicInfo(info){
 var auth=load('baShopAuthV1');
 if(!auth||!auth.access_token||!auth.user||!auth.user.id||!auth.user.email)return Promise.resolve({ok:false,error:'login_required'});
 var email=String(auth.user.email).toLowerCase();
 var clean={name:cleanName(info&&info.name),
  phone:String((info&&info.phone)||'').replace(/[\s-]/g,''),
  dob:/^\d{4}-\d{2}-\d{2}$/.test(String((info&&info.dob)||''))?String(info.dob):'',
  gender:['female','male','other'].indexOf(info&&info.gender)>=0?info.gender:''};
 if(clean.phone&&!/^01[3-9]\d{8}$/.test(clean.phone))return Promise.resolve({ok:false,error:'phone'});
 return Promise.all([metaSave(auth.access_token,clean.name),
  profileUpsert(auth.access_token,auth.user.id,{full_name:clean.name,phone:clean.phone,dob:clean.dob,gender:clean.gender})])
  .then(function(x){cacheBasic(email,clean);return{ok:true,metaSaved:x[0],profileSaved:x[1]}});
}
function adopt(data,opts){
 if(!data||!data.access_token||!data.user||!data.user.email)return Promise.resolve(false);
 var email=String(data.user.email).toLowerCase();
 /* A different account signing in here must not inherit the
    previous account's shop profile/cart/wishlist on this browser.
    Guest state (no previous account) is kept so it can merge. */
 var prevShop=load('baShopAuthV1');
 var prevEmail=(prevShop&&prevShop.user&&prevShop.user.email)?String(prevShop.user.email).toLowerCase():String(load('baShopOwnerV1')||'').toLowerCase();
 if(prevEmail&&prevEmail!==email){['baShopProfileV1','baShopCartV1','baShopWishlistV1','baShopAddressesV1','baShopLocationV1','baShopCouponV1','baShopOwnerV1'].forEach(function(k){try{localStorage.removeItem(k)}catch(x){}})}
 var old=load('boiAranyaAcct');var same=old&&old.user&&String(old.user.email||'').toLowerCase()===email;
 var pending=cleanName(opts&&opts.name);
 var name=pending||metaName(data.user)||(same&&cleanName(old.user.name))||email.split('@')[0];
 save('baShopAuthV1',{access_token:data.access_token,refresh_token:data.refresh_token||'',user:{id:data.user.id,email:email,name:name}});
 save('boiAranyaAcct',{user:{email:email,name:name,given:name.split(' ')[0]||'',picture:(same&&old.user.picture)||''},phone:same?(old.phone||''):'',dob:same?(old.dob||''):'',gender:same?(old.gender||''):'',savedAt:Date.now(),sessionToken:same?(old.sessionToken||''):'',sessionExp:same?(old.sessionExp||0):0,sessionIssuedAt:same?(old.sessionIssuedAt||0):0,supabase:true,profileVerified:same?!!old.profileVerified:false});
 /* Name given at account creation wins; otherwise the saved profile
    name beats the email prefix. Existing users are never re-prompted. */
 var basicSync=profileFetch(data.access_token,data.user.id).then(function(row){
  var finalName=pending||metaName(data.user)||cleanName(row&&row.full_name)||(same&&cleanName(old.user.name))||name;
  var info={name:finalName,phone:(row&&row.phone)||(same&&old.phone)||'',dob:(row&&row.dob)||(same&&old.dob)||'',gender:(row&&row.gender)||(same&&old.gender)||''};
  cacheBasic(email,info);
  var jobs=[];
  if(pending&&metaName(data.user)!==pending)jobs.push(metaSave(data.access_token,pending));
  if(finalName&&finalName!==email.split('@')[0]&&(!row||row.full_name!==finalName))jobs.push(profileUpsert(data.access_token,data.user.id,{full_name:finalName}));
  return Promise.all(jobs);
 }).catch(function(){});
 /* Bridge to legacy reader sync: Apps Script verifies Supabase JWT server-side
    and issues the existing 180-day reader session for the same email. */
 return basicSync.then(function(){return fetch(ACCT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'supabaseSessionStart',supabaseToken:data.access_token})})
  .then(function(r){return r.json()}).then(function(j){
   if(j&&j.ok&&j.sessionToken){var rec=load('boiAranyaAcct');if(rec&&rec.user&&String(rec.user.email||'').toLowerCase()===email){rec.sessionToken=j.sessionToken;rec.sessionExp=j.sessionExpiresAt||0;rec.sessionIssuedAt=Date.now();save('boiAranyaAcct',rec)}}
  }).catch(function(){}).then(function(){return true})});
}
function setPassword(accessToken,password){
 return fetch(URL+'/auth/v1/user',{method:'PUT',headers:headers(accessToken),body:JSON.stringify({password:password})})
  .then(function(r){return r.ok});
}
var STYLE='<style>'
+'#baSharedAuth{position:fixed;inset:0;z-index:9999;background:rgba(10,35,22,.52);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}'
+'#baSharedAuth.ba-sa-inline{position:static;inset:auto;z-index:auto;background:none;backdrop-filter:none;display:block;padding:0}'
+'#baSharedAuth.ba-sa-inline .ba-sa{max-width:460px;margin:0 auto;max-height:none}'
+'.ba-sa .social{margin-top:16px;padding-top:14px;border-top:1px solid #d8e4da;text-align:center}'
+'.ba-sa button.google{background:#fff;color:#234;border:1px solid #c9d4cb}'
+'.ba-sa{background:#fff;color:#123;max-width:400px;width:100%;border-radius:22px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:inherit;max-height:92vh;overflow-y:auto}'
+'.ba-sa-head{background:linear-gradient(135deg,#14532d,#1d7a44 60%,#2e9e5b);color:#fff;padding:24px 24px 18px;text-align:center}'
+'.ba-sa-head .ic{font-size:40px;line-height:1}'
+'.ba-sa-head h2{margin:10px 0 4px;font-size:21px;line-height:1.35}'
+'.ba-sa-head .en{margin:0;font-size:13.5px;opacity:.92;font-style:italic}'
+'.ba-sa-body{padding:20px 24px 24px}'
+'.ba-sa-body p{font-size:14.5px;line-height:1.65;margin:0 0 12px}'
+'.ba-sa ul{margin:0 0 14px;padding:0;list-style:none;font-size:14px;line-height:1.5}'
+'.ba-sa ul li{padding:5px 0 5px 28px;position:relative}'
+'.ba-sa ul li:before{content:"✓";position:absolute;left:4px;color:#1d7a44;font-weight:800}'
+'.ba-sa .mail{display:block;text-align:center;background:#eef7f0;border:1px solid #cfe6d6;color:#14532d;font-weight:700;border-radius:12px;padding:10px;margin:0 0 14px;overflow-wrap:anywhere}'
+'.ba-sa label{display:block;font-size:13.5px;font-weight:700;margin:12px 0 4px}'
+'.ba-sa input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #bbb;border-radius:10px;margin:4px 0;font-size:15px}'
+'.ba-sa input:focus{outline:2px solid #2e9e5b;border-color:#2e9e5b}'
+'.ba-sa button{width:100%;padding:13px;border:0;border-radius:12px;background:#176b3a;color:#fff;font-weight:700;font-size:15.5px;cursor:pointer;margin-top:12px}'
+'.ba-sa button:disabled{opacity:.55;cursor:wait}'
+'.ba-sa button.ghost{background:#eef2ee;color:#234;margin-top:8px;font-weight:600}'
+'.ba-sa button.link{background:none;color:#176b3a;width:auto;padding:6px 4px;margin:4px 0 0;font-size:13.5px;text-decoration:underline}'
+'.ba-sa .otp{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:6px 0}'
+'.ba-sa .otp input{text-align:center;font-size:20px;padding:11px 2px;margin:0}'
+'.ba-sa .otp-paste{margin-top:8px;padding:10px}'
+'.ba-sa .err{color:#b3261e;font-size:14px;min-height:1.2em}'
+'.ba-sa .ok{color:#176b3a;font-weight:700;text-align:center;font-size:16px;line-height:1.7}'
+'.ba-sa .small{font-size:12.5px;color:#567;text-align:center}'
+'@media (prefers-color-scheme:dark){.ba-sa{background:#17211b;color:#e8f2ea}.ba-sa input{background:#0f1712;color:#e8f2ea;border-color:#3a4a3f}.ba-sa .mail{background:#12291a;border-color:#245134;color:#bfe6cb}.ba-sa button.ghost{background:#223128;color:#d7e8db}.ba-sa .small{color:#9db8a6}}'
+'</style>';
function shell(headIcon,title,en,bodyHtml,opts){
 opts=opts||{};
 var d=document.createElement('div');d.id='baSharedAuth';
 if(opts.inline||opts.container)d.className='ba-sa-inline';
 d.innerHTML=STYLE+'<div class="ba-sa" role="dialog" aria-modal="'+(opts.inline?'false':'true')+'" aria-label="'+esc(title)+'"><div class="ba-sa-head"><div class="ic" aria-hidden="true">'+headIcon+'</div><h2>'+esc(title)+'</h2>'+(en?'<p class="en">'+esc(en)+'</p>':'')+'</div><div class="ba-sa-body">'+bodyHtml+'</div></div>';
 (opts.container||document.body).appendChild(d);
 return d;
}
function rememberPending(opts){
 if(opts&&opts.pending){try{sessionStorage.setItem('baGatePending',JSON.stringify(opts.pending))}catch(e){}}
}
function otpBoxes(){return '<div class="otp" aria-label="'+L('যাচাই কোড','Verification code')+'">'+[0,1,2,3,4,5].map(function(i){return '<input maxlength="6" pattern="[0-9]*" inputmode="numeric" aria-label="'+L('কোডের সংখ্যা ','Code digit ')+(i+1)+'" autocomplete="'+(i?'off':'one-time-code')+'">'}).join('')+'</div><button type="button" class="ghost otp-paste">📋 '+L('কোড পেস্ট করুন','Paste code')+'</button><p class="small otp-paste-msg" role="status"></p>'}
function bindOtp(d){
 var boxes=[].slice.call(d.querySelectorAll('.otp input'));
 function fill(text,start){var t=String(text||'').replace(/\D/g,'').slice(0,6-(start||0));if(!t)return false;for(var j=0;j<t.length;j++)boxes[(start||0)+j].value=t[j];boxes[Math.min((start||0)+t.length,5)].focus();return true}
 boxes.forEach(function(b,i){
  b.addEventListener('input',function(){var t=b.value.replace(/\D/g,'');if(t.length>1){fill(t,i===0?0:i)}else{b.value=t;if(b.value&&boxes[i+1])boxes[i+1].focus()}});
  b.addEventListener('keydown',function(e){if(e.key==='Backspace'&&!b.value&&boxes[i-1])boxes[i-1].focus()});
  b.addEventListener('paste',function(e){var t=((e.clipboardData&&e.clipboardData.getData('text'))||'');if(t.replace(/\D/g,'')){e.preventDefault();fill(t,0)}});
 });
 var pb=d.querySelector('.otp-paste'),pm=d.querySelector('.otp-paste-msg');
 if(pb)pb.addEventListener('click',function(){
  if(!navigator.clipboard||!navigator.clipboard.readText){if(pm)pm.textContent=L('প্রথম ঘরে চেপে ধরে Paste করুন, পুরো কোড নিজে বসে যাবে।','Long-press the first box and tap Paste; the whole code will fill in.');boxes[0].focus();return}
  navigator.clipboard.readText().then(function(t){if(fill(t,0)){if(pm)pm.textContent=L('কোড বসানো হয়েছে।','Code pasted.')}else if(pm)pm.textContent=L('কপি করা কোড পাওয়া যায়নি। মেইল থেকে কোডটি কপি করে আবার চাপুন।','No copied code found. Copy the code from your email and tap again.')})
  .catch(function(){if(pm)pm.textContent=L('অনুমতি পাওয়া যায়নি। প্রথম ঘরে চেপে ধরে Paste করুন, পুরো কোড নিজে বসে যাবে।','Permission was not given. Long-press the first box and tap Paste; the whole code will fill in.');boxes[0].focus()});
 });
 return boxes;
}
function sendOtp(email,name){
 var body={email:email,create_user:true};
 if(cleanName(name))body.data={name:cleanName(name),full_name:cleanName(name)};
 return fetch(URL+'/auth/v1/otp',{method:'POST',headers:headers(),body:JSON.stringify(body)})
  .then(function(r){if(!r.ok)throw new Error('otp');return true});
}
function verifyOtp(email,token){
 return fetch(URL+'/auth/v1/verify',{method:'POST',headers:headers(),body:JSON.stringify({type:'email',email:email,token:token})})
  .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})});
}
/* ---------- normal sign in (new / returning shared account) ---------- */
function open(opts){
 opts=opts||{};rememberPending(opts);
 var old=document.getElementById('baSharedAuth');
 if(old){if(!opts.inline&&!opts.container)return;old.remove()}
 var social=(opts.google||window.BaGoogleLogin)?'<div class="social"><p class="small">'+L('অথবা নিজে বেছে নিলে','Or, only if you choose')+'</p><button type="button" class="google" id="baSaGoogle">Google '+L('দিয়ে সাইন ইন','sign in')+'</button></div>':'';
 var d=shell('🌿',L('সাইন ইন / অ্যাকাউন্ট খুলুন','Sign in / Create account'),L('One Boi Aranya account for reading and shopping','পড়া আর কেনাকাটার জন্য একটাই বই অরণ্য অ্যাকাউন্ট'),
  '<p>'+L('ইমেইলে ৬ সংখ্যার কোড যাবে। এই এক অ্যাকাউন্টেই মূল সাইট আর দোকান, দুই জায়গায় ঢুকতে পারবেন।','A 6-digit code will be sent to your email. This one account works on both the main site and the shop.')+'</p>'
  +'<form id="baSaEmail"><label>'+L('নাম (নতুন অ্যাকাউন্টে, ঐচ্ছিক)','Name (new account, optional)')+'<input name="name" type="text" autocomplete="name" maxlength="80" placeholder="'+L('আপনার নাম','Your name')+'"></label><label>'+L('ইমেইল','Email')+'<input name="email" type="email" required placeholder="you@example.com" autocomplete="email"></label><button>'+L('কোড পাঠান','Send code')+'</button></form>'
  +'<form id="baSaOtp" hidden><p id="baSaMsg"></p>'+otpBoxes()+'<button>'+L('যাচাই করে ঢুকুন','Verify and sign in')+'</button></form>'
  +social+'<p class="err" id="baSaErr" role="alert"></p>'+(opts.inline?'':'<button type="button" class="ghost" id="baSaClose">'+L('বন্ধ করুন','Close')+'</button>'),opts);
 var email='',pendingName='';
 function err(t){d.querySelector('#baSaErr').textContent=t||''}
 if(opts.name)d.querySelector('input[name="name"]').value=cleanName(opts.name);
 if(opts.email)d.querySelector('input[name="email"]').value=String(opts.email).trim();
 var closeBtn=d.querySelector('#baSaClose');
 if(closeBtn)closeBtn.onclick=function(){d.remove();if(opts.onClose)opts.onClose()};
 var googleBtn=d.querySelector('#baSaGoogle');
 if(googleBtn)googleBtn.onclick=function(){
  /* Provider login is never the default: this runs only from the
     reader's own tap on the Google option. */
  if(window.BaGoogleLogin){window.BaGoogleLogin();return}
  err(L('Google সাইন ইন এখন পাওয়া যাচ্ছে না। ইমেইল কোড দিয়ে ঢুকুন।','Google sign-in is not available right now. Use the email code.'));
 };
 d.addEventListener('click',function(e){if(e.target===d&&!opts.inline){d.remove();if(opts.onClose)opts.onClose()}});
 d.addEventListener('keydown',function(e){if(e.key==='Escape'&&!opts.inline){d.remove();if(opts.onClose)opts.onClose()}});
 d.querySelector('#baSaEmail').onsubmit=function(e){e.preventDefault();var fd=new FormData(e.target);email=String(fd.get('email')||'').trim().toLowerCase();pendingName=cleanName(fd.get('name'));err('');
  var btn=e.target.querySelector('button');if(btn.disabled)return;btn.disabled=true;
  sendOtp(email,pendingName).then(function(){
   e.target.hidden=true;d.querySelector('#baSaOtp').hidden=false;d.querySelector('#baSaMsg').textContent=isEn()?('A code was sent to '+email+'.'):(email+' ঠিকানায় কোড পাঠানো হয়েছে।');d.querySelector('.otp input').focus();
  }).catch(function(){btn.disabled=false;err(L('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।','The code could not be sent. Please try again.'))})};
 var boxes=bindOtp(d);
 d.querySelector('#baSaOtp').onsubmit=function(e){e.preventDefault();var token=boxes.map(function(b){return b.value}).join('');
  if(!/^\d{6}$/.test(token)){err(L('৬ সংখ্যার কোডটি পুরো দিন।','Enter the full 6-digit code.'));return}
  var btn=e.target.querySelector('button:not(.otp-paste)');if(btn.disabled)return;btn.disabled=true;
  verifyOtp(email,token).then(function(x){
   if(x.ok)return adopt(x.j,{name:pendingName}).then(function(ok){if(ok)location.reload();else{btn.disabled=false;err(L('ঢোকা যায়নি। আবার চেষ্টা করুন।','Sign-in did not work. Please try again.'))}});
   btn.disabled=false;err(L('কোড মেলেনি বা মেয়াদ শেষ।','The code does not match or has expired.'));
  }).catch(function(){btn.disabled=false;err(L('নেটওয়ার্ক সমস্যা।','Network problem.'))})};
 var first=d.querySelector('input');if(first)first.focus();
}
/* ---------- legacy profile verification prompt ---------- */
function legacyUser(){
 var acct=load('boiAranyaAcct');
 if(!acct||!acct.user||!acct.user.email)return null;
 var email=String(acct.user.email).trim().toLowerCase();
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return null;
 var shop=load('baShopAuthV1');
 var shopEmail=shop&&shop.user&&shop.user.email?String(shop.user.email).trim().toLowerCase():'';
 if(shopEmail===email&&shop.access_token)return null; /* already verified/shared */
 return {email:email,name:acct.user.name||acct.user.given||''};
}
function snoozed(email){
 var s=load('baVerifySnoozeV1');
 return !!(s&&s.email===email&&+s.until>Date.now());
}
function snooze(email,days){
 save('baVerifySnoozeV1',{email:email,until:Date.now()+days*24*60*60*1000});
}
function openVerify(legacy,opts){
 opts=opts||{};rememberPending(opts);
 var old=document.getElementById('baSharedAuth');
 if(old){if(!opts.inline&&!opts.container)return;old.remove()}
 var email=legacy.email;
 var first=legacy.name?String(legacy.name).split(' ')[0]:'';
 var d=shell('🌿',L('আপনার বই অরণ্য প্রোফাইলটি যাচাই করুন','Verify your Boi Aranya profile'),L('Please verify your Boi Aranya profile for future improvement','ভবিষ্যতের সুবিধার জন্য আপনার বই অরণ্য প্রোফাইলটি যাচাই করুন'),
  '<p>'+(first?esc(first)+', ':'')+L('আপনি আগের নিয়মে সাইন ইন করেছেন। এখন বই অরণ্যে একটাই অ্যাকাউন্ট, পড়া আর কেনাকাটা দুটোতেই। একবার যাচাই করে নিলে সব সুবিধা এক জায়গায় পাবেন।','You signed in the old way. Boi Aranya now has one account for both reading and shopping. Verify once and everything stays in one place.')+'</p>'
  +'<ul><li>'+L('আপনার বইয়ের তাক, পড়ার জায়গা আর হাইলাইট আগের মতোই থাকবে','Your bookshelf, reading position and highlights stay as they are')+'</li><li>'+L('দোকানের অর্ডার আর পছন্দের বই একই অ্যাকাউন্টে মিলবে','Shop orders and wishlist books will be on the same account')+'</li><li>'+L('পাসওয়ার্ড সেট থাকলে পরের বার সহজে ঢুকতে পারবেন','With a password set, signing in next time is easier')+'</li></ul>'
  +'<span class="mail">'+esc(email)+'</span>'
  +'<form id="baVfStart"><button>'+L('এই ইমেইলে যাচাই কোড পাঠান','Send a verification code to this email')+'</button></form>'
  +'<form id="baVfForm" hidden><p id="baVfMsg"></p>'+otpBoxes()
  +'<label>'+L('নতুন পাসওয়ার্ড সেট করুন','Set a new password')+'<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="'+L('কমপক্ষে ৮ অক্ষর','At least 8 characters')+'"></label>'
  +'<label>'+L('পাসওয়ার্ডটি আবার লিখুন','Type the password again')+'<input name="password2" type="password" required minlength="8" autocomplete="new-password"></label>'
  +'<button id="baVfGo">'+L('যাচাই করে পাসওয়ার্ড সেট করুন','Verify and set password')+'</button>'
  +'<button type="button" class="link" id="baVfResend">'+L('আবার কোড পাঠান','Send the code again')+'</button></form>'
  +'<p class="err" id="baVfErr" role="alert"></p>'
  +'<button type="button" class="ghost" id="baVfLater">'+L('পরে করব','Later')+'</button>'
  +'<p class="small">'+L('একই ইমেইল ব্যবহার হচ্ছে বলে আপনার পুরোনো তথ্য কিছুই হারাবে না।','The same email is used, so none of your old data will be lost.')+'</p>',opts);
 function err(t){d.querySelector('#baVfErr').textContent=t||''}
 function later(){snooze(email,7);d.remove()}
 d.querySelector('#baVfLater').onclick=later;
 d.addEventListener('click',function(e){if(e.target===d)later()});
 d.addEventListener('keydown',function(e){if(e.key==='Escape')later()});
 var boxes=bindOtp(d),sentAt=0,session=null;
 function start(btn){
  err('');if(btn)btn.disabled=true;
  return sendOtp(email).then(function(){
   sentAt=Date.now();
   d.querySelector('#baVfStart').hidden=true;
   d.querySelector('#baVfForm').hidden=false;
   d.querySelector('#baVfMsg').textContent=isEn()?('A 6-digit code was sent to '+email+'. Finish verifying with the code and a new password.'):(email+' ঠিকানায় ৬ সংখ্যার কোড পাঠানো হয়েছে। কোডটি আর নতুন পাসওয়ার্ড দিয়ে যাচাই শেষ করুন।');
   boxes[0].focus();
  }).catch(function(){err(L('কোড পাঠানো যায়নি। ইমেইলটি ঠিক আছে কি না দেখে আবার চেষ্টা করুন।','The code could not be sent. Check the email address and try again.'))})
  .then(function(){if(btn)btn.disabled=false});
 }
 d.querySelector('#baVfStart').onsubmit=function(e){e.preventDefault();start(e.target.querySelector('button'))};
 d.querySelector('#baVfResend').onclick=function(){
  var left=60-Math.floor((Date.now()-sentAt)/1000);
  if(sentAt&&left>0){err(isEn()?('Please wait; you can send another code in '+left+' seconds.'):('আরেকটু অপেক্ষা করুন, '+left+' সেকেন্ড পর আবার কোড পাঠানো যাবে।'));return}
  start(this);
 };
 d.querySelector('#baVfForm').onsubmit=function(e){
  e.preventDefault();err('');
  var fd=new FormData(e.target),pw=String(fd.get('password')||''),pw2=String(fd.get('password2')||'');
  if(pw.length<8){err(L('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।','Use a password of at least 8 characters.'));return}
  if(pw!==pw2){err(L('দুই জায়গার পাসওয়ার্ড মেলেনি।','The two passwords do not match.'));return}
  var go=d.querySelector('#baVfGo');go.disabled=true;go.textContent=L('যাচাই হচ্ছে…','Verifying…');
  function finishPassword(token){
   return setPassword(token,pw).then(function(ok){
    if(!ok)throw new Error('password');
    var rec=load('boiAranyaAcct');
    if(rec&&rec.user&&String(rec.user.email||'').toLowerCase()===email){rec.profileVerified=true;rec.supabase=true;save('boiAranyaAcct',rec)}
    try{localStorage.removeItem('baVerifySnoozeV1')}catch(x){}
    d.querySelector('.ba-sa-body').innerHTML='<p class="ok">🎉 '+L('ধন্যবাদ! আপনার প্রোফাইল যাচাই হয়ে গেছে।<br>এখন এক অ্যাকাউন্টেই পড়া আর কেনাকাটা চলবে।','Thank you! Your profile is verified.<br>Reading and shopping now work with one account.')+'</p>';
    setTimeout(function(){location.reload()},1600);
   });
  }
  var step=session?Promise.resolve(session.access_token)
   :(function(){
     var token=boxes.map(function(b){return b.value}).join('');
     if(!/^\d{6}$/.test(token))return Promise.reject(new Error('otp-short'));
     return verifyOtp(email,token).then(function(x){
      if(!x.ok||!x.j||!x.j.access_token)throw new Error('otp-bad');
      if(String((x.j.user&&x.j.user.email)||'').toLowerCase()!==email)throw new Error('otp-email');
      session=x.j;
      return adopt(x.j).then(function(){return x.j.access_token});
     });
    })();
  step.then(finishPassword).catch(function(ex){
   go.disabled=false;go.textContent=session?L('পাসওয়ার্ড সেট করুন','Set password'):L('যাচাই করে পাসওয়ার্ড সেট করুন','Verify and set password');
   if(ex&&ex.message==='otp-short')err(L('৬ সংখ্যার কোডটি পুরো দিন।','Enter the full 6-digit code.'));
   else if(ex&&ex.message==='otp-bad')err(L('কোড মেলেনি বা মেয়াদ শেষ। নতুন কোড নিয়ে আবার চেষ্টা করুন।','The code does not match or has expired. Get a new code and try again.'));
   else if(ex&&ex.message==='password')err(L('কোড যাচাই হয়েছে, কিন্তু পাসওয়ার্ড সেট হয়নি। আরেকবার চেষ্টা করুন, নতুন কোড লাগবে না।','The code was verified, but the password was not set. Try once more; no new code is needed.'));
   else err(L('নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।','Network problem. Please try again.'));
  });
 };
 var goBtn=d.querySelector('#baVfStart button');if(goBtn)goBtn.focus();
}
function maybePrompt(){
 var legacy=legacyUser();
 if(!legacy||snoozed(legacy.email))return false;
 openVerify(legacy);
 return true;
}
/* Legacy sign in happens in-page (Google credential, no reload), so watch
   briefly for a legacy profile appearing, then stop. Restored legacy
   sessions are caught by the first checks after load. */
var checks=0;
var timer=setInterval(function(){
 checks++;
 if(maybePrompt()||checks>=80){clearInterval(timer)}
},1500);
window.addEventListener('storage',function(e){
 if(e.key==='boiAranyaAcct'||e.key===null)maybePrompt();
});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#acctSignIn');if(b){e.preventDefault();e.stopImmediatePropagation();open({google:!!window.BaGoogleLogin})}},true);
/* Shop/admin sign-in must appear on main too: adopt stored session. */
(function(){var shop=load('baShopAuthV1');var acct=load('boiAranyaAcct');
 if(shop&&shop.access_token&&shop.user&&shop.user.email&&(!acct||!acct.user||String(acct.user.email||'').toLowerCase()!==String(shop.user.email).toLowerCase())){
  adopt({access_token:shop.access_token,refresh_token:shop.refresh_token||'',user:shop.user}).then(function(){location.reload()});return}
 /* Same account but no legacy reader session (bridge hiccup at sign-in
    or account-switch clear): re-bridge quietly so admin/reader calls
    do not fail auth forever. No reload; adopt preserves same-email data. */
 if(shop&&shop.access_token&&shop.user&&shop.user.email&&acct&&acct.user&&String(acct.user.email||'').toLowerCase()===String(shop.user.email).toLowerCase()&&!(acct.sessionToken&&+acct.sessionExp>Date.now()+60000)){
  adopt({access_token:shop.access_token,refresh_token:shop.refresh_token||'',user:shop.user});return}
 var adm=load('ba_admin_session');
 if((!shop||!shop.access_token)&&adm&&adm.access_token){
  fetch(URL+'/auth/v1/user',{headers:headers(adm.access_token)}).then(function(r){return r.ok?r.json():null})
  .then(function(u){if(u&&u.email)adopt({access_token:adm.access_token,refresh_token:adm.refresh_token||'',user:u}).then(function(){location.reload()})}).catch(function(){})}})();
window.BaSharedAuth={open:open,adopt:adopt,saveBasicInfo:saveBasicInfo,verifyLegacy:function(opts){var l=legacyUser();if(l)openVerify(l,opts);return !!l},legacyUser:legacyUser};
})();
