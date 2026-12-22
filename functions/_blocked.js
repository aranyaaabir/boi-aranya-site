// Boi Aranya — server-side download-block enforcement (2026-12-12).
// The admin dashboard's download-off state (individual books, author
// rules, category rules, block-all) used to be enforced only in the
// frontend by hiding the download button, so adding &dl=1 to a
// reading link still downloaded a blocked book. functions/api/book.js
// now asks isDownloadBlocked() before serving any dl=1 request.
//
// Reading requests never call this module's network code: the check
// runs only when dl is present, so reading speed and behaviour are
// untouched. Block state is cached in the isolate for 60 seconds;
// the catalogue metadata map (token -> name/folder, needed only for
// author/category rules) for 30 minutes. If the accounts backend is
// unreachable, the last known state is used; if no state was ever
// fetched, downloads fail open exactly as before this change, and
// nothing here can throw into the book route.

const ACCOUNTS_ENDPOINT =
  "https://script.google.com/macros/s/AKfycbwf7pVMZtH28fJVnLMTJXgKTp1t0uYx9Hdq0h7Ye0EUL8WxrR-20L_ulW9UzFf7xST6MQ/exec";

// --- Author/category derivation, mirrored from index.html so a rule
// blocks exactly the same books server-side as it does in the UI. ---
const NON_WRITER = ["উপন্যাস","ছোটগল্প","কবিতা","গোয়েন্দা","গোয়েন্দা ও থ্রিলার","শিশু ও কিশোর","জীবনী","প্রবন্ধ ও নন-ফিকশন","নন-ফিকশন","আত্মউন্নয়ন","ইতিহাস","ধর্ম","Islamic","Novel","Short Story","Poetry","Mystery & Thriller","Children & Young Adult","Biography","Non-fiction","Self-development","History","Religion","IELTS","BCS","EPUB","Others","সংকলন","সিরিজ","কাগজপত্র"];

