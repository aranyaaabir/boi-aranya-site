(function(){
  "use strict";
  var get=function(id){return document.getElementById(id);};
  var mineSeq=0, adminSeq=0, auditSeq=0, adminPage=0, minePage=0, pane="summary";
  var currentMine="";
  var statusLabels={new:["নতুন","New"],looking:["খোঁজা হচ্ছে","Looking for it"],added:["যোগ হয়েছে","Added"]};
  function node(tag,text){var e=document.createElement(tag);if(text!=null)e.textContent=text;return e;}
  function say(pair){return t(pair[0],pair[1]);}
  function mineAccount(){var u=window.boiAcctUser&&window.boiAcctUser();return u&&String(u.email||"").toLowerCase()||"";}
  function err(result){
    if(result&&result.error==="auth")return t("আবার সাইন ইন করুন।","Please sign in again.");
    if(result&&result.error==="bad_action")return t("অনুরোধ ট্র্যাকিং এখনো চালু হয়নি।","Request tracking is not active yet.");
    if(result&&result.error==="open_limit")return t("আপনার ২০টি অনুরোধ অপেক্ষায় আছে।","You already have 20 open requests.");
    if(result&&["invalid_book_url","book_not_found"].includes(result.error))return t("বই অরণ্যের সচল বইয়ের লিংক দিন।","Enter a working Boi Aranya book link.");
    if(result&&result.error==="stale")return t("অবস্থা বদলে গেছে। আগে রিফ্রেশ করুন।","This request changed. Refresh first.");
    return t("এখন করা যাচ্ছে না। আবার চেষ্টা করুন।","This did not work. Please try again.");
  }
  function call(body){
    var owner=mineAccount();
    return Promise.resolve(window.boiAcctAuthReady&&window.boiAcctAuthReady()?true:window.boiAcctWaitAuth(6000))
      .then(function(ok){return ok&&owner&&owner===mineAccount()?window.boiAcctApi(body):{ok:false,error:"auth"};});
  }
  function adminBookPath(value){
    // Browsers can copy a Bengali slug as Unicode or already escaped.
    var raw=value.trim();
    if(!/^(?:https:\/\/boi-aranya\.pages\.dev)?\/book\/[^/?#]+\/?$/.test(raw))return "";
    var path=new URL(raw,"https://boi-aranya.pages.dev").pathname;
    return goodPath(path)?path:"";
  }
  function goodPath(v){return typeof v==="string"&&/^\/book\/[a-zA-Z0-9%_-]{1,850}\/?$/.test(v);}
  function linkFor(r){
    if(r.status!=="added"||!goodPath(r.bookPath))return null;
    var a=node("a",t("বইটি দেখুন","View Book"));a.className="tool-btn";a.href=r.bookPath;return a;
  }
  function rowFor(r){
    var row=node("article");row.className="bookreq-row";
    row.appendChild(node("strong",r.title));
    if(r.author)row.appendChild(node("span",r.author));
    if(r.note)row.appendChild(node("p",r.note));
    var badge=node("span",say(statusLabels[r.status]||statusLabels.new));
    var when=new Date(r.updatedAt);
    if(!isNaN(when.getTime()))badge.textContent+=" · "+when.toLocaleDateString(document.documentElement.lang==="en"?"en-GB":"bn-BD");
    row.appendChild(badge);var link=linkFor(r);if(link)row.appendChild(link);
    return row;
  }
  window.baBookReqClear=function(){
    mineSeq++;adminSeq++;auditSeq++;currentMine="";minePage=0;
    get("bookReqMine").hidden=true;get("bookReqMineList").replaceChildren();get("bookReqMineStatus").textContent="";
    get("bookReqAdminList").replaceChildren();get("bookReqAudit").replaceChildren();get("bookReqStats").textContent="";
    if(typeof adminClose==="function")adminClose();
  };
  function loadMine(append){
    var email=mineAccount(), seq=++mineSeq, region=get("bookReqMine"), list=get("bookReqMineList"), st=get("bookReqMineStatus");
    if(!email){window.baBookReqClear();return;}
    if(email!==currentMine){list.replaceChildren();currentMine=email;append=false;}
    region.hidden=false;
    var page=append?minePage+1:0;
    get("bookReqMineMore").hidden=true;
    st.textContent=t("অনুরোধ দেখা হচ্ছে…","Loading requests…");
    return call({action:"myBookRequests",page:page}).then(function(j){
      if(seq!==mineSeq||mineAccount()!==email)return;
      if(!j||!j.ok){st.textContent=err(j);return;}
      if(!append)list.replaceChildren();
      j.requests.forEach(function(r){list.appendChild(rowFor(r));});
      minePage=page;
      st.textContent=list.childElementCount?"":t("এখনও কোনো বইয়ের অনুরোধ নেই।","You have not requested any books yet.");
      get("bookReqMineMore").hidden=!j.hasMore;
    }).catch(function(){if(seq===mineSeq&&mineAccount()===email)st.textContent=err();});
  }
  function openMine(){
    baAcctCloseMenu();showShelf();loadMine(false);
    var h=get("bookReqMineTitle");h.focus();h.scrollIntoView({block:"nearest"});
  }
  var rqJoining=false, rqCompact=false, rqEnteredEmail="";
  function paintRequestIdentity(){
    var account=mineAccount(), email=get("rqEmail"), phone=get("rqPhone");
    if(account){
      if(!email.readOnly)rqEnteredEmail=email.value;
      email.value=account;
    } else if(email.readOnly){email.value=rqEnteredEmail;rqEnteredEmail="";}
    email.readOnly=!!account;
    phone.disabled=!!account;
    ["rqGuestName","rqGuestPhone","rqGuestHelp"].forEach(function(id){get(id).hidden=!!account;});
    var compact=!!(account&&rqCompact&&get("rqTitle").value.trim());
    get("rqBookSummary").hidden=!compact;
    get("rqDraftFields").hidden=compact;
    get("rqDraftNote").hidden=compact;
    get("rqSignedReady").hidden=!(account&&rqCompact);
    get("rqSummaryTitle").textContent=compact?[get("rqTitle").value.trim(),get("rqAuthor").value.trim()].filter(Boolean).join(" · "):"";
  }
  window.baBookReqHideGuestOffer=function(){
    get("rqSignupOffer").hidden=true;
    get("rqSubmit").hidden=false;
  };
  window.baBookReqOpenForm=function(){
    rqJoining=false;rqCompact=false;
    window.baBookReqHideGuestOffer();
    get("rqStatus").textContent="";
    paintRequestIdentity();
  };
  window.baBookReqCloseForm=function(){
    rqJoining=false;rqCompact=false;
    window.baBookReqHideGuestOffer();
  };
  window.baBookReqGuestOffer=function(){
    get("rqStatus").textContent="";
    get("rqSignupOffer").hidden=false;
    get("rqSubmit").hidden=true;
    get("rqSignupOffer").focus();
    get("rqSignupOffer").scrollIntoView({block:"nearest"});
  };
  get("rqSignupGoogle").addEventListener("click",function(){
    if(!baAcctState().gsiReady){
      get("rqStatus").textContent=t("Google সাইন ইন এখনও লোড হচ্ছে। একটু পরে আবার চাপুন, অথবা অ্যাকাউন্ট ছাড়াই পাঠান।","Google sign-in is still loading. Try again in a moment, or send without an account.");
      return;
    }
    rqJoining=true;
    get("rqStatus").textContent=t("Google অ্যাকাউন্ট বেছে নিন। লেখা তথ্য এখানেই থাকবে।","Choose your Google account. Your draft will stay here.");
    baAcctSignInClick();
  });
  window.baBookReqIdentityChanged=function(){
    if(!get("reqModal").classList.contains("open")||!mineAccount())return;
    var cameFromOffer=rqJoining;
    if(cameFromOffer){rqJoining=false;rqCompact=true;window.baBookReqHideGuestOffer();get("rqStatus").textContent="";}
    paintRequestIdentity();
    if(cameFromOffer)get("rqSubmit").focus();
  };
  get("rqEditDraft").addEventListener("click",function(){
    rqCompact=false;paintRequestIdentity();get("rqTitle").focus();
  });
  get("acctMenuRequests").addEventListener("click",openMine);
  get("acctMenuShelf").addEventListener("click",function(){loadMine(false);});
  get("bookReqMineMore").addEventListener("click",function(){loadMine(true);});
  var observer=new MutationObserver(function(){
    if(document.querySelector("main").classList.contains("shelf-mode")&&mineAccount()&&!get("bookReqMine").hidden&&currentMine!==mineAccount())loadMine(false);
    else if(document.querySelector("main").classList.contains("shelf-mode")&&mineAccount()&&get("bookReqMine").hidden)loadMine(false);
  });
  observer.observe(document.querySelector("main"),{attributes:true,attributeFilter:["class"]});
  window.addEventListener("focus",function(){
    if(document.querySelector("main").classList.contains("shelf-mode")&&mineAccount())loadMine(false);
  });
  window.baBookReqSubmit=function(title,author,note,st,btn){
    var email=mineAccount();
    btn.disabled=true;st.textContent=t("অনুরোধ পাঠানো হচ্ছে…","Sending your request…");
    call({action:"submitBookRequest",title:title,author:author,note:note}).then(function(j){
      if(mineAccount()!==email){st.textContent="";return;}
      st.replaceChildren();
      if(!j||!j.ok){st.textContent=err(j);return;}
      st.appendChild(document.createTextNode(j.duplicate?t("এই বইটির অনুরোধ আগে থেকেই আছে: ","You already requested this book: ")+say(statusLabels[j.request.status]||statusLabels.new)+" · ":
        t("অনুরোধ জমা হয়েছে। অবস্থার পরিবর্তন প্রোফাইল ও ইমেইলে পাবেন। ","Request submitted. Status changes are shown in your profile and sent by email. ")));
      var b=node("button",t("আমার অনুরোধ","My requests"));b.type="button";b.className="tool-btn";
      b.addEventListener("click",function(){closeReq();openMine();});st.appendChild(b);
      if(!j.duplicate){get("rqTitle").value="";get("rqAuthor").value="";get("rqNote").value="";rqCompact=false;paintRequestIdentity();}
    }).catch(function(){if(mineAccount()===email)st.textContent=err();})
      .finally(function(){btn.disabled=false;});
  };
  function statLine(counts){
    counts=counts||{};
    get("bookReqStats").textContent=Object.keys(statusLabels).map(function(k){return say(statusLabels[k])+": "+fmtNum(counts[k]||0);}).join(" · ");
  }
  window.baBookReqAdminPane=function(next){
    if(!adminIsAdmin()||!["summary","requests","settings"].includes(next))return;
    pane=next;
    document.querySelectorAll("[data-admin-pane]").forEach(function(b){
      b.setAttribute("aria-pressed",String(b.dataset.adminPane===pane));
      get("baAdmin-"+b.dataset.adminPane).hidden=b.dataset.adminPane!==pane;
    });
    if(pane!=="settings")adminBlockAllCancel();
    if(pane==="settings")window.baBookReqLoadAudit();
    else loadAdmin(false);
  };
  document.querySelectorAll("[data-admin-pane]").forEach(function(b){b.addEventListener("click",function(){window.baBookReqAdminPane(b.dataset.adminPane);});});
  function adminCard(r){
    var row=rowFor(r);
    if(r.status==="added")return row;
    var controls=node("div");controls.className="bookreq-controls";row.appendChild(controls);
    var st=node("p");st.setAttribute("role","status");row.appendChild(st);
    var inp=node("input");inp.type="text";inp.placeholder="https://boi-aranya.pages.dev/book/…";
    inp.setAttribute("aria-label",t("যোগ করা বইয়ের লিংক","Link to the added book"));
    function act(next){
      if(!adminIsAdmin())return;
      var identity=mineAccount();
      var buttons=Array.from(controls.querySelectorAll("button"));
      buttons.forEach(function(b){b.disabled=true;});
      st.textContent=t("আপডেট হচ্ছে…","Saving update…");
      call({action:"adminBookRequestUpdate",requestId:r.id,status:next,expectedStatus:r.status,bookPath:adminBookPath(inp.value)}).then(function(j){
        if(mineAccount()!==identity||!row.isConnected)return;
        if(!j||!j.ok){st.textContent=err(j);buttons.forEach(function(b){b.disabled=false;});return;}
        var announcement=get("bookReqAdminStatus");
        row.replaceWith(adminCard(j.request));
        announcement.textContent=j.email==="failed"?t("স্ট্যাটাস সেভ হয়েছে, তবে ইমেইল পাঠানো যায়নি।","Status saved, but the email could not be sent."):
          j.unchanged?t("আগেই আপডেট হয়েছে।","This request is already up to date."):
          t("স্ট্যাটাস সেভ হয়েছে এবং ইমেইল পাঠানো হয়েছে।","Status saved and email sent.");
      }).catch(function(){if(mineAccount()===identity&&row.isConnected){st.textContent=err();buttons.forEach(function(b){b.disabled=false;});}});
    }
    if(r.status==="new"){
      var looking=node("button",t("খোঁজা হচ্ছে","Mark as looking"));looking.type="button";looking.className="tool-btn";
      looking.addEventListener("click",function(){act("looking");});controls.appendChild(looking);
    }
    controls.appendChild(inp);
    var added=node("button",t("বই যোগ হয়েছে","Mark as added"));added.type="button";added.className="tool-btn";
    added.addEventListener("click",function(){act("added");});controls.appendChild(added);
    return row;
  }
  function loadAdmin(append){
    var identity=mineAccount(), seq=++adminSeq;
    var page=append?adminPage+1:0, st=get("bookReqAdminStatus"), list=get("bookReqAdminList");
    if(!adminIsAdmin())return;
    if(!append)list.replaceChildren();
    get("bookReqAdminMore").hidden=true;
    st.textContent=t("অনুরোধ দেখানো হচ্ছে…","Loading requests…");
    call({action:"adminBookRequests",status:get("bookReqFilter").value,page:page}).then(function(j){
      if(seq!==adminSeq||mineAccount()!==identity||!adminIsAdmin())return;
      if(!j||!j.ok){st.textContent=err(j);get("bookReqStats").textContent=err(j);return;}
      statLine(j.counts);adminPage=page;
      j.requests.forEach(function(r){list.appendChild(adminCard(r));});
      st.textContent=list.childElementCount?"":t("এই তালিকায় কোনো অনুরোধ নেই।","No requests in this list.");
      get("bookReqAdminMore").hidden=!j.hasMore;
    }).catch(function(){if(seq===adminSeq&&mineAccount()===identity)st.textContent=err();});
  }
  get("bookReqFilter").addEventListener("change",function(){loadAdmin(false);});
  get("bookReqAdminRefresh").addEventListener("click",function(){loadAdmin(false);});
  get("bookReqAdminMore").addEventListener("click",function(){loadAdmin(true);});
  get("bookReqConfirmCheck").addEventListener("change",function(){get("bookReqConfirmButton").disabled=!this.checked;});
  window.baBookReqLoadAudit=function(){
    if(!adminIsAdmin()||pane!=="settings")return;
    var l=get("bookReqAudit"), identity=mineAccount(), seq=++auditSeq;
    call({action:"adminBookDownloadAudit"}).then(function(j){
      if(seq!==auditSeq||mineAccount()!==identity||!adminIsAdmin())return;
      l.replaceChildren();
      if(!j||!j.ok){l.textContent=err(j);return;}
      var ul=node("ul");
      j.entries.forEach(function(e){
        var scope=e.scope==="all"?t("সব বই","All books"):e.scope+": "+e.value;
        ul.appendChild(node("li",new Date(e.at).toLocaleString()+" · "+e.actor+" · "+scope+" · "+(e.blocked?t("বন্ধ","Blocked"):t("খোলা","Unblocked"))));
      });
      if(ul.childElementCount)l.appendChild(ul);
      else l.textContent=t("নতুন কোনো পরিবর্তন লগ হয়নি।","No changes have been logged yet.");
    }).catch(function(){if(seq===auditSeq&&mineAccount()===identity)l.textContent=err();});
  };
})();

/* Homepage ছাপা বই section: live from Supabase books (available only). */
(function () {
  "use strict";
  if (typeof location === "undefined" || (location.pathname !== "/" && location.pathname !== "/index.html")) return;
  var KEY = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
  function bn(n) { return String(n).replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }
  var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
  var kill = ctl ? setTimeout(function () { ctl.abort(); }, 6000) : null;
  fetch("https://abupzbefkpcwziiponql.supabase.co/rest/v1/books?select=slug,title,author,cover_url,price,discount_price,list_price,discount_percent,stock,status,copy_type&status=eq.available&order=title.asc", { headers: { apikey: KEY, Authorization: "Bearer " + KEY }, cache: "no-store", signal: ctl ? ctl.signal : undefined })
    .then(function (r) { if (kill) clearTimeout(kill); return r.ok ? r.json() : []; })
    .then(function (rows) {
      if (!rows || !rows.length || document.getElementById("baHomePrintBooksRemoved")) return;
      var sec = document.createElement("section"); sec.id = "baHomePrintBooksRemoved";
      sec.innerHTML = '<h2>ছাপা বই</h2><div style="display:flex;gap:16px;flex-wrap:wrap">' + rows.map(function (b) {
        var sale = Number(b.discount_price || b.price), list = Number(b.list_price || b.price), stock = Number(b.stock || 0);
        return '<article style="max-width:220px">' + (b.cover_url ? '<img src="' + esc(b.cover_url) + '" alt="" style="width:100%;height:280px;object-fit:cover">' : '') +
          '<p>' + (b.copy_type === "used" ? "পুরান" : "নতুন") + ' · ' + (stock > 0 ? "স্টক " + bn(stock) + " কপি" : "স্টক শেষ") + ' · ' + bn(Math.round(b.discount_percent || 0)) + '% ছাড়</p>' +
          '<h3>' + esc(b.title) + '</h3><p>' + esc(b.author || "") + '</p>' +
          '<p><s>' + bn(list) + '৳</s> <strong>' + bn(sale) + '৳</strong></p>' +
          (stock > 0 ? '<p><a href="/shop/' + esc(b.slug) + '/">কিনুন</a></p>' : '<p><button disabled>স্টক শেষ</button></p>') + '</article>';
      }).join("") + '</div><p><a href="/shop/">সব ছাপা বই দেখুন</a></p>';
      var main = document.querySelector("main") || document.body;
      var tries=0,iv=setInterval(function(){tries++;if(document.getElementById('baShopTile')){clearInterval(iv);return;}var w=document.getElementById('stWriters');if(!w||!w.parentElement){if(tries>40)clearInterval(iv);return;}clearInterval(iv);var tile=w.closest('button')||w;var row=tile.parentElement;row.style.flexWrap='wrap';Array.prototype.forEach.call(row.children,function(c){c.style.flex='1 1 96px';c.style.minWidth='96px';});var a=tile.cloneNode(true);a.id='baShopTile';a.removeAttribute('title');a.setAttribute('aria-label','Shop');a.innerHTML="<strong style='display:block;font-size:1.05rem'>Shop</strong><span style='display:block;font-size:.78rem;opacity:.75'>ছাপা বই কিনুন</span>";a.style.flex='1 1 96px';a.style.minWidth='96px';a.style.cursor='pointer';a.onclick=function(){location.href='/shop';};tile.after(a);},250);
    }).catch(function () { if (kill) clearTimeout(kill); });
})();
