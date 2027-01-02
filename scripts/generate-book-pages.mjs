// Dynamic book pages generator. Run at Cloudflare Pages build time:
//   node scripts/generate-book-pages.mjs
// Fetches the live catalogue and writes a partitioned book index plus a
// sitemap index with chunked sitemaps. It does NOT write one HTML file per
// book (that exceeded Cloudflare Pages' 20,000-file deployment limit at
// 20,013 books). functions/book/[[slug]].js serves every /book/<slug>/ page
// from a single template using a slug bucket, with the exact same slug,
// title, author and sitemap logic as the old static generator, so existing
// book links keep working unchanged.
// If the catalogue cannot be fetched after retries the build FAILS, so a
// broken deployment never replaces the working production site.
// Homepage is not modified or loaded with anything extra.
import { BOOK_BUCKETS, bookBucket } from "../functions/_lib/book-index.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { SEARCH_SHARDS, buildSearchShards, MAX_SHARD_BYTES, SEARCH_INDEX_VERSION } from "../functions/_lib/search-index.mjs";

const SITE = "https://boi-aranya.pages.dev";
const CHUNK = 1000;
try {
  let data = null, lastErr = null;
  for (let attempt = 1; attempt <= 5 && !data; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 90000);
      const res = await fetch(`${SITE}/api/all`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`catalogue HTTP ${res.status}`);
      data = await res.json();
    } catch (e) {
      lastErr = e;
      console.error(`catalogue fetch attempt ${attempt} failed: ${e.message}`);
      if (attempt < 5) await new Promise(r => setTimeout(r, 5000 * attempt));
    }
  }
  if (!data) throw lastErr || new Error("catalogue fetch failed");
  const rows = Array.isArray(data.results) ? data.results : [];
  if (rows.length < 100) throw new Error(`catalogue too small: ${rows.length}`);

  const esc = s => String(s).replace(/[&<>\"']/g, c =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const langMap = { Bangla: "bn", English: "en", Sanskrit: "sa", Urdu: "ur", "হিন্দি": "hi" };

  // Author canonicalisation: the same AUTHOR_PAIRS as index.html (catalog
  // audit 2026-12-11). The folder name is the author here, so a writer
  // filed under two spellings gets one static page and one slug, not two.
  // Keep in sync with index.html.
  const AUTHOR_PAIRS = [
    ["হুমায়ূন আহমেদ", "Humayun Ahmed"],
    ["রবীন্দ্রনাথ ঠাকুর", "Rabindranath Tagore"],
    ["সুনীল গঙ্গোপাধ্যায়", "Sunil Gangopadhyay"],
    ["শীর্ষেন্দু মুখোপাধ্যায়", "Shirshendu Mukhopadhyay"],
    ["শরদিন্দু বন্দ্যোপাধ্যায়", "Sharodindu Bandopadhyay"],
    ["শরৎচন্দ্র চট্টোপাধ্যায়", "Sarat Chandra Chattopadhyay"],
    ["কাজী নজরুল ইসলাম", "Kazi Nazrul Islam"],
    ["কার্ল মার্ক্স", "Karl Marx"],
    ["হেমেন্দ্রকুমার রায়", "Hemendra Kumar Roy"],
    ["সঞ্জীব চট্টোপাধ্যায়", "Sanjib Chattopadhyay"],
    ["জীবনানন্দ দাশ", "Jibanananda Das"],
    ["সমরেশ মজুমদার", "Samaresh Majumdar"],
    ["নারায়ণ গঙ্গোপাধ্যায়", "Narayan Gangopadhyay"],
    ["ইন্দ্রনীল সান্যাল", "Indranil Sanyal"],
    ["তারাশঙ্কর বন্দ্যোপাধ্যায়", "Tarashankar Bandyopadhyay"],
    ["রাহুল সাংকৃত্যায়ন", "Rahul Sankrityayan"],
    ["প্রবীর ঘোষ", "Probir Ghosh"],
    ["হুমায়ুন আজাদ", "Humayun Azad"],
    ["জর্জ অরওয়েল", "George Orwell"],
    ["বার্ট্রান্ড রাসেল", "Bertrand Russell"],
    ["সায়ক আমান", "Sayak Aman"],
    ["সত্যজিৎ রায়", "Satyajit Ray"],
    ["আগাথা ক্রিস্টি", "Agatha Christie"],
    ["আর্থার কোনান ডয়েল", "Arthur Conan Doyle"],
    ["হারুকি মুরাকামি", "Haruki Murakami"],
    ["কেইগো হিগাশিনো", "Keigo Higashino"],
    ["লীলা মজুমদার", "Leela Majumdar"],
    ["প্রেমেন্দ্র মিত্র", "Premendra Mitra"],
    ["প্রচেত গুপ্ত", "Prachet Gupta"],
    ["অদ্রীশ বর্ধন", "Adrish Bardhan"],
    ["অভীক সরকার", "Abhik Sarkar"],
    ["অনীশ দাস অপু", "Anish Das Apu"],
    ["সুজন দেবনাথ", "Sujan Debnath"],
    ["সুপ্রতিম সরকার", "Supratim Sarkar"],
    ["প্রাঞ্জল মণ্ডল", "Pranjal Mandal"],
    ["কৌশিক মজুমদার", "Kaushik Majumdar"],
    ["অতুল সুর", "Atul Sur"],
    ["রাস্কিন বন্ড", "Ruskin Bond"],
    ["রবার্ট ব্লচ", "Robert Bloch"],
    ["রবার্ট গ্রিন", "Robert Greene"],
    ["রিটন খান", "Riton Khan"],
    ["ঋতুপর্ণ ঘোষ", "Rituparna Ghosh"],
    ["সুধাংশু রঞ্জন ঘোষ", "Sudhangshu Ranjan Ghosh"],
    ["স্টিফেন কিং", "Stephen King"],
    ["সুকান্ত ভট্টাচার্য", "Sukanta Bhattacharya"],
    ["দেবারতি মুখোপাধ্যায়", "Debarati Mukhopadhyay"],
    ["জহির রায়হান", "Zahir Raihan"],
    ["সৈয়দ মুস্তাফা সিরাজ", "Syed Mustafa Siraj"],
    ["মোহাম্মদ নাজিম উদ্দিন", "Mohammad Nazim Uddin"],
    ["ড্যান ব্রাউন", "Dan Brown"],
    ["উইলিয়াম শেকসপিয়র", "William Shakespeare"],
    ["ফিওদর দস্তয়েভস্কি", "Fyodor Dostoyevsky"],
    ["ফিওদর দস্তয়েভস্কি", "ফিয়োদর ডস্টয়ভস্কি"],
    ["আইজাক আসিমভ", "Isaac Asimov"],
    ["ভিক্টর হুগো", "Victor Hugo"],
    ["মেরি শেলি", "Mary Shelley"],
    ["এডগার অ্যালান পো", "Edgar Allan Poe"],
    ["জেমস প্যাটারসন", "James Patterson"],
    ["রবার্ট লুই স্টিভেনসন", "Robert Louis Stevenson"],
    ["স্তাঁদাল", "Stendhal"],
    ["সুফিয়া কামাল", "Sufia Kamal"],
    ["হার্জে", "Hergé"],
    ["জুল ভার্ন", "Jules Verne"],
    ["উইলবার স্মিথ", "Wilbur Smith"],
    ["কর্ণেই চুকোভস্কি", "Korney Chukovsky"],
    ["বিনয় ঘোষ", "Binoy Ghosh"],
    ["ইয়াকভ পেরেলমান", "Yakov Perelman"],
    ["আর্কাদি গাইদার", "Arkady Gaidar"],
    ["ক্লাইভ কাসলার", "Clive Cussler"],
    ["ক্ষিতীশ সরকার", "Khitish Sarkar"],
    ["অমরেন্দ্র চক্রবর্তী", "Amarendra Chakravorty"],
    ["নেলসন ম্যান্ডেলা", "Nelson Mandela"],
    ["ঝুম্পা লাহিড়ী", "Jhumpa Lahiri"],
    ["ডি. এইচ. লরেন্স", "D. H. Lawrence"],
    ["নেপোলিয়ন হিল", "Napoleon Hill"],
    ["জেমস ক্লিয়ার", "James Clear"],
    ["শিব খেরা", "Shiv Khera"],
    ["পার্ল এস বাক্", "Pearl S. Buck"],
    ["রবার্ট টি. কিয়োসাকি", "Robert T. Kiyosaki"],
    ["রাজা ভট্টাচার্য", "Raja Bhattacharya"],
    ["রাজর্ষি দাশ ভৌমিক", "Rajarshi Das Bhowmik"],
    ["ইরা লেভিন", "Ira Levin"],
    ["শাহাদুজ্জামান", "Shahaduz Zaman"],
    ["শামসুদ্দিন পেয়ারা", "Shamsuddin Peyara"],
    ["সরদার ফজলুল করিম", "Sardar Fazlul Karim"],
    ["তারাদাস বন্দ্যোপাধ্যায়", "Taradas Bandyopadhyay"],
    ["লেইল লোনডেস", "Leil Lowndes"],
    ["ইলমা বেহরোজ", "Ilma Behroz"],
    ["কায়কোবাদ মিলন", "Kaykobad Milon"],
    ["কাজী মোতাহার হোসেন", "Kazi Motahar Hosen"],
    ["অখিল নিয়োগী", "Akhil Niyogi"],
    ["অক্ষয়কুমার মৈত্রেয়", "Akshay Kumar Maitreya"],
    ["মিজানুর রহমান খান", "Mizanur Rahman Khan"],
    ["ওবায়েদ হক", "Obayed Haq"],
    ["অভিজিৎ রায়", "Avijit Roy"],
    ["ফ্রাঙ্কো পোলি", "Franco Poli"],
    ["চার্লস ডিকেন্স", "Charles Dickens"],
    ["অ্যান্টনি মাসকারেনহাস", "Anthony Mascarenhas"],
    ["অ্যান্টনি মাসকারেনহাস", "অ্যান্থনী মাসকারেনহাস"],
    ["লিও তলস্তয়", "Leo Tolstoy"],
    ["লিও তলস্তয়", "লেভ তলস্তয়"],
    ["পাওলো কোয়েলহো", "Paulo Coelho"],
    ["হেনরি রাইডার হ্যাগার্ড", "H. Rider Haggard"],
    ["হেনরি রাইডার হ্যাগার্ড", "Henry Rider Haggard"],
    ["নিকোলাই নোসভ", "Nikolai Nosov"],
    ["নিকোলাই নোসভ", "Nikolay Nosov"],
    ["সৈয়দ মুজতবা আলী", "Syed Mujtaba Ali"],
    ["সৈয়দ মুজতবা আলী", "সৈয়দ মুজতবা আলি"],
    ["সায়ন্তনী পূততুন্ড", "Sayantani Putatunda"],
    ["সায়ন্তনী পূততুন্ড", "সায়ন্তনী পুততুণ্ডু"],
    ["ফ্রাঞ্জ কাফকা", "Franz Kafka"],
    ["ফ্রাঞ্জ কাফকা", "ফ্রানজ কাফকা"],
    ["জেমস রোলিন্স", "James Rollins"],
    ["জেমস রোলিন্স", "জেমস রলিন্স"],
    ["জে. কে. রাউলিং", "J.K. Rowling"],
    ["শারমিন আহমেদ", "Sharmin Ahmed"],
    ["শিশির রহমান সানজিদা", "Shishir Rahman Sanjida"],
    ["শশী থারুর", "Shashi Tharoor"],
    ["উমেরা আহমেদ", "Umera Ahmed"],
    ["উম্মে হাসান বিনতে সালিম", "Umme Hasan binte Salim"],
    ["মনু", "Manu"],
    ["ঈশপ", "Aesop"],
    ["সরকার মুসা", "Sarkar Musa"],
    ["রাহাত খান", "Rahat Khan"],
    ["তারক আলি", "Tarak Ali"],
    ["তারেক শামসুর রেহমান", "Tarek Shamsur Rehman"],
    ["আলি দস্তি", "Ali Dashti"],
    ["মুহাম্মাদ ফারিস", "Mohammed Faris"],
    ["আহমদ ছফা", "Ahmed Sofa"],
    ["আহমদ ছফা", "আহমেদ ছফা"],
    ["সাদাত হোসাইন", "Sadat Hossain"],
    ["কাজী আনোয়ার হোসেন", "Kazi Anwar Hossain"],
    ["আরিফ আজাদ", "Arif Azad"],
    ["আনিসুল হক", "Anisul Hoque"],
    ["চেতন ভগত", "Chetan Bhagat"],
    ["চেতন ভগত", "chetan vagat"],
    ["কৃষণ চন্দর", "Krishan Chandar"],
    ["কাসেম বিন আবুবাকার", "Kasem Bin Abubakar"],
    ["কাসেম বিন আবুবাকার", "কাসেম বিন আবু বকর"],
    ["বিভূতিভূষণ বন্দ্যোপাধ্যায়", "Bibhutibhushan Bandyopadhyay"],
    ["বিভূতিভূষণ বন্দ্যোপাধ্যায়", "bibhuutibhuussnn bndyopaadhyaay'"],
    ["বুদ্ধদেব বসু", "Buddhadeb Basu"],
    ["আবুল হাশেম", "Abul Hashem"],
    ["হুমায়ূন আহমেদ", "হুমায়ুন আহমেদ"],
    ["হুমায়ূন আহমেদ", "humaay'uun aahmed"],
    ["হুমায়ুন আজাদ", "হুমায়ূন আজাদ"],
    ["তারাশঙ্কর বন্দ্যোপাধ্যায়", "তারাশংকর বন্দ্যোপাধ্যায়"],
    ["জীবনানন্দ দাশ", "জীবনানন্দ দাস"],
    ["শংকর", "শঙ্কর"],
    ["ডেল কার্নেগি", "ডেল কার্নেগী"],
    ["ইবনে কাসীর", "ইবনে কাসির"],
    ["কাজী মাহবুব হোসেন", "কাজি মাহবুব হোসেন"],
    ["গোলাম মাওলা নঈম", "গোলাম মওলা নঈম"],
    ["গোলাম মাওলা নঈম", "গোলাম মাওলা নাঈম"],
    ["গোলাম মাওলা নঈম", "গোমাল মওলা নঈম"],
    ["নাসিম হেযাজী", "নাসিম হেজাজী"],
    ["নাসিম হেযাজী", "নসীম হিজাজী"],
    ["নাসিম হেযাজী", "নসীম হিজাযী"],
    ["মুহাম্মদ আতীক উল্লাহ", "মুহাম্মদ আতিক উল্লাহ"],
    ["মুহাম্মদ আতীক উল্লাহ", "মুহাম্মদ আতীকুল্লাহ"],
    ["মুহাম্মদ আতীক উল্লাহ", "মুহাম্মাদ আতীক উল্লাহ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "মুহাম্মদ সালেহ আল মুনাজ্জিদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "মুহাম্মদ সালেহ আল মুনাজ্জেদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "মুহাম্মাদ সালেহ আল-মুনাজ্জিদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "মুহাম্মদ ছালেহ আল-মুনাজ্জিদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "মুহাম্মাদ ছালেহ আল-মুনাজ্জিদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "মুহাম্মদ বিন সালেহ আল-মুনাজ্জিদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "মুহাম্মাদ ইবন সালেহ আল-মুনাজ্জিদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "সালিহ আল মুনাজ্জিদ"],
    ["মুহাম্মদ সালেহ আল-মুনাজ্জিদ", "সালেহ আল-মুনাজ্জিদ"],
    ["মুহাম্মাদ তাকী উসমানী", "মুফতি মুহাম্মদ তাকী উসমানী"],
    ["মুহাম্মাদ তাকী উসমানী", "মুফতী মুহাম্মদ তাকী উসমানী"],
    ["মুহাম্মাদ তাকী উসমানী", "মুফতী মুহাম্মাদ তাকী উসমানী"],
    ["মুহাম্মাদ তাকী উসমানী", "মুহম্মদ তকী উসমানী"],
    ["মুহাম্মাদ তাকী উসমানী", "তকী উসমানী"],
    ["মুহাম্মাদ তাকী উসমানী", "তাকি উসমানি"],
    ["মুহাম্মাদ আবদুর রহীম", "মুহাম্মদ আবদুর রহিম"],
    ["মুহাম্মাদ আবদুর রহীম", "মুহাম্মদ আবদুর রহীম"],
    ["মুহাম্মাদ আবদুর রহীম", "মওলানা মুহাম্মদ আবদুর রহীম"],
    ["মুহাম্মাদ আবদুর রহীম", "মাওলানা মুহাম্মদ আব্দুর রহীম"],
    ["মুহাম্মাদ ইবন আব্দুল ওয়াহহাব", "মুহাম্মদ বিন আব্দুল ওয়াহহাব"],
    ["মুহাম্মদ বিন আব্দুর রহমান আরিফী", "মুহাম্মাদ বিন আব্দুর রহমান আরীফী"],
    ["মুহাম্মদ আবদুল আলীম", "মুহাম্মাদ আব্দুল আলিম"],
    ["মুহাম্মদ আসাদ", "মোহাম্মাদ আসাদ"],
    ["আবদুল হামীদ ফাইযী আল মাদানী", "আব্দুল হামীদ ফাইযী আল মাদানী"],
    ["আবদুল্লাহ আযযাম", "আব্দুল্লাহ আযযাম"],
    ["আবদুল্লাহ আল মুতি", "আবদুল্লাহ আল-মুতী"],
    ["আব্দুল্লাহ মাহমুদ নজীব", "আবদুল্লাহ মাহমুদ নজীব"],
    ["আব্দুল্লাহ শাহেদ আল-মাদানী", "আবদুল্লাহ শাহেদ আল-মাদানী"],
    ["আবদুল্লাহ শহীদ আবদুর রহমান", "আব্দুল্লাহ শহীদ আব্দুর রহমান"],
    ["আসাদ বিন হাফিজ", "আসাদ বিন হাফিয"],
    ["এ পি জে আবদুল কালাম", "এ. পি. জে. আব্দুল কালাম"],
    ["এপিক্টেটাস", "এপিকটেটাস"],
    ["এস. এম. ইমামউদ্দিন", "এস. এম. ইমামুদ্দিন"],
    ["হিমাদ্রিকিশোর দাশগুপ্ত", "হিমাদ্রী কিশোর দাশগুপ্ত"],
    ["জাকারিয়া মাসুদ", "জাকারিয়া মাসূদ"],
    ["জুলফিকার আহমদ নকশেবন্দী", "যুলফিকার আহমদ নকশবন্দী"],
    ["মুসা আল হাফিজ", "মূসা আল হাফিজ"],
    ["রাগিব সারজানি", "রাগিব সিরাজানি"],
    ["রাগিব সারজানি", "ড. রাগিব সারজানী"],
    ["রাগিব সারজানি", "ড. রাগিব সিরজানি"],
    ["সাইয়েদ আবুল আ'লা মওদূদী", "সাইয়েদ আবুল আ'লা মওদুদী"],
    ["তানজীল আরেফীন আদনান", "তানজিল আরেফীন আদনান"],
    ["তীর্থপ্রতিম দাশ", "তীর্থপ্রতিম দাস"],
    ["ইসমাইল রেহান", "ইসমাঈল রেহান"],
    ["সম্মানন্দ", "সম্মাননদ"],
    ["শেখ আব্দুল হাকিম", "শেখ আবদুল হাকিম"],
    ["খালিদ আর-রাশিদ", "খালেদ আর-রাশেদ"],
    ["হাফেজ মুনির উদ্দীন আহমদ", "হাফিজ মুনির উদ্দিন আহমেদ"],
    ["দীপারুণ ভট্টাচার্য", "দীপরুণ ভট্টাচার্য"],
    ["পাঁচকড়ি দে", "পাঁচকড়ী দে"],
    ["ম্যাক্সিম গোর্কি", "ম্যাক্সিম গোর্কী"],
    ["ম্যাক্সিম গোর্কি", "Maxim Gorky"],
    ["এনায়েতুল্লাহ আলতামাশ", "এনায়েতুল্লাহ আলতামাস"],
    ["এনায়েতুল্লাহ আলতামাশ", "Inayatullah Altamash"],
    ["নিকোলো মেকিয়াভেলি", "নিকোলাই মেকিয়াভেলি"],
    ["আবুল মনসুর আহমদ", "আবুল মনসুর আহমেদ"],
    ["কিশোর ভারতী", "Kishore Bharati"],
    ["উনিশ কুড়ি", "ঊনিশ কুড়ি"],
    ["আব্দুল্লাহ ইবনে মাহমুদ", "Abdullah ibn Mahmud"],
    ["ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর", "ড. খন্দকার আব্দুল্লাহ জাহাঙ্গীর"],
    ["ডা. আলি মুহাম্মদ সাল্লাবি", "ড. আলি মুহাম্মদ সাল্লাবি"],
    ["মুফতি সাঈদ আহমাদ পালনপুরী", "মুফতী সাঈদ আহমাদ পালনপুরী"],
    ["মুফতি তারেকুজ্জামান", "মুফতী তারেকুজ্জামান"],
    ["মহিউদ্দিন আহমদ", "Mohiuddin Ahmed"],
    ["মহিউদ্দিন খান", "মুহিউদ্দীন খান"],
    ["মহিউদ্দিন মোহাম্মদ", "Mohiuddin Mohammad"],
    ["Abubakar Muhammad Zakaria", "Dr. Abubakar Md. Zakaria"],
    ["ওমর খৈয়াম", "ওমর খৈয়াম"],
    ["বাপ্পাদিত্য চট্টোপাধ্যায়", "বাপ্পাদিত্য চট্টোপাধ্যায়"],
    ["মাসুদ আনোয়ার", "মাসুদ আনোয়ার"],
    ["এম. জে. বাবু", "এম জে বাবু"],
    ["ত্রিদিবকুমার চট্টোপাধ্যায়", "ত্রিদিব কুমার চট্টোপাধ্যায়"],
    ["উত্তমকুমার চট্টোপাধ্যায়", "উত্তম কুমার চট্টোপাধ্যায়"],
    ["প্রফুল্লচন্দ্র রায়", "প্রফুল্ল চন্দ্র রায়"],
    ["উজ্জ্বলকুমার দাস", "উজ্জ্বল কুমার দাস"]
  ];
  // Build the search shards from the same already-public catalogue response.
  // The book-page index and sitemap formats and their slugs are unchanged.
  const search = buildSearchShards(rows, AUTHOR_PAIRS);
  // Never deploy an empty search index over a working one. If the
  // catalogue rows cannot be indexed (for example guest answers lost
  // their file links), fail into the live-shard fallback below.
  if (search.count < 1000)
    throw new Error(`search index too small: ${search.count} of ${rows.length}`);
  const searchDir = "search-index";
  mkdirSync(searchDir, { recursive: true });
  let writtenShards = 0;
  const generated = Date.now();
  search.shards.forEach((records, bucket) => {
    // Split at record boundaries. Part zero advertises how many siblings
    // to fetch. A hot author prefix must never become an empty bucket.
    const parts = [[]];
    let bytes = 128;
    for (const record of records) {
      const size = Buffer.byteLength(JSON.stringify(record)) + 1;
      if (size + 128 > MAX_SHARD_BYTES) throw new Error("Search record too large");
      if (bytes + size > MAX_SHARD_BYTES) { parts.push([]); bytes = 128; }
      parts.at(-1).push(record);
      bytes += size;
    }
    parts.forEach((rows, i) => {
      const key = i ? bucket + "-" + i : bucket;
      writeFileSync(searchDir + "/" + key + ".json",
        JSON.stringify({v: SEARCH_INDEX_VERSION, generated, parts: parts.length, total: search.count, rows}));
      writtenShards++;
    });
  });
  console.log(`Generated ${writtenShards} search shards from ${search.count} catalogue files`);

  const normAuthorKey = s => String(s || "").normalize("NFC").replace(/\./g, "").replace(/\s+/g, "").trim().toLowerCase();
  const AUTHOR_DISPLAY = new Map();
  for (const [bn, lat] of AUTHOR_PAIRS) {
    const key = normAuthorKey(bn);
    AUTHOR_DISPLAY.set(key, bn);
    AUTHOR_DISPLAY.set(normAuthorKey(lat), bn);
  }
  const canonicalAuthor = a => AUTHOR_DISPLAY.get(normAuthorKey(a)) || String(a || "").normalize("NFC");
  const isVolumeSeg = s => /^(খণ্ড|খন্ড|পর্ব|ভাগ|Part|Vol\.?|Volume)([\s,–\-]|$)/i.test(String(s || "").trim()) && /[০-৯0-9IVX]/.test(s);

  // Merge formats of the same book (title + author), skip non-book files.
  const books = new Map();
  for (const r of rows) {
    const m = String(r.name || "").match(/^(.*)\.(pdf|epub|mobi)$/i);
    if (!m) continue;
    const parts = String(r.folder || "").split("/").filter(Boolean);
    const author = canonicalAuthor((parts[parts.length - 1] === "EPUB" ? parts[parts.length - 2] : parts[parts.length - 1]) || "");
    const genre = parts[2] || "";
    const lang = langMap[parts[0]] || "bn";
    let title = m[1].trim();
    const yearM = title.match(/\(([০-৯0-9]{4})\)\s*$/);
    const year = yearM ? yearM[1] : "";
    if (yearM) title = title.slice(0, yearM.index).trim();
    if (author && title.endsWith(`- ${author}`)) title = title.slice(0, -author.length - 2).trim();
    else if (title.includes(" - ")) {
      // Drop a trailing volume marker first ("Title - Author - খণ্ড ১"),
      // then the author segment, so the page title is just the title.
      const tSegs = title.split(" - ");
      while (tSegs.length > 1 && isVolumeSeg(tSegs[tSegs.length - 1])) tSegs.pop();
      title = (tSegs.length > 1 ? tSegs.slice(0, -1).join(" - ").trim() : tSegs.join(" - ").trim()) || title;
    }
    if (!title) continue;
    const key = `${title.normalize("NFC").toLowerCase()}|${author.toLowerCase()}`;
    const fmt = m[2].toUpperCase();
    if (books.has(key)) { books.get(key).formats.add(fmt); continue; }
    books.set(key, { title, author, genre, lang, year, formats: new Set([fmt]) });
  }

  // Slugs: keep Bengali/unicode letters, dedupe with numeric suffix.
  const slugify = s => s.toLowerCase().normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "book";
  const used = new Set();
  const list = [...books.values()].sort((a, b) => a.title.localeCompare(b.title, "bn"));
  for (const b of list) {
    let slug = slugify(b.author ? `${b.title}-${b.author}` : b.title);
    if (used.has(slug)) { let i = 2; while (used.has(`${slug}-${i}`)) i++; slug = `${slug}-${i}`; }
    used.add(slug); b.slug = slug;
  }

  // Partition the index for the dynamic book-page Function. Array rows keep
  // the file small: [slug, title, author, genre, lang, year, formats].
  // Display fields are trimmed; slug/title/author derivation above is
  // unchanged from the static generator, so old /book/<slug>/ links match.
  const index = {
    v: 1,
    generated: new Date().toISOString(),
    count: list.length,
    books: list.map(b => [
      b.slug,
      b.title,
      String(b.author || "").trim(),
      String(b.genre || "").trim(),
      b.lang,
      b.year || "",
      [...b.formats].join(", ")
    ])
  };
  mkdirSync("book-index", { recursive: true });
  const buckets = Array.from({length: BOOK_BUCKETS}, () => []);
  for (const row of index.books) buckets[bookBucket(row[0])].push(row);
  buckets.forEach((books, i) => writeFileSync("book-index/" + i + ".json", JSON.stringify(books)));
  writeFileSync("book-index.json", JSON.stringify({
    v: 2, generated: index.generated, count: index.count, buckets: BOOK_BUCKETS
  }));

  // Sitemap index + chunks. Order matters for crawl priority on a new
  // site: homepage, shop and saleable shop books first, then Bengali
  // book pages, English, then other languages. (Alphabetical order put
  // Arabic/numbered bulk titles in the first chunks Google fetched.)
  let shopUrls = [];
  try {
    const shopRes = await fetch(`${SITE}/api/shop/availability`);
    if (shopRes.ok) {
      const shop = await shopRes.json();
      const items = Array.isArray(shop.items) ? shop.items : [];
      shopUrls = [...new Set(items.map(i => i && i.slug).filter(Boolean))]
        .map(slug => `${SITE}/shop/${encodeURIComponent(slug)}/`);
    }
  } catch (e) { console.error("Shop sitemap urls skipped:", e.message); }
  const langRank = { bn: 0, en: 1 };
  const sitemapBooks = [...list].sort((a, b) =>
    (langRank[a.lang] ?? 2) - (langRank[b.lang] ?? 2) ||
    a.title.localeCompare(b.title, "bn"));
  const urls = [`${SITE}/`, `${SITE}/shop/`, ...shopUrls,
    ...sitemapBooks.map(b => `${SITE}/book/${encodeURIComponent(b.slug)}/`)];
  const chunks = [];
  for (let i = 0; i < urls.length; i += CHUNK) chunks.push(urls.slice(i, i + CHUNK));
  chunks.forEach((c, i) => {
    const sm = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      c.map(u => `  <url><loc>${u}</loc></url>`).join("\n") + `\n</urlset>\n`;
    writeFileSync(`sitemap-${i + 1}.xml`, sm);
  });
  const idx = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    chunks.map((_, i) => `  <sitemap><loc>${SITE}/sitemap-${i + 1}.xml</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod></sitemap>`).join("\n") +
    `\n</sitemapindex>\n`;
  writeFileSync("sitemap.xml", idx);
  console.log(`Generated dynamic book index: ${list.length} books in ${BOOK_BUCKETS} buckets (0 per-book HTML files), ${urls.length} sitemap urls, ${chunks.length} sitemap chunks, ${chunks.length + 2 + BOOK_BUCKETS + writtenShards} generated files total`);
} catch (e) {
  console.error("Book index generation failed, trying live index fallback:", e.message);
  try {
    const metaRes = await fetch(`${SITE}/book-index.json`);
    if (!metaRes.ok) throw new Error(`live book-index HTTP ${metaRes.status}`);
    const meta = await metaRes.json();
    const buckets = Number(meta.buckets) || BOOK_BUCKETS;
    mkdirSync("book-index", { recursive: true });
    for (let i = 0; i < buckets; i++) {
      const r = await fetch(`${SITE}/book-index/${i}.json`);
      if (!r.ok) throw new Error(`live bucket ${i} HTTP ${r.status}`);
      writeFileSync("book-index/" + i + ".json", await r.text());
    }
    writeFileSync("book-index.json", JSON.stringify(meta));
    // Keep fast search and suggestions working on a fallback deploy.
    mkdirSync("search-index", { recursive: true });
    const copyShard = async (name) => {
      const r = await fetch(`${SITE}/search-index/${name}.json`);
      if (!r.ok) throw new Error(`live search shard ${name} HTTP ${r.status}`);
      const text = await r.text();
      const data = JSON.parse(text); // the SPA fallback answers HTML for a missing file
      writeFileSync(`search-index/${name}.json`, text);
      return Number(data.parts) || 1;
    };
    let reusedRows = 0;
    const countShard = async (name) => {
      const parts = await copyShard(name);
      return parts;
    };
    try {
      for (let b = 0; b < SEARCH_SHARDS; b++) {
        const parts = await countShard(b);
        for (let p = 1; p < parts; p++) await copyShard(`${b}-${p}`);
      }
      // copyShard validated JSON; count rows from the written files is
      // skipped here, the total check below reads shard 0 metadata.
      const first = JSON.parse(await (await fetch(`${SITE}/search-index/0.json`)).text());
      reusedRows = Number(first.total) || 0;
      if (!reusedRows) throw new Error("live search index is empty");
    } catch (e3) {
      console.error("Search shards not reused:", e3.message);
      throw e3;
    }
    // Copy the sitemap index AND every chunk it lists. Copying only the
    // index deployed a sitemap pointing at missing chunk files, which
    // Search Console reported as "Couldn't fetch".
    const sm = await fetch(`${SITE}/sitemap.xml`);
    if (!sm.ok) throw new Error(`live sitemap HTTP ${sm.status}`);
    const smText = await sm.text();
    writeFileSync("sitemap.xml", smText);
    const chunkNames = [...smText.matchAll(/sitemap-(\d+)\.xml/g)].map(m => `sitemap-${m[1]}.xml`);
    for (const name of [...new Set(chunkNames)]) {
      const r = await fetch(`${SITE}/${name}`);
      if (!r.ok) throw new Error(`live ${name} HTTP ${r.status}`);
      writeFileSync(name, await r.text());
    }
    console.log(`Fallback: reused sitemap index + ${new Set(chunkNames).size} chunks`);
    console.log(`Fallback: reused live book index (${meta.count || "?"} books), deploy continues`);
  } catch (e2) {
    console.error("Book index generation FAILED and fallback failed:", e2.message);
    process.exit(1);
  }
}
