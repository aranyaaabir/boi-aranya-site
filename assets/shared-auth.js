/* Boi Aranya shared account: main site + shop, one Supabase email-code account.
   Same origin localStorage keys both places:
   baShopAuthV1 = Supabase session (shop), boiAranyaAcct = reader profile/session.
   Legacy Google users keep shelf/positions: reader data is keyed by email in
   Apps Script; first code login with same email links, nothing is deleted. */
(function(){'use strict';if(typeof document==='undefined')return;
var URL='https://abupzbefkpcwziiponql.supabase.co';
var KEY='sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS';
var ACCT='https://script.google.com/macros/s/AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-20L_ulW9UzFf7xST6MQ/exec';
function load(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function headers(t){var h={apikey:KEY,'Content-Type':'application/json'};if(t)h.Authorization='Bearer '+t;return h}
function adopt(data){
 if(!data||!data.access_token||!data.user||!data.user.email)return false;
 var email=String(data.user.email).toLowerCase();
 var name=(data.user.user_metadata&&(data.user.user_metadata.name||data.user.user_metadata.full_name))||'';
 save('baShopAuthV1',{access_token:data.access_token,refresh_token:data.refresh_token||'',user:{id:data.user.id,email:email,name:name}});
 var old=load('boiAranyaAcct');var same=old&&old.user&&String(old.user.email||'').toLowerCase()===email;
 save('boiAranyaAcct',{user:{email:email,name:name||(same&&old.user.name)||'',given:(same&&old.user.given)||'',picture:(same&&old.user.picture)||''},dob:same?(old.dob||''):'',gender:same?(old.gender||''):'',savedAt:Date.now(),sessionToken:same?(old.sessionToken||''):'',sessionExp:same?(old.sessionExp||0):0,sessionIssuedAt:same?(old.sessionIssuedAt||0):0,supabase:true});
 /* Bridge to legacy reader sync: Apps Script verifies Supabase JWT server-side
    and issues the existing 180-day reader session for the same email. */
 return fetch(ACCT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'supabaseSessionStart',supabaseToken:data.access_token})})
  .then(function(r){return r.json()}).then(function(j){
   if(j&&j.ok&&j.sessionToken){var rec=load('boiAranyaAcct');if(rec){rec.sessionToken=j.sessionToken;rec.sessionExp=j.sessionExpiresAt||0;rec.sessionIssuedAt=Date.now();save('boiAranyaAcct',rec)}}
  }).catch(function(){}).then(function(){return true});
}
function open(){
 if(document.getElementById('baSharedAuth'))return;
 var d=document.createElement('div');d.id='baSharedAuth';
 d.innerHTML='<style>#baSharedAuth{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px}.ba-sa{background:#fff;color:#123;max-width:380px;width:100%;border-radius:18px;padding:22px;font-family:inherit}.ba-sa h2{margin:0 0 6px}.ba-sa input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #bbb;border-radius:10px;margin:8px 0}.ba-sa button{width:100%;padding:12px;border:0;border-radius:10px;background:#176b3a;color:#fff;font-weight:700;cursor:pointer}.ba-sa .otp{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}.ba-sa .otp input{text-align:center;font-size:20px;padding:10px 2px}.ba-sa p{font-size:14px}</style><div class="ba-sa"><h2>সাইন ইন / অ্যাকাউন্ট খুলুন</h2><p>ইমেইলে ৬ সংখ্যার কোড যাবে। এই এক অ্যাকাউন্টেই মূল সাইট আর দোকান দুই জায়গায় ঢুকতে পারবেন।</p><form id="baSaEmail"><input name="email" type="email" required placeholder="ইমেইল" autocomplete="email"><button>কোড পাঠান</button></form><form id="baSaOtp" hidden><p id="baSaMsg"></p><div class="otp">'+[0,1,2,3,4,5].map(function(i){return '<input maxlength="1" inputmode="numeric" autocomplete="'+(i?'off':'one-time-code')+'">'}).join('')+'</div><button>যাচাই করে ঢুকুন</button></form><p id="baSaErr" role="alert"></p><button type="button" id="baSaClose" style="background:#eee;color:#123;margin-top:8px">বন্ধ করুন</button></div>';
 document.body.appendChild(d);
 var email='';
 d.querySelector('#baSaClose').onclick=function(){d.remove()};
 d.addEventListener('click',function(e){if(e.target===d)d.remove()});
 d.querySelector('#baSaEmail').onsubmit=function(e){e.preventDefault();email=String(new FormData(e.target).get('email')||'').trim().toLowerCase();
  fetch(URL+'/auth/v1/otp',{method:'POST',headers:headers(),body:JSON.stringify({email:email,create_user:true})}).then(function(r){if(!r.ok)throw 0;
   e.target.hidden=true;d.querySelector('#baSaOtp').hidden=false;d.querySelector('#baSaMsg').textContent=email+' ঠিকানায় কোড পাঠানো হয়েছে।';d.querySelector('.otp input').focus();
  }).catch(function(){d.querySelector('#baSaErr').textContent='কোড পাঠানো যায়নি। আবার চেষ্টা করুন।'})};
 var boxes=[].slice.call(d.querySelectorAll('.otp input'));
 boxes.forEach(function(b,i){b.addEventListener('input',function(){b.value=b.value.replace(/\D/g,'').slice(-1);if(b.value&&boxes[i+1])boxes[i+1].focus()})});
 d.querySelector('#baSaOtp').onsubmit=function(e){e.preventDefault();var token=boxes.map(function(b){return b.value}).join('');
  if(!/^\d{6}$/.test(token)){d.querySelector('#baSaErr').textContent='৬ সংখ্যার কোডটি পুরো দিন।';return}
  fetch(URL+'/auth/v1/verify',{method:'POST',headers:headers(),body:JSON.stringify({type:'email',email:email,token:token})})
   .then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})})
   .then(function(x){if(x.ok)return adopt(x.j).then(function(){location.reload()});d.querySelector('#baSaErr').textContent='কোড মেলেনি বা মেয়াদ শেষ।'})
   .catch(function(){d.querySelector('#baSaErr').textContent='নেটওয়ার্ক সমস্যা।'})};
}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#acctSignIn');if(b){e.preventDefault();e.stopImmediatePropagation();open()}},true);
window.BaSharedAuth={open:open,adopt:adopt};
})();
