(function(){"use strict";
var URL_="https://abupzbefkpcwziiponql.supabase.co",KEY="sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
function token(){try{var s=JSON.parse(localStorage.getItem("ba_admin_session")||"null");return s&&s.access_token}catch(e){return null}}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function label(r){return{admin:"Admin",salesman:"Salesman",inventory:"Inventory maintainer",customer:"Customer"}[r]||r}
function rpc(name,body){return fetch(URL_+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:KEY,Authorization:"Bearer "+(token()||KEY),"Content-Type":"application/json"},body:JSON.stringify(body||{})}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.message||j.hint||("HTTP "+r.status));return j})})}
function load(){var box=document.getElementById("baRoleList");if(!box||!token())return;rpc("ba_list_staff").then(function(rows){
 if(!rows||!rows.length){box.textContent="কোনো টিম সদস্য পাওয়া যায়নি।";return}
 box.innerHTML='<div class="ba-admin-tablewrap"><table><thead><tr><th>ইমেইল</th><th>রোল</th></tr></thead><tbody>'+rows.map(function(r){return"<tr><td>"+esc(r.email)+"</td><td>"+esc(r.is_super_admin?"Super admin":label(r.role))+"</td></tr>"}).join("")+"</tbody></table></div>";
}).catch(function(e){box.textContent="টিম লোড হয়নি: "+e.message})}
document.addEventListener("click",function(e){var c=e.target.closest&&e.target.closest('[data-open-panel="roles"]');if(c)setTimeout(load,50)});
var form=document.getElementById("baRoleForm");
if(form)form.addEventListener("submit",function(e){e.preventDefault();var msg=document.getElementById("baRoleMsg");var fd=new FormData(form);msg.textContent="সেভ হচ্ছে…";
 rpc("ba_set_user_role",{p_email:String(fd.get("email")||"").trim(),p_role:fd.get("role")}).then(function(r){msg.textContent=(r&&r.message)||"রোল সেভ হয়েছে।";load()}).catch(function(err){msg.textContent="সেভ হয়নি: "+err.message})});
if(typeof globalThis!=="undefined")globalThis.BaAdminRoles={label:label};
})();
