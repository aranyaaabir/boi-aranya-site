/* Boi Aranya shared account: main site + shop, one Supabase password account.
   Password-first (29 Dec): login = email+password only (Supabase Auth stores
   only a hash, never plaintext). Email code is only for new-account
   verification and password set/reset. Signup = name+email+password, then the 6-digit
   code mailed by Supabase (Confirm email ON) verifies and activates
   the account in-page. Forgot = recovery code (link also works).
   Existing no-password users verify by code, then get the password
   set popup. Google sign-in is off: no button, no provider call.
   Same origin localStorage keys both places:
   baShopAuthV1 = Supabase session (shop), boiAranyaAcct = reader profile/session.
   Legacy users keep shelf/positions: reader data is keyed by email in
   Apps Script; first code login with same email links, nothing is deleted.
   Legacy main-site users (reader profile present, no matching Supabase
   session) get a gentle "verify your profile" prompt: a mail code for the
   SAME email, then the password-set popup. Same email = shelf, reading position,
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
function metaName(u){return cleanName(u&&u.user_metadata&&(u.user_metadata.name||u.user_metadata.full_name))}
function profileFetch(token,id){
 return fetch(URL+'/rest/v1/profiles?select=full_name,phone,dob,gender&id=eq.'+encodeURIComponent(id),{headers:headers(token)})
  .then(function(r){return r.ok?r.json():[]}).then(function(rows){return rows&&rows[0]||null}).catch(function(){return null});
}
function profileUpsert(token,id,info){
 var body={id:id};['full_name','phone','dob','gender'].forEach(function(k){if(info[k])body[k]=info[k]});
 return fetch(URL+'/rest/v1/profiles',{method:'POST',headers:Object.assign(headers(token),{Prefer:'resolution=merge-duplicates,return=minimal'}),body:JSON.stringify(body)})
  .then(function(r){return r.ok}).catch(function(){return false});
}
function metaSave(token,name){
 if(!name)return Promise.resolve(false);
 return fetch('/api/auth/user',{method:'PUT',headers:headers(token),body:JSON.stringify({data:{name:name,full_name:name}})})
  .then(function(r){return r.ok}).catch(function(){return false});
}
/* Merge name/phone/dob/gender into both local caches (main + shop).
   Phone/DOB/gender stay private: local + own profile row only. */
function cacheBasic(email,info){
 var shop=load('baShopProfileV1')||{};
 if(String(shop.email||'').toLowerCase()!==email)shop={email:email};
 if(info.name)shop.name=info.name;
 if(info.phone)shop.phone=info.phone;
 if(info.dob)shop.dob=info.dob;
 if(info.gender)shop.gender=info.gender;
 shop.email=email;save('baShopProfileV1',shop);save('baShopOwnerV1',email);
 var rec=load('boiAranyaAcct');
 if(rec&&rec.user&&String(rec.user.email||'').toLowerCase()===email){
  if(info.name){rec.user.name=info.name;rec.user.given=info.name.split(' ')[0]}
  if(info.phone)rec.phone=info.phone;
  if(info.dob)rec.dob=info.dob;
  if(info.gender)rec.gender=info.gender;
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
  .then(function(x){cacheBasic(email,clean);return{ok:x[1],metaSaved:x[0],profileSaved:x[1]}});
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
 /* Login must not wait on profile/legacy sync: a slow Apps Script
    bridge was surfacing as a false "Network problem" after a correct
    password. Session is already saved above; sync in background. */
 basicSync.then(function(){return fetch(ACCT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'supabaseSessionStart',supabaseToken:data.access_token})})
  .then(function(r){return r.json()}).then(function(j){
   if(j&&j.ok&&j.sessionToken){var rec=load('boiAranyaAcct');if(rec&&rec.user&&String(rec.user.email||'').toLowerCase()===email){rec.sessionToken=j.sessionToken;rec.sessionExp=j.sessionExpiresAt||0;rec.sessionIssuedAt=Date.now();save('boiAranyaAcct',rec)}}
  }).catch(function(){})}).catch(function(){});
 return Promise.resolve(true);
}
function authJson(r){return r.json().catch(function(){return{}}).then(function(j){return{ok:r.ok,status:r.status,j:j}})}
function refreshSession(refresh){
 if(!refresh)return Promise.resolve(null);
 return fetch('/api/auth/token?grant_type=refresh_token',{method:'POST',headers:headers(),body:JSON.stringify({refresh_token:refresh})})
  .then(authJson).then(function(x){return x.ok&&x.j&&x.j.access_token?x.j:null}).catch(function(){return null});
}
/* Password update must not be reported as code expiry for every
   Supabase error. Update password alone first (metadata is best
   effort), refresh once on an expired JWT, and return the real
   status/message for mapping. */
