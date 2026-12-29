import { sendOfficialMail, OFFICIAL_MAIL } from "../_lib/official-mail.mjs";
// Boi Aranya — reader reviews relay. GET returns the published reviews
// (edge-cached briefly so the backend is not hit on every view); POST
// forwards a new review to the backend, which stores it.
import { execUrl, relayJson, oneLine, multiLine } from "../_shared.js";

export async function onRequestGet(context) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=60, s-maxage=120"
  };
  const cache = caches.default;
  const cacheKey = new Request("https://boi-aranya.pages.dev/api/reviews", { method: "GET" });
  try {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  } catch (e) {}
  try {
    const exec = execUrl(context.env);
    if (!exec) throw new Error("backend not configured");
    const up = await fetch(exec + "?reviews=1", { redirect: "follow" });
    const data = await up.json();
    const reviews = Array.isArray(data.reviews) ? data.reviews.map((r) => ({ name: r.name, rating: r.rating, text: r.text, date: r.date })) : [];
    const text = JSON.stringify({ ok: data.ok !== false, reviews, count: typeof data.count === "number" ? data.count : reviews.length, avg: data.avg });
    const res = new Response(text, { status: 200, headers });
    try { context.waitUntil(cache.put(cacheKey, res.clone())); } catch (e) {}
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, reviews: [] }), { status: 200, headers });
  }
}

export async function onRequestPost(context) {
  return relayJson(context, 16 * 1024, function (b) {
    const name = oneLine(b.name, 80);
    const rating = parseInt(b.rating, 10) || 0;
    const text = multiLine(b.text, 1000);
    const email = oneLine(b.email, 120);
    if (!name) return { error: "name required" };
    // Echoed in the acknowledgement mail: refuse links.
    if (/(https?:|www\.)/i.test(name)) return { error: "links not allowed" };
    if (!text) return { error: "review required" };
    if (rating < 1 || rating > 5) return { error: "invalid rating" };
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "invalid email" };
    return { payload: { action: "review", name, rating, text, email, suppressMail: true } };
  }, async (p, env) => {
    await sendOfficialMail(env,{to:[OFFICIAL_MAIL],subject:"বই অরণ্য: নতুন review ("+p.rating+"★)",text:"নাম: "+p.name+"\nRating: "+p.rating+"/5\n\n"+p.text+(p.email?"\n\nEmail: "+p.email:"")});
    if(p.email) await sendOfficialMail(env,{to:[p.email],subject:"ধন্যবাদ — বই অরণ্য",text:"আসসালামু আলাইকুম "+p.name+",\n\nআপনার review-এর জন্য অনেক ধন্যবাদ।\n\nবই অরণ্য: https://boi-aranya.pages.dev\nTelegram: https://t.me/BoiAranyaChannel"});
  });
}
