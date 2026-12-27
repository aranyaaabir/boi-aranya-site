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
  function coverFor(book) { if (book.cover) return book.cover; var local = {"book-my5a2aqu":"/assets/covers/cover-ghyachang-samagra.jpg","book-my5a5j6s":"/assets/covers/cover-salat.jpg","tuesdays-with-morrie":"/assets/covers/cover-tuesdays-with-morrie.png"}; if (local[book.slug]) return local[book.slug]; if (book.title === "ঘ্যাচাং সমগ্র") return "/assets/covers/cover-ghyachang-samagra.jpg"; if (book.title === "সালাত") return "/assets/covers/cover-salat.jpg"; return COVER_FALLBACK; }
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
      (b.stock > 0 ? '<button class="ba-shop-btn secondary ba-shop-add-cart" type="button" data-ba-add="' + esc(b.slug) + '" data-copy-type="' + esc(b.copy_type || "new") + '" data-title="' + esc(b.title) + '" data-author="' + esc(b.author) + '" data-cover="' + esc(coverFor(b)) + '" data-price="' + sale(b) + '" data-stock="' + b.stock + '" data-source-type="' + esc(b.source_type || "own_stock") + '">কার্টে যোগ করুন</button>' : '') +
      (preview ? '<a class="ba-shop-btn secondary ba-shop-preview" href="' + esc(preview) + '">একটু পড়ে দেখুন</a>' : '') +
      '</div></article>';
  }

  var shopQ='',shopTab='all',shopAuthor='',shopCat='',shopSort='latest',shopType='all',shopScroll=0;