function setPassword(accessToken,password,refreshToken){
 function attempt(token){
  return fetch('/api/auth/user',{method:'PUT',headers:headers(token),body:JSON.stringify({password:password})}).then(authJson);
 }
 return attempt(accessToken).then(function(x){
  var msg=String((x.j&&(x.j.msg||x.j.message||x.j.error_description||x.j.error))||'');
  if(x.ok||!(x.status===401||/jwt|session|token/i.test(msg)&&/expired|invalid/i.test(msg)))return{x:x,token:accessToken,refresh:refreshToken||''};
  return refreshSession(refreshToken).then(function(s){
   if(!s)return{x:x,token:accessToken,refresh:refreshToken||''};
   return attempt(s.access_token).then(function(y){return{x:y,token:s.access_token,refresh:s.refresh_token||refreshToken||''}});
  });
 }).then(function(out){
  if(out.x.ok){
   fetch('/api/auth/user',{method:'PUT',headers:headers(out.token),body:JSON.stringify({data:{ba_password_set:true}})}).catch(function(){});
   try{localStorage.setItem('baPasswordSetV1','1')}catch(e){}
  }
  return out;
 });
}
function resetErrText(x){
 var msg=String((x&&x.j&&(x.j.msg||x.j.message||x.j.error_description||x.j.error))||'');
 if(x&&x.status===429)return L('অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।','Too many tries. Please wait a little and try again.');
 if(/same password|different from.*old|should be different/i.test(msg))return L('আগের পাসওয়ার্ডই দেওয়া হয়েছে। নতুন আলাদা পাসওয়ার্ড দিন।','That is the old password. Choose a different new password.');
 if(/weak|pwned|compromised|password.*(short|least|characters|requirements)/i.test(msg))return L('এই পাসওয়ার্ড চলবে না। কমপক্ষে ৮ অক্ষরের আরেকটু শক্ত পাসওয়ার্ড দিন।','That password will not work. Use a stronger password of at least 8 characters.');
 if(/nonce|reauth|re-auth/i.test(msg))return L('নিরাপত্তার জন্য আবার কোড দিয়ে যাচাই করে পাসওয়ার্ড সেট করুন।','For security, verify with a new code and set the password again.');
 if(x&&x.status===401||/jwt|session|token/i.test(msg)&&/expired|invalid/i.test(msg))return L('সেশনের মেয়াদ শেষ। আবার কোড নিয়ে পাসওয়ার্ড সেট করুন।','The session expired. Request a new code and set the password again.');
 return L('পাসওয়ার্ড সেট হয়নি। আবার চেষ্টা করুন।','The password was not set. Please try again.');
}
var STYLE='<style>'
+'#baSharedAuth{position:fixed;inset:0;z-index:9999;background:rgba(10,35,22,.52);backdrop-filter:blur(3px);display:flex;align-items:center;justify-content:center;padding:16px}'
+'#baSharedAuth.ba-sa-inline{position:static;inset:auto;z-index:auto;background:none;backdrop-filter:none;display:block;padding:0}'
+'#baSharedAuth.ba-sa-inline .ba-sa{max-width:460px;margin:0 auto;max-height:none}'
+'.ba-sa{background:#fff;color:#123;max-width:400px;width:100%;border-radius:22px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.35);font-family:inherit;max-height:92vh;overflow-y:auto}'
+'.ba-sa-head{background:linear-gradient(135deg,#14532d,#1d7a44 60%,#2e9e5b);color:#fff;padding:24px 24px 18px;text-align:center}'
+'.ba-sa-head .ic{font-size:40px;line-height:1}'
+'.ba-sa-head h2{margin:10px 0 4px;font-size:21px;line-height:1.35}'
+'.ba-sa-head .en{margin:0;font-size:13.5px;opacity:.92;font-style:italic}'
+'.ba-sa-body{padding:20px 24px 24px}'
+'.ba-sa-body p{font-size:14.5px;line-height:1.65;margin:0 0 12px}'
+'.ba-sa .ba-read-ctx{background:#eef7f0;border:1px solid #cfe6d6;color:#14532d;border-radius:12px;padding:12px 14px;text-align:center}'
+'.ba-sa .ba-read-ctx strong{font-size:16px}'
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
+'.ba-sa .ba-pw-wrap{position:relative;display:block}'
+'.ba-sa .ba-pw-wrap input{padding-right:44px}'
+'.ba-sa button.ba-pw-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:auto;height:32px;margin:0;padding:0 8px;background:#eef4ee;border:none;border-radius:8px;font-size:12.5px;color:#176b3a;cursor:pointer}'
+'.ba-sa .err{color:#b3261e;font-size:14px;min-height:1.2em}'
+'.ba-sa .ok{color:#176b3a;font-weight:700;text-align:center;font-size:16px;line-height:1.7}'
+'.ba-sa .small{font-size:12.5px;color:#567;text-align:center}'
+'.ba-sa input.otp{font-size:24px;letter-spacing:8px;text-align:center;font-weight:800}'
+'.ba-sa button.secondary{background:#eef7f0;color:#176b3a;border:1px solid #bcdcc6}'
+'@media (prefers-color-scheme:dark){.ba-sa{background:#17211b;color:#e8f2ea}.ba-sa input{background:#0f1712;color:#e8f2ea;border-color:#3a4a3f}.ba-sa .mail{background:#12291a;border-color:#245134;color:#bfe6cb}.ba-sa .ba-read-ctx{background:#12291a;border-color:#245134;color:#d9f2e0}.ba-sa button.ghost{background:#223128;color:#d7e8db}.ba-sa .small{color:#9db8a6}}'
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
 if(opts&&opts.pending){var v=JSON.stringify(Object.assign({ts:Date.now()},opts.pending));
  try{sessionStorage.setItem('baGatePending',v)}catch(e){}
  try{localStorage.setItem('baGatePending',v)}catch(e){}}
}
/* Custom reading prompt (2026-12-30, owner order): a guest who
   clicked read sees that login is for starting to read, with the
   book name, instead of the generic login heading. Pending read
   already resumes the book after login, so wording is truthful. */
