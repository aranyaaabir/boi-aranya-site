// Deploy this file together with the dispatcher additions documented in DEPLOY.md.
var BA_BOOKREQ_SITE_ = "https://boi-aranya.pages.dev";
var BA_BOOKREQ_REQUESTS_ = "BookRequestsV1";
var BA_BOOKREQ_AUDIT_ = "DownloadAuditV1";

function baBookReqRoute_(action, body) {
  var admin = /^adminBook/.test(action);
  var who = (typeof baAcct_verifyAuth_ === "function") ? baAcct_verifyAuth_(body) : baAcct_verifyToken_(body.idToken);
  if (!who || !who.email) return baAcct_json_({ok:false,error:"auth"});
  var email = String(who.email).toLowerCase();
  if (admin && !baAcct_isAdmin_(email)) return baAcct_json_({ok:false,error:"forbidden"});
  try {
    if (action === "submitBookRequest") return baAcct_json_(baBookReqSubmit_(body,email));
    if (action === "myBookRequests" || action === "adminBookRequests") {
      return baAcct_json_(baBookReqList_(body,admin ? null : email));
    }
    if (action === "adminBookRequestUpdate") return baAcct_json_(baBookReqUpdate_(body));
    if (action === "adminBookDownloadAudit") {
      var sh = baBookReqSheet_(BA_BOOKREQ_AUDIT_,false);
      var end = sh ? sh.getLastRow() : 0;
      var n = Math.min(Math.max(end-1,0),25);
      var rows = n ? sh.getRange(end-n+1,1,n,1).getValues() : [];
      return baAcct_json_({ok:true,entries:rows.reverse().map(function(row){return JSON.parse(row[0]);})});
    }
    return baAcct_json_({ok:false,error:"bad_action"});
  } catch (_) { return baAcct_json_({ok:false,error:"server"}); }
}
function baBookReqSheet_(name, create) {
  var ss = baAcct_getSpreadsheet_();
  var sh = ss.getSheetByName(name);
  if (!sh && create) {
    sh = ss.insertSheet(name);
    sh.appendRow(name === BA_BOOKREQ_REQUESTS_ ? ["id","ownerEmail","dataJSON"] : ["dataJSON"]);
  }
  return sh;
}
function baBookReqLocked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(7000)) return {ok:false,error:"busy"};
  try { return fn(); }
  finally { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
}
function baBookReqClean_(s, n) {
  return String(s || "").replace(/[\x00-\x1F\x7F]/g," ").trim().slice(0,n);
}
function baBookReqKey_(s) {
  return baBookReqClean_(s,220).normalize("NFKC").toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g,"").replace(/\s+/g," ");
}
function baBookReqRows_(sh) {
  var last = sh ? sh.getLastRow() : 0;
  if (last < 2) return [];
  return sh.getRange(2,1,last-1,3).getValues().map(function(row,i) {
    return {row:i+2,id:String(row[0]),email:String(row[1]),raw:row[2]};
  });
}
function baBookReqPublic_(data, id) {
  return {id:id,title:data.title,author:data.author,note:data.note || "",status:data.status,
    createdAt:data.createdAt,updatedAt:data.updatedAt,
    bookPath:data.status === "added" && baBookReqPath_(data.bookPath) || ""};
}
function baBookReqSubmit_(body,email) {
  var title=baBookReqClean_(body.title,200), author=baBookReqClean_(body.author,150);
  if (!title || !baBookReqKey_(title)) return {ok:false,error:"title_required"};
  return baBookReqLocked_(function(){
    var sh=baBookReqSheet_(BA_BOOKREQ_REQUESTS_,true);
    var key=JSON.stringify([baBookReqKey_(title),baBookReqKey_(author)]);
    var own=baBookReqRows_(sh).filter(function(r){return r.email===email;});
    for(var i=own.length-1;i>=0;i--){
      var prev=JSON.parse(own[i].raw);
      if(prev.key===key) return {ok:true,duplicate:true,request:baBookReqPublic_(prev,own[i].id)};
    }
    if (own.filter(function(r){return JSON.parse(r.raw).status!=="added";}).length >= 20)
      return {ok:false,error:"open_limit"};
    var id=Utilities.getUuid(), now=new Date().toISOString();
    var data={title:title,author:author,note:baBookReqClean_(body.note,1000),key:key,status:"new",createdAt:now,updatedAt:now,bookPath:""};
    sh.appendRow([id,email,JSON.stringify(data)]);
    return {ok:true,request:baBookReqPublic_(data,id)};
  });
}
function baBookReqList_(body, email) {
  var rows=baBookReqRows_(baBookReqSheet_(BA_BOOKREQ_REQUESTS_,false)).filter(function(r){return !email || r.email===email;});
  var records=rows.map(function(r){return baBookReqPublic_(JSON.parse(r.raw),r.id);});
  var counts={new:0,looking:0,added:0};
  records.forEach(function(r){counts[r.status]=(counts[r.status]||0)+1;});
  var wanted=String(body.status||"");
  if (Object.prototype.hasOwnProperty.call(counts,wanted)) records=records.filter(function(r){return r.status===wanted;});
  records.sort(function(a,b){return b.updatedAt.localeCompare(a.updatedAt)||b.id.localeCompare(a.id);});
  var page=Math.min(10000,Math.max(0,Math.floor(Number(body.page)||0)));
  return {ok:true,requests:records.slice(page*25,(page+1)*25),counts:counts,hasMore:records.length>(page+1)*25};
}
function baBookReqPath_(v) {
  var p=String(v||"").trim();
  if(p.indexOf(BA_BOOKREQ_SITE_)===0) p=p.slice(BA_BOOKREQ_SITE_.length);
  return /^\/book\/[a-zA-Z0-9%_-]{1,850}\/?$/.test(p) ? p.replace(/\/?$/,"/") : "";
}
function baBookReqUpdate_(body) {
  var id=String(body.requestId||""), next=String(body.status||"");
  if(!/^[0-9a-f-]{36}$/i.test(id)||["looking","added"].indexOf(next)<0) return {ok:false,error:"invalid_request"};
  var p=next==="added" ? baBookReqPath_(body.bookPath) : "";
  if(next==="added") {
    if(!p) return {ok:false,error:"invalid_book_url"};
    try {
      var check=UrlFetchApp.fetch(BA_BOOKREQ_SITE_+p,{followRedirects:false,muteHttpExceptions:true});
      if(check.getResponseCode()!==200) return {ok:false,error:"book_not_found"};
    } catch (_) { return {ok:false,error:"book_not_found"}; }
  }
  var result=baBookReqLocked_(function(){
    var sh=baBookReqSheet_(BA_BOOKREQ_REQUESTS_,false);
    var row=baBookReqRows_(sh).find(function(r){return r.id===id;});
    if(!row) return {ok:false,error:"not_found"};
    var data=JSON.parse(row.raw);
    if(data.status===next) return {ok:true,unchanged:true,request:baBookReqPublic_(data,id)};
    if(data.status!==String(body.expectedStatus||"")||data.status==="added") return {ok:false,error:"stale"};
    data.status=next;data.bookPath=p;data.updatedAt=new Date().toISOString();
    sh.getRange(row.row,3).setValue(JSON.stringify(data));
    return {ok:true,request:baBookReqPublic_(data,id),owner:row.email};
  });
  if(result.owner) {
    try {
      var title=result.request.title;
      var subject=next==="added" ? "আপনার অনুরোধের বই যোগ হয়েছে | বই অরণ্য" : "আপনার বইয়ের অনুরোধ খোঁজা হচ্ছে | বই অরণ্য";
      var message="বই: "+title+"\n\n"+(next==="added" ? "বইটি পড়তে: "+BA_BOOKREQ_SITE_+p : "বইটি খোঁজা হচ্ছে। সর্বশেষ অবস্থা আপনার বই অরণ্য প্রোফাইলে দেখুন: "+BA_BOOKREQ_SITE_+"/");
      baAcct_sendOfficialMail_(result.owner, subject, message);
      result.email="sent";
    } catch (_) { result.email="failed"; }
    delete result.owner;
  }
  return result;
}
// Call only after the existing authenticated rule mutation has succeeded.
function baBookReqAuditRule_(by,type,value,blocked) {
  try {
    var result=baBookReqLocked_(function(){
      var sh=baBookReqSheet_(BA_BOOKREQ_AUDIT_,true);
      sh.appendRow([JSON.stringify({at:new Date().toISOString(),actor:by,scope:type,value:String(value||""),blocked:!!blocked})]);
      return {ok:true};
    });
    return result.ok;
  } catch (_) { return false; }
}
