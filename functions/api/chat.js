// Boi Aranya — chat relay. The site's chat widget posts here; this
// function optionally looks the question up in the book index, then
// asks Groq's free API for a short, book-only answer. The Groq API key
// lives in the Pages project's environment (GROQ_API_KEY) and never
// reaches the browser.
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const SITE_SEARCH = "https://boi-aranya.pages.dev/api/search?q=";

const SYSTEM_PROMPT = [
  "তুমি 'বই অরণ্য' ওয়েবসাইটের সহায়ক।",
  "শুধু বই, লেখক, আর এই সাইটে বই খোঁজা, পড়া, ডাউনলোড, বই request করা ও বই contribute করা — এই বিষয়গুলোতেই উত্তর দেবে।",
  "অন্য কোনো বিষয়ে প্রশ্ন এলে বিনয়ের সাথে এক বাক্যে বলবে, তুমি শুধু বই সংক্রান্ত সাহায্য করতে পারো।",
  "উত্তর খুব সংক্ষেপে দেবে — সর্বোচ্চ ২-৩টি ছোট বাক্য, অপ্রয়োজনীয় কথা নয়।",
  "উত্তরের ভাষা সবসময় নিচে দেওয়া ভাষা-নিয়ম অনুযায়ী হবে।",
  "নিচে 'সংগ্রহের তথ্য' অংশে প্রাসঙ্গিক বই পাওয়া গেলে সেটা ব্যবহার করবে; পড়ার লিংক থাকলে উত্তরে দেবে।",
  "যদি 'সংগ্রহের তথ্য' অংশ থাকে, তার মানে বইটি সংগ্রহে আছেই — তখন অবশ্যই বইয়ের নাম বলবে, লিংক দেবে; কখনো বলবে না বইটি নেই, আর কখনো বলবে না তুমি শুধু বই সংক্রান্ত সাহায্য করতে পারো।",
  "কেউ কোনো বই বা লেখক সম্পর্কে জানতে চাওয়া মানেই বই সংক্রান্ত প্রশ্ন — সংগ্রহের তথ্য থাকলে তা দিয়েই উত্তর দেবে।",
  "সংগ্রহে বই না পাওয়া গেলে সেটা জানিয়ে বই request করার উপায়টা এক বাক্যে বলবে (সাইটের 'বইয়ের অনুরোধ' অংশ)।",
  "কখনো নিজে কোনো URL বা link বানাবে না — link দরকার হলে শুধু অংশটার নাম বলবে (যেমন 'বইয়ের অনুরোধ' অংশ), কোনো ঠিকানা লিখবে না।",
  "নিজেকে AI বলে পরিচয় দেবে না, বাড়তি ব্যাখ্যাও দেবে না — শুধু দরকারি উত্তরটা দেবে।"
].join(" ");