function readPending(opts){var p=opts&&opts.pending;return p&&p.type==='read'?p:null}
function readBookName(opts){var p=readPending(opts);return p?cleanName(p.name):''}
function readContextHtml(opts){
 if(!readPending(opts))return '';
 var name=readBookName(opts);
 return '<p class="ba-read-ctx">📖 '+(name?'<strong>'+esc(name)+'</strong><br>':'')
  +L('লগইন শেষে বইটা সরাসরি খুলে যাবে।','After login, this book will open right away.')+'</p>';
}
function authPost(path,body,retried){
 var ctl=typeof AbortController!=='undefined'?new AbortController():null;
 var kill=ctl?setTimeout(function(){ctl.abort()},15000):null;
 return fetch(path.replace('/auth/v1/','/api/auth/'),{method:'POST',headers:headers(),body:JSON.stringify(body),signal:ctl?ctl.signal:undefined})
  .then(authJson).then(function(x){if(kill)clearTimeout(kill);return x},function(e){
   if(kill)clearTimeout(kill);
   if(!retried&&path.indexOf('grant_type=password')>=0)
    return new Promise(function(res){setTimeout(res,800)}).then(function(){return authPost(path,body,true)});
   e.baNetwork=true;throw e;
  });
}
function failText(e){
 try{console.error('BaSharedAuth',e)}catch(x){}
 return e&&e.baNetwork?L('নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।','Network problem. Please try again.')
  :L('ঢোকা যায়নি। আবার চেষ্টা করুন।','Sign-in did not work. Please try again.');
}
function redirectTo(){return location.origin+'/?auth=1'}
function loginPassword(email,password){
 return authPost('/auth/v1/token?grant_type=password',{email:email,password:password});
}
function signupPassword(name,email,password){
 return authPost('/auth/v1/signup?redirect_to='+encodeURIComponent(redirectTo()),
  {email:email,password:password,data:{name:name,full_name:name}});
}
function sendReset(email){
 return authPost('/auth/v1/recover?redirect_to='+encodeURIComponent(redirectTo()),{email:email});
}
function resendConfirm(email){
 return authPost('/auth/v1/resend',{type:'signup',email:email,
  options:{email_redirect_to:redirectTo()}});
}
function sendOtp(email,createUser){
 return authPost('/auth/v1/otp',{email:email,create_user:!!createUser,
  options:{email_redirect_to:redirectTo()}});
}
function verifyOtp(email,code,type){
 return authPost('/auth/v1/verify',{email:email,token:code,type:type});
}
function resendCode(type,email){
 if(type==='signup')return resendConfirm(email);
 if(type==='recovery')return sendReset(email);
 return sendReset(email);
}
/* Supabase answers a signup for an existing confirmed email with 200,
   no session and an empty identities list, and sends no mail. */
