const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const tk = (v) => "\u09F3" + Number(v || 0).toLocaleString("en-US");
export async function sendOrderMails(env, payload, result) {
  if (!env.MAIL_API_URL || !env.MAIL_API_KEY) return false;
  const OFFICIAL_MAIL = "boiaranyabd@gmail.com"; // sender locked to official mailbox; env MAIL_FROM ignored so a stale personal address can never leak into From
  const ref = result.reference || result.order_code || "";
  const qty = Number(result.quantity || result.item_count || payload.quantity || (Array.isArray(payload.items) ? payload.items.reduce((a,it)=>a+(Number(it.quantity)||1),0) : 1)) || 1;
  // Book row: used for the title and list price only. The amounts charged
  // come from the RPC result, so the invoice always matches the order.
  let book = {};
  try {
    const rpc = new URL(env.SHOP_ORDER_RPC_URL);
    const br = await fetch(rpc.origin + "/rest/v1/books?slug=eq." + encodeURIComponent(payload.slug || "") + "&select=title,list_price,discount_price", {
      headers: { apikey: env.SHOP_SUPABASE_PUBLISHABLE_KEY, Authorization: "Bearer " + env.SHOP_SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(5000)
    });
    if (br.ok) book = (await br.json())[0] || {};
  } catch {}
  const delivery = Number(result.delivery_charge || 0);
  const charged = Number(result.subtotal ?? result["উপমোট"] ?? (result.total != null ? result.total - delivery : 0));
  const unit = Number(result.unit_price || (charged > 0 ? charged / qty : book.discount_price || book.list_price || 0));
  const উপমোট = unit * qty;
  const couponDiscount = Math.max(0, Number(result.coupon_discount || 0));
  const couponCode = String(result.coupon_code || payload.coupon_code || "").trim();
  const total = Number(result.total || উপমোট + delivery - couponDiscount);
  const title = result.book_title || result.title || (Array.isArray(result.items) ? result.items.map((it)=>it.title||it.slug).filter(Boolean).join(", ") : "") || book.title || payload.slug || (Array.isArray(payload.items) ? payload.items.map((it)=>it.slug).join(", ") : "") || "বই";
  const listPrice = Math.max(Number(result.list_price || book.list_price || 0), unit);
  const discountPercent = listPrice > unit ? Math.round((listPrice - unit) * 100 / listPrice) : 0;
  const discountAmount = listPrice - unit;
  const name = payload.name || payload.customer?.name || result.customer_name || "";
  const email = payload.email || payload.customer?.email || result.customer_email || "";
  const phone = payload.phone || payload.customer?.phone || result.customer_phone || "";
  const address = payload.address || payload.customer?.address || result.customer_address || "";
  const area = payload.area === "inside_dhaka" ? "ঢাকার ভিতরে" : payload.area === "outside_dhaka" ? "ঢাকার বাইরে" : (payload.area || result.delivery_area || "");
  const methodRaw = String(payload.payment_method || result.payment_method || "cod").toLowerCase();
  const isQr = methodRaw.includes("qr") || methodRaw.includes("bangla") || methodRaw === "bkash" || methodRaw === "nagad";
  const method = isQr ? "Bangla QR" : "ক্যাশ অন ডেলিভারি (COD)";
  const payStatus = isQr ? "যাচাই বাকি আছে (verification pending)" : "ডেলিভারির সময় পরিশোধযোগ্য";
  const txn = String(payload.payment_reference || result.payment_reference || "").trim();
  const txnLine = isQr ? (txn ? "Transaction ID এর শেষ অংশ: ****" + txn.slice(-4) : "Transaction ID: যাচাই বাকি আছে") : "";
  const when = new Intl.DateTimeFormat("bn-BD", { timeZone: "Asia/Dhaka", dateStyle: "full", timeStyle: "short" }).format(new Date());
  const rows = [["অর্ডার নম্বর", ref], ["অর্ডারের তারিখ ও সময়", when + " (Asia/Dhaka)"], ["গ্রাহকের নাম", name], ["মোবাইল নম্বর", phone], ["ইমেইল", email], ["ডেলিভারির এলাকা", area], ["ডেলিভারির ঠিকানা", address], ["পেমেন্টের মাধ্যম", method], ["পেমেন্টের অবস্থা", payStatus]];
  if (txnLine) rows.push(["পেমেন্টের তথ্য", txnLine]);
  const infoRows = rows.map(([k, v]) => `<tr><td style="padding:8px 10px;border:1px solid #e5ddd0;background:#faf6ef;font-weight:600;width:42%">${esc(k)}</td><td style="padding:8px 10px;border:1px solid #e5ddd0">${esc(v)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="bn"><body style="margin:0;background:#f4efe6;font-family:Arial,'Noto Sans Bengali',sans-serif;color:#263238"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden"><tr><td style="background:#23402f;color:#ffffff;padding:24px;text-align:center"><div style="font-size:28px;font-weight:700">বই অরণ্য</div><div style="font-size:14px;opacity:.9">Boi Aranya</div></td></tr><tr><td style="padding:24px"><h1 style="font-size:20px;margin:0 0 12px">ধন্যবাদ, ${esc(name)}</h1><p style="line-height:1.7;margin:0 0 16px">আপনার অর্ডারটি আমরা পেয়েছি। নিচে আপনার অর্ডারের invoice দেওয়া হলো। আমরা তথ্য যাচাই করে আপনাকে confirm করবো।</p><h2 style="font-size:16px;margin:20px 0 8px">অর্ডারের বিবরণ</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">${infoRows}</table><h2 style="font-size:16px;margin:20px 0 8px">বই ও মূল্য</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px"><tr style="background:#23402f;color:#fff"><th align="left" style="padding:9px 10px">বই</th><th style="padding:9px 6px">পরিমাণ</th><th align="right" style="padding:9px 6px">আসল দাম</th><th align="right" style="padding:9px 6px">ছাড়</th><th align="right" style="padding:9px 6px">বিক্রির দাম</th><th align="right" style="padding:9px 10px">মোট</th></tr><tr><td style="padding:9px 10px;border:1px solid #e5ddd0">${esc(title)}</td><td align="center" style="padding:9px 6px;border:1px solid #e5ddd0">${qty}</td><td align="right" style="padding:9px 6px;border:1px solid #e5ddd0">${tk(listPrice)}</td><td align="right" style="padding:9px 6px;border:1px solid #e5ddd0">${discountPercent}% (${tk(discountAmount)})</td><td align="right" style="padding:9px 6px;border:1px solid #e5ddd0">${tk(unit)}</td><td align="right" style="padding:9px 10px;border:1px solid #e5ddd0">${tk(unit * qty)}</td></tr><tr><td colspan="5" align="right" style="padding:8px 10px;border:1px solid #e5ddd0">উপমোট</td><td align="right" style="padding:8px 10px;border:1px solid #e5ddd0">${tk(উপমোট)}</td></tr><tr><td colspan="5" align="right" style="padding:8px 10px;border:1px solid #e5ddd0">ডেলিভারি চার্জ</td><td align="right" style="padding:8px 10px;border:1px solid #e5ddd0">${tk(delivery)}</td></tr>${couponDiscount ? `<tr><td colspan="5" style="padding:8px 10px;border:1px solid #e5ddd0">কুপন ছাড়${couponCode ? " (" + esc(couponCode) + ")" : ""}</td><td align="right" style="padding:8px 10px;border:1px solid #e5ddd0">−${tk(couponDiscount)}</td></tr>` : ""}<tr style="font-weight:700;background:#faf6ef"><td colspan="5" align="right" style="padding:10px;border:1px solid #e5ddd0">সর্বমোট</td><td align="right" style="padding:10px;border:1px solid #e5ddd0">${tk(total)}</td></tr></table><h2 style="font-size:16px;margin:20px 0 8px">পরের ধাপ</h2><p style="line-height:1.7;margin:0">আমরা আপনার অর্ডারটি যাচাই করে confirm করবো। সাধারণত confirm করার পর ঢাকার ভিতরে ১ থেকে ২ কর্মদিবস এবং ঢাকার বাইরে ২ থেকে ৪ কর্মদিবসের মধ্যে ডেলিভারি দেওয়া হয়। কোনো প্রশ্ন থাকলে এই ইমেইলে reply করুন, boiaranyabd@gmail.com ঠিকানায় লিখুন অথবা WhatsApp/কল করুন <a href="https://wa.me/8801623321524" style="color:#23402f;font-weight:700">01623321524</a> নম্বরে।</p><p style="line-height:1.7;margin:16px 0 0">যেকোনো প্রয়োজনে আমাদের <a href="https://www.facebook.com/profile.php?id=61597190281410" style="color:#23402f;font-weight:700">Facebook Page</a> এ message করুন।</p><p style="line-height:1.7;margin:16px 0 0">শুভেচ্ছান্তে,<br>বই অরণ্য টিম</p></td></tr></table></td></tr></table></body></html>`;
  const text = ["বই অরণ্য (Boi Aranya)", "", `ধন্যবাদ, ${name}`, "আপনার অর্ডারটি আমরা পেয়েছি। নিচে আপনার অর্ডারের invoice দেওয়া হলো। আমরা তথ্য যাচাই করে আপনাকে confirm করবো।", "", ...rows.map(([k, v]) => `${k}: ${v}`), "", `বই: ${title}`, `পরিমাণ: ${qty}`, `আসল দাম: ${tk(listPrice)}`, `ছাড়: ${discountPercent}% (${tk(discountAmount)})`, `বিক্রির দাম: ${tk(unit)}`, `মোট: ${tk(unit * qty)}`, `উপমোট: ${tk(উপমোট)}`, `ডেলিভারি চার্জ: ${tk(delivery)}`, ...(couponDiscount ? [`কুপন ছাড়${couponCode ? " (" + couponCode + ")" : ""}: −${tk(couponDiscount)}`] : []), `সর্বমোট: ${tk(total)}`, "", "পরের ধাপ: আমরা আপনার অর্ডারটি যাচাই করে confirm করবো। সাধারণত confirm করার পর ঢাকার ভিতরে ১ থেকে ২ কর্মদিবস এবং ঢাকার বাইরে ২ থেকে ৪ কর্মদিবসের মধ্যে ডেলিভারি দেওয়া হয়।", "যোগাযোগ: এই ইমেইলে reply করুন, boiaranyabd@gmail.com ঠিকানায় লিখুন অথবা WhatsApp/কল করুন 01623321524 নম্বরে।", "", "যেকোনো প্রয়োজনে আমাদের Facebook Page এ message করুন: https://www.facebook.com/profile.php?id=61597190281410", "", "শুভেচ্ছান্তে,", "বই অরণ্য টিম"].join("\n");
  const send = async (to, subject) => { const res = await fetch(env.MAIL_API_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "api-key": env.MAIL_API_KEY }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ sender: { name: "Boi Aranya", email: OFFICIAL_MAIL }, replyTo: { name: "Boi Aranya", email: OFFICIAL_MAIL }, to: to.map((e) => ({ email: e })), subject, htmlContent: html, textContent: text }) }); if (!res.ok) console.error("Brevo mail failed", res.status, await res.text().catch(() => "")); return res.ok; };
  const [customer, admin] = await Promise.allSettled([
    email ? send([email.toLowerCase()], `বই অরণ্য order confirmation: ${ref}`) : Promise.resolve(false),
    send([OFFICIAL_MAIL, "itsmbillah@gmail.com"], `নতুন order এসেছে: ${ref}`)
  ]);
  if (admin.status !== "fulfilled" || !admin.value) console.error("Admin order copy not sent", ref);
  return customer.status === "fulfilled" && customer.value === true;
}