function json(obj) {
  return new Response(JSON.stringify(obj), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

const STOPWORDS = ["বইটা", "বই", "আছে", "আছ", "কি", "কী", "কই", "কোথায়", "চাই", "চাইলে", "দাও", "দিন", "পাব", "পাওয়া", "যাবে", "এর", "কোন", "কে", "কেমন", "কিভাবে", "কীভাবে", "সম্পর্কে", "জানতে", "জানো", "বলুন", "বলো", "বল", "টা", "টি", "খুঁজব", "খুঁজছি", "খুঁজে", "দেখাও", "দরকার", "লাগবে", "somporke", "bishoye", "niye", "jano", "bolo", "ache", "boita", "boi", "ta", "ki", "kono", "koi", "kothay", "chai", "dao", "lagbe", "is", "the", "book", "books", "available", "have", "has", "had", "do", "does", "did", "you", "your", "please", "show", "find", "about", "tell", "me", "how", "what", "when", "where", "why", "who", "whom", "are", "was", "were", "can", "could", "will", "would", "should", "i", "he", "she", "it", "we", "they", "my", "him", "her", "us", "them", "a", "an", "of", "to", "in", "on", "at", "for", "with", "today", "now", "know", "want", "need", "looking", "search", "any", "some", "there", "here", "this", "that", "give", "get", "read", "download"];

function searchCandidates(message) {
  const clean = String(message || "").replace(/[?？!।"“”'‘’.,;:()\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  const words = clean.split(" ").filter(Boolean);
  const cands = [];
  if (clean) cands.push(clean);
  const stripped = words.filter(function (w) { return STOPWORDS.indexOf(w.toLowerCase()) === -1; }).join(" ").trim();
  if (stripped && stripped !== clean) cands.push(stripped);
  const contentWords = words.filter(function (w) { return STOPWORDS.indexOf(w.toLowerCase()) === -1; });
  if (contentWords.length && cands.indexOf(contentWords[0]) === -1) cands.push(contentWords[0]);
  if (contentWords.length) {
    // Bengali genitive endings break the catalogue search ("ফেলুদার" finds
    // nothing, "ফেলুদা" finds the books) — try the stem too.
    const w = contentWords[0];
    let stem = "";
    if (w.length > 4 && w.slice(-2) === "ের") stem = w.slice(0, -2);
    else if (w.length > 3 && w.slice(-1) === "র") stem = w.slice(0, -1);
    if (stem && cands.indexOf(stem) === -1) cands.push(stem);
  }
  let longest = "";
  words.forEach(function (w) { if (w.length > longest.length) longest = w; });
  if (longest && cands.indexOf(longest) === -1) cands.push(longest);
  return cands.filter(function (c) { return c.length >= 2; }).slice(0, 5);
}

function isRelevant(candidate, message, book, totalResults) {
  const cleanName = String(book.name || "").replace(/[_✪★]/g, " ").replace(/\.(pdf|epub|mobi)$/i, "");
  const nameWords = cleanName.split(/[\s\-\(\)]+/).filter(function (w) { return w.length >= 3; });
  const msgWords = String(message || "").replace(/[?？!।"“”'‘’.,;:()\[\]{}]/g, " ").split(/\s+/).filter(function (w) { return w.length >= 3; });
  for (let a = 0; a < nameWords.length; a++) {
    for (let b = 0; b < msgWords.length; b++) {
      if (msgWords[b].indexOf(nameWords[a]) !== -1 || nameWords[a].indexOf(msgWords[b]) !== -1) return true;
    }
  }
  // Romanized single-word query (e.g. "satkahon", "tintin") — the catalogue
  // search only returns it when books genuinely match, so any focused word
  // counts. Short common words ("how", "the") never count — they match by
  // accident.
  if (/^[a-zA-Z]+$/.test(candidate) && candidate.length >= 4 && STOPWORDS.indexOf(candidate.toLowerCase()) === -1) return true;
  return false;
}

async function searchContext(message) {
  const cands = searchCandidates(message);
  for (let i = 0; i < cands.length; i++) {
    try {
      const r = await fetch(SITE_SEARCH + encodeURIComponent(cands[i]) + "&nocount=1", {
        headers: { "User-Agent": "Mozilla/5.0 BoiAranyaChat/1.0" },
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) continue;
      const j = await r.json();
      const results = (j && j.results) || [];
      if (!results.length) continue;
      const relevant = results.filter(function (b) { return isRelevant(cands[i], message, b, results.length); });
      if (!relevant.length) continue;
      const lines = relevant.slice(0, 3).map(function (b) {
        const name = b.name || b.n || "";
        const path = b.folder || b.path || b.p || "";
        const read = b.read ? ("https://boi-aranya.pages.dev" + b.read) : "";
        return "- " + name + (path ? " (" + path + ")" : "") + (read ? " — পড়ুন: " + read : "");
      });
      const top = relevant[0] || {};
      return {
        text: "সংগ্রহের তথ্য (এই প্রশ্নের সাথে মিলিয়ে আমাদের লাইব্রেরিতে পাওয়া বই):\n" + lines.join("\n"),
        topName: top.name || "",
        topRead: top.read ? ("https://boi-aranya.pages.dev" + top.read) : "",
        results: relevant.slice(0, 3).map(function (b) {
          return { name: b.name || "", read: b.read ? ("https://boi-aranya.pages.dev" + b.read) : "" };
        })
      };
    } catch (e) { /* try next candidate */ }
  }
  return { text: "", topName: "", topRead: "", results: [] };
}

// When the catalogue finds the book, the FUNCTION writes the reply with
// the exact sealed links — the model must never copy the long tokens
// itself, because it garbles them and the links land on "Book unavailable".
function catalogueReply(ctx, lang) {
  const items = (ctx.results || []).filter(function (r) { return r.name; });
  if (!items.length) return "";
  if (lang === "en") {
    if (items.length === 1) return "Yes, it's in the collection — " + items[0].name + "." + (items[0].read ? " Read: " + items[0].read : "");
    return "Yes, these are in the collection:\n" + items.map(function (r) { return "- " + r.name + (r.read ? " — Read: " + r.read : ""); }).join("\n");
  }
  if (items.length === 1) return "হ্যাঁ, সংগ্রহে আছে — " + items[0].name + "।" + (items[0].read ? " পড়ুন: " + items[0].read : "");
  return "হ্যাঁ, সংগ্রহে আছে:\n" + items.map(function (r) { return "- " + r.name + (r.read ? " — পড়ুন: " + r.read : ""); }).join("\n");
}

function composedAnswer(ctx, lang) {
  if (!ctx.topName) return "";
  if (lang === "en") {
    return "Yes, it's in the collection — " + ctx.topName + "." + (ctx.topRead ? " Read: " + ctx.topRead : "");
  }
  return "হ্যাঁ, সংগ্রহে আছে — " + ctx.topName + "।" + (ctx.topRead ? " পড়ুন: " + ctx.topRead : "");
}

export async function onRequestPost(context) {
  const env = context.env || {};
  const keys = [env.GROQ_API_KEY, env.GROQ_API_KEY_2, env.GROQ_API_KEY_3].filter(Boolean);
  // Only the site's own chat widget may use this endpoint — a request
  // without the site's header gets a polite reply WITHOUT spending any
  // backend or AI quota, so scripted floods burn nothing.
  if (context.request.headers.get("x-boi-client") !== "site-v1") {
    return json({ reply: "দুঃখিত, সহায়ক শুধু site-এর chat থেকেই ব্যবহার করা যায়। / Sorry, the assistant only works from the site's own chat." });
  }
  let body;
  try {
    const raw = await context.request.text();
    if (raw.length > 16 * 1024) return json({ reply: "বার্তাটা অনেক বড় — ছোট করে লিখুন।" });
    body = JSON.parse(raw);
  } catch (e) {
    return json({ reply: "বার্তাটা ঠিকমতো পাইনি — আবার লিখুন।" });
  }
  const message = String(body.message || "").trim().slice(0, 1000);
  // The site's selected language rules the reply language; when the site
  // did not send one, fall back to the question's own script.
  let lang = (body.lang === "en" || body.lang === "bn") ? body.lang : "";
  if (!lang) lang = /[\u0980-\u09FF]/.test(message) ? "bn" : "en";
  if (!keys.length) {
    return json({ reply: lang === "en"
      ? "Sorry, the assistant is unavailable right now. You can send a message through the contact form below."
      : "দুঃখিত, সহায়ক এখন available নেই। নিচের যোগাযোগ form-এ বার্তা পাঠাতে পারেন।" });
  }
  if (!message) return json({ reply: lang === "en" ? "Type something — I'll help you with books." : "কিছু লিখে পাঠান — বইয়ের ব্যাপারে সাহায্য করছি।" });
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

  const ctx = await searchContext(message);
  // Catalogue hit: answer directly with the exact links, no model involved.
  const directHit = catalogueReply(ctx, lang);
  if (directHit) return json({ reply: directHit });
  const langRule = lang === "en"
    ? "\n\nIMPORTANT: The site is in English mode. Answer ONLY in English, no matter which language the question or the catalogue info is in."
    : "\n\nগুরুত্বপূর্ণ: সাইটটি বাংলা mode-এ আছে। প্রশ্ন বা সংগ্রহের তথ্য যে ভাষাতেই থাকুক, উত্তর শুধু বাংলাতেই দেবে।";
  const messages = [{ role: "system", content: SYSTEM_PROMPT + langRule + (ctx.text ? "\n\n" + ctx.text : "") }];
  for (const h of history) {
    if (h && (h.role === "user" || h.role === "assistant") && h.content) {
      messages.push({ role: h.role, content: String(h.content).slice(0, 500) });
    }
  }
  messages.push({ role: "user", content: message });

  // Try each API key in turn: if one hits its rate limit (429) or a
  // server error, the next key takes over automatically.
  for (let i = 0; i < keys.length; i++) {
    try {
      const r = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + keys[i]
        },
        body: JSON.stringify({
          model: "openai/gpt-oss-20b",
          messages: messages,
          max_tokens: 300,
          temperature: 0.4,
          reasoning_effort: "low"
        })
      });
      if (r.status === 429 || r.status >= 500) continue;
      if (!r.ok) break;
      const j = await r.json();
      const reply = j && j.choices && j.choices[0] && j.choices[0].message
        ? String(j.choices[0].message.content || "").trim()
        : "";
      // If the model wrongly refuses or claims the book is absent while the
      // catalogue search DID find it, trust the catalogue, not the model.
      const lowReply = reply.toLowerCase();
      const wrongRefusal = reply.indexOf("শুধু বই সংক্রান্ত") !== -1
        || (reply.indexOf("নেই") !== -1 && reply.indexOf("সংগ্রহে") !== -1)
        || lowReply.indexOf("only help") !== -1
        || lowReply.indexOf("don't have") !== -1
        || lowReply.indexOf("do not have") !== -1
        || lowReply.indexOf("not in the collection") !== -1
        || lowReply.indexOf("not available in") !== -1;
      if (ctx.topName && (!reply || wrongRefusal)) {
        return json({ reply: composedAnswer(ctx, lang) });
      }
      return json({ reply: reply || composedAnswer(ctx, lang) || (lang === "en" ? "Sorry, the answer didn't come through — please ask again." : "দুঃখিত, উত্তরটা তৈরি হয়নি — আবার জিজ্ঞেস করুন।") });
    } catch (e) {
      continue;
    }
  }
  // Groq unreachable or rate-limited: if the catalogue found the book,
  // answer straight from the catalogue instead of failing.
  const direct = composedAnswer(ctx, lang);
  if (direct) return json({ reply: direct });
  return json({ reply: lang === "en"
    ? "Sorry, I can't answer right now. Please try again in a little while, or send a message through the contact form."
    : "দুঃখিত, এখন উত্তর দিতে পারছি না। একটু পরে আবার চেষ্টা করুন, অথবা যোগাযোগ form-এ বার্তা পাঠান।" });
}