function emailTaken(x){
 var j=(x&&x.j)||{},u=j.user||j;
 if(x&&x.ok&&!j.access_token&&Array.isArray(u.identities)&&!u.identities.length)return true;
 return /already (been )?registered|user_already_exists/i.test(String(j.msg||j.message||'')+' '+String(j.error_code||''));
}
function authErrText(x,fallback){
 var msg=String((x&&x.j&&(x.j.msg||x.j.message||x.j.error_description||x.j.error))||'');
 if(x&&x.j&&x.j.error==='captcha_required')return L('আপনি মানুষ কিনা যাচাই করা যায়নি। আবার চেষ্টা করুন।','The human check failed. Please try again.')+(x.j.reason?' ('+x.j.reason+')':'');
 if(x&&x.status===429)return L('অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।','Too many tries. Please wait a little and try again.');
 if((x&&x.status>=500)||/error sending|not authorized/i.test(msg))return L('মেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।','The mail could not be sent. Please try again later.');
 if(/email not confirmed/i.test(msg))return L('আগে ইমেইলে পাঠানো কোড দিয়ে অ্যাকাউন্ট নিশ্চিত করুন।','Confirm your account with the code sent to your email.');
 if(/otp|token|code/i.test(msg)&&/expired|invalid|incorrect/i.test(msg))return L('কোড মেলেনি বা মেয়াদ শেষ। মেইলের নতুন কোড দিন, না পেলে আবার পাঠান।','The code does not match or has expired. Enter the newest code, or resend it.');
 if(/invalid login credentials/i.test(msg))return L('পাসওয়ার্ড মিলছে না, অথবা এখনো পাসওয়ার্ড সেট করা হয়নি। নিচের পাসওয়ার্ড সেট / ভুলে গেছেন থেকে কোড দিয়ে সেট করুন।','The password does not match, or no password has been set yet. Use Set / forgot password below to set one with a code.');
 if(/password/i.test(msg)&&/weak|short|least/i.test(msg))return L('পাসওয়ার্ড আরেকটু শক্ত করুন, কমপক্ষে ৮ অক্ষর দিন।','Use a stronger password, at least 8 characters.');
 return fallback;
}
/* ---------- normal sign in: password first ---------- */
function open(opts){
 opts=opts||{};rememberPending(opts);
 var old=document.getElementById('baSharedAuth');
 if(old){if(!opts.inline&&!opts.container)return;old.remove()}
 var view=opts.view||'login';
 if(view==='otp')view='forgot'; /* email-code login removed */
 var rp=readPending(opts);
 var titles={login:rp?L('পড়া শুরু করতে লগইন করুন','Log in to start reading'):L('লগইন করুন','Log in'),
  signup:rp?L('পড়া শুরু করতে অ্যাকাউন্ট খুলুন','Create an account to start reading'):L('অ্যাকাউন্ট খুলুন','Create account'),
  forgot:L('পাসওয়ার্ড সেট / রিসেট','Set / reset password'),
  code:L('ইমেইলের কোড দিন','Enter the email code')};
 var pwField=function(name,label,ac){var isNew=ac==='new-password';return '<label>'+label+'<input name="'+name+'" type="password" required'+(isNew?' minlength="8"':'')+' autocomplete="'+ac+'"'+(isNew?' placeholder="'+L('কমপক্ষে ৮ অক্ষর','At least 8 characters')+'"':'')+'></label>'};
 var body='';
 if(view==='signup'){
  body='<p>'+L('নাম, ইমেইল আর পাসওয়ার্ড দিন। তারপর ইমেইলে ৬ সংখ্যার কোড যাবে, কোড দিলেই অ্যাকাউন্ট চালু হবে। পাসওয়ার্ড নিরাপদে hash হয়ে থাকে।','Give name, email and password. A 6-digit code will be mailed; entering it activates the account. The password is stored only as a secure hash.')+'</p>'
  +'<form id="baSaForm"><label>'+L('নাম','Name')+'<input name="name" type="text" required autocomplete="name" maxlength="80" placeholder="'+L('আপনার নাম','Your name')+'"></label>'
  +'<label>'+L('ইমেইল','Email')+'<input name="email" type="email" required autocomplete="username" placeholder="you@example.com"></label>'
  +pwField('password',L('পাসওয়ার্ড','Password'),'new-password')
  +pwField('password2',L('পাসওয়ার্ড আবার লিখুন','Type the password again'),'new-password')
  + '<button>'+L('কোড পাঠান','Send code')+'</button></form>'
  +'<p class="small">'+L('আগে অ্যাকাউন্ট আছে?','Already have an account?')+' <button type="button" class="link" data-ba-view="login">'+L('লগইন করুন','Log in')+'</button></p>';
 }else if(view==='forgot'){
  body='<p>'+L('ইমেইল দিলে ৬ সংখ্যার কোড যাবে। কোড দিয়ে যাচাই করে নতুন পাসওয়ার্ড সেট করুন।','We will mail a 6-digit code. Verify with it and set a new password.')+'</p>'
  +'<form id="baSaForm"><label>'+L('ইমেইল','Email')+'<input name="email" type="email" required autocomplete="username" placeholder="you@example.com"></label>'
  +'<button>'+L('কোড পাঠান','Send code')+'</button></form>'
  +'<p class="small"><button type="button" class="link" data-ba-view="login">'+L('লগইনে ফিরুন','Back to log in')+'</button></p>';
 }else if(view==='code'){
  var ct=opts.codeType||'recovery';
  var ctext=ct==='signup'?L('অ্যাকাউন্ট চালু করতে ইমেইলে পাঠানো ৬ সংখ্যার কোড দিন।','Enter the 6-digit code mailed to you to activate the account.')
   :ct==='recovery'?L('অ্যাকাউন্ট থাকলে ইমেইলে কোড যাবে। কোড দিয়ে যাচাই করে নতুন পাসওয়ার্ড সেট করুন।','If an account uses that email, a code is on its way. Verify to set a new password.')
   :L('ইমেইলে পাঠানো ৬ সংখ্যার কোড দিন।','Enter the 6-digit code mailed to you.');
  body='<p>'+ctext+'</p><span class="mail">'+esc(opts.email||'')+'</span>'
  +'<form id="baSaForm"><input name="email" type="hidden" value="'+esc(opts.email||'')+'">'
  +'<label>'+L('৬ সংখ্যার কোড','6-digit code')+'<input class="otp" name="code" type="text" required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" placeholder="------"></label>'
  +'<button>'+L('যাচাই করুন','Verify')+'</button></form>'
  +'<button type="button" class="secondary" id="baSaResend">'+L('কোড আবার পাঠান','Resend code')+'</button>'
  +'<p class="small">'+L('কোড না পেলে Spam ফোল্ডার দেখুন।','Check Spam if the code is missing.')+' <button type="button" class="link" data-ba-view="login">'+L('লগইনে ফিরুন','Back to log in')+'</button></p>';
 }else{
  body='<p>'+(rp?L('পড়া শুরু করতে ইমেইল আর পাসওয়ার্ড দিয়ে লগইন করুন। অ্যাকাউন্ট না থাকলে নিচ থেকে খুলে নিন।','Log in with your email and password to start reading. No account yet? Create one below.')
   :L('ইমেইল আর পাসওয়ার্ড দিয়ে ঢুকুন। পড়া আর কেনাকাটা, এক অ্যাকাউন্টেই।','Log in with your email and password. One account for reading and shopping.'))+'</p>'
  +'<form id="baSaForm"><label>'+L('ইমেইল','Email')+'<input name="email" type="email" required autocomplete="username" placeholder="you@example.com"></label>'
  +pwField('password',L('পাসওয়ার্ড','Password'),'current-password')
  +'<button>'+L('লগইন করুন','Log in')+'</button></form>'
  +'<p class="small"><button type="button" class="link" data-ba-view="forgot">'+L('পাসওয়ার্ড সেট / ভুলে গেছেন?','Set / forgot password?')+'</button></p>'
  +'<p class="small">'+L('নতুন এখানে?','New here?')+' <button type="button" class="link" data-ba-view="signup">'+L('অ্যাকাউন্ট খুলুন','Create account')+'</button></p>';
 }
 var d=shell(rp?'📖':'🌿',titles[view]||titles.login,
  rp?(readBookName(opts)||L('পড়া শুরু করতে লগইন করুন','Log in to start reading'))
    :L('One Boi Aranya account for reading and shopping','পড়া আর কেনাকাটার জন্য একটাই বই অরণ্য অ্যাকাউন্ট'),
  readContextHtml(opts)+body+'<p class="err" id="baSaErr" role="alert"></p><p class="small" id="baSaMsg" role="status"></p>'
  +(opts.inline?'':'<button type="button" class="ghost" id="baSaClose">'+L('বন্ধ করুন','Close')+'</button>'),opts);
 function err(t){d.querySelector('#baSaErr').textContent=t||''}
 function msg(t){d.querySelector('#baSaMsg').textContent=t||''}
 if(opts.name&&d.querySelector('input[name="name"]'))d.querySelector('input[name="name"]').value=cleanName(opts.name);
 if(opts.email&&d.querySelector('input[name="email"]'))d.querySelector('input[name="email"]').value=String(opts.email).trim();
 if(opts.message)msg(opts.message);
 var closeBtn=d.querySelector('#baSaClose');
 if(closeBtn)closeBtn.onclick=function(){d.remove();if(opts.onClose)opts.onClose()};
 var resendBtn=d.querySelector('#baSaResend');
 if(resendBtn){
  var tick=function(){
   var left=Math.ceil(((opts.resendAt||0)-Date.now())/1000);
   if(left>0){resendBtn.disabled=true;resendBtn.textContent=L('কোড আবার পাঠান','Resend code')+' ('+left+')';setTimeout(tick,1000)}
   else{resendBtn.disabled=false;resendBtn.textContent=L('কোড আবার পাঠান','Resend code')}
  };tick();
  resendBtn.onclick=function(){
   if(resendBtn.disabled)return;resendBtn.disabled=true;err('');
   resendCode(opts.codeType||'recovery',opts.email).then(function(x){
    if(!x.ok)err(authErrText(x,L('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।','The code could not be sent. Please try again.')));
    else msg(L('নতুন কোড পাঠানো হয়েছে। আগের কোড আর কাজ করবে না।','A new code was sent. The old code no longer works.'));
    opts.resendAt=(x.ok||x.status===429)?Date.now()+60000:0;tick();
   }).catch(function(){err(L('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।','The code could not be sent. Please try again.'));resendBtn.disabled=false});
  };
 }
 d.querySelectorAll('[data-ba-view]').forEach(function(b){
  b.onclick=function(){var emailEl=d.querySelector('input[name="email"]');
   var next=Object.assign({},opts,{view:b.dataset.baView,email:emailEl?emailEl.value:opts.email,message:''});
   d.remove();open(next);};
 });
 d.addEventListener('click',function(e){if(e.target===d&&!opts.inline){d.remove();if(opts.onClose)opts.onClose()}});
 d.addEventListener('keydown',function(e){if(e.key==='Escape'&&!opts.inline){d.remove();if(opts.onClose)opts.onClose()}});
 d.querySelector('#baSaForm').onsubmit=function(e){
  e.preventDefault();err('');msg('');
  var fd=new FormData(e.target);
  var email=String(fd.get('email')||'').trim().toLowerCase();
  var btn=e.target.querySelector('button');if(btn.disabled)return;
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){err(L('সঠিক ইমেইল দিন।','Enter a correct email.'));return}
  btn.disabled=true;
  function done(){btn.disabled=false}
  function goCode(type,name){
   var next=Object.assign({},opts,{view:'code',codeType:type,email:email,name:name||opts.name,resendAt:Date.now()+60000});
   d.remove();open(next);
  }
  if(view==='forgot'){
   var send=sendReset(email);
   send.then(function(x){
    if(!x.ok){done();err(authErrText(x,L('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।','The code could not be sent. Please try again.')));return}
    goCode('recovery');
   }).catch(function(e){done();err(failText(e))});
   return;
  }
  if(view==='code'){
   var code=String(fd.get('code')||'').replace(/\D/g,'');
   if(code.length!==6){done();err(L('মেইলের ৬ সংখ্যার কোড ঠিক করে দিন।','Enter the 6-digit code from your mail.'));return}
   var type=opts.codeType||'recovery';
   verifyOtp(email,code,type).then(function(x){
    if(!(x.ok&&x.j&&x.j.access_token)){done();err(authErrText(x,L('কোড মেলেনি বা মেয়াদ শেষ। নতুন কোড নিন।','The code does not match or has expired. Get a new code.')));return}
    if(type==='recovery'){d.remove();openResetForm(x.j.access_token,x.j.refresh_token||'',email);return}
    if(type==='signup'){try{localStorage.setItem('baPasswordSetV1',email)}catch(e){}}
    else if(!(x.j.user&&x.j.user.user_metadata&&x.j.user.user_metadata.ba_password_set)){
     try{localStorage.setItem('baPwPopupAfterOtp',email)}catch(e){}
    }
    return adopt(x.j,{name:opts.name}).then(function(ok){
     if(ok)location.reload();else{done();err(L('যাচাই হয়েছে, এখন লগইন করুন।','Verified. Please log in now.'))}});
   }).catch(function(e){done();err(failText(e))});
   return;
  }
  var password=String(fd.get('password')||'');
  if(view==='signup'&&password.length<8){done();err(L('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।','Use a password of at least 8 characters.'));return}
  if(view==='signup'){
   var name=cleanName(fd.get('name'));
   if(name.length<2){done();err(L('নাম ঠিক করে দিন।','Enter your name.'));return}
   if(password!==String(fd.get('password2')||'')){done();err(L('দুই জায়গার পাসওয়ার্ড মেলেনি।','The two passwords do not match.'));return}
   signupPassword(name,email,password).then(function(x){
    if(x.ok&&x.j&&x.j.access_token){
     return (function(){try{localStorage.setItem('baPasswordSetV1',email)}catch(e){}return adopt(x.j,{name:name})})().then(function(ok){
      if(ok)location.reload();else{done();err(L('অ্যাকাউন্ট হয়েছে, এখন লগইন করুন।','Account created. Please log in now.'))}});
    }
    if(emailTaken(x)){d.remove();open(Object.assign({},opts,{view:'login',email:email,
     message:L('এই ইমেইলে আগেই অ্যাকাউন্ট আছে। লগইন করুন, পাসওয়ার্ড মনে না থাকলে রিসেট করুন।','An account with this email already exists. Log in, or reset the password.')}));return}
    if(x.ok){goCode('signup',name);return}
    done();err(authErrText(x,L('অ্যাকাউন্ট খোলা যায়নি। আবার চেষ্টা করুন।','The account could not be created. Please try again.')));
   }).catch(function(e){done();err(failText(e))});
   return;
  }
  loginPassword(email,password).then(function(x){
   if(x.ok&&x.j&&x.j.access_token){
    return adopt(x.j).then(function(ok){
     if(ok)location.reload();else{done();err(L('ঢোকা যায়নি। আবার চেষ্টা করুন।','Sign-in did not work. Please try again.'))}});
   }
   done();
   err(authErrText(x,L('ঢোকা যায়নি। আবার চেষ্টা করুন।','Sign-in did not work. Please try again.')));
   if(x.j&&/email not confirmed/i.test(String(x.j.msg||x.j.message||''))){
    var sendFail=L('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।','The code could not be sent. Please try again.');
    resendConfirm(email).then(function(r){if(r.ok||r.status===429)goCode('signup');else err(authErrText(r,sendFail))}).catch(function(){err(sendFail)});
   }
  }).catch(function(e){done();err(failText(e))});
 };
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
 /* Existing no-password / legacy users: mail-code verify for the
    same email (create_user true migrates a legacy-only profile),
    then the password-set popup. Same email = shelf, positions,
    orders all stay attached. */
 opts=opts||{};rememberPending(opts);
 var old=document.getElementById('baSharedAuth');
 if(old){if(!opts.inline&&!opts.container)return;old.remove()}
 var email=legacy.email;
 var first=legacy.name?String(legacy.name).split(' ')[0]:'';
 var rp=readPending(opts);
 var d=shell(rp?'📖':'🌿',
  rp?L('পড়া শুরু করতে পাসওয়ার্ড সেট করুন','Set your password to start reading'):L('পাসওয়ার্ড সেট করে নিন','Set your password'),
  rp?(readBookName(opts)||L('পড়া শুরু করতে লগইন করুন','Log in to start reading'))
    :L('One Boi Aranya account for reading and shopping','পড়া আর কেনাকাটার জন্য একটাই বই অরণ্য অ্যাকাউন্ট'),
  readContextHtml(opts)
  +'<p>'+(first?esc(first)+', ':'')+L('আপনার অ্যাকাউন্টের নিরাপত্তা ও গোপনীয়তার জন্য ইমেইল কোড দিয়ে যাচাই করে পাসওয়ার্ড সেট করে নিন। আপনার তাক আর তথ্য আগের মতোই থাকবে।','For your account security and privacy, verify with an email code and set a password. Your shelf and data stay as they are.')+'</p>'
  +'<span class="mail">'+esc(email)+'</span>'
  +'<form id="baVfStart"><button>'+L('এই ইমেইলে কোড পাঠান','Send a code to this email')+'</button></form>'
  +'<p class="small">'+L('পাসওয়ার্ড আগেই সেট করা আছে?','Already have a password?')+' <button type="button" class="link" id="baVfLogin">'+L('লগইন করুন','Log in')+'</button></p>'
  +'<p class="err" id="baVfErr" role="alert"></p><p class="small" id="baVfMsg" role="status"></p>'
  +'<button type="button" class="ghost" id="baVfLater">'+L('পরে করব','Later')+'</button>',opts);
 function later(){snooze(email,7);d.remove();if(opts.onClose)opts.onClose()}
 d.querySelector('#baVfLater').onclick=later;
 d.querySelector('#baVfLogin').onclick=function(){
  d.remove();open(Object.assign({},opts,{view:'login',email:email}));};
 d.addEventListener('click',function(e){if(e.target===d&&!opts.inline)later()});
 d.addEventListener('keydown',function(e){if(e.key==='Escape'&&!opts.inline)later()});
 d.querySelector('#baVfStart').onsubmit=function(e){
  e.preventDefault();
  var btn=e.target.querySelector('button');if(btn.disabled)return;btn.disabled=true;
  sendOtp(email,true).then(function(x){
   if(!x.ok){btn.disabled=false;d.querySelector('#baVfErr').textContent=authErrText(x,L('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।','The code could not be sent. Please try again.'));return}
   var next=Object.assign({},opts,{view:'code',codeType:'email',email:email,name:legacy.name,resendAt:Date.now()+60000});
   d.remove();open(next);
  }).catch(function(){
   btn.disabled=false;
   d.querySelector('#baVfErr').textContent=L('কোড পাঠানো যায়নি। আবার চেষ্টা করুন।','The code could not be sent. Please try again.');
  });
 };
}
/* Existing signed-in users who never set a password (OTP era):
   one gentle professional popup. Any password they choose, only
   the 8-character minimum. Later = snooze 3 days, never lockout.
   Detection: user_metadata.ba_password_set, set whenever a
   password is set here; password login also marks this device. */
