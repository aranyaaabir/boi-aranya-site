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
  "ব্যবহারকারী যে ভাষায় লিখবে (বাংলা বা English), সেই ভাষাতেই উত্তর দেবে।",
  "নিচে 'সংগ্রহের তথ্য' অংশে প্রাসঙ্গিক বই পাওয়া গেলে সেটা ব্যবহার করবে; পড়ার লিংক থাকলে উত্তরে দেবে।",
  "সংগ্রহে বই না পাওয়া গেলে সেটা জানিয়ে বই request করার উপায়টা এক বাক্যে বলবে (সাইটের 'বইয়ের অনুরোধ' অংশ)।",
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

const STOPWORDS = ["বইটা", "বই", "আছে", "আছ", "কি", "কী", "কই", "কোথায়", "চাই", "চাইলে", "দাও", "দিন", "পাব", "পাওয়া", "যাবে", "এর", "কোন", "কে", "কেমন", "কিভাবে", "কীভাবে", "সম্পর্কে", "জানতে", "বলুন", "বলো", "টা", "টি", "খুঁজব", "খুঁজছি", "লাগবে", "is", "the", "book", "available", "have", "do", "you", "please", "show", "find"];

function searchCandidates(message) {
  const clean = String(message || "").replace(/[?？!।"“”'‘’.,;:()\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  const words = clean.split(" ").filter(Boolean);
  const cands = [];
  if (clean) cands.push(clean);
  const stripped = words.filter(function (w) { return STOPWORDS.indexOf(w.toLowerCase()) === -1; }).join(" ").trim();
  if (stripped && stripped !== clean) cands.push(stripped);
  let longest = "";
  words.forEach(function (w) { if (w.length > longest.length) longest = w; });
  if (longest && cands.indexOf(longest) === -1) cands.push(longest);
  return cands.filter(function (c) { return c.length >= 2; });
}

async function searchContext(message) {
  const cands = searchCandidates(message);
  for (let i = 0; i < cands.length; i++) {
    try {
      const r = await fetch(SITE_SEARCH + encodeURIComponent(cands[i]) + "&nocount=1", {
        headers: { "User-Agent": "Mozilla/5.0 BoiAranyaChat/1.0" }
      });
      if (!r.ok) continue;
      const j = await r.json();
      const results = (j && j.results) || [];
      if (!results.length) continue;
      const lines = results.slice(0, 3).map(function (b) {
        const name = b.name || b.n || "";
        const path = b.folder || b.path || b.p || "";
        const read = b.read || "";
        return "- " + name + (path ? " (" + path + ")" : "") + (read ? " — পড়ুন: " + read : "");
      });
      return "সংগ্রহের তথ্য (এই প্রশ্নের সাথে মিলিয়ে আমাদের লাইব্রেরিতে পাওয়া বই):\n" + lines.join("\n");
    } catch (e) { /* try next candidate */ }
  }
  return "";
}

export async function onRequestPost(context) {
  const env = context.env || {};
  const keys = [env.GROQ_API_KEY, env.GROQ_API_KEY_2, env.GROQ_API_KEY_3].filter(Boolean);
  if (!keys.length) {
    return json({ reply: "দুঃখিত, সহায়ক এখন available নেই। নিচের যোগাযোগ form-এ বার্তা পাঠাতে পারেন।" });
  }
  let body;
  try {
    body = await context.request.json();
  } catch (e) {
    return json({ reply: "বার্তাটা ঠিকমতো পাইনি — আবার লিখুন।" });
  }
  const message = String(body.message || "").trim().slice(0, 1000);
  if (!message) return json({ reply: "কিছু লিখে পাঠান — বইয়ের ব্যাপারে সাহায্য করছি।" });
  const history = Array.isArray(body.history) ? body.history.slice(-6) : [];

  const ctx = await searchContext(message);
  const messages = [{ role: "system", content: SYSTEM_PROMPT + (ctx ? "\n\n" + ctx : "") }];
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
      return json({ reply: reply || "দুঃখিত, উত্তরটা তৈরি হয়নি — আবার জিজ্ঞেস করুন।" });
    } catch (e) {
      continue;
    }
  }
  return json({ reply: "দুঃখিত, এখন উত্তর দিতে পারছি না। একটু পরে আবার চেষ্টা করুন, অথবা যোগাযোগ form-এ বার্তা পাঠান।" });
}
