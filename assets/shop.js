/* Shop preview/live shell.
   Seed catalogue is shown for preview. Real availability, stock and order
   creation must come from Supabase through server APIs before sale opens.
   Checkout is disabled unless /api/shop/availability says enabled:true. */
(function () {
  "use strict";
  var BOOKS = [
    { slug: "mith-puran-o-jyotish-bijnan", title: "মিথ-পুরাণ ও জ্যোতিষ বিজ্ঞান", author: "আর কে ভূঁইয়া",
      meta: "রেডিয়্যান্ট · তৃতীয় সংস্করণ, এপ্রিল ২০১৬ · ISBN 984 32 2508 2",
      list_price: 250, discount_percent: 20, stock: 1, cover: "/assets/covers/cover-mith-puran.jpg" },
    { slug: "rich-dad-poor-dad", title: "Rich Dad Poor Dad", author: "Robert T. Kiyosaki",
      meta: "English edition · Personal finance", list_price: 300, discount_percent: 20, stock: 1,
      cover: "/assets/covers/cover-rich-dad.jpg" },
    { slug: "mein-kampf-bangla", title: "মাইন ক্যাম্ফ", author: "অ্যাডলফ হিটলার · অনুবাদ: রমিজ রায়হান",
      meta: "আমির বুক হাউজ · প্রথম প্রকাশ, নভেম্বর ২০২২ · ISBN 978-984-96930-8-6",
      note: "ঐতিহাসিক দলিল হিসেবে তালিকাভুক্ত। ইতিহাস বোঝার জন্য সমালোচনামূলক পাঠ, কোনো মতাদর্শের প্রচার নয়।",
      list_price: 350, discount_percent: 20, stock: 1, cover: "/assets/covers/cover-mein-kampf.jpg" }
  ];
  // Preview example only. Live used copies come from admin/Supabase with
  // real photos, condition, defects and admin-set price.
  var USED = [
    { id: "preview-used-mith-1", book_slug: "mith-puran-o-jyotish-bijnan", price: 160, stock: 1,
      condition: "ভালো", defects: "মলাটে সামান্য দাগ, সব পৃষ্ঠা ঠিক আছে", source_type: "own_stock",
      status: "available", preview_example: true }
  ];
  var root = document.getElementById("baShop");
  var app = document.getElementById("baShopApp");
  var status = document.getElementById("baShopStatus");
  var slug = root && root.dataset.slug;
  var saleEnabled = false;
  var selected = null;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bn(n) { return String(Math.round(Number(n) || 0)).replace(/[0-9]/g, function (d) {
    return "০১২৩৪৫৬৭৮৯"[d]; }) + "৳"; }
  function sale(book) {
    /* Admin/Supabase sale price is authoritative; recomputing from a
       rounded percent can drift from the invoice total. */
    if (Number(book.sale_price) > 0) return Math.round(Number(book.sale_price));
    return Math.round(book.list_price * (100 - book.discount_percent) / 100);
  }
  var COVER_FALLBACK = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">' +
    '<rect width="100" height="140" fill="#e3edde"/>' +
    '<text x="50" y="78" font-size="42" text-anchor="middle">🌳</text></svg>');
  function coverFor(book) { if (book.cover) return book.cover; var local = {"book-my5a2aqu":"/assets/covers/cover-ghyachang-samagra.jpg","book-my5a5j6s":"/assets/covers/cover-salat.jpg"}; if (local[book.slug]) return local[book.slug]; if (book.title === "ঘ্যাচাং সমগ্র") return "/assets/covers/cover-ghyachang-samagra.jpg"; if (book.title === "সালাত") return "/assets/covers/cover-salat.jpg"; return COVER_FALLBACK; }
  function delivery(area) { return area === "outside_dhaka" ? 120 : 60; }
  var PREVIEW_SLUGS = { "rich-dad-poor-dad": true };
  var SEARCH_ALIASES = {
    "rich-dad-poor-dad": "rich dad poor dad robert kiyosaki finance business taka",
    "mith-puran-o-jyotish-bijnan": "mith puran jyotish biggan mythology astrology",
    "mein-kampf-bangla": "mein kampf main kampf hitler history itihas",
    "book-my5a2aqu": "ghyachang samagra ghachang somogro adil morshed",
    "book-my5a5j6s": "salat namaz nabijir shesh adesh ahmad musa jibril islamic"
  };
  function previewUrl(book) {
    if (!PREVIEW_SLUGS[book.slug]) return "";
    return "/?q=" + encodeURIComponent(book.title) + "&utm_source=shop&utm_medium=organic&utm_campaign=book_preview&utm_content=" + encodeURIComponent(book.slug);
  }
  function discountPct(book) {
    var pct = Math.round(Number(book.discount_percent) || 0);
    if (!pct && Number(book.list_price) > sale(book)) pct = Math.round((1 - sale(book) / Number(book.list_price)) * 100);
    return pct;
  }
  function coverHtml(book) {
    var pct = discountPct(book);
    return '<span class="ba-shop-cover">' + (pct > 0 ? '<span class="ba-shop-discount">-' + String(pct).replace(/[0-9]/g, function(d){return "০১২৩৪৫৬৭৮৯"[d];}) + '%</span>' : '') +
      '<img src="' + esc(coverFor(book)) + '" alt="' + esc(book.title) + '" loading="lazy"></span>';
  }
  function trustHtml() {
    return '<div class="ba-shop-trust" aria-label="অর্ডারের তথ্য">' +
      '<span>ক্যাশ অন ডেলিভারি (COD)</span><span>Bangla QR পেমেন্ট</span>' +
      '<span>ডেলিভারি ঢাকায় ৬০৳ · বাইরে ১২০৳</span>' +
      '<a href="https://t.me/BoiAranyaChannel" target="_blank" rel="noopener">প্রশ্ন থাকলে Telegram</a>' +
      '<a href="https://www.facebook.com/profile.php?id=61597190281410" target="_blank" rel="noopener">Facebook Page</a></div>';
  }
  function cardHtml(b) {
    var preview = previewUrl(b);
    var buy = b.stock > 0
      ? (saleEnabled ? '<a class="ba-shop-btn" href="/shop/' + esc(b.slug) + '/">কিনুন</a>' : '<p class="ba-shop-noorder">অর্ডার এখন বন্ধ</p>')
      : '<button class="ba-shop-btn" type="button" disabled aria-disabled="true">স্টক শেষ</button>';
    return '<article class="ba-shop-card">' + coverHtml(b) +
      '<div class="ba-shop-meta-row"><span class="ba-shop-badge">' + (b.copy_type === "used" ? "পুরান" : "নতুন") + '</span>' +
      '<span class="ba-shop-badge">' + (b.stock > 0 ? "স্টক " + bn(b.stock).replace("৳","") + " কপি" : "স্টক শেষ") + '</span></div>' +
      '<h2 class="ba-shop-title">' + esc(b.title) + '</h2>' +
      '<p class="ba-shop-author">' + esc(b.author) + '</p>' +
      (b.copy_type === "used" && b.condition ? '<p class="ba-shop-condition">অবস্থা: ' + esc(b.condition) + '</p>' : '') +
      '<p class="ba-shop-price">' + (Number(b.list_price) > sale(b) ? '<s>' + bn(b.list_price) + '</s>' : '') + '<strong>' + bn(sale(b)) + '</strong></p>' +
      '<div class="ba-shop-actions">' + buy +
      (window.BaCart && b.stock > 0 && saleEnabled ? '<button class="ba-shop-btn secondary ba-shop-add-cart" type="button" data-add-cart="' + esc(b.slug) + '">কার্টে যোগ করুন</button>' : '') +
      (preview ? '<a class="ba-shop-btn secondary ba-shop-preview" href="' + esc(preview) + '">একটু পড়ে দেখুন</a>' : '') +
      '</div></article>';
  }

  var shopQ='',shopTab='all',shopAuthor='',shopCat='',shopSort='latest',shopType='all',shopScroll=0;
try{var savedShopState=JSON.parse(sessionStorage.getItem('baShopState')||'null');if(savedShopState){shopQ=savedShopState.q||'';shopTab=savedShopState.tab||'all';shopAuthor=savedShopState.author||'';shopCat=savedShopState.cat||'';shopSort=savedShopState.sort||'latest';shopType=savedShopState.type||'all';shopScroll=Number(savedShopState.scroll)||0;}}catch(e){}
function saveShopState(){try{sessionStorage.setItem('baShopState',JSON.stringify({q:shopQ,tab:shopTab,author:shopAuthor,cat:shopCat,sort:shopSort,type:shopType,scroll:window.scrollY||0}));}catch(e){}}
window.addEventListener('pagehide',saveShopState);function bookCat(b){return b.category||({'rich-dad-poor-dad':'ব্যবসা ও অর্থনীতি','mein-kampf-bangla':'ইতিহাস','mith-puran-o-jyotish-bijnan':'পুরাণ ও জ্যোতিষ'}[b.slug]||'অন্যান্য');}function uniq(a){return a.filter(function(v,i){return v&&a.indexOf(v)===i;});}function catalogue(){if(status)status.innerHTML='';var authors=uniq(BOOKS.map(function(b){return b.author;}));var cats=uniq(BOOKS.map(bookCat));function chips(list,val,attr){return list.map(function(v){return '<button type="button" class="ba-shop-chip'+(val===v?' is-active':'')+'" data-'+attr+'="'+esc(v)+'">'+esc(v)+'</button>';}).join('');}app.innerHTML='<section class="ba-shop-hero"><h1>ছাপা বই</h1><p>বইয়ের এক সবুজ বন থেকে আপনার পছন্দের ছাপা বই।</p></section>'
+'<div class="ba-shop-tools"><div class="ba-shop-stickybar"><div class="ba-shop-search"><input id="baShopSearch" type="search" placeholder="বই বা লেখক খুঁজুন…" value="'+esc(shopQ)+'" aria-label="বই বা লেখক খুঁজুন"><button type="button" id="baShopSearchBtn">খুঁজুন</button></div>'
+(window.BaCart?'<button type="button" class="ba-shop-icon-btn" id="baAccountBtn" aria-label="অ্যাকাউন্ট">অ্যাকাউন্ট</button><button type="button" class="ba-shop-icon-btn" id="baCartBtn" aria-label="কার্ট">কার্ট</button>':'')
+'</div><div class="ba-shop-filterbar" role="group" aria-label="বই ফিল্টার ও সাজানো"><div class="ba-shop-tabs" role="tablist"><button type="button" data-tab="all" class="'+(shopTab==='all'?'is-active':'')+'">সব বই</button><button type="button" data-tab="cat" class="'+(shopTab==='cat'?'is-active':'')+'">বিষয়</button><button type="button" data-tab="author" class="'+(shopTab==='author'?'is-active':'')+'">লেখক</button></div>'
+'<span class="ba-shop-filter-sep" aria-hidden="true"></span><button type="button" class="ba-shop-chip'+(shopType==='new'?' is-active':'')+'" data-type="new" aria-pressed="'+(shopType==='new')+'">নতুন</button><button type="button" class="ba-shop-chip'+(shopType==='used'?' is-active':'')+'" data-type="used" aria-pressed="'+(shopType==='used')+'">পুরান</button>'
+'<label class="ba-shop-sort"><span class="ba-shop-visually-hidden">সাজান</span><select id="baShopSort" aria-label="বই সাজান"><option value="latest"'+(shopSort==='latest'?' selected':'')+'>নতুন আগে</option><option value="price-low"'+(shopSort==='price-low'?' selected':'')+'>দাম কম → বেশি</option><option value="price-high"'+(shopSort==='price-high'?' selected':'')+'>দাম বেশি → কম</option></select></label></div>'
+'<div class="ba-shop-chips" id="baShopChips">'+(shopTab==='cat'?chips(cats,shopCat,'cat'):shopTab==='author'?chips(authors,shopAuthor,'author'):'')+'</div></div>'
+'<div class="ba-shop-grid" id="baShopGrid"></div><section class="ba-shop-trust-foot" aria-label="অর্ডারের তথ্য">'+trustHtml()+'</section>';function paint(){var q=shopQ.trim().toLowerCase();var list=BOOKS.filter(function(b){var hay=(b.title+' '+b.author+' '+bookCat(b)+' '+(SEARCH_ALIASES[b.slug]||'')+' '+(b.aliases||'')).toLowerCase();return (!q||hay.indexOf(q)>-1)&&(shopType==='all'||(b.copy_type||'new')===shopType)&&(!shopAuthor||b.author===shopAuthor)&&(!shopCat||bookCat(b)===shopCat);});list=list.slice();if(shopSort==='price-low')list.sort(function(a,b){return sale(a)-sale(b);});else if(shopSort==='price-high')list.sort(function(a,b){return sale(b)-sale(a);});else list.sort(function(a,b){return String(b.created_at||'').localeCompare(String(a.created_at||''));});saveShopState();document.getElementById('baShopGrid').innerHTML=list.length?list.map(cardHtml).join(''):'<p class="ba-shop-note">কোনো বই পাওয়া যায়নি।</p>';}var input=document.getElementById('baShopSearch');input.addEventListener('input',function(){shopQ=input.value;saveShopState();paint();});document.getElementById('baShopSearchBtn').addEventListener('click',paint);app.querySelectorAll('[data-tab]').forEach(function(btn){btn.addEventListener('click',function(){shopTab=btn.dataset.tab;if(shopTab==='all'){shopAuthor='';shopCat='';}catalogue();});});app.querySelectorAll('[data-author]').forEach(function(btn){btn.addEventListener('click',function(){shopAuthor=shopAuthor===btn.dataset.author?'':btn.dataset.author;catalogue();});});app.querySelectorAll('[data-cat]').forEach(function(btn){btn.addEventListener('click',function(){shopCat=shopCat===btn.dataset.cat?'':btn.dataset.cat;catalogue();});});app.querySelectorAll('[data-type]').forEach(function(btn){btn.addEventListener('click',function(){shopType=(shopType===btn.dataset.type?'all':btn.dataset.type);saveShopState();catalogue();});});['baAccountBtn','baCartBtn'].forEach(function(id){var el=document.getElementById(id);if(el&&window.BaCart)el.addEventListener('click',function(){window.BaCart.open();});});var gridEl=document.getElementById('baShopGrid');if(gridEl)gridEl.addEventListener('click',function(ev){var btn=ev.target.closest&&ev.target.closest('[data-add-cart]');if(!btn||!window.BaCart)return;var bk=BOOKS.filter(function(x){return x.slug===btn.dataset.addCart;})[0];if(bk)window.BaCart.add({slug:bk.slug,copy_type:bk.copy_type||'new',title:bk.title,author:bk.author,cover:coverFor(bk),price_snapshot:sale(bk),stock_snapshot:bk.stock,source_type:bk.source_type||'own_stock',qty:1});});var sortEl=document.getElementById('baShopSort');if(sortEl)sortEl.addEventListener('change',function(){shopSort=sortEl.value;saveShopState();paint();});paint();if(shopScroll>0){window.scrollTo(0,shopScroll);shopScroll=0;}}function catalogueOld() {
    app.innerHTML = '<h1>ছাপা বই</h1><p class="ba-shop-muted">নতুন বইয়ের পাশাপাশি পুরান বই থাকলে একই বইয়ের পেজে দুটো অপশন পাবেন। ডেলিভারি ঢাকায় ৬০৳, ঢাকার বাইরে ১২০৳।</p>' +
      '<div class="ba-shop-grid">' + BOOKS.map(function (b) {
        return '<article class="ba-shop-card"><img src="' + esc(b.cover) + '" alt="">' +
          '<div><span class="ba-shop-badge">' + (b.copy_type === "used" ? "পুরান" : "নতুন") + '</span><span class="ba-shop-badge">' + (b.stock > 0 ? "স্টক " + bn(b.stock).replace("৳","") + " কপি" : "স্টক শেষ") + '</span>' +
          '<span class="ba-shop-badge">' + bn(Math.round(b.discount_percent)).replace("৳","") + '% ছাড়</span></div><h2>' + esc(b.title) + '</h2>' +
          '<p class="ba-shop-muted">' + esc(b.author) + '<br>' + esc(b.meta) + '</p>' +
          (b.note ? '<p class="ba-shop-muted">' + esc(b.note) + '</p>' : '') +
          '<p class="ba-shop-price"><s>' + bn(b.list_price) + '</s>' + bn(sale(b)) + '</p>' +
          (saleEnabled?'<a class="ba-shop-btn" href="/shop/' + esc(b.slug) + '/">কিনুন</a>':'<p class="ba-shop-noorder">প্রিভিউ উদাহরণ। অর্ডার এখন বন্ধ।</p><button class="ba-shop-btn" type="button" disabled aria-disabled="true">কিনুন, অর্ডার এখন বন্ধ</button>')+'</article>';
      }).join("") + "</div>";
  }

  function checkout(book) {
    if (!selected) return "";
    var price = selected.price;
    return '<section class="ba-shop-card"><h2>অর্ডার করুন</h2>' + trustHtml() +
      '<p class="ba-shop-muted">নির্বাচিত: <strong>' + esc(selected.label) + '</strong> · ' + bn(price) +
      ' · মাত্র ১ কপি</p><form class="ba-shop-form" id="baCheckout">' +
      '<label>নাম<input name="name" required autocomplete="name"></label>' +
      '<label>মোবাইল<input name="phone" required inputmode="tel" placeholder="01XXXXXXXXX"></label>' +
      '<label>ইমেইল (গেস্ট অর্ডারে লাগবে)<input name="email" type="email" autocomplete="email"></label>' +
      '<label>ঠিকানা<textarea name="address" required rows="3"></textarea></label>' +
      '<label>ডেলিভারি এলাকা<select name="area"><option value="inside_dhaka">ঢাকার ভিতরে · ৬০৳</option>' +
      '<option value="outside_dhaka">ঢাকার বাইরে · ১২০৳</option></select></label>' +
      '<label>পেমেন্ট<select name="payment_method">' +
      (selected.source_type === "broker"
        ?  '<option value="bkash">Bangla QR স্ক্যান করে পেমেন্ট</option>'
        :  '<option value="cod">ক্যাশ অন ডেলিভারি (COD)</option><option value="bkash">Bangla QR স্ক্যান করে পেমেন্ট</option>') +
      '</select></label>' +
      '<div class="ba-shop-qr" id="baQrBox" hidden><img src="/assets/donation-qr.png" alt="Bangla QR পেমেন্ট" width="220">' +
      '<p class="ba-shop-muted">QR স্ক্যান করে মোট টাকা পাঠান, তারপর Transaction ID দিন।</p></div>' +
      '<label id="baTrxField" hidden>Transaction ID (QR পেমেন্ট হলে লাগবে)<input name="payment_reference"></label>' +
      '<p class="ba-shop-muted">অর্ডার নিশ্চিত করার আগেই ডেলিভারি চার্জসহ মোট দেখতে পাবেন।</p><p class="ba-shop-total" id="baTotal"></p><p id="baOrderMsg" role="status"></p>' +
      '<button class="ba-shop-btn" type="submit" ' + (saleEnabled ? "" : "disabled") + '>' +
      (saleEnabled ? "অর্ডার নিশ্চিত করুন" : "বিক্রি এখনো চালু হয়নি") + '</button></form></section>';
  }

  function titlePage(book) {
    var used = USED.filter(function (c) { return c.book_slug === book.slug && c.status === "available" && c.stock > 0 && !c.preview_example; });
    var options = "";
    if (book.stock > 0) {
      options += '<article class="ba-shop-card"><span class="ba-shop-badge">নতুন বই</span>' +
        '<span class="ba-shop-badge">স্টক ' + bn(book.stock).replace("৳","") + ' কপি</span><span class="ba-shop-badge">' + bn(Math.round(book.discount_percent)).replace("৳","") + '% ছাড়</span>' +
        '<p class="ba-shop-price"><s>' + bn(book.list_price) + '</s>' + bn(sale(book)) + '</p>' +
        '<p class="ba-shop-muted" hidden>COD বা চালু হলে ম্যানুয়াল পেমেন্ট। ডেলিভারি ঢাকায় ৬০৳, বাইরে ১২০৳।</p>' +
        '<button class="ba-shop-btn" data-select="new"'+(saleEnabled?'':' disabled aria-disabled="true"')+'>নতুন বইটি নিন</button></article>';
    }
    used.forEach(function (copy, i) {
      options += '<article class="ba-shop-card"><span class="ba-shop-badge">পুরান বই</span>' +
        '<span class="ba-shop-badge">মাত্র ১ কপি</span>' +
        (copy.preview_example ? '<span class="ba-shop-badge">প্রিভিউ উদাহরণ। আসল পুরান কপি নয়, অর্ডার করা যাবে না।</span>' : '') +
        '<p class="ba-shop-price">' + bn(copy.price) + '</p>' +
        '<p class="ba-shop-muted">অবস্থা: ' + esc(copy.condition) + '<br>' + esc(copy.defects) + '</p>' +
        '<p class="ba-shop-muted">' + (copy.source_type === "broker"
          ? "টাকা আগে বই অরণ্যের কাছে হোল্ড থাকবে। সেলারের তথ্য দেখানো হবে না।"
          : "বই অরণ্যের নিজের স্টক। COD চলতে পারে।") + '</p>' +
        '<button class="ba-shop-btn" data-select="used"'+(saleEnabled?'':' disabled aria-disabled="true"')+' data-index="' + i + '">পুরান বইটি নিন</button></article>';
    });
    if (!options) options = '<p class="ba-shop-note">এই বইয়ের ছাপা কপি এখন নেই।</p>';
    var preview = previewUrl(book);
    app.innerHTML = '<p><a href="/shop/">← সব বই</a></p><article class="ba-shop-card ba-shop-detail">' + coverHtml(book) +
      '<div><h1>' + esc(book.title) + '</h1>' +
      '<p class="ba-shop-author">' + esc(book.author) + '</p>' +
      (book.meta ? '<p class="ba-shop-muted">' + esc(book.meta) + '</p>' : '') +
      (book.note ? '<p class="ba-shop-muted">' + esc(book.note) + '</p>' : '') +
      '<p class="ba-shop-price">' + (Number(book.list_price) > sale(book) ? '<s>' + bn(book.list_price) + '</s>' : '') + '<strong>' + bn(sale(book)) + '</strong></p>' +
      trustHtml() +
      (preview ? '<p><a class="ba-shop-btn secondary" href="' + esc(preview) + '">একটু পড়ে দেখুন</a></p>' : '') +
      '</div></article>' +
      '<h2>নতুন নাকি পুরান?</h2>'+(saleEnabled?'':'<p class="ba-shop-noorder" role="status">প্রিভিউ মোড। অর্ডার এখন বন্ধ, কেনার বোতাম নিষ্ক্রিয়।</p>')+'<div class="ba-shop-options" id="baShopOptions">' + options + '</div><div id="baCheckoutWrap"></div>' +
      (book.stock > 0 && saleEnabled ? '<div class="ba-shop-sticky-order"><span class="ba-shop-sticky-price">' + bn(sale(book)) + '</span><button class="ba-shop-btn" type="button" id="baStickyOrder">অর্ডার করুন</button></div>' : book.stock <= 0 ? '<div class="ba-shop-sticky-order"><span class="ba-shop-sticky-price">' + bn(sale(book)) + '</span><button class="ba-shop-btn" type="button" disabled aria-disabled="true">স্টক শেষ</button></div>' : '');

    app.querySelectorAll("[data-select]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.dataset.select === "new") {
          selected = { option_type: "new", source_type: "own_stock", price: sale(book), label: "নতুন বই" };
        } else {
          var copy = used[Number(btn.dataset.index)];
          selected = { option_type: "used", used_copy_id: copy.id, source_type: copy.source_type,
            price: copy.price, label: "পুরান বই (" + copy.condition + ")" };
        }
        document.getElementById("baCheckoutWrap").innerHTML = checkout(book);
        bindCheckout(book);
        document.getElementById("baCheckoutWrap").scrollIntoView({ behavior: "smooth" });
      });
    });
    var sticky = document.getElementById("baStickyOrder");
    if (sticky) sticky.addEventListener("click", function () {
      var wrap = document.getElementById("baCheckoutWrap");
      if (wrap && wrap.innerHTML) { wrap.scrollIntoView({ behavior: "smooth" }); return; }
      var first = app.querySelector('[data-select="new"]') || app.querySelector('[data-select]');
      if (first) first.click();
      else { var opts = document.getElementById("baShopOptions"); if (opts) opts.scrollIntoView({ behavior: "smooth" }); }
    });
  }

  function bindCheckout(book) {
    var form = document.getElementById("baCheckout");
    if (!form) return;
    var area = form.elements.area, total = document.getElementById("baTotal");
    function paint() {
      var d = delivery(area.value);
      total.textContent = "বই " + bn(selected.price) + " + ডেলিভারি " + bn(d) + " = মোট " + bn(selected.price + d);
    }
    area.addEventListener("change", paint); paint();
    var pay = form.elements.payment_method, qrBox = document.getElementById("baQrBox");
    function paintQr() { var hide = !pay || pay.value === "cod"; if (qrBox) { qrBox.hidden = hide; qrBox.style.display = hide ? "none" : ""; } var trx = document.getElementById("baTrxField"); if (trx) { trx.hidden = hide; trx.style.display = hide ? "none" : ""; } }
    if (pay) pay.addEventListener("change", paintQr);
    paintQr();
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!saleEnabled) return;
      var fd = new FormData(form);
      var payload = {
        slug: book.slug, option_type: selected.option_type, used_copy_id: selected.used_copy_id || null,
        source_type: selected.source_type, mode: "guest", name: fd.get("name"), phone: fd.get("phone"),
        email: fd.get("email"), address: fd.get("address"), area: fd.get("area"), quantity: 1,
        payment_method: fd.get("payment_method"), payment_reference: fd.get("payment_reference") || null,
        idempotency_key: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()), website: ""
      };
      var msg = document.getElementById("baOrderMsg");
      var submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "অর্ডার পাঠানো হচ্ছে…"; }
      msg.textContent = "অর্ডার পাঠানো হচ্ছে…";
      fetch("/api/shop/order", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (x) {
          if (x.ok) {
            var o = (x.d && x.d.order) || {};
            var code = o.order_code || o.code || "";
            document.getElementById("baCheckoutWrap").innerHTML =
              '<section class="ba-shop-card"><h2>অর্ডার নেওয়া হয়েছে</h2>' +
              (code ? '<p>অর্ডার নম্বর: <strong>' + esc(code) + '</strong></p>' : '') +
              '<p class="ba-shop-muted">আমরা যাচাই করে ইমেইল ও ফোনে নিশ্চিত করব। পেমেন্ট করে থাকলে Transaction ID সংরক্ষণ করুন।</p>' +
              '<p><a href="/shop/">আরও বই দেখুন</a> · <a href="/">হোমপেজ</a></p></section>';
            document.getElementById("baCheckoutWrap").scrollIntoView({ behavior: "smooth" });
            return;
          }
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "অর্ডার নিশ্চিত করুন"; }
          msg.className = "ba-shop-error";
          msg.textContent = "অর্ডার নেওয়া যায়নি। স্টক বা তথ্য আবার যাচাই করুন।";
        })
        .catch(function () { if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "অর্ডার নিশ্চিত করুন"; } msg.className = "ba-shop-error"; msg.textContent = "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।"; });
    });
  }

  function render() {
    if (status) status.innerHTML = "";
    if (!slug) { catalogue(); return; }
    var book = BOOKS.filter(function (b) { return b.slug === slug; })[0];
    if (!book) { app.innerHTML = '<p class="ba-shop-note">এই বইয়ের শপ পেজ পাওয়া যায়নি। <a href="/shop/">সব ছাপা বই দেখুন</a></p>'; return; }
    titlePage(book);
  }

  render(); Promise.all([fetch("/api/shop/availability", { credentials: "same-origin" }).then(function(r){return r.ok?r.json():{enabled:false};}).catch(function(){return {enabled:false};}), fetch("https://abupzbefkpcwziiponql.supabase.co/rest/v1/books?select=slug,title,author,cover_url,price,discount_price,list_price,discount_percent,stock,status,copy_type,created_at&status=eq.available&order=title.asc", { headers: { apikey: "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS", Authorization: "Bearer sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS" }, cache: "no-store" }).then(function(r){return r.ok?r.json():[];}).catch(function(){return [];})])
    
    .then(function (d) {
      var rows = d[1]; d = d[0]; if (rows && rows.length) { var old = {}; BOOKS.forEach(function(b){old[b.slug]=b;}); BOOKS.length = 0; rows.forEach(function(r){ var o = old[r.slug] || {}; BOOKS.push({ slug: r.slug, title: r.title, author: r.author || o.author || "", meta: o.meta || "", note: o.note || "", category: r.category || o.category || "", list_price: Number(r.list_price || r.price), sale_price: Number(r.discount_price || 0), discount_percent: Number(r.discount_percent || 0), stock: Number(r.stock || 0), copy_type: r.copy_type || "new", condition: r.condition || r.condition_grade || o.condition || "", created_at: r.created_at || o.created_at || "", aliases: o.aliases || "", cover: r.cover_url || o.cover || "" }); }); } saleEnabled = !!(d && d.enabled === true);
      status.textContent = '' && saleEnabled
        ? "ছাপা বইয়ের অর্ডার চালু আছে। স্টক মাত্র ১ কপি করে, আগে অর্ডার করলে আগে পাবেন।"
        : "প্রিভিউ: বিক্রি এখনো চালু হয়নি। দাম ও অপশন দেখা যাবে, অর্ডার নেওয়া হবে না।";
      render();
    })
    .catch(function () {
      saleEnabled = false;
      status.textContent = '';
      render();
    });
})();