function normName(s) {
  return String(s || "").normalize("NFC").replace(/\./g, "").replace(/\s+/g, "").trim().toLowerCase();
}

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
  // --- Added by the 2026-12-11 catalog audit (live /api/all, 6,519 rows).
  // Same writer under two spellings: Bengali/Latin pairs first, then
  // Bengali-only spelling variants. One row per variant; several rows
  // may share the same canonical (first) spelling. Keep in sync with
  // scripts/generate-book-pages.mjs.
  // Bengali / Latin spellings of one writer:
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
  ["লিও তলস্তয়", "Leo Tolstoy"],
  ["পাওলো কোয়েলহো", "Paulo Coelho"],
  ["হেনরি রাইডার হ্যাগার্ড", "H. Rider Haggard"],
  ["হেনরি রাইডার হ্যাগার্ড", "Henry Rider Haggard"],
  ["নিকোলাই নোসভ", "Nikolai Nosov"],
  ["নিকোলাই নোসভ", "Nikolay Nosov"],
  ["সৈয়দ মুজতবা আলী", "Syed Mujtaba Ali"],
  ["সায়ন্তনী পূততুন্ড", "Sayantani Putatunda"],
  ["ফ্রাঞ্জ কাফকা", "Franz Kafka"],
  ["জেমস রোলিন্স", "James Rollins"],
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
  ["সাদাত হোসাইন", "Sadat Hossain"],
  ["কাজী আনোয়ার হোসেন", "Kazi Anwar Hossain"],
  ["আরিফ আজাদ", "Arif Azad"],
  ["আনিসুল হক", "Anisul Hoque"],
  ["চেতন ভগত", "Chetan Bhagat"],
  ["চেতন ভগত", "chetan vagat"],
  ["কৃষণ চন্দর", "Krishan Chandar"],
  ["কাসেম বিন আবুবাকার", "Kasem Bin Abubakar"],
  ["বিভূতিভূষণ বন্দ্যোপাধ্যায়", "Bibhutibhushan Bandyopadhyay"],
  ["বিভূতিভূষণ বন্দ্যোপাধ্যায়", "bibhuutibhuussnn bndyopaadhyaay'"],
  ["বুদ্ধদেব বসু", "Buddhadeb Basu"],
  ["আবুল হাশেম", "Abul Hashem"],
  ["হুমায়ূন আহমেদ", "humaay'uun aahmed"],
  ["ম্যাক্সিম গোর্কি", "Maxim Gorky"],
  ["এনায়েতুল্লাহ আলতামাশ", "Inayatullah Altamash"],
  ["কিশোর ভারতী", "Kishore Bharati"],
  ["আব্দুল্লাহ ইবনে মাহমুদ", "Abdullah ibn Mahmud"],
  ["মহিউদ্দিন আহমদ", "Mohiuddin Ahmed"],
  ["মহিউদ্দিন মোহাম্মদ", "Mohiuddin Mohammad"],
  ["Abubakar Muhammad Zakaria", "Dr. Abubakar Md. Zakaria"],
  ["ওমর খৈয়াম", "ওমর খৈয়াম"],
  ["বাপ্পাদিত্য চট্টোপাধ্যায়", "বাপ্পাদিত্য চট্টোপাধ্যায়"],
  ["মাসুদ আনোয়ার", "মাসুদ আনোয়ার"],
  ["এম. জে. বাবু", "এম জে বাবু"],
  ["ত্রিদিবকুমার চট্টোপাধ্যায়", "ত্রিদিব কুমার চট্টোপাধ্যায়"],
  ["উত্তমকুমার চট্টোপাধ্যায়", "উত্তম কুমার চট্টোপাধ্যায়"],
  ["প্রফুল্লচন্দ্র রায়", "প্রফুল্ল চন্দ্র রায়"],
  ["উজ্জ্বলকুমার দাস", "উজ্জ্বল কুমার দাস"],
  // Bengali-only spelling variants of one writer:
  ["ফিওদর দস্তয়েভস্কি", "ফিয়োদর ডস্টয়ভস্কি"],
  ["অ্যান্টনি মাসকারেনহাস", "অ্যান্থনী মাসকারেনহাস"],
  ["লিও তলস্তয়", "লেভ তলস্তয়"],
  ["সৈয়দ মুজতবা আলী", "সৈয়দ মুজতবা আলি"],
  ["সায়ন্তনী পূততুন্ড", "সায়ন্তনী পুততুণ্ডু"],
  ["ফ্রাঞ্জ কাফকা", "ফ্রানজ কাফকা"],
  ["জেমস রোলিন্স", "জেমস রলিন্স"],
  ["আহমদ ছফা", "আহমেদ ছফা"],
  ["কাসেম বিন আবুবাকার", "কাসেম বিন আবু বকর"],
  ["হুমায়ূন আহমেদ", "হুমায়ুন আহমেদ"],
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
  ["এনায়েতুল্লাহ আলতামাশ", "এনায়েতুল্লাহ আলতামাস"],
  ["নিকোলো মেকিয়াভেলি", "নিকোলাই মেকিয়াভেলি"],
  ["আবুল মনসুর আহমদ", "আবুল মনসুর আহমেদ"],
  ["উনিশ কুড়ি", "ঊনিশ কুড়ি"],
  ["ড. খোন্দকার আব্দুল্লাহ জাহাঙ্গীর", "ড. খন্দকার আব্দুল্লাহ জাহাঙ্গীর"],
  ["ডা. আলি মুহাম্মদ সাল্লাবি", "ড. আলি মুহাম্মদ সাল্লাবি"],
  ["মুফতি সাঈদ আহমাদ পালনপুরী", "মুফতী সাঈদ আহমাদ পালনপুরী"],
  ["মুফতি তারেকুজ্জামান", "মুফতী তারেকুজ্জামান"],
  ["মহিউদ্দিন খান", "মুহিউদ্দীন খান"],
];

const AUTHOR_ALIASES = {};
AUTHOR_PAIRS.forEach(function (p) {
  const key = normName(p[0]);
  AUTHOR_ALIASES[key] = key;
  AUTHOR_ALIASES[normName(p[1])] = key;
});

function authorKey(name) {
  const k = normName(name);
  if (!k) return "";
  return AUTHOR_ALIASES[k] || k;
}

function isVolumeSeg(s) {
  s = String(s || "").trim();
  if (!/^(খণ্ড|খন্ড|পর্ব|ভাগ|Part|Vol\.?|Volume)([\s,–\-]|$)/i.test(s)) return false;
  return /[০-৯0-9IVX]/.test(s);
}

function parseFileAuthor(name) {
  const n = String(name || "").replace(/\.[a-zA-Z0-9]+$/, "").replace(/_/g, " ");
  const segs = n.split(/\s[-–]\s/);
  while (segs.length > 1 && isVolumeSeg(segs[segs.length - 1])) segs.pop();
  if (segs.length < 2) return "";
  const a = segs[segs.length - 1].replace(/\([০-৯0-9]{4}\)\s*$/, "").replace(/\s+boimate\s+com\s*$/i, "").trim();
  if (!a || a.length > 60 || NON_WRITER.indexOf(a) !== -1) return "";
  return a;
}

function folderWriter(folder) {
  if (!folder) return "";
  const segs = String(folder).split("/");
  let cand = "";
  if (segs.length >= 4) cand = segs[3];
  else if (segs.length === 3) cand = segs[2];
  else return "";
  cand = (cand || "").trim();
  if (!cand || NON_WRITER.indexOf(cand) !== -1) return "";
  const parts = cand.split(/\s[-–]\s/);
  while (parts.length > 1 && isVolumeSeg(parts[parts.length - 1])) parts.pop();
  if (parts.length > 1) return parts[parts.length - 1].replace(/\([০-৯0-9]{4}\)\s*$/, "").trim();
  return cand;
}