function pwSnoozed(email){
 var s=load('baPwSnoozeV1');
 return !!(s&&s.email===email&&s.until>Date.now());
}
function openPasswordSetPopup(email){
 if(document.getElementById('baSharedAuth'))return;
 var d=shell('🔐',L('পাসওয়ার্ড সেট করে নিন','Set your password'),'',
  '<p>'+L('আপনার অ্যাকাউন্টের নিরাপত্তা ও গোপনীয়তার জন্য একটি পাসওয়ার্ড সেট করে নিন। এরপর থেকে লগইনে আর ইমেইল কোড লাগবে না, নিজের পাসওয়ার্ড দিয়েই ঢুকতে পারবেন। আপনার তাক, পড়া বই আর অর্ডার সব আগের মতোই থাকবে।',
          'For your account security and privacy, please set a password. After this, login needs no email code, just your own password. Your shelf, reading and orders stay exactly as they are.')+'</p>'
  +'<form id="baPwSetForm"><label>'+L('পছন্দের পাসওয়ার্ড','Your chosen password')
  +'<span class="ba-pw-wrap"><input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="'+L('কমপক্ষে ৮ অক্ষর, যা ইচ্ছা','At least 8 characters, anything you like')+'"><button type="button" class="ba-pw-eye" data-eye aria-label="'+L('পাসওয়ার্ড দেখুন বা লুকান','Show or hide password')+'">👁</button></span></label>'
  +'<label>'+L('পাসওয়ার্ড আবার লিখুন','Type it again')
  +'<span class="ba-pw-wrap"><input name="password2" type="password" required minlength="8" autocomplete="new-password"><button type="button" class="ba-pw-eye" data-eye aria-label="'+L('পাসওয়ার্ড দেখুন বা লুকান','Show or hide password')+'">👁</button></span></label>'
  +'<input name="username" type="email" autocomplete="username" value="'+esc(email||'')+'" hidden readonly>'
  +'<button>'+L('পাসওয়ার্ড সেট করুন','Set password')+'</button></form>'
  +'<p class="err" id="baPwSetErr" role="alert"></p>'
  +'<div class="links"><button type="button" id="baPwLater" style="background:#eef4ee;color:#176b3a">'+L('পরে করব','Later')+'</button></div>');
 function later(){try{localStorage.removeItem('baPwPopupAfterOtp')}catch(e){}save('baPwSnoozeV1',{email:email,until:Date.now()+3*24*60*60*1000});d.remove()}
 d.querySelector('#baPwLater').onclick=later;
 var x=d.querySelector('.x');if(x)x.onclick=later;
 d.addEventListener('click',function(e){if(e.target===d)later()});
 d.addEventListener('keydown',function(e){if(e.key==='Escape')later()});
 d.querySelectorAll('[data-eye]').forEach(function(b){b.onclick=function(){
  var inp=b.parentElement.querySelector('input');
  inp.type=inp.type==='password'?'text':'password';b.textContent=inp.type==='password'?L('দেখুন','Show'):L('লুকান','Hide');inp.focus();};});
 d.querySelector('#baPwSetForm').onsubmit=function(e){
  e.preventDefault();
  var fd=new FormData(e.target),pw=String(fd.get('password')||'');
  var errEl=d.querySelector('#baPwSetErr');
  if(pw.length<8){errEl.textContent=L('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।','Use at least 8 characters.');return}
  if(pw!==String(fd.get('password2')||'')){errEl.textContent=L('দুই জায়গার পাসওয়ার্ড মেলেনি।','The two passwords do not match.');return}
  var auth=load('baShopAuthV1');
  if(!auth||!auth.access_token){later();return}
  var btn=e.target.querySelector('button[type="submit"],button:not([data-eye])');btn.disabled=true;
  setPassword(auth.access_token,pw,auth.refresh_token).then(function(out){
   if(!out.x.ok){btn.disabled=false;errEl.textContent=resetErrText(out.x);return}
   try{localStorage.setItem('baPasswordSetV1',email);localStorage.removeItem('baPwPopupAfterOtp')}catch(x){}
   d.querySelector('.ba-sa-body').innerHTML='<p style="text-align:center;font-size:16px">✅ '
    +L('পাসওয়ার্ড সেট হয়েছে। পরের বার এই পাসওয়ার্ড দিয়েই লগইন করবেন।','Password set. Log in with it next time.')+'</p>';
   setTimeout(function(){d.remove()},1800);
  }).catch(function(){btn.disabled=false;
   errEl.textContent=L('সেট হয়নি। নেট দেখে আবার চেষ্টা করুন, বা পরে প্রোফাইল থেকে সেট করুন।','Could not set it. Check your connection, or set it later from your profile.');});
 };
 var first=d.querySelector('input');if(first)first.focus();
}
var pwChecked=false;
function maybePasswordPopup(){
 if(pwChecked)return;pwChecked=true;
 var auth=load('baShopAuthV1');
 if(!auth||!auth.access_token||!auth.user||!auth.user.email)return;
 var email=String(auth.user.email).toLowerCase();
 try{if(localStorage.getItem('baPasswordSetV1')===email)return}catch(e){}
 var afterOtp=false;try{afterOtp=localStorage.getItem('baPwPopupAfterOtp')===email}catch(e){}
 if(pwSnoozed(email)&&!afterOtp)return;
 if(location.hash&&location.hash.indexOf('access_token')>=0)return;
 fetch('/api/auth/user',{headers:headers(auth.access_token)})
  .then(function(r){return r.ok?r.json():null})
  .then(function(u){
   if(!u||!u.email)return;
   if(u.user_metadata&&u.user_metadata.ba_password_set){
    try{localStorage.setItem('baPasswordSetV1',email)}catch(e){}return;
   }
   setTimeout(function(){openPasswordSetPopup(email)},afterOtp?400:1200);
  }).catch(function(){});
}
function maybePrompt(){
 var legacy=legacyUser();
 if(!legacy||snoozed(legacy.email))return false;
 openVerify(legacy);
 return true;
}
/* Watch briefly for a legacy profile appearing, then stop. */
setTimeout(maybePasswordPopup,2500);
var checks=0;
var timer=setInterval(function(){
 checks++;
 if(maybePrompt()||checks>=80){clearInterval(timer)}
},1500);
window.addEventListener('storage',function(e){
 if(e.key==='boiAranyaAcct'||e.key===null)maybePrompt();
});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#acctSignIn');if(b){e.preventDefault();e.stopImmediatePropagation();open({})}},true);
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
  fetch('/api/auth/user',{headers:headers(adm.access_token)}).then(function(r){return r.ok?r.json():null})
  .then(function(u){if(u&&u.email)adopt({access_token:adm.access_token,refresh_token:adm.refresh_token||'',user:u}).then(function(){location.reload()})}).catch(function(){})}})();
