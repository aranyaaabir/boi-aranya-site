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
  const charged = Number(result.subtotal ?? result.sub_total ?? (result.total != null ? result.total - delivery : 0));
  const unit = Number(result.unit_price || (charged > 0 ? charged / qty : book.discount_price || book.list_price || 0));
  const subtotal = unit * qty;
  const couponDiscount = Math.max(0, Number(result.coupon_discount || 0));
  const couponCode = String(result.coupon_code || payload.coupon_code || "").trim();
  const total = Number(result.total || subtotal + delivery - couponDiscount);
  const title = result.book_title || result.title || (Array.isArray(result.items) ? result.items.map((it)=>it.title||it.slug).filter(Boolean).join(", ") : "") || book.title || payload.slug || (Array.isArray(payload.items) ? payload.items.map((it)=>it.slug).join(", ") : "") || "Book";
  const listPrice = Math.max(Number(result.list_price || book.list_price || 0), unit);
  const discountPercent = listPrice > unit ? Math.round((listPrice - unit) * 100 / listPrice) : 0;
  const discountAmount = listPrice - unit;
  const name = payload.name || payload.customer?.name || result.customer_name || "";
  const email = payload.email || payload.customer?.email || result.customer_email || "";
  const phone = payload.phone || payload.customer?.phone || result.customer_phone || "";
  const address = payload.address || payload.customer?.address || result.customer_address || "";
  const area = payload.area === "inside_dhaka" ? "Inside Dhaka" : payload.area === "outside_dhaka" ? "Outside Dhaka" : (payload.area || result.delivery_area || "");
  const methodRaw = String(payload.payment_method || result.payment_method || "cod").toLowerCase();
  const isQr = methodRaw.includes("qr") || methodRaw.includes("bangla") || methodRaw === "bkash" || methodRaw === "nagad";
  const method = isQr ? "Bangla QR" : "Cash on Delivery (COD)";
  const payStatus = isQr ? "Verification pending" : "Payable on delivery";
  const txn = String(payload.payment_reference || result.payment_reference || "").trim();
  const txnLine = isQr ? (txn ? "Transaction ID ending in ****" + txn.slice(-4) : "Transaction ID: Verification pending") : "";
  const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "full", timeStyle: "short" }).format(new Date());
  const rows = [["Order Number", ref], ["Order Date and Time", when + " (Asia/Dhaka)"], ["Customer Name", name], ["Mobile Number", phone], ["Email", email], ["Delivery Area", area], ["Delivery Address", address], ["Payment Method", method], ["Payment Status", payStatus]];
  if (txnLine) rows.push(["Payment Reference", txnLine]);
  const infoRows = rows.map(([k, v]) => `<tr><td style="padding:8px 10px;border:1px solid #e5ddd0;background:#faf6ef;font-weight:600;width:42%">${esc(k)}</td><td style="padding:8px 10px;border:1px solid #e5ddd0">${esc(v)}</td></tr>`).join("");
  const html = `<!doctype html><html lang="en"><body style="margin:0;background:#f4efe6;font-family:Arial,sans-serif;color:#263238"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden"><tr><td style="background:#23402f;color:#ffffff;padding:24px;text-align:center"><div style="font-size:28px;font-weight:700">Boi Aranya</div><div style="font-size:14px;opacity:.9">Order Invoice</div></td></tr><tr><td style="padding:24px"><h1 style="font-size:20px;margin:0 0 12px">Thank you, ${esc(name)}</h1><p style="line-height:1.7;margin:0 0 16px">We have received your order. Your invoice is below. We will verify the details and confirm your order.</p><h2 style="font-size:16px;margin:20px 0 8px">Order Details</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px">${infoRows}</table><h2 style="font-size:16px;margin:20px 0 8px">Items and Pricing</h2><table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px"><tr style="background:#23402f;color:#fff"><th align="left" style="padding:9px 10px">Book</th><th style="padding:9px 6px">Quantity</th><th align="right" style="padding:9px 6px">List Price</th><th align="right" style="padding:9px 6px">Discount</th><th align="right" style="padding:9px 6px">Sale Price</th><th align="right" style="padding:9px 10px">Line Total</th></tr><tr><td style="padding:9px 10px;border:1px solid #e5ddd0">${esc(title)}</td><td align="center" style="padding:9px 6px;border:1px solid #e5ddd0">${qty}</td><td align="right" style="padding:9px 6px;border:1px solid #e5ddd0">${tk(listPrice)}</td><td align="right" style="padding:9px 6px;border:1px solid #e5ddd0">${discountPercent}% (${tk(discountAmount)})</td><td align="right" style="padding:9px 6px;border:1px solid #e5ddd0">${tk(unit)}</td><td align="right" style="padding:9px 10px;border:1px solid #e5ddd0">${tk(subtotal)}</td></tr><tr><td colspan="5" align="right" style="padding:8px 10px;border:1px solid #e5ddd0">Subtotal</td><td align="right" style="padding:8px 10px;border:1px solid #e5ddd0">${tk(subtotal)}</td></tr><tr><td colspan="5" align="right" style="padding:8px 10px;border:1px solid #e5ddd0">Delivery Charge</td><td align="right" style="padding:8px 10px;border:1px solid #e5ddd0">${tk(delivery)}</td></tr>${couponDiscount ? `<tr><td colspan="5" align="right" style="padding:8px 10px;border:1px solid #e5ddd0">Coupon Discount${couponCode ? " (" + esc(couponCode) + ")" : ""}</td><td align="right" style="padding:8px 10px;border:1px solid #e5ddd0">-${tk(couponDiscount)}</td></tr>` : ""}<tr style="font-weight:700;background:#faf6ef"><td colspan="5" align="right" style="padding:10px;border:1px solid #e5ddd0">Grand Total</td><td align="right" style="padding:10px;border:1px solid #e5ddd0">${tk(total)}</td></tr></table><h2 style="font-size:16px;margin:20px 0 8px">What Happens Next</h2><p style="line-height:1.7;margin:0">We will verify and confirm your order. After confirmation, delivery usually takes 1 to 2 working days inside Dhaka and 2 to 4 working days outside Dhaka. If you have any questions, reply to this email, write to boiaranyabd@gmail.com, or call or message us on WhatsApp at <a href="https://wa.me/8801623321524" style="color:#23402f;font-weight:700">01623321524</a>.</p><p style="line-height:1.7;margin:16px 0 0">You can also message our <a href="https://www.facebook.com/profile.php?id=61597190281410" style="color:#23402f;font-weight:700">Facebook Page</a>.</p><p style="line-height:1.7;margin:16px 0 0">Kind regards,<br>Boi Aranya Team</p></td></tr></table></td></tr></table></body></html>`;
  const text = ["Boi Aranya", "Order Invoice", "", `Thank you, ${name}`, "We have received your order. Your invoice is below. We will verify the details and confirm your order.", "", ...rows.map(([k, v]) => `${k}: ${v}`), "", `Book: ${title}`, `Quantity: ${qty}`, `List Price: ${tk(listPrice)}`, `Discount: ${discountPercent}% (${tk(discountAmount)})`, `Sale Price: ${tk(unit)}`, `Line Total: ${tk(subtotal)}`, `Subtotal: ${tk(subtotal)}`, `Delivery Charge: ${tk(delivery)}`, ...(couponDiscount ? [`Coupon Discount${couponCode ? " (" + couponCode + ")" : ""}: -${tk(couponDiscount)}`] : []), `Grand Total: ${tk(total)}`, "", "What Happens Next: We will verify and confirm your order. After confirmation, delivery usually takes 1 to 2 working days inside Dhaka and 2 to 4 working days outside Dhaka.", "Contact: Reply to this email, write to boiaranyabd@gmail.com, or call or message us on WhatsApp at 01623321524.", "", "Facebook Page: https://www.facebook.com/profile.php?id=61597190281410", "", "Kind regards,", "Boi Aranya Team"].join("\n");
  const send = async (to, subject) => { const res = await fetch(env.MAIL_API_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", "api-key": env.MAIL_API_KEY }, signal: AbortSignal.timeout(8000), body: JSON.stringify({ sender: { name: "Boi Aranya", email: OFFICIAL_MAIL }, replyTo: { name: "Boi Aranya", email: OFFICIAL_MAIL }, to: to.map((e) => ({ email: e })), subject, htmlContent: html, textContent: text }) }); if (!res.ok) console.error("Brevo mail failed", res.status, await res.text().catch(() => "")); return res.ok; };
  const [customer, admin] = await Promise.allSettled([
    email ? send([email.toLowerCase()], `Boi Aranya Order Confirmation: ${ref}`) : Promise.resolve(false),
    send([OFFICIAL_MAIL, "itsmbillah@gmail.com"], `New Boi Aranya Order: ${ref}`)
  ]);
  if (admin.status !== "fulfilled" || !admin.value) console.error("Admin order copy not sent", ref);
  return customer.status === "fulfilled" && customer.value === true;
}
