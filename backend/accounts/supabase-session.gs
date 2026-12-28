/* Paste into SAME Apps Script project as accounts-backend.gs + session.gs.
   Add to doPost: if(action==="supabaseSessionStart") return baSupa_actionStart_(body);
   Verifies Supabase access token server-side, issues existing reader session
   for same email. Legacy shelf/positions keyed by email stay intact. */
var BA_SUPABASE_URL_='https://abupzbefkpcwziiponql.supabase.co';
var BA_SUPABASE_PUBLISHABLE_='sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS';
function baSupa_actionStart_(body){
 var tok=String((body&&body.supabaseToken)||'');
 if(!tok) return baAcct_json_({ok:false,error:'auth'});
 var res=UrlFetchApp.fetch(BA_SUPABASE_URL_+'/auth/v1/user',{method:'get',muteHttpExceptions:true,headers:{apikey:BA_SUPABASE_PUBLISHABLE_,Authorization:'Bearer '+tok}});
 if(res.getResponseCode()!==200) return baAcct_json_({ok:false,error:'auth'});
 var u=JSON.parse(res.getContentText()||'{}');
 var email=String(u.email||'').toLowerCase();
 if(!email||!u.email_confirmed_at) return baAcct_json_({ok:false,error:'auth'});
 var issued=baSess_issue_(email);
 if(!issued||!issued.token) return baAcct_json_({ok:false,error:'busy'});
 return baAcct_json_({ok:true,email:email,sessionToken:issued.token,sessionExpiresAt:issued.expiresAt});
}