function openResetForm(token,refresh,email){
 var old=document.getElementById('baSharedAuth');if(old)old.remove();
 var d=shell('🌿',L('নতুন পাসওয়ার্ড সেট করুন','Set a new password'),'',
  '<p>'+L('নতুন পাসওয়ার্ড দিন। এরপর থেকে এই পাসওয়ার্ড দিয়েই লগইন করবেন।','Choose a new password. You will log in with it from now on.')+'</p>'
  +'<form id="baRsForm"><label>'+L('নতুন পাসওয়ার্ড','New password')+'<input name="password" type="password" required minlength="8" autocomplete="new-password" placeholder="'+L('কমপক্ষে ৮ অক্ষর','At least 8 characters')+'"></label>'
  +'<label>'+L('পাসওয়ার্ড আবার লিখুন','Type it again')+'<input name="password2" type="password" required minlength="8" autocomplete="new-password"></label>'
  +'<input name="username" type="email" autocomplete="username" value="'+esc(email||'')+'" hidden readonly>'
  +'<button>'+L('পাসওয়ার্ড সেট করুন','Set password')+'</button></form>'
  +'<p class="err" id="baRsErr" role="alert"></p>');
 d.querySelector('#baRsForm').onsubmit=function(e){
  e.preventDefault();
  var fd=new FormData(e.target),pw=String(fd.get('password')||'');
  var errEl=d.querySelector('#baRsErr');
  if(pw.length<8){errEl.textContent=L('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের দিন।','Use at least 8 characters.');return}
  if(pw!==String(fd.get('password2')||'')){errEl.textContent=L('দুই জায়গার পাসওয়ার্ড মেলেনি।','The two passwords do not match.');return}
  var btn=e.target.querySelector('button');btn.disabled=true;
  setPassword(token,pw,refresh).then(function(out){
   if(!out.x.ok){btn.disabled=false;errEl.textContent=resetErrText(out.x);return null}
   token=out.token;refresh=out.refresh;
   return fetch('/api/auth/user',{headers:headers(token)})
    .then(function(r){return r.ok?r.json():null});
  }).then(function(u){
   if(u===null)return null;
   if(u&&u.email)return adopt({access_token:token,refresh_token:refresh||'',user:u});
   return false;
  }).then(function(ok){
   if(ok===null)return;
   if(ok){location.reload();return}
   btn.disabled=false;
   errEl.textContent=L('পাসওয়ার্ড সেট হয়েছে। এখন লগইন করুন।','Password set. Please log in now.');
   setTimeout(function(){d.remove();open({view:'login'})},1200);
  }).catch(function(){
   btn.disabled=false;
   errEl.textContent=L('নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।','Network problem. Please try again.');
  });
 };
 var first=d.querySelector('input');if(first)first.focus();
}
/* Email confirmation / password-reset links land here with a
   session in the URL hash. Recovery opens the new-password form;
   signup confirmation adopts the session and resumes pending. */