function authorOf(r) {
  if (!r) return "";
  return parseFileAuthor(r.name) || folderWriter(r.folder);
}

function categoryOf(r) {
  if (!r || !r.folder) return "";
  const segs = String(r.folder).split("/");
  if (segs.length < 4) return "";
  const c = (segs[2] || "").trim();
  return NON_WRITER.indexOf(c) !== -1 ? c : "";
}

// --- Cached lookups -------------------------------------------------
let blockedCache = { at: 0, data: null };
let blockedInFlight = null;
let metaCache = { at: 0, map: null };
const BLOCKED_EDGE_KEY = "https://boi-aranya.pages.dev/__blocked_state_cache__";

function blockedDataFromJson(j) {
  if (!j || !j.ok || !Array.isArray(j.blocked)) return null;
  return {
    blocked: new Set(j.blocked.filter(Boolean)),
    rules: (Array.isArray(j.rules) ? j.rules : []).filter(
      (x) => x && (x.type === "author" || x.type === "category" || x.type === "all"))
  };
}

// Reader range requests call this on every 64KB chunk. The old code
// awaited a 2-3s Apps Script round trip whenever a fresh Worker
// isolate handled a chunk, so big PDFs appeared stuck on mobile.
// Now: isolate cache 10 min, shared edge cache 10 min, one in-flight
// refresh shared by concurrent chunks, and a hard 900ms timeout so a
// slow backend can never stall reading (last known state wins).
async function fetchBlockedState() {
  const now = Date.now();
  if (blockedCache.data && now - blockedCache.at < 600000) return blockedCache.data;
  if (blockedInFlight) return blockedInFlight;
  blockedInFlight = (async () => {
    try {
      const hit = await caches.default.match(BLOCKED_EDGE_KEY);
      if (hit) {
        const data = blockedDataFromJson(await hit.json());
        if (data) { blockedCache = { at: Date.now(), data }; return data; }
      }
    } catch (e) {}
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 900);
    try {
      const up = await fetch(ACCOUNTS_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "getBlocked" }),
        redirect: "follow",
        signal: ctl.signal
      });
      const j = await up.json();
      const data = blockedDataFromJson(j);
      if (data) {
        blockedCache = { at: Date.now(), data };
        try {
          await caches.default.put(BLOCKED_EDGE_KEY, new Response(
            JSON.stringify(j),
            { headers: { "Content-Type": "application/json",
                         "Cache-Control": "public, max-age=600" } }));
        } catch (e) {}
        return data;
      }
    } catch (e) {}
    finally { clearTimeout(timer); }
    return blockedCache.data;
  })();
  try { return await blockedInFlight; }
  finally { blockedInFlight = null; }
}

function tokenFromUrl(u) {
  const m = /[?&]t=([^&]+)/.exec(u || "");
  if (!m) return "";
  try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
}

async function fetchMetaMap(origin) {
  const now = Date.now();
  if (metaCache.map && now - metaCache.at < 1800000) return metaCache.map;
  try {
    const up = await fetch(origin + "/api/all", { redirect: "follow" });
    const data = await up.json();
    if (data && Array.isArray(data.results) && data.results.length) {
      const map = new Map();
      for (const r of data.results) {
        const tk = tokenFromUrl(r && r.read) || tokenFromUrl(r && r.dl);
        if (tk) map.set(tk, { name: r.name || "", folder: r.folder || "" });
      }
      if (map.size) {
        metaCache = { at: now, map };
        return map;
      }
    }
  } catch (e) {}
  return metaCache.map;
}

// True only when an active admin download-block covers this book.
// Never throws.
export async function isDownloadBlocked(opts) {
  try {
    const token = (opts && opts.token) || "";
    const state = await fetchBlockedState();
    if (!state) return false;
    if (token && state.blocked.has(token)) return true;
    if (!state.rules.length) return false;
    for (const ru of state.rules) {
      if (ru.type === "all") return true;
    }
    const map = await fetchMetaMap((opts && opts.origin) || "");
    const rec = (map && token) ? map.get(token) : null;
    // Name from the catalogue record when known; the request's name
    // parameter is only a fallback for books not yet in the catalogue
    // (it can only add a block, never remove one the record gives).
    const author = rec ? authorOf(rec) : parseFileAuthor(opts && opts.name);
    const category = rec ? categoryOf(rec) : "";
    for (const ru of state.rules) {
      if (ru.type === "author" && author && authorKey(author) === authorKey(ru.value)) return true;
      if (ru.type === "category" && category && category === ru.value) return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}
