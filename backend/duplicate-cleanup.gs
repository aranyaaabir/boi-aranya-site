// Boi Aranya duplicate cleanup — card-free Apps Script batch
// Paste into existing foldering mover Apps Script project (aranyaaabir@gmail.com).
// SAFETY: DRY_RUN=true default. A row runs only if verified==="YES".
// Before run: fresh snapshot, open-check keep/trash copies, fill pages/complete/clarity,
// set verified YES only for proven worse/partial/same-edition extra copies.
// Trash is recoverable (setTrashed), never permanent delete. Ledger is logged + sheet tab.
var DRY_RUN = true;
var BATCH = []; // paste verified rows from dry-run-ledger.json: {group_title,format,provisional_role,verified,file_id,name,size_mb,path,pages,decision_reason}
function duplicateCleanupDryRun(){ duplicateCleanup_(true); }
function duplicateCleanupRun(){ if(DRY_RUN) throw new Error("Set DRY_RUN=false only after fresh snapshot + open checks"); duplicateCleanup_(false); }
function duplicateCleanup_(dry){
  var ss=SpreadsheetApp.openById("1wAnt7lsyoQPQyUmTaOkJAzugJnGPh1nxr_VYKLBrHts");
  var sh=ss.getSheetByName("DuplicateCleanupLedger")||ss.insertSheet("DuplicateCleanupLedger");
  if(sh.getLastRow()===0) sh.appendRow(["time","dry","group","format","role","file_id","name","size_mb","path","pages","reason","result"]);
  var keepIds={}, trash=[];
  BATCH.forEach(function(r){ if(r.provisional_role.indexOf("KEEP")===0) keepIds[r.group_title+"|"+r.format]=r.file_id; });
  BATCH.forEach(function(r){
    if(r.verified!=="YES"||r.provisional_role.indexOf("TRASH")!==0) return;
    if(keepIds[r.group_title+"|"+r.format]===r.file_id) throw new Error("Keep/trash same id: "+r.file_id);
    trash.push(r);
  });
  var done=0,skipped=0,failed=0;
  trash.forEach(function(r){
    var result="";
    try{
      var f=DriveApp.getFileById(r.file_id);
      if(f.isTrashed()){result="already_trashed";skipped++;}
      else if(dry){result="dry_run_would_trash:"+f.getName()+":"+f.getSize();done++;}
      else{f.setTrashed(true);result="trashed_recoverable";done++;}
    }catch(e){result="FAILED:"+e;failed++;}
    sh.appendRow([new Date().toISOString(),dry,r.group_title,r.format,r.provisional_role,r.file_id,r.name,r.size_mb,r.path,r.pages||"",r.decision_reason||"",result]);
    Logger.log(result+" "+r.file_id+" "+r.name);
  });
  Logger.log((dry?"DRY RUN":"DONE")+" candidates="+trash.length+" done="+done+" skipped="+skipped+" failed="+failed);
}
function freshSnapshotBooks(){
  // Card-free fresh snapshot: run in same Apps Script project, writes DriveSnapshot tab.
  // No Drive connector / approval card. Then export tab as CSV/JSON and rebuild ledger.
  var BOOKS_ID="1ESLTxznDkDevdIgXH9JCEJX0qmPeStxZ";
  var ss=SpreadsheetApp.openById("1wAnt7lsyoQPQyUmTaOkJAzugJnGPh1nxr_VYKLBrHts");
  var sh=ss.getSheetByName("DriveSnapshot")||ss.insertSheet("DriveSnapshot");
  sh.clear(); sh.appendRow(["id","name","mimeType","size","md5Checksum","parents","path","trashed"]);
  // Advanced Drive service must be enabled in project (already enabled 23 Dec for mover).
  var pageToken=null,count=0;
  do{
    var res=Drive.Files.list({q:"trashed=false",pageSize:1000,pageToken:pageToken,fields:"nextPageToken,files(id,name,mimeType,size,md5Checksum,parents,trashed)",supportsAllDrives:true,includeItemsFromAllDrives:true});
    var rows=(res.files||[]).map(function(f){return [f.id,f.name,f.mimeType,f.size||"",f.md5Checksum||"",(f.parents||[]).join(","),"",f.trashed];});
    if(rows.length) sh.getRange(sh.getLastRow()+1,1,rows.length,8).setValues(rows);
    count+=rows.length; pageToken=res.nextPageToken;
  }while(pageToken);
  Logger.log("SNAPSHOT files="+count+" tab=DriveSnapshot");
}