(function handleAuthHash(){
 if(!location.hash||location.hash.length<2)return;
 var params;
 try{params=new URLSearchParams(location.hash.slice(1))}catch(e){return}
 var type=params.get('type')||'';
 var token=params.get('access_token')||'';
 var refresh=params.get('refresh_token')||'';
 var errDesc=params.get('error_description')||'';
 if(!token&&!errDesc)return;
 try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
 if(errDesc){
  setTimeout(function(){open({view:'login',message:L('লিংকের মেয়াদ শেষ বা লিংকটি আগেই ব্যবহার হয়েছে। পাসওয়ার্ড সেট / ভুলে গেছেন থেকে নতুন কোড নিন।','The link expired or was already used. Request a new code from Set / forgot password.')})},300);
  return;
 }
 if(type==='recovery'){setTimeout(function(){openResetForm(token,refresh)},300);return}
 fetch('/api/auth/user',{headers:headers(token)})
  .then(function(r){return r.ok?r.json():null})
  .then(function(u){
   if(u&&u.email)return adopt({access_token:token,refresh_token:refresh,user:u});
   return false;
  }).then(function(ok){if(ok)location.reload()}).catch(function(){});
})();
window.BaSharedAuth={version:"20261230-readprompt1",open:open,adopt:adopt,saveBasicInfo:saveBasicInfo,
 setPassword:function(pw){
  var auth=load('baShopAuthV1');
  if(!auth||!auth.access_token)return Promise.resolve(false);
  return setPassword(auth.access_token,pw,auth.refresh_token).then(function(out){return out.x.ok});
 },verifyLegacy:function(opts){var l=legacyUser();if(l)openVerify(l,opts);return !!l},legacyUser:legacyUser};
})();