try{var savedShopState=JSON.parse(sessionStorage.getItem('baShopState')||'null');if(savedShopState){shopQ=savedShopState.q||'';shopTab=savedShopState.tab||'all';shopAuthor=savedShopState.author||'';shopCat=savedShopState.cat||'';shopSort=savedShopState.sort||'latest';shopType=savedShopState.type||'all';shopScroll=Number(savedShopState.scroll)||0;}}catch(e){}
function saveShopState(){try{sessionStorage.setItem('baShopState',JSON.stringify({q:shopQ,tab:shopTab,author:shopAuthor,cat:shopCat,sort:shopSort,type:shopType,scroll:window.scrollY||0}));}catch(e){}}
window.addEventListener('pagehide',saveShopState);function bookCat(b){return b.category||({'rich-dad-poor-dad':'ব্যবসা ও অর্থনীতি','mein-kampf-bangla':'ইতিহাস','mith-puran-o-jyotish-bijnan':'পুরাণ ও জ্যোতিষ'}[b.slug]||'অন্যান্য');}function uniq(a){return a.filter(function(v,i){return v&&a.indexOf(v)===i;});}function catalogue(){if(status)status.innerHTML='';var authors=uniq(BOOKS.map(function(b){return b.author;}));var cats=uniq(BOOKS.map(bookCat));function chips(list,val,attr){return list.map(function(v){return '<button type="button" class="ba-shop-chip'+(val===v?' is-active':'')+'" data-'+attr+'="'+esc(v)+'">'+esc(v)+'</button>';}).join('');}app.innerHTML='<section class="ba-shop-hero"><h1>ছাপা বই</h1><p>বইয়ের এক সবুজ বন থেকে আপনার পছন্দের ছাপা বই।</p></section>'
+'<div class="ba-shop-tools"><div class="ba-shop-stickybar"><div class="ba-shop-search"><input id="baShopSearch" type="search" placeholder="বই বা লেখক খুঁজুন…" value="'+esc(shopQ)+'" aria-label="বই বা লেখক খুঁজুন"><button type="button" id="baShopSearchBtn">খুঁজুন</button></div>'
+'<button type="button" class="ba-shop-cart-btn ba-shop-sticky-cart" id="baStickyCart" aria-label="কার্ট দেখুন"><svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.5a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg><span class="ba-shop-count" id="baStickyCartCount" hidden></span></button>'
+'</div><div class="ba-shop-filterbar" role="group" aria-label="বই ফিল্টার ও সাজানো"><div class="ba-shop-tabs" role="tablist"><button type="button" data-tab="all" class="'+(shopTab==='all'?'is-active':'')+'">সব বই</button><button type="button" data-tab="cat" class="'+(shopTab==='cat'?'is-active':'')+'">বিষয়</button><button type="button" data-tab="author" class="'+(shopTab==='author'?'is-active':'')+'">লেখক</button></div>'
+'<span class="ba-shop-filter-sep" aria-hidden="true"></span><button type="button" class="ba-shop-chip'+(shopType==='new'?' is-active':'')+'" data-type="new" aria-pressed="'+(shopType==='new')+'">নতুন</button><button type="button" class="ba-shop-chip'+(shopType==='used'?' is-active':'')+'" data-type="used" aria-pressed="'+(shopType==='used')+'">পুরান</button>'
+'<label class="ba-shop-sort"><span class="ba-shop-visually-hidden">সাজান</span><select id="baShopSort" aria-label="বই সাজান"><option value="latest"'+(shopSort==='latest'?' selected':'')+'>নতুন আগে</option><option value="price-low"'+(shopSort==='price-low'?' selected':'')+'>দাম কম → বেশি</option><option value="price-high"'+(shopSort==='price-high'?' selected':'')+'>দাম বেশি → কম</option></select></label></div>'
+'<div class="ba-shop-chips" id="baShopChips">'+(shopTab==='cat'?chips(cats,shopCat,'cat'):shopTab==='author'?chips(authors,shopAuthor,'author'):'')+'</div></div>'
+'<div class="ba-shop-grid" id="baShopGrid"></div><section class="ba-shop-trust-foot" aria-label="অর্ডারের তথ্য">'+trustHtml()+'</section>';function paint(){var q=shopQ.trim().toLowerCase();var list=BOOKS.filter(function(b){var hay=(b.title+' '+b.author+' '+bookCat(b)+' '+(SEARCH_ALIASES[b.slug]||'')+' '+(b.aliases||'')).toLowerCase();return (!q||hay.indexOf(q)>-1)&&(shopType==='all'||(b.copy_type||'new')===shopType)&&(!shopAuthor||b.author===shopAuthor)&&(!shopCat||bookCat(b)===shopCat);});list=list.slice();if(shopSort==='price-low')list.sort(function(a,b){return sale(a)-sale(b);});else if(shopSort==='price-high')list.sort(function(a,b){return sale(b)-sale(a);});else list.sort(function(a,b){return String(b.created_at||'').localeCompare(String(a.created_at||''));});saveShopState();document.getElementById('baShopGrid').innerHTML=list.length?list.map(cardHtml).join(''):'<p class="ba-shop-note">কোনো বই পাওয়া যায়নি।</p>';}var input=document.getElementById('baShopSearch');input.addEventListener('input',function(){shopQ=input.value;saveShopState();paint();});document.getElementById('baShopSearchBtn').addEventListener('click',paint);app.querySelectorAll('[data-tab]').forEach(function(btn){btn.addEventListener('click',function(){shopTab=btn.dataset.tab;if(shopTab==='all'){shopAuthor='';shopCat='';}catalogue();});});app.querySelectorAll('[data-author]').forEach(function(btn){btn.addEventListener('click',function(){shopAuthor=shopAuthor===btn.dataset.author?'':btn.dataset.author;catalogue();});});app.querySelectorAll('[data-cat]').forEach(function(btn){btn.addEventListener('click',function(){shopCat=shopCat===btn.dataset.cat?'':btn.dataset.cat;catalogue();});});app.querySelectorAll('[data-type]').forEach(function(btn){btn.addEventListener('click',function(){shopType=(shopType===btn.dataset.type?'all':btn.dataset.type);saveShopState();catalogue();});});var stickyCart=document.getElementById('baStickyCart');if(stickyCart)stickyCart.addEventListener('click',function(){if(window.BaProfileCart)window.BaProfileCart.open('cart');});var sortEl=document.getElementById('baShopSort');if(sortEl)sortEl.addEventListener('change',function(){shopSort=sortEl.value;saveShopState();paint();});paint();if(shopScroll>0){window.scrollTo(0,shopScroll);shopScroll=0;}}function catalogueOld() {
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
      '<div class="ba-shop-detail-actions">' +
      (book.stock > 0 ? '<button class="ba-shop-btn secondary" type="button" data-ba-add="' + esc(book.slug) + '" data-copy-type="' + esc(book.copy_type || "new") + '" data-title="' + esc(book.title) + '" data-author="' + esc(book.author) + '" data-cover="' + esc(coverFor(book)) + '" data-price="' + sale(book) + '" data-stock="' + book.stock + '" data-source-type="' + esc(book.source_type || "own_stock") + '">কার্টে যোগ করুন</button>' : '') +
      (preview ? '<a class="ba-shop-btn secondary" href="' + esc(preview) + '">একটু পড়ে দেখুন</a>' : '') + '</div>' +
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

/* ===== Profile + cart (27 Dec user order) =====
   Header top-right: profile button (replaces ছাপা বই label).
   Profile drawer: account, orders, cart, saved info, shelf link.
   Guest cart localStorage baShopCartV1 (same shape as account-cart,
   merge-ready: qty=max on login). No fake orders: order history only
   from Supabase orders under the signed-in session (RLS own-read);
   guest sees login prompt. Multi-item checkout posts to
   /api/shop/cart-order when backend is ready; until then it says so
   plainly and single-book কিনুন flow stays the working path. */
/* BA_PROFILE_CART_CORE_START */
var BaProfileCartCore = (function () {
  "use strict";
  var DELIVERY = { inside_dhaka: 60, outside_dhaka: 120 };
  function key(it) { return [it.slug, it.copy_type || "new", it.used_copy_id || ""].join("|"); }
  function cap(it, qty) {
    var max = (it.copy_type === "used") ? 1 : Math.max(0, Math.floor(Number(it.stock_snapshot) || 0));
    return Math.max(0, Math.min(max, Math.floor(Number(qty) || 0)));
  }
  function normalize(raw) {
    if (!raw || !/^[a-z0-9][a-z0-9-]{0,120}$/.test(String(raw.slug || ""))) return null;
    var it = { slug: String(raw.slug), copy_type: raw.copy_type === "used" ? "used" : "new",
      used_copy_id: raw.used_copy_id ? String(raw.used_copy_id) : null,
      title: String(raw.title || "").slice(0, 300), author: String(raw.author || "").slice(0, 200),
      cover: String(raw.cover || ""), price_snapshot: Math.max(0, Math.round(Number(raw.price_snapshot) || 0)),
      stock_snapshot: Math.max(0, Math.floor(Number(raw.stock_snapshot) || 0)),
      source_type: raw.source_type === "broker" ? "broker" : "own_stock",
      added_at: raw.added_at || null, qty: 0 };
    it.qty = cap(it, raw.qty == null ? 1 : raw.qty);
    return it.qty > 0 ? it : null;
  }
  function add(items, raw) {
    var it = normalize(raw);
    if (!it) return { items: items.slice(), added: false, reason: "out_of_stock" };
    var out = items.map(function (x) { return Object.assign({}, x); });
    var found = null;
    out.forEach(function (x) { if (key(x) === key(it)) found = x; });
    if (found) {
      found.stock_snapshot = it.stock_snapshot; found.price_snapshot = it.price_snapshot;
      var next = cap(found, found.qty + it.qty);
      if (next <= found.qty) return { items: out, added: false, reason: "stock_cap" };
      found.qty = next;
    } else { it.added_at = it.added_at || new Date().toISOString(); out.push(it); }
    return { items: out, added: true };
  }
  function setQty(items, k, qty) {
    return items.map(function (x) {
      if (key(x) !== k) return Object.assign({}, x);
      var c = Object.assign({}, x); c.qty = cap(c, qty); return c;
    }).filter(function (x) { return x.qty > 0; });
  }
  function merge(guest, account) {
    var by = {};
    (account || []).concat(guest || []).forEach(function (raw) {
      var it = normalize(raw); if (!it) return;
      var k = key(it), prev = by[k];
      if (!prev) { by[k] = it; return; }
      prev.stock_snapshot = Math.max(prev.stock_snapshot, it.stock_snapshot);
      prev.qty = cap(prev, Math.max(prev.qty, it.qty));
      if (it.price_snapshot) prev.price_snapshot = it.price_snapshot;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (x) { return x.qty > 0; });
  }
  function totals(items, area) {
    var subtotal = 0, count = 0, broker = false;
    (items || []).forEach(function (it) {
      subtotal += it.price_snapshot * it.qty; count += it.qty;
      if (it.source_type === "broker") broker = true;
    });
    var delivery = count ? (DELIVERY[area] || 60) : 0;
    return { count: count, subtotal: subtotal, delivery: delivery,
      total: subtotal + delivery, has_broker: broker, cod_allowed: !broker };
  }
  return { DELIVERY: DELIVERY, key: key, cap: cap, normalize: normalize,
    add: add, setQty: setQty, merge: merge, totals: totals };
})();
/* BA_PROFILE_CART_CORE_END */
(function () {
  "use strict";
  if (typeof document === "undefined") return;
  var SUPABASE_URL = "https://abupzbefkpcwziiponql.supabase.co";
  var PUBLISHABLE = "sb_publishable_9NoZLlb8J6YErUKHqVLZQg_UxYh-PsS";
  var CART_KEY = "baShopCartV1", AUTH_KEY = "baShopAuthV1", PROFILE_KEY = "baShopProfileV1";
  var core = BaProfileCartCore;
  function load(k, fb) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? fb : v; } catch (e) { return fb; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function bn(n) { return String(Math.round(Number(n) || 0)).replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }) + "৳"; }
  function bnum(n) { return String(n).replace(/[0-9]/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); }

  var state = {
    items: (load(CART_KEY, []) || []).map(core.normalize).filter(Boolean),
    auth: load(AUTH_KEY, null),
    profile: load(PROFILE_KEY, {}) || {},
    area: load("baShopAreaV1", "inside_dhaka"),
    tab: "profile", orders: null, ordersState: "idle"
  };
  if (window.BaCart && window.BaCart.auth && window.BaCart.auth()) state.auth = window.BaCart.auth();
  function user() { return state.auth && state.auth.user ? state.auth.user : null; }
  function legacyUser() {
    var rec = load("boiAranyaAcct", null);
    return rec && rec.user && rec.user.email ? rec.user : null;
  }
  function displayName() {
    return state.profile.name || (user() && user().name) ||
      (legacyUser() && legacyUser().name) || "";
  }
  function authHeaders(extra) {
    var h = { apikey: PUBLISHABLE, "Content-Type": "application/json" };
    if (state.auth && state.auth.access_token) h.Authorization = "Bearer " + state.auth.access_token;
    Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  var syncTimer = null;
  function persist() {
    save(CART_KEY, state.items); save("baShopAreaV1", state.area);
    paintBadges();
    if (user()) { clearTimeout(syncTimer); syncTimer = setTimeout(syncAccountCart, 800); }
  }
  function syncAccountCart() {
    fetch(SUPABASE_URL + "/rest/v1/rpc/replace_cart", { method: "POST", headers: authHeaders(),
      body: JSON.stringify({ p_items: state.items.map(function (it) {
        return { slug: it.slug, copy_type: it.copy_type, used_copy_id: it.used_copy_id, quantity: it.qty };
      }) }) }).catch(function () {});
  }
  function fetchAccountCartMerge() {
    if (!user()) return Promise.resolve();
    return fetch(SUPABASE_URL + "/rest/v1/cart_items?select=slug,copy_type,used_copy_id,quantity",
      { headers: authHeaders(), cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var account = (rows || []).map(function (r) {
          var local = state.items.filter(function (x) {
            return x.slug === r.slug && x.copy_type === r.copy_type &&
              (x.used_copy_id || null) === (r.used_copy_id || null);
          })[0] || {};
          return Object.assign({}, local, { slug: r.slug, copy_type: r.copy_type,
            used_copy_id: r.used_copy_id, qty: r.quantity,
            stock_snapshot: local.stock_snapshot == null ? r.quantity : local.stock_snapshot });
        });
        state.items = core.merge(state.items, account);
        persist();
      }).catch(function () {});
  }

  /* ---------- header profile button + badges ---------- */
  var AVATAR_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>';
  var CART_SVG = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="20" r="1.6"/><circle cx="17" cy="20" r="1.6"/><path d="M2 3h3l2.6 12.5a1.5 1.5 0 0 0 1.5 1.2h7.9a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/></svg>';
  function ensureHeader() {
    var top = document.querySelector(".ba-shop-top");
    if (!top) return;
    var existing = document.getElementById("baProfileBtn");
    if (existing) {
      if (!existing.dataset.baBound) {
        existing.dataset.baBound = "1";
        existing.addEventListener("click", function () { openDrawer("profile"); });
        var hc = document.getElementById("baHeaderCart");
        if (hc) hc.addEventListener("click", function () { openDrawer("cart"); });
      }
      paintBadges(); return;
    }
    var label = top.querySelector(".ba-shop-top-label");
    if (label) label.remove();
    var box = document.createElement("span");
    box.className = "ba-shop-top-actions";
    box.innerHTML =
      '<button type="button" class="ba-shop-cart-btn" id="baHeaderCart" aria-label="কার্ট">' + CART_SVG +
      '<span class="ba-shop-count" id="baCartCount" hidden></span></button>' +
      '<button type="button" class="ba-shop-profile-btn" id="baProfileBtn" aria-label="আমার প্রোফাইল">' +
      '<span class="ba-shop-avatar" id="baAvatar">' + AVATAR_SVG + '</span>' +
      '<span class="ba-shop-profile-name" id="baProfileName">প্রোফাইল</span></button>';
    top.appendChild(box);
    document.getElementById("baProfileBtn").addEventListener("click", function () { openDrawer("profile"); });
    document.getElementById("baHeaderCart").addEventListener("click", function () { openDrawer("cart"); });
    paintBadges();
  }
  function paintBadges() {
    var t = core.totals(state.items, state.area);
    ["baCartCount", "baStickyCartCount"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { var h=t.count===0, tx=bnum(t.count); if(el.hidden!==h)el.hidden=h; if(el.textContent!==tx)el.textContent=tx; }
    });
    var name = document.getElementById("baProfileName");
    if (name) { var nt=displayName() ? displayName().split(" ")[0] : (user() ? "আমার অ্যাকাউন্ট" : "প্রোফাইল"); if(name.textContent!==nt)name.textContent=nt; }
    var av = document.getElementById("baAvatar");
    if (av) {
      var n = displayName();
      var ah=(user() && n) ? esc(n.trim().charAt(0).toUpperCase()) : AVATAR_SVG;
      if(av.innerHTML!==ah)av.innerHTML=ah;
      if(av.classList.contains("is-user")!==!!user())av.classList.toggle("is-user", !!user());
    }
  }

  /* ---------- drawer ---------- */
  function ensureDrawer() {
    if (document.getElementById("baProfileDrawer")) return;
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<div class="ba-drawer-overlay" id="baDrawerOverlay" hidden></div>' +
      '<aside class="ba-drawer" id="baProfileDrawer" hidden role="dialog" aria-modal="true" aria-label="প্রোফাইল ও কার্ট">' +
      '<header class="ba-drawer-head"><span class="ba-shop-avatar big" id="baDrawerAvatar">' + AVATAR_SVG + '</span>' +
      '<div class="ba-drawer-who"><strong id="baDrawerName">অতিথি</strong><small id="baDrawerEmail"></small></div>' +
      '<button type="button" class="ba-drawer-close" id="baDrawerClose" aria-label="বন্ধ করুন">×</button></header>' +
      '<nav class="ba-drawer-tabs" role="tablist">' +
      '<button type="button" data-ba-tab="profile">প্রোফাইল</button>' +
      '<button type="button" data-ba-tab="orders">আমার অর্ডার</button>' +
      '<button type="button" data-ba-tab="cart">কার্ট <span class="ba-shop-count inline" id="baDrawerCartCount" hidden></span></button>' +
      '<button type="button" data-ba-tab="info">তথ্য ও ঠিকানা</button></nav>' +
      '<div class="ba-drawer-body" id="baDrawerBody"></div></aside>';
    document.body.appendChild(wrap);
    document.getElementById("baDrawerClose").addEventListener("click", closeDrawer);
    document.getElementById("baDrawerOverlay").addEventListener("click", closeDrawer);
    wrap.querySelectorAll("[data-ba-tab]").forEach(function (b) {
      b.addEventListener("click", function () { state.tab = b.dataset.baTab; paintDrawer(); });
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDrawer(); });
  }
  function openDrawer(tab) {
    ensureDrawer(); ensureHeader();
    if (tab) state.tab = tab;
    document.getElementById("baProfileDrawer").hidden = false;
    document.getElementById("baDrawerOverlay").hidden = false;
    document.body.classList.add("ba-drawer-open");
    paintDrawer();
    if (state.tab === "orders") loadOrders();
  }
  function closeDrawer() {
    var d = document.getElementById("baProfileDrawer");
    if (!d) return;
    d.hidden = true;
    document.getElementById("baDrawerOverlay").hidden = true;
    document.body.classList.remove("ba-drawer-open");
  }
  function paintDrawer() {
    ensureDrawer();
    var u = user(), legacy = legacyUser();
    document.getElementById("baDrawerName").textContent =
      displayName() || (u ? "আমার অ্যাকাউন্ট" : "অতিথি হিসেবে আছেন");
    document.getElementById("baDrawerEmail").textContent =
      u ? u.email : (legacy ? legacy.email + " (ওয়েবসাইট অ্যাকাউন্ট)" : "সাইন ইন করলে অর্ডার ও কার্ট থাকবে");
    var av = document.getElementById("baDrawerAvatar");
    var n = displayName();
    av.innerHTML = (u && n) ? esc(n.trim().charAt(0).toUpperCase()) : AVATAR_SVG;
    av.classList.toggle("is-user", !!u);
    var t = core.totals(state.items, state.area);
    var dc = document.getElementById("baDrawerCartCount");
    dc.hidden = t.count === 0; dc.textContent = bnum(t.count);
    document.querySelectorAll("[data-ba-tab]").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.baTab === state.tab);
    });
    var body = document.getElementById("baDrawerBody");
    if (state.tab === "cart") body.innerHTML = cartHtml(), bindCart(body);
    else if (state.tab === "orders") body.innerHTML = ordersHtml(), bindOrders(body);
    else if (state.tab === "info") body.innerHTML = infoHtml(), bindInfo(body);
    else body.innerHTML = profileHtml(), bindProfile(body);
    paintBadges();
  }

  function profileHtml() {
    var u = user(), legacy = legacyUser(), t = core.totals(state.items, state.area);
    var html = "";
    if (!u) {
      html += '<p class="ba-drawer-note">' + (legacy
        ? 'আপনার ওয়েবসাইট অ্যাকাউন্ট (' + esc(legacy.email) + ') পেয়েছি। একই Google দিয়ে ঢুকলেই শপেও একই অ্যাকাউন্ট চলবে।'
        : 'অ্যাকাউন্ট খুললে কার্ট, অর্ডারের হিসাব আর ঠিকানা সব ফোনে থাকবে। গেস্ট হিসেবেও অর্ডার করা যাবে।') + '</p>' +
        '<button type="button" class="ba-shop-btn ba-drawer-wide" id="baGoogleBtn">Google দিয়ে সাইন ইন</button>' +
        '<form class="ba-drawer-form" id="baAuthForm">' +
        '<label>নাম (নতুন অ্যাকাউন্টে)<input name="name" autocomplete="name" value="' + esc(state.profile.name || (legacy && legacy.name) || "") + '"></label>' +
        '<label>ইমেইল<input name="email" type="email" required autocomplete="email" value="' + esc(state.profile.email || (legacy && legacy.email) || "") + '"></label>' +
        '<label>পাসওয়ার্ড<input name="password" type="password" required minlength="8" autocomplete="current-password"></label>' +
        '<div class="ba-drawer-row"><button type="submit" class="ba-shop-btn" data-mode="login">সাইন ইন</button>' +
        '<button type="submit" class="ba-shop-btn secondary" data-mode="signup">অ্যাকাউন্ট খুলুন</button></div>' +
        '<button type="button" class="ba-drawer-link" id="baResetBtn">পাসওয়ার্ড ভুলে গেছেন?</button>' +
        '<p id="baAuthMsg" role="status"></p></form>';
    } else {
      html += '<p class="ba-drawer-note">' + esc(u.email) + ' হিসেবে সাইন ইন করা আছে।</p>';
    }
    html += '<div class="ba-drawer-menu">' +
      '<button type="button" data-go="orders">আমার অর্ডার</button>' +
      '<button type="button" data-go="cart">কার্ট' + (t.count ? " · " + bnum(t.count) + "টি বই · " + bn(t.subtotal) : " খালি") + '</button>' +
      '<button type="button" data-go="info">নাম, মোবাইল, ইমেইল, ঠিকানা বদলান</button>' +
      '<a href="/">আমার তাক ও পছন্দের বই</a>' +
      '<a href="/shop/">সব ছাপা বই</a>' +
      (u ? '<button type="button" id="baSignOut">সাইন আউট</button>' : "") +
      '</div>';
    return html;
  }
  function bindProfile(body) {
    body.querySelectorAll("[data-go]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.tab = b.dataset.go; paintDrawer();
        if (state.tab === "orders") loadOrders();
      });
    });
    var gb = body.querySelector("#baGoogleBtn");
    if (gb) gb.addEventListener("click", function () {
      location.href = SUPABASE_URL + "/auth/v1/authorize?provider=google&redirect_to=" +
        encodeURIComponent(location.origin + "/shop/");
    });
    var form = body.querySelector("#baAuthForm");
    if (form) form.addEventListener("submit", function (e) {
      e.preventDefault();
      emailAuth((e.submitter && e.submitter.dataset.mode) || "login", new FormData(form));
    });
    var rb = body.querySelector("#baResetBtn");
    if (rb) rb.addEventListener("click", function () {
      var email = form && form.elements.email.value;
      if (email) passwordReset(email);
    });
    var so = body.querySelector("#baSignOut");
    if (so) so.addEventListener("click", signOut);
  }
  function authMsg(text) { var el = document.getElementById("baAuthMsg"); if (el) el.textContent = text; }
  function adoptSession(data) {
    if (!data || !data.access_token) return false;
    state.auth = { access_token: data.access_token, refresh_token: data.refresh_token || null,
      user: data.user ? { id: data.user.id, email: data.user.email,
        name: (data.user.user_metadata && (data.user.user_metadata.name || data.user.user_metadata.full_name)) || "" } : null };
    save(AUTH_KEY, state.auth);
    if (state.auth.user && !state.profile.email) {
      state.profile.email = state.auth.user.email;
      if (state.auth.user.name && !state.profile.name) state.profile.name = state.auth.user.name;
      save(PROFILE_KEY, state.profile);
    }
    state.orders = null; state.ordersState = "idle";
    fetchAccountCartMerge().then(paintDrawer);
    paintDrawer();
    return true;
  }
  function emailAuth(mode, fd) {
    var email = String(fd.get("email") || "").trim();
    var url = mode === "signup" ? SUPABASE_URL + "/auth/v1/signup"
      : SUPABASE_URL + "/auth/v1/token?grant_type=password";
    var body = { email: email, password: String(fd.get("password") || "") };
    if (mode === "signup") body.data = { name: String(fd.get("name") || "").trim() };
    authMsg("অপেক্ষা করুন…");
    fetch(url, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (mode === "signup" && x.ok && !x.d.access_token) {
          authMsg("ইমেইলে নিশ্চিত করার লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে তারপর সাইন ইন করুন।");
          return;
        }
        if (x.ok && adoptSession(x.d)) return;
        var msg = String((x.d && (x.d.msg || x.d.message || x.d.error_description)) || "");
        authMsg(/confirm/i.test(msg)
          ? "আগে ইমেইলের লিংক দিয়ে অ্যাকাউন্ট নিশ্চিত করুন।"
          : "সাইন ইন হয়নি। ইমেইল ও পাসওয়ার্ড যাচাই করুন।");
      })
      .catch(function () { authMsg("নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।"); });
  }
  function passwordReset(email) {
    fetch(SUPABASE_URL + "/auth/v1/recover", { method: "POST", headers: authHeaders(),
      body: JSON.stringify({ email: email, redirect_to: location.origin + "/shop/" }) })
      .then(function () { authMsg("ওই ইমেইলে অ্যাকাউন্ট থাকলে পাসওয়ার্ড বদলের লিংক যাবে।"); })
      .catch(function () { authMsg("নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।"); });
  }
  function signOut() {
    state.auth = null; save(AUTH_KEY, null);
    state.orders = null; state.ordersState = "idle";
    paintDrawer(); paintBadges();
  }
  function adoptHashSession() {
    if (!location.hash || location.hash.indexOf("access_token=") < 0) return;
    var params = new URLSearchParams(location.hash.slice(1));
    var token = params.get("access_token");
    if (!token) return;
    history.replaceState(null, "", location.pathname + location.search);
    fetch(SUPABASE_URL + "/auth/v1/user",
      { headers: { apikey: PUBLISHABLE, Authorization: "Bearer " + token } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (u) {
        if (u) { adoptSession({ access_token: token, refresh_token: params.get("refresh_token"), user: u }); openDrawer("profile"); }
      }).catch(function () {});
  }

  /* ---------- orders (truthful, Supabase only) ---------- */
  function loadOrders() {
    if (!user()) { state.ordersState = "guest"; if (state.tab === "orders") paintDrawer(); return; }
    if (state.ordersState === "loading" || state.ordersState === "done") return;
    state.ordersState = "loading";
    fetch(SUPABASE_URL + "/rest/v1/orders?select=*&order=created_at.desc&limit=30",
      { headers: authHeaders(), cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("orders " + r.status)); })
      .then(function (rows) {
        state.orders = Array.isArray(rows) ? rows : [];
        state.ordersState = "done";
        if (state.tab === "orders") paintDrawer();
      })
      .catch(function () {
        state.orders = null; state.ordersState = "error";
        if (state.tab === "orders") paintDrawer();
      });
  }
  function ordersHtml() {
    if (!user()) return '<p class="ba-drawer-note">অর্ডারের হিসাব দেখতে সাইন ইন করুন। গেস্ট অর্ডারের নিশ্চিতকরণ ইমেইলে যাবে।</p>' +
      '<button type="button" class="ba-shop-btn ba-drawer-wide" data-go-profile>সাইন ইন / অ্যাকাউন্ট খুলুন</button>';
    if (state.ordersState === "loading" || state.ordersState === "idle")
      return '<p class="ba-drawer-note">অর্ডার লোড হচ্ছে…</p>';
    if (state.ordersState === "error")
      return '<p class="ba-drawer-note">অর্ডার এখন দেখা যাচ্ছে না। একটু পরে আবার দেখুন।</p>' +
        '<button type="button" class="ba-shop-btn secondary ba-drawer-wide" id="baOrdersRetry">আবার দেখুন</button>';
    if (!state.orders || !state.orders.length)
      return '<p class="ba-drawer-note">এখনো কোনো অর্ডার নেই। পছন্দের বই কিনলে এখানে হিসাব থাকবে।</p>' +
        '<a class="ba-shop-btn ba-drawer-wide" href="/shop/">বই দেখুন</a>';
    return state.orders.map(function (o) {
      var code = o.order_code || o.code || o.id || "";
      var total = o.total != null ? o.total : (o.grand_total != null ? o.grand_total : o.total_amount);
      var when = o.created_at ? new Date(o.created_at).toLocaleDateString("bn-BD") : "";
      var status = o.status || o.order_status || "";
      return '<article class="ba-order-card"><div><strong>' + esc(code) + '</strong>' +
        (when ? '<small>' + esc(when) + '</small>' : "") + '</div>' +
        (status ? '<span class="ba-shop-badge">' + esc(status) + '</span>' : "") +
        (total != null ? '<strong>' + bn(total) + '</strong>' : "") + '</article>';
    }).join("");
  }
  function bindOrders(body) {
    var gp = body.querySelector("[data-go-profile]");
    if (gp) gp.addEventListener("click", function () { state.tab = "profile"; paintDrawer(); });
    var rt = body.querySelector("#baOrdersRetry");
    if (rt) rt.addEventListener("click", function () { state.ordersState = "idle"; loadOrders(); paintDrawer(); });
  }

  /* ---------- info form ---------- */
  function infoHtml() {
    var p = state.profile, u = user(), legacy = legacyUser();
    return '<form class="ba-drawer-form" id="baInfoForm">' +
      '<label>নাম<input name="name" autocomplete="name" value="' + esc(p.name || displayName() || "") + '"></label>' +
      '<label>মোবাইল<input name="phone" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" value="' + esc(p.phone || "") + '"></label>' +
      '<label>ইমেইল<input name="email" type="email" autocomplete="email" value="' +
        esc(p.email || (u && u.email) || (legacy && legacy.email) || "") + '"' + (u ? " readonly" : "") + '></label>' +
      (u ? '<p class="ba-drawer-note">সাইন ইন ইমেইল এখান থেকে বদলানো যাবে না।</p>' : "") +
      '<label>ঠিকানা<textarea name="address" rows="3" autocomplete="street-address">' + esc(p.address || "") + '</textarea></label>' +
      '<label>ডেলিভারি এলাকা<select name="area">' +
      '<option value="inside_dhaka"' + (state.area === "inside_dhaka" ? " selected" : "") + '>ঢাকার ভিতরে · ৬০৳</option>' +
      '<option value="outside_dhaka"' + (state.area === "outside_dhaka" ? " selected" : "") + '>ঢাকার বাইরে · ১২০৳</option></select></label>' +
      '<button type="submit" class="ba-shop-btn ba-drawer-wide">তথ্য সেভ করুন</button>' +
      '<p id="baInfoMsg" role="status"></p></form>' +
      '<p class="ba-drawer-note">তথ্য এই ফোনে সেভ থাকবে, অর্ডারের সময় নিজে থেকে বসবে।' +
      (u ? " অ্যাকাউন্টেও সেভ হবে।" : " সাইন ইন করলে অ্যাকাউন্টেও সেভ হবে।") + '</p>';
  }
  function bindInfo(body) {
    var form = body.querySelector("#baInfoForm");
    if (!form) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var fd = new FormData(form);
      state.profile = { name: String(fd.get("name") || "").trim(),
        phone: String(fd.get("phone") || "").trim(),
        email: String(fd.get("email") || "").trim(),
        address: String(fd.get("address") || "").trim() };
      state.area = String(fd.get("area") || "inside_dhaka");
      save(PROFILE_KEY, state.profile); persist();
      var msg = body.querySelector("#baInfoMsg");
      msg.textContent = "সেভ হয়েছে।";
      paintBadges();
      if (user()) {
        fetch(SUPABASE_URL + "/rest/v1/profiles?id=eq." + encodeURIComponent(user().id), {
          method: "PATCH", headers: authHeaders({ Prefer: "return=minimal" }),
          body: JSON.stringify({ full_name: state.profile.name, phone: state.profile.phone,
            address: state.profile.address })
        }).then(function (r) {
          msg.textContent = r.ok ? "তথ্য অ্যাকাউন্টে সেভ হয়েছে।"
            : "এই ফোনে সেভ হয়েছে। অ্যাকাউন্টে সেভ হয়নি, পরে আবার চেষ্টা করুন।";
        }).catch(function () {
          msg.textContent = "এই ফোনে সেভ হয়েছে। অ্যাকাউন্টে সেভ হয়নি, পরে আবার চেষ্টা করুন।";
        });
      }
    });
  }

  /* ---------- cart ---------- */
  function cartHtml() {
    if (!state.items.length)
      return '<p class="ba-drawer-note">কার্ট খালি। বইয়ের নিচে কার্টে যোগ করুন চাপলেই এখানে আসবে।</p>' +
        '<a class="ba-shop-btn ba-drawer-wide" href="/shop/">বই দেখুন</a>';
    var t = core.totals(state.items, state.area);
    var items = state.items.map(function (it) {
      var k = core.key(it);
      return '<article class="ba-cart-item">' +
        (it.cover ? '<img src="' + esc(it.cover) + '" alt="">' : "") +
        '<div class="ba-cart-item-main"><strong>' + esc(it.title) + '</strong>' +
        '<p>' + esc(it.author) + ' · ' + (it.copy_type === "used" ? "পুরান" : "নতুন") + '</p>' +
        '<p>' + bn(it.price_snapshot) + (it.stock_snapshot <= 0 ? ' · স্টক শেষ' : "") + '</p>' +
        '<div class="ba-cart-qty"><button type="button" data-dec="' + esc(k) + '" aria-label="কমান">−</button>' +
        '<span>' + bnum(it.qty) + '</span>' +
        '<button type="button" data-inc="' + esc(k) + '" aria-label="বাড়ান">+</button>' +
        '<button type="button" class="ba-cart-remove" data-remove="' + esc(k) + '">বাদ দিন</button></div>' +
        '</div><strong>' + bn(it.price_snapshot * it.qty) + '</strong></article>';
    }).join("");
    var p = state.profile, legacy = legacyUser();
    return items +
      '<div class="ba-cart-foot">' +
      '<label>ডেলিভারি এলাকা<select id="baCartArea">' +
      '<option value="inside_dhaka"' + (state.area === "inside_dhaka" ? " selected" : "") + '>ঢাকার ভিতরে · ৬০৳</option>' +
      '<option value="outside_dhaka"' + (state.area === "outside_dhaka" ? " selected" : "") + '>ঢাকার বাইরে · ১২০৳</option></select></label>' +
      '<p class="ba-cart-lines">বই ' + bn(t.subtotal) + '<br>ডেলিভারি ' + bn(t.delivery) +
      '<br><strong>মোট ' + bn(t.total) + '</strong></p>' +
      '<p class="ba-drawer-note">কার্টে রাখলে স্টক আটকে থাকে না, অর্ডার করলেই নিশ্চিত।' +
      (t.cod_allowed ? "" : " এই কার্টে পুরান বই আছে, টাকা আগে Bangla QR এ পাঠাতে হবে, COD হবে না।") + '</p>' +
      '<form class="ba-drawer-form" id="baCartCheckoutForm">' +
      '<label>নাম<input name="name" required autocomplete="name" value="' + esc(p.name || displayName() || "") + '"></label>' +
      '<label>মোবাইল<input name="phone" required inputmode="tel" placeholder="01XXXXXXXXX" value="' + esc(p.phone || "") + '"></label>' +
      '<label>ইমেইল<input name="email" type="email" autocomplete="email" value="' +
        esc(p.email || (user() && user().email) || (legacy && legacy.email) || "") + '"></label>' +
      '<label>ঠিকানা<textarea name="address" required rows="2">' + esc(p.address || "") + '</textarea></label>' +
      '<label>পেমেন্ট<select name="payment_method">' +
      (t.cod_allowed ? '<option value="cod">ক্যাশ অন ডেলিভারি (COD)</option>' : "") +
      '<option value="bkash">Bangla QR স্ক্যান করে পেমেন্ট</option></select></label>' +
      '<div id="baCartQr" hidden><img src="/assets/donation-qr.png" alt="Bangla QR পেমেন্ট" width="200">' +
      '<p class="ba-drawer-note">QR স্ক্যান করে মোট টাকা পাঠান, তারপর Transaction ID দিন।</p></div>' +
      '<label id="baCartTrx" hidden>Transaction ID<input name="payment_reference"></label>' +
      '<button type="submit" class="ba-shop-btn ba-drawer-wide" id="baCartOrderBtn">অর্ডার করুন · ' + bn(t.total) + '</button>' +
      '<p id="baCartMsg" role="status"></p></form></div>';
  }
  function bindCart(body) {
    body.querySelectorAll("[data-inc]").forEach(function (b) {
      b.addEventListener("click", function () {
        var it = state.items.filter(function (x) { return core.key(x) === b.dataset.inc; })[0];
        if (it) { state.items = core.setQty(state.items, b.dataset.inc, it.qty + 1); persist(); paintDrawer(); }
      });
    });
    body.querySelectorAll("[data-dec]").forEach(function (b) {
      b.addEventListener("click", function () {
        var it = state.items.filter(function (x) { return core.key(x) === b.dataset.dec; })[0];
        if (it) { state.items = core.setQty(state.items, b.dataset.dec, it.qty - 1); persist(); paintDrawer(); }
      });
    });
    body.querySelectorAll("[data-remove]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.items = state.items.filter(function (x) { return core.key(x) !== b.dataset.remove; });
        persist(); paintDrawer();
      });
    });
    var area = body.querySelector("#baCartArea");
    if (area) area.addEventListener("change", function () {
      state.area = area.value; persist(); paintDrawer();
    });
    var form = body.querySelector("#baCartCheckoutForm");
    if (!form) return;
    var pay = form.elements.payment_method;
    function paintQr() {
      var hide = !pay || pay.value === "cod";
      var qr = body.querySelector("#baCartQr"), trx = body.querySelector("#baCartTrx");
      if (qr) qr.hidden = hide;
      if (trx) trx.hidden = hide;
    }
    if (pay) pay.addEventListener("change", paintQr);
    paintQr();
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      submitCartOrder(form, body);
    });
  }
  function submitCartOrder(form, body) {
    var fd = new FormData(form);
    var msg = body.querySelector("#baCartMsg");
    var btn = body.querySelector("#baCartOrderBtn");
    /* Single book: existing proven order flow on the book page. */
    if (state.items.length === 1 && state.items[0].qty === 1) {
      saveProfileFromForm(fd);
      location.href = "/shop/" + state.items[0].slug + "/";
      return;
    }
    var payload = {
      customer: { name: fd.get("name"), phone: fd.get("phone"), email: fd.get("email"),
        address: fd.get("address"), area: state.area },
      items: state.items.map(function (it) {
        return { slug: it.slug, copy_type: it.copy_type, used_copy_id: it.used_copy_id,
          quantity: it.qty, source_type: it.source_type };
      }),
      payment_method: fd.get("payment_method"),
      payment_reference: fd.get("payment_reference") || null,
      idempotency_key: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
      website: ""
    };
    btn.disabled = true; msg.textContent = "অর্ডার পাঠানো হচ্ছে…";
    var headers = { "Content-Type": "application/json" };
    if (state.auth && state.auth.access_token) headers.Authorization = "Bearer " + state.auth.access_token;
    fetch("/api/shop/cart-order", { method: "POST", headers: headers, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (x) {
        if (x.ok) {
          saveProfileFromForm(fd);
          var o = (x.d && x.d.order) || {};
          state.items = []; persist();
          state.orders = null; state.ordersState = "idle";
          body.innerHTML = '<p class="ba-drawer-note"><strong>অর্ডার নেওয়া হয়েছে।</strong>' +
            ((o.order_code || o.code) ? ' অর্ডার নম্বর: ' + esc(o.order_code || o.code) : "") +
            ' আমরা যাচাই করে ইমেইল ও ফোনে নিশ্চিত করব।</p>' +
            '<button type="button" class="ba-shop-btn ba-drawer-wide" id="baAfterOrder">আমার অর্ডার দেখুন</button>';
          var ao = body.querySelector("#baAfterOrder");
          if (ao) ao.addEventListener("click", function () { state.tab = "orders"; paintDrawer(); loadOrders(); });
          paintBadges();
          return;
        }
        btn.disabled = false;
        msg.textContent = (x.status === 404 || x.status === 501)
          ? "একসাথে অনেক বইয়ের অর্ডার এখনো চালু হয়নি। আপাতত একটা বইয়ের কিনুন থেকে অর্ডার করুন, কার্ট এখানেই থাকবে।"
          : "অর্ডার নেওয়া যায়নি। স্টক বা তথ্য আবার যাচাই করুন।";
      })
      .catch(function () {
        btn.disabled = false;
        msg.textContent = "নেটওয়ার্ক সমস্যা। আবার চেষ্টা করুন।";
      });
  }
  function saveProfileFromForm(fd) {
    state.profile = { name: String(fd.get("name") || "").trim(),
      phone: String(fd.get("phone") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      address: String(fd.get("address") || "").trim() };
    save(PROFILE_KEY, state.profile);
  }

  /* ---------- add to cart from cards/detail ---------- */
  function addToCart(raw) {
    if (window.BaCart && window.BaCart.add && window.BaCart !== window.BaProfileCart) {
      var r0 = window.BaCart.add(raw);
      state.items = (load(CART_KEY, []) || []).map(core.normalize).filter(Boolean);
      paintBadges();
      return r0;
    }
    var r = core.add(state.items, raw);
    state.items = r.items;
    persist();
    openDrawer("cart");
    if (!r.added) {
      var msg = document.getElementById("baCartMsg");
      var body = document.getElementById("baDrawerBody");
      if (body) body.insertAdjacentHTML("afterbegin",
        '<p class="ba-drawer-note">' + (r.reason === "stock_cap"
          ? "স্টকে যত কপি আছে, কার্টে ততই আছে।" : "এই বই এখন স্টকে নেই।") + '</p>');
      if (msg) msg.textContent = "";
    }
    return r;
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-ba-add]");
    if (!btn) return;
    e.preventDefault();
    addToCart({ slug: btn.dataset.baAdd, copy_type: btn.dataset.copyType || "new",
      used_copy_id: btn.dataset.usedCopyId || null, title: btn.dataset.title || "",
      author: btn.dataset.author || "", cover: btn.dataset.cover || "",
      price_snapshot: Number(btn.dataset.price) || 0,
      stock_snapshot: Number(btn.dataset.stock) || 0,
      source_type: btn.dataset.sourceType || "own_stock", qty: 1 });
  });

  /* Prefill single-book checkout from saved profile. */
  function prefillCheckout() {
    var form = document.getElementById("baCheckout");
    if (!form || form.dataset.baPrefilled) return;
    form.dataset.baPrefilled = "1";
    var p = state.profile, legacy = legacyUser();
    var vals = { name: p.name || displayName(), phone: p.phone,
      email: p.email || (user() && user().email) || (legacy && legacy.email),
      address: p.address };
    Object.keys(vals).forEach(function (k) {
      if (form.elements[k] && vals[k] && !form.elements[k].value) form.elements[k].value = vals[k];
    });
    if (form.elements.area && state.area) {
      form.elements.area.value = state.area;
      form.elements.area.dispatchEvent(new Event("change"));
    }
  }
  var moQueued=false;
  new MutationObserver(function () {
    if(moQueued)return; moQueued=true;
    requestAnimationFrame(function(){moQueued=false;ensureHeader();prefillCheckout();});
  }).observe(document.body||document.documentElement, { childList: true, subtree: true });

  window.BaProfileCart = { add: addToCart, open: openDrawer,
    items: function () { return state.items.slice(); },
    totals: function (area) { return core.totals(state.items, area || state.area); },
    auth: function () { return state.auth; }, core: core };
  if (!window.BaCart) window.BaCart = window.BaProfileCart;

  function init() { ensureHeader(); ensureDrawer(); paintBadges(); adoptHashSession(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
