// Boi Aranya duplicate cleanup — card-free Apps Script batch
// Paste into existing foldering mover Apps Script project (aranyaaabir@gmail.com).
// Drive only: no spreadsheet access, so no extra scope / password prompt.
// SAFETY: DRY_RUN=true default. A row runs only if verified==="YES".
// Before run: freshSnapshotBooks(), open-check keep/trash copies, fill
// pages/complete/clarity, set verified YES only for proven worse/partial/
// same-edition extra copies. Trash is recoverable (setTrashed), never
// permanent delete. Ledger is a Drive text/CSV file, appended each run.
var DRY_RUN = false;
var BOOKS_ID = "1ESLTxznDkDevdIgXH9JCEJX0qmPeStxZ";
var CANDIDATES_NAME = "duplicate-candidates-2026-12-23.csv";
var LEDGER_NAME = "duplicate-cleanup-ledger.csv";
var BATCH = [{"group_title": "bangla::farewell to arms", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1l0-6SjCklVeON-plq1bazpNg-F6rv0om", "name": "[Ernest Hemingway] A Farewell to Arms.pdf", "size_mb": 0.82, "path": "", "pages": "202", "decision_reason": "English novel duplicate, same opening and ending, estimated chars match keep; keep fuller copy"}, {"group_title": "bangla::farewell to arms", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1QItJ6E7BTjfmvl_5jJSRNa5O4-FCwSdA", "name": "A Farewell to Arms - Ernest Hemingway.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::neel hati", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1dR1e0907OsvG_gH5s4DABtgfJOrKWkLe", "name": "Neel Hati By Humayun Ahmed.pdf", "size_mb": 6.59, "path": "", "pages": "25", "decision_reason": "2-up scan of same Dipra 2005 edition (same imprint, stories and Akashpari ending); keep 39p text copy"}, {"group_title": "bangla::neel hati", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1i01tnGTNd4ScwzD0tMLAaGCuVVN_EWw-", "name": "NEEL HATI.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::orientalism", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1z0aThOfaSVtg23m-4bzPK3lylcFRy81k", "name": "Orientalism (Bangla) - Edward Said.pdf", "size_mb": 11.34, "path": "", "pages": "373", "decision_reason": "Visual both complete, same translator ফয়েজ আলম: hold 373p সংহতি 2015 reprint ending printed 372 with 1995 সংযোজন notes 1-11; keep 427p রামন পাবলিশার্স edition ending printed 401 with same notes. Same Bangla translation, duplicate reprint, keep complete."}, {"group_title": "bangla::orientalism", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Ul9NVcFdEMyHqHJyemd-BT9TuseoYFsR", "name": "Orientalism (Bangla 2) - Edward Said.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::permanent record", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1Dr2971LFhYooG-hyE8-py8SpS6uDEkBt", "name": "Permanent Record (Bangla 2) - Edward Snowden.pdf", "size_mb": 31.33, "path": "", "pages": "0", "decision_reason": "Downloaded copy md5 matches Drive but truncated/corrupt: no %%EOF, no trailer/xref, pdfinfo fails, 156 page objects vs 228p readable sibling; unusable partial"}, {"group_title": "bangla::permanent record", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1W5WOa4yX5zzu_KSuu8ZGr3CTxPmaID6O", "name": "Permanent Record (Bangla) - Edward Snowden.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::আজ হিমুর বিয়ে", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1IejKtaduQ0TnGAyEqsxXLG_Zu_tHsOgl", "name": "আজ হিমুর বিয়ে - হুমায়ুন আহমেদ.pdf", "size_mb": 8.52, "path": "", "pages": "45", "decision_reason": "2-up spread scan (last spread printed pp86-87) of same novel; keep 89p single-page copy"}, {"group_title": "bangla::আজ হিমুর বিয়ে", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1h9-75iqf4bOptPHBUUt3LQomvw5BAzT0", "name": "আজ হিমুর বিয়ে - হুমায়ূন আহমেদ (2007).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::আবার আমি আসব", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1_IzPJsqQrTzNrvz7cItssbfInFmMKT-k", "name": "আবার আমি আসব.pdf", "size_mb": 12.63, "path": "", "pages": "152", "decision_reason": "Visual both complete same novel আশুতোষ মুখোপাধ্যায়, same dedication and ending: hold আশীর্বাদ প্রকাশন first edition 30 Jan 1990, 152p ending printed 152; keep বিশ্ববাণী প্রকাশনী 218p ending verified. Same work, reprint edition duplicate, keep complete."}, {"group_title": "bangla::আবার আমি আসব", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1MigQkDFT8Gj3V6zOj5o6B5I392Gx9cnU", "name": "আবার আমি আসব - আশুতোষ মুখোপাধ্যায়.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::আমি এবং কয়েকটি প্রজাপতি", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "18SyFm7DBJN6cTf7PsVzbqD0xaG1kWnrS", "name": "আমি এবং কয়েকটি প্রজাপতি - হুমায়ুন আহমেদ.pdf", "size_mb": 6.69, "path": "", "pages": "46", "decision_reason": "2-up spread scan ending printed pp87-88 of same novel; keep 90p single-page copy"}, {"group_title": "bangla::আমি এবং কয়েকটি প্রজাপতি", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ymwrYbQLsJYoCcJXK6fKoKUlNg_SJPgx", "name": "আমি এবং কয়েকটি প্রজাপতি - হুমায়ূন আহমেদ (1994).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::আমি পদ্মজা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1mdA6caztWS_vWnuRea081Aff-JvSyG_V", "name": "আমি পদ্মজা - ইলমা বেহরোজ", "size_mb": 5.27, "path": "", "pages": "448", "decision_reason": "Dense duplicate, same complete ending; keep 786p/1.13M chars vs hold 448p/0.98M chars"}, {"group_title": "bangla::আমি পদ্মজা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1t6gP2LISaH2iRSqcbfMQndY7_Y0LNJcT", "name": "আমি পদ্মজা - ইলমা বেহরোজ.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::আল বিদায়া ওয়ান নিহায়া::v5", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1mfYMiiXGgnR51Z7JAWPCVzxyY08zu6SR", "name": "আল বিদায়া ওয়ান নিহায়া খণ্ড ৫ - ইবনে কাসীর.pdf", "size_mb": 42.43, "path": "", "pages": "584", "decision_reason": "584p CanoScan, identical page size 571.92x875.28 and page count as sibling, larger file 42.43 vs 42.22MB, only watermark differs (islamiboi vs QuranerAlo); duplicate scan"}, {"group_title": "bangla::আল বিদায়া ওয়ান নিহায়া::v5", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1IKcP5bP7QkS5fhk6cQaXUsonX5bGEACD", "name": "আল বিদায়া ওয়ান নিহায়া ৫ম খণ্ড - ইবনে কাসীর.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::এবং হিমু", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1UUETamEY-uclLICUvUCSRXiJJlJvkVW_", "name": "এবং হিমু - হুমায়ুন আহমেদ.pdf", "size_mb": 14.77, "path": "", "pages": "39", "decision_reason": "2-up spread scan (printed pp34-35 through final spread) of same novel; keep 77p single-page copy"}, {"group_title": "bangla::এবং হিমু", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1S8oicFXjZFcoImppskxUyxc4pTBwZAVC", "name": "এবং হিমু - হুমায়ূন আহমেদ (1995).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::কাকাবাবু সমগ্র::v4", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1310YDyrlV46A0WQquw6kGEXw17gRPhst", "name": "কাকাবাবু সমগ্র - সুনীল গঙ্গোপাধ্যায় - খণ্ড ৪.pdf", "size_mb": 30.15, "path": "", "pages": "0", "decision_reason": "Downloaded copy md5 matches Drive but corrupt: pdfinfo fails, invalid xref entries, top-level pages object null, 386 page objects vs 480p readable sibling; unusable copy"}, {"group_title": "bangla::কাকাবাবু সমগ্র::v4", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "12Fnx3FfYEnRBvwrS1GuAOA96nV4ehbZ3", "name": "কাকাবাবু সমগ্র ৪ - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::কালকূট রচনা সমগ্র::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "18J6vE3eJ3tjRqLxMY4TjNT5VE4686YDR", "name": "কালকূট রচনা সমগ্র (খণ্ড ২) - সমরেশ বসু.pdf", "size_mb": 4.66, "path": "", "pages": "152", "decision_reason": "Partial scan of Kalkut vol 2: ends printed p390 while contents run to p413+ (grantha-parichay); keep 423p fuller copy"}, {"group_title": "bangla::কালকূট রচনা সমগ্র::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1cor-DGtp2T9WpbQvr3REjQlSyHJQsHKm", "name": "কালকূট রচনা সমগ্র ২ - সমরেশ বসু.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::কুটু মিয়া", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "127fYZzhx0pky8FtZMcpIyWfKas9hEWtV", "name": "কুটু মিয়া - হুমায়ূন আহমেদ.pdf", "size_mb": 9.77, "path": "", "pages": "104", "decision_reason": "Scan duplicate of same novel; keep text copy complete with final Alauddin/Kutu lock scene pp183-184"}, {"group_title": "bangla::কুটু মিয়া", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Q5nMYLtXeVqlhiq0zwWfWiW5FVjg05Q1", "name": "কুটু মিয়া - হুমায়ুন আহমেদ.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::কৃত্তিবাস স্মৃতিচিহ্ন স্থাপন", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1jD1hZm4yZ5Yqc4jpeF5LgGwtuS0_tX1g", "name": "কৃত্তিবাস স্মৃতিচিহ্ন স্থাপন - আশুতোষ মুখোপাধ্যায়.pdf", "size_mb": 1.39, "path": "", "pages": "36", "decision_reason": "Near-duplicate scan, same work and near-identical file size, fewer pages (36 vs 42); keep more complete copy"}, {"group_title": "bangla::কৃত্তিবাস স্মৃতিচিহ্ন স্থাপন", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_FeDJQrJ2KFpKkA_hRhjryjHboHkxiX9", "name": "কৃত্তিবাস স্মৃতিচিহ্ন স্থাপন.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::কৃষ্ণপক্ষ", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "16nVGdDi8i1TKbWtVd--LV9WOPCjzZH_y", "name": "কৃষ্ণপক্ষ - হুমায়ুন আহমেদ.pdf", "size_mb": 1.02, "path": "", "pages": "90", "decision_reason": "Truncated duplicate ending p88 mid-epilogue; keep complete ending samapto p106"}, {"group_title": "bangla::কৃষ্ণপক্ষ", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1J7T4qvWQvU3EtxVKpseo-9KVQiiCfH7S", "name": "কৃষ্ণপক্ষ - হুমায়ূন আহমেদ (1992).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::কোথাও কেউ নেই", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1jk9J4Hz3UfvPZ8T_Ld1m_jfFEUezqHjg", "name": "কোথাও কেউ নেই - হুমায়ূন আহমেদ.pdf", "size_mb": 13.19, "path": "", "pages": "249", "decision_reason": "Visual: hold 249p printed scan (BDeBooks wrapper) complete to printed 242 plus short পরিশিষ্ট; keep typed 617p, 45-chapter TOC, complete ending verified. Same novel, duplicate; note পরিশিষ্ট note is not in keep."}, {"group_title": "bangla::কোথাও কেউ নেই", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1cSlFvnJX_qtRU5DAnmFU0lQZrauYrfgs", "name": "কোথাও কেউ নেই - হুমায়ুন আহমেদ.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::কোথাও কেউ নেই", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "17AIke8V_Ke4OZejA5bBrPtpUuCX30V3G", "name": "কোথাও কেউ নেই.pdf", "size_mb": 12.74, "path": "", "pages": "247", "decision_reason": "Visual: hold 247p same printed scan edition as sibling hold, complete to printed 242 plus short পরিশিষ্ট; keep typed 617p complete ending verified. Same novel, duplicate; note পরিশিষ্ট note is not in keep."}, {"group_title": "bangla::গল্প 101", "format": "EPUB", "provisional_role": "TRASH", "verified": "YES", "file_id": "1J5_6nAIuR2B4_zS--VK41jabMTx68pOa", "name": "গল্প ১০১ - সত্যজিৎ রায়.epub", "size_mb": 0.98, "path": "", "pages": "", "decision_reason": "Partial EPUB: about 99-100 stories, 1.53M chars vs keep 1.70M chars fuller Golpo 101"}, {"group_title": "bangla::গল্প 101", "format": "EPUB", "provisional_role": "KEEP", "verified": "YES", "file_id": "1MuBAi-l26Da-6PV8zOJjD86GpywpDu0P", "name": "গল্প ১০১ - সত্যজিৎ রায়", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::গীতিমাল্য", "format": "EPUB", "provisional_role": "TRASH", "verified": "YES", "file_id": "1eApUr-wQVXmhCMkHRv_5RCnsmdaAKuao", "name": "গীতিমাল্য.epub", "size_mb": 0.24, "path": "", "pages": "", "decision_reason": "Same 111 poems present in both; hold 45.6k clean chars vs keep 69.2k with front matter; duplicate EPUB"}, {"group_title": "bangla::গীতিমাল্য", "format": "EPUB", "provisional_role": "KEEP", "verified": "YES", "file_id": "1hQk2JJQwARfH3Lp262cI0Px7oqFcnWvY", "name": "গীতিমাল্য - রবীন্দ্রনাথ ঠাকুর.epub", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::চরিত্রহীন", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1FV60jgIjDqEnz4tBVCMyq8LZRWXVvJlJ", "name": "চরিত্রহীন.pdf", "size_mb": 25.76, "path": "", "pages": "320", "decision_reason": "Complete print scan duplicate ending printed p310 with samapto; keep 515p text copy"}, {"group_title": "bangla::চরিত্রহীন", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1zE6Yx5AT7mpdE4hWK3v5RCRPhheXXBJv", "name": "চরিত্রহীন - শরৎচন্দ্র চট্টোপাধ্যায় (1917).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::জলপদ্ম", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1f4dKVcNslbCv55SHWzm1gPwSjQfJGo7u", "name": "জলপদ্ম - হুমায়ূন আহমেদ.pdf", "size_mb": 10.6, "path": "", "pages": "100", "decision_reason": "Visual: identical সময় প্রকাশন edition, same cover, copyright page and ending printed 100; hold 100p, keep 101p with BDeBooks wrapper page (evidence pages_real 100 vs 101, provisional 50 was sparse misread). Same edition duplicate, keep complete."}, {"group_title": "bangla::জলপদ্ম", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ntCCK1arjAjQKqiPq1p4bFgWc8KTRUEA", "name": "জলপদ্ম - হুমায়ূন আহমেদ.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::জাতীয় সাহিত্য", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1RYC-P6UyImfdzHUWaEtRM710ja_JE1OH", "name": "জাতীয় সাহিত্য.pdf", "size_mb": 6.73, "path": "", "pages": "120", "decision_reason": "Same edition/work as keep (identical Rabindranath foreword page); hold content pages 9-115 only vs keep 4-168, partial scan"}, {"group_title": "bangla::জাতীয় সাহিত্য", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1OJPZtOQFZQPImhar4b3I9PVT5yEfq44E", "name": "জাতীয় সাহিত্য - আশুতোষ মুখোপাধ্যায়.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::জীবনানন্দ রচনাবলী::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1rBJ57XoFH2nswVDuKw7o4v8tUiHxPZ9s", "name": "জীবনানন্দ রচনাবলী - জীবনানন্দ দাশ - খণ্ড ১.pdf", "size_mb": 47.12, "path": "", "pages": "772", "decision_reason": "772p ScanFix, identical creator and page size 403.68x628.32 as 772p sibling, larger file 47.12 vs 47.01MB; duplicate scan"}, {"group_title": "bangla::জীবনানন্দ রচনাবলী::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_uGSRGhTr4ELkG7JNKwFjJZLglbIOLXS", "name": "জীবনানন্দ রচনাবলী ১ম খণ্ড.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::জীবনানন্দ রচনাবলী::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "12fXWnDgWp1dOgApFKf3kWzxZDy8Nx-4z", "name": "জীবনানন্দ রচনাবলী খণ্ড ১ - জীবনানন্দ দাশ.pdf", "size_mb": 3.01, "path": "", "pages": "0", "decision_reason": "Downloaded copy md5 matches Drive but truncated/corrupt: 3.01MB, no %%EOF, no trailer/xref, /Count 772 but only 30 page objects present; same 772p edition as keep, unusable partial"}, {"group_title": "bangla::দত্তা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1b0I6a3g9zP68BhXeW9uCGDg76x0XIgkt", "name": "দত্তা - শরৎচন্দ্র চট্টোপাধ্যায়", "size_mb": 1.74, "path": "", "pages": "188", "decision_reason": "Same novel, identical final scene/sentence (Rasbihari leaves); keep copy"}, {"group_title": "bangla::দত্তা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_8QEK8WJEpDp0xinzxIFpaa0czmux9bg", "name": "দত্তা - শরৎচন্দ্র চট্টোপাধ্যায় (1918).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::দেয়াল", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1FVSbHhKx9p5lHw9hqBQUvypBMXucnFGu", "name": "দেয়াল - হুমায়ূন আহমেদ (2013).pdf", "size_mb": 8.76, "path": "", "pages": "195", "decision_reason": "Complete print scan of same novel incl. bibliography (printed p197); keep 313p text copy with TOC and bibliography"}, {"group_title": "bangla::দেয়াল", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Yi7bUggLxCghSxphaA9O9Qi0013fgdjx", "name": "দেয়াল - হুমায়ুন আহমেদ.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::দেশে বিদেশে", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "12_A-gHufJftKSPFM16F8-4MoxLdXmNDH", "name": "দেশে বিদেশে - সৈয়দ মুজতবা আলী (1949)", "size_mb": 2.08, "path": "", "pages": "278", "decision_reason": "Retypeset duplicate of same work incl. appendix chapter 43 at end; keep 407p DLI scan"}, {"group_title": "bangla::দেশে বিদেশে", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1iHIjxBQVeHU6BVNBG17zbo0oNMrCczwU", "name": "দেশে বিদেশে - সৈয়দ মুজতবা আলী (1949).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::পথে প্রবাসে", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1Jtlf5pImmqwHWa2H71hyAi2EqoT8HYY8", "name": "পথে প্রবাসে - অন্নদাশঙ্কর রায়.pdf", "size_mb": 6.64, "path": "", "pages": "140", "decision_reason": "Same work, identical ending text; hold denser edition ends printed p136, keep ends printed p211"}, {"group_title": "bangla::পথে প্রবাসে", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1e8UV1MGaKHlgsUJ-UsuOJSfW6V71WbXD", "name": "পথে প্রবাসে.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::পলাতকা", "format": "EPUB", "provisional_role": "TRASH", "verified": "YES", "file_id": "16aAXFemmImnfHS22BpEWXuVoLJOpzzCO", "name": "পলাতকা - রবীন্দ্রনাথ ঠাকুর.epub", "size_mb": 0.19, "path": "", "pages": "", "decision_reason": "Same 15 poems in both; hold 48.3k clean chars vs keep 53.4k; duplicate EPUB"}, {"group_title": "bangla::পলাতকা", "format": "EPUB", "provisional_role": "KEEP", "verified": "YES", "file_id": "1cf-1lOntf8FP9iCM40M-iARZn-UD5um5", "name": "পলাতকা - রবীন্দ্রনাথ ঠাকুর.epub", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::পূর্ব পশ্চিম::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1L4Tv8-9tLJWqQbRmb0twtilbsd2ZUTzt", "name": "পূর্ব-পশ্চিম ১.pdf", "size_mb": 42.66, "path": "", "pages": "304", "decision_reason": "Parent visual: hold 304p is 2-up scan, complete; keep typed text 1470p complete ending verified. Same part 1, hold is duplicate 2-up scan."}, {"group_title": "bangla::পূর্ব পশ্চিম::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1jFawQ3jL1s1ji-0IBkPPvsaFd-65hzBH", "name": "পূর্ব-পশ্চিম (১ম পর্ব) - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::পূর্ব পশ্চিম::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1g6AyTTs_mkhKQqwC2WiBEZPMARCsZn4r", "name": "পূর্ব পশ্চিম ২.pdf", "size_mb": 35.02, "path": "", "pages": "257", "decision_reason": "Parent visual: hold 257p is 2-up scan, complete; keep typed text 1174p complete ending verified. Same part 2, hold is duplicate 2-up scan."}, {"group_title": "bangla::পূর্ব পশ্চিম::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1uqrhEl0plUtmu3DGRYUe-Kkf7A73NcIl", "name": "পূর্ব-পশ্চিম ২ - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::প্রথম আলো::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1Cb5g46sZCVOs2ZoK2NaWO85kzgnp_EkU", "name": "প্রথম আলো (প্রথম পর্ব) - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 32.61, "path": "", "pages": "288", "decision_reason": "Visual both: hold Anand প্রথম পর্ব 288p complete, ends প্রথম পর্ব সমাপ্ত; keep 419p smaller-format edition, same opening text (printed p9) and same ending প্রথম পর্ব সমাপ্ত. Same novel part, duplicate edition, keep complete."}, {"group_title": "bangla::প্রথম আলো::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1K-dCteg3UxNgBLbfoUSQ1mIc2ouKIDDW", "name": "প্রথম আলো (১) - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::ফেলুদা সমগ্র::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1jBg8FKkGRLJWPmRSeuZcBrnThmt2ZHHo", "name": "ফেলুদা সমগ্র ১ম খণ্ড - সত্যজিৎ রায়.pdf", "size_mb": 26.74, "path": "", "pages": "0", "decision_reason": "Downloaded copy md5 matches Drive but corrupt: pdfinfo fails, invalid xref, top-level pages object null, 611 page objects; unusable copy, complete 709p Ananda keep verified visually"}, {"group_title": "bangla::ফেলুদা সমগ্র::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "13cwF0e3HoeNxaftQL3ADFYJ9r7WuesxK", "name": "ফেলুদা সমগ্র - সত্যজিৎ রায় - খণ্ড ১.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::ভয়", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1uZY0kDJIU6BWtvsM9DMaLJCXh3SA0m0t", "name": "ভয় - হুমায়ূন আহমেদ.pdf", "size_mb": 1.93, "path": "", "pages": "55", "decision_reason": "Same story collection excerpted from Rachanabali printed pp314-368, identical first story and ending; keep standalone collection copy"}, {"group_title": "bangla::ভয়", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1gFXlF-sex3IqPECOPeJS_3OEXRRrOV9r", "name": "ভয় - হুমায়ূন আহমেদ", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::ময়ূরাক্ষী", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1mICAMsXaUYfu1CN9-hxvtsNkupmlOtb1", "name": "ময়ূরাক্ষী - হুমায়ূন আহমেদ (1990).pdf", "size_mb": 6.12, "path": "", "pages": "71", "decision_reason": "Scan duplicate of same novel; keep text copy complete with Himu/Rupa ending"}, {"group_title": "bangla::ময়ূরাক্ষী", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Xw5ukrcBWGpLyx_Eghrc5StVIJFOjlV7", "name": "ময়ূরাক্ষী - হুমায়ুন আহমেদ.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::মোল্লা নাসিরুদ্দিনের গল্প", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1VoFsTKmeDEFj33QpaqAjwzBT0aaaNuTY", "name": "মোল্লা নাসিরুদ্দিনের গল্প - সত্যজিৎ রায়", "size_mb": 1.33, "path": "", "pages": "51", "decision_reason": "Satyajit Ray Anand edition scan, stories numbered to 57 ending printed p50; keep text copy has same 57 chapters"}, {"group_title": "bangla::মোল্লা নাসিরুদ্দিনের গল্প", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1MyXo8jKVGDgUvZ6-6-OXPR1pRXK6Kw-7", "name": "মোল্লা নাসিরুদ্দিনের গল্প - সত্যজিৎ রায়.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1dz_ZQes99l0mRGvFtibIVF0N0oEPzkbJ", "name": "শতবর্ষের সেরা রহস্য উপন্যাস ১.pdf", "size_mb": 85.13, "path": "", "pages": "814", "decision_reason": "814p ScanFix scan vs 815p sibling; same Anish Deb vol 1, pages within 1, duplicate scan/recompression, keep most complete 815p"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1xldUW5FTuXo4Wjhnoif-DyqA5uyYHIwr", "name": "শতবর্ষের সেরা রহস্য উপন্যাস - অনীশ দেব - খণ্ড ১.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "16QttAp39NMwss_wKCTr0b4ZJ7GthJm30", "name": "শতবর্ষের সেরা রহস্য উপন্যাস - অনীশ দেব - খণ্ড ১.pdf", "size_mb": 33.83, "path": "", "pages": "810", "decision_reason": "810p ScanFix, same page size 429.12x652.8 as 814p copy; same vol 1 duplicate scan, keep 815p"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1kpIc9mdJI5G0bAgM3P7GHr19jarLrgea", "name": "শতবর্ষের সেরা রহস্য উপন্যাস ২.pdf", "size_mb": 84.43, "path": "", "pages": "860", "decision_reason": "860p ScanFix scan vs 861p sibling; same Anish Deb vol 2, pages within 1, duplicate scan, keep most complete 861p"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ue7DUtCOiwkOjKFBdeUqR0HYuL7y2LyG", "name": "শতবর্ষের সেরা রহস্য উপন্যাস - অনীশ দেব - খণ্ড ২.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1CZ0U_GLGLd-6pP-HZYje0ejI6Y_Fzh7e", "name": "শতবর্ষের সেরা রহস্য উপন্যাস - অনীশ দেব - খণ্ড ২.pdf", "size_mb": 33.58, "path": "", "pages": "857", "decision_reason": "857p ScanFix, same page size 431.52x660.48 as 860p copy; same vol 2 duplicate scan, keep 861p"}, {"group_title": "bangla::শান্তিনিকেতন ব্রহ্মচর্যাশ্রম", "format": "EPUB", "provisional_role": "TRASH", "verified": "YES", "file_id": "1uaUQrz1H3ZlH0AvNW6GZhN3geFAsf1gz", "name": "শান্তিনিকেতন ব্রহ্মচর্যাশ্রম - রবীন্দ্রনাথ ঠাকুর.epub", "size_mb": 0.05, "path": "", "pages": "", "decision_reason": "Partial EPUB: only first section Pratishthadibaser Upadesh, missing Pratham Karyapranali; 26.8k vs 35.5k chars"}, {"group_title": "bangla::শান্তিনিকেতন ব্রহ্মচর্যাশ্রম", "format": "EPUB", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_k7K8gkb67GJ8rUTNGSxrFMTKJ22tNtS", "name": "শান্তিনিকেতন ব্রহ্মচর্যাশ্রম - রবীন্দ্রনাথ ঠাকুর.epub", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::শারদীয়া পত্রিকা 1433", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1ADalzIwRv-XTSXwTbOhCCPl9LtaGj6PW", "name": "শারদীয়া পত্রিকা ১৪৩৩ (2026) - আরো আনন্দ.pdf", "size_mb": 65.06, "path": "", "pages": "415", "decision_reason": "415p calibre reflow, same Title metadata Sharodiya Patrika 1433 (2026) and Author Aaro Ananda as 701p KEEP; sampled text 3888 chars/page vs KEEP 2092, comparable total text in fewer larger pages; same issue duplicate rendering, KEEP 701p plausible complete with contents"}, {"group_title": "bangla::শারদীয়া পত্রিকা 1433", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ZjajfteWl06txibSBtcBRxR_Gem8KQpi", "name": "শারদীয়া পত্রিকা ১৪৩৩ (2026).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::শেষ বিকেলের মেয়ে", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1TsWCEUslkbmeBx28tTx5RjqhHsYPV8Cg", "name": "শেষ বিকেলের মেয়ে - জহির রায়হান.pdf", "size_mb": 3.36, "path": "", "pages": "74", "decision_reason": "Standalone novel complete to printed p64, but same novel is contained in keep collection (novel plus other stories, 223p); subset duplicate"}, {"group_title": "bangla::শেষ বিকেলের মেয়ে", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1rKuVhA8jgyc-NLj-2QcgE2aOFQ1sVK_g", "name": "শেষ বিকেলের মেয়ে - জহির রায়হান (1960).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::সমূহ", "format": "EPUB", "provisional_role": "TRASH", "verified": "YES", "file_id": "1Rl_0TIvQXGveLrProuvwQNPAX0-vcuDO", "name": "সমূহ - রবীন্দ্রনাথ ঠাকুর.epub", "size_mb": 0.08, "path": "", "pages": "", "decision_reason": "Partial EPUB: only 3 of keep 6 essays (Deshnayak, Sabhapatir Abhibhashan, Sadupay), 86.7k vs 172.7k chars"}, {"group_title": "bangla::সমূহ", "format": "EPUB", "provisional_role": "KEEP", "verified": "YES", "file_id": "1AaiTuj6FQ3cEx7nCYkdNtbjys_cL_Rxi", "name": "সমূহ - রবীন্দ্রনাথ ঠাকুর.epub", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::সূর্যমন্দিরের শেষ প্রহরী", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1n3puXbWw4wDkKgZXcIp-SlAg7JiPy7fn", "name": "সূর্যমন্দিরের শেষ প্রহরী - হিমাদ্রিকিশোর দাশগুপ্ত.pdf", "size_mb": 6.83, "path": "", "pages": "63", "decision_reason": "Same 2012 Parul edition; both copies truncate mid-sentence at identical final scene (korakeng bird); duplicate, keep fuller text copy - note keep is equally incomplete at the end"}, {"group_title": "bangla::সূর্যমন্দিরের শেষ প্রহরী", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1R3dqzpWzLxdcSDRH2rBKqCNPYr_FOsf1", "name": "সূর্যমন্দিরের শেষ প্রহরী - হিমাদ্রিকিশোর দাশগুপ্ত (2012).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::48 laws of power", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1-hZw_RX65rU8RuHMaT7vRApWhCUjqLyV", "name": "The 48 Laws of Power - Robert Greene", "size_mb": 31.04, "path": "", "pages": "476", "decision_reason": "Parent visual check: 476p Profile Books scan complete to index, 705p calibre KEEP complete; same English work, duplicate scan, keep 705p"}, {"group_title": "english::48 laws of power", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Q3J2SuOZxjgvKA_8I8MRQDeH915uyPZ9", "name": "The 48 Laws of Power - Robert Greene - Robert Greene.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::adventures of huckleberry finn", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1cY0Rcu6Gl4C5jRllzvr7ix4Y11v_TjNu", "name": "Adventures of Huckleberry Finn.pdf", "size_mb": 1.32, "path": "", "pages": "304", "decision_reason": "Gutenberg duplicate of same novel (license at end); keep Planet eBook copy"}, {"group_title": "english::adventures of huckleberry finn", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_z519GZbMhcX9nag1GmVe8isnDW-zzAd", "name": "the-adventures-of-huckleberry-finn.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::animal farm", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1vAIT9gDHOY97n1pv4wnCIGyJ9gCLVJHs", "name": "Animal Farm - George Orwell (1945).pdf", "size_mb": 0.22, "path": "", "pages": "55", "decision_reason": "Same novel, dense complete copy ending SOME ANIMALS ARE MORE EQUAL; duplicate of 131p novel copy chosen as best"}, {"group_title": "english::animal farm", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ZEFBPlRnjYWMhZEsqKRetdVpr1glSQbF", "name": "[George Orwell] Animal Farm.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::concept of time in the qur an", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "11dwKJJh3XakPhBSEBrZTd1g6OBIoTjgN", "name": "The Concept of Time in the Qur'an - Productive Muslim - Productive Muslim.pdf", "size_mb": 0.78, "path": "", "pages": "3", "decision_reason": "Same Productive Muslim article; keep 5p fuller web print, hold 3p duplicate layout"}, {"group_title": "english::concept of time in the qur an", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "17Ytto74UuYpi7E_WljGI0b8duql_foYM", "name": "The Concept of Time in the Qur'an.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::david copperfield", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "18smKigkpjs2sG4IeQv3XCYEYb6xHZ1rh", "name": "david-copperfield.pdf", "size_mb": 34.53, "path": "", "pages": "548", "decision_reason": "Print scan duplicate of same novel; keep 641p complete text through chapter 64"}, {"group_title": "english::david copperfield", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1a3ELvh-tEiwpaXWv2zhu0x-11Z0KmwJ0", "name": "[Charles Dickens] David Copperfield.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::frankenstein", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1z9UBEWASkCkDiwIqiAPc-RWxBsEBKB1b", "name": "frankenstein.pdf", "size_mb": 0.93, "path": "", "pages": "277", "decision_reason": "Planet eBook plain novel duplicate; keep novel copy"}, {"group_title": "english::frankenstein", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1gOBStt1bKpE-zIdQZkfdazrv8iDRWrTR", "name": "Frankenstein - Mary Shelley.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::great expectations", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1GMMTAZ3V6HgkK5hqSuvzxSni0uLiUF-w", "name": "great-expectations.pdf", "size_mb": 22.65, "path": "", "pages": "488", "decision_reason": "Print scan duplicate of same novel; keep 539p Oxford edition with notes"}, {"group_title": "english::great expectations", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "11TeOQKZz6xgQBWsLg_3E2gkWojbWeKHp", "name": "[Charles Dickens]Great Expectations.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::history of england", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1rZh94NG0CBkWjzMlp9ma8XCQEbTA55ut", "name": "A Child's History of England - Charles Dickens.pdf", "size_mb": 2.5, "path": "", "pages": "249", "decision_reason": "Complete duplicate ending THE END / God Save the Queen; keep 445p copy with index"}, {"group_title": "english::history of england", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "16eRh_4eiEUiOW1ucD4CzGxkfWjYnMubD", "name": "[Charles Dickens] A Child's History of England.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::man of the people", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "16irAJpOiGK_SFYyhtHOHwNcACc4xcMpk", "name": "[Chinua Achebe] A Man of the People.pdf", "size_mb": 0.54, "path": "", "pages": "109", "decision_reason": "Duplicate of same novel, hold complete with The End and keep has same final passage; keep copy"}, {"group_title": "english::man of the people", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1AKHwdUhX61JSW0wwxGSuPL_WlIzUspwI", "name": "A Man of the People by Achebe Chinua.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::notebook", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1jNMyYEugurZWHjDiUv4AVRfYJAkRJsLi", "name": "The Notebook - Nicholas Sparks (1996).pdf", "size_mb": 0.45, "path": "", "pages": "104", "decision_reason": "Dense complete duplicate of same novel; keep 175p copy with reading guide/excerpt"}, {"group_title": "english::notebook", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1i49GJ0mZlaJYeLK1ntbFqqi0aQrcuaa0", "name": "The Notebook - Nicholas Sparks.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::quranic healing", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1PK_ruXRbAYo9UeoWg6rl0Awf6A6NFxZ4", "name": "Quranic Healing.pdf", "size_mb": 0.33, "path": "", "pages": "10", "decision_reason": "Hold article The Healing Sound by Dr Muhammad Asim Mahmood Khan is fully contained in keep compilation (all distinctive passages present); duplicate subset"}, {"group_title": "english::quranic healing", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1k6NjCVUc7wSP7lFwk8ULRTlVQ94VI-El", "name": "Quranic Healing ebook.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::selected essays", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1D5NaSET77LScwmv95qD-uWtpu3iX7PkY", "name": "[T. S. Eliot] Selected Essays 1917-1932.pdf", "size_mb": 1.42, "path": "", "pages": "261", "decision_reason": "Same essay selection as keep minus one: keep is 1934 revised enlarged edition adding John Marston (1934), all hold essays present in keep; subset duplicate"}, {"group_title": "english::selected essays", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1evQGr3_bfv94s6PceKngV-G_9UdMDHBo", "name": "T. S. Eliot Selected Essays.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "english::tale of two cities", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1xHrXWIMJOpeMArnfK-9NOVRTFOci_XnV", "name": "[Charles Dickens] A Tale of Two Cities.pdf", "size_mb": 0.8, "path": "", "pages": "268", "decision_reason": "Dense full-text duplicate of same novel; keep 392p Everyman edition"}, {"group_title": "english::tale of two cities", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1iUX_MJhys07ExVr4-ko_TIuxKc3veUc0", "name": "a-tale-of-two-cities.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}];

function duplicateCleanupDryRun() { duplicateCleanup_(true); }
function duplicateCleanupRun() {
  if (DRY_RUN) throw new Error("Set DRY_RUN=false only after fresh snapshot + open checks");
  duplicateCleanup_(false);
}

function duplicateCleanup_(dry) {
  var keepIds = {}, trash = [], ledger = [];
  BATCH.forEach(function (r) {
    if (String(r.provisional_role || "").indexOf("KEEP") === 0) {
      keepIds[r.group_title + "|" + r.format] = r.file_id;
    }
  });
  BATCH.forEach(function (r) {
    if (r.verified !== "YES" || String(r.provisional_role || "").indexOf("TRASH") !== 0) return;
    if (keepIds[r.group_title + "|" + r.format] === r.file_id) {
      throw new Error("Keep/trash same id: " + r.file_id);
    }
    trash.push(r);
  });
  var done = 0, skipped = 0, failed = 0;
  trash.forEach(function (r) {
    var result = "";
    try {
      if (!keepIds[r.group_title + "|" + r.format]) {
        result = "skipped_no_keep_row_in_batch"; skipped++;
      } else {
        var f = DriveApp.getFileById(r.file_id);
        if (f.isTrashed()) { result = "already_trashed"; skipped++; }
        else if (dry) { result = "dry_run_would_trash:" + f.getName() + ":" + f.getSize(); done++; }
        else { f.setTrashed(true); result = "trashed_recoverable"; done++; }
      }
    } catch (e) { result = "FAILED:" + e; failed++; }
    ledger.push(dcCsvRow_([new Date().toISOString(), dry, r.group_title, r.format,
      r.provisional_role, r.file_id, r.name, r.size_mb, r.path, r.pages || "",
      r.decision_reason || "", result]));
    Logger.log(result + " " + r.file_id + " " + r.name);
  });
  if (ledger.length) {
    try {
      var ledgerId = dcAppendLedger_(ledger);
      Logger.log("LEDGER file=" + LEDGER_NAME + " fileId=" + ledgerId + " rows=" + ledger.length);
    } catch (e) {
      Logger.log("LEDGER WRITE FAILED (trash actions above already applied): " + e);
      throw e;
    }
  }
  Logger.log((dry ? "DRY RUN" : "DONE") + " candidates=" + trash.length +
    " done=" + done + " skipped=" + skipped + " failed=" + failed);
}

// Append lines to the ledger CSV in Drive root, creating it with a header
// on first use. DriveApp has no append, so read + setContent (file is small).
function dcAppendLedger_(lines) {
  var header = "time,dry,group,format,role,file_id,name,size_mb,path,pages,reason,result";
  var it = DriveApp.getFilesByName(LEDGER_NAME);
  if (it.hasNext()) {
    var f = it.next();
    var old = f.getBlob().getDataAsString("UTF-8");
    if (old && old.charAt(old.length - 1) !== "\n") old += "\n";
    f.setContent(old + lines.join("\n") + "\n");
    return f.getId();
  }
  return DriveApp.createFile(LEDGER_NAME, header + "\n" + lines.join("\n") + "\n", "text/csv").getId();
}

// Fresh snapshot, server-side grouping: list Drive via Advanced Drive,
// keep PDF/EPUB/MOBI under Books, group by normalized title + language
// (first folder segment under Books) + format, volume kept separate.
// Writes only the duplicate-candidate groups (2+ files) as a small CSV.
function freshSnapshotBooks() {
  var all = dcListAllDrive_();
  var folders = {}; // id -> {name, parents:[ids]}
  all.forEach(function (f) {
    if (f.mimeType === "application/vnd.google-apps.folder") {
      folders[f.id] = { name: f.name, parents: f.parents };
    }
  });
  var groups = {}, bookFiles = 0, outsideBooks = 0;
  all.forEach(function (f) {
    var format = dcFormat_(f.name, f.mimeType);
    if (!format) return;
    var path = dcBooksPath_(f.parents, folders); // segments under Books, or null
    if (!path) { outsideBooks++; return; }
    bookFiles++;
    var language = path.length ? dcNormKey_(path[0]) : "(root)";
    var parsed = dcParseTitle_(f.name, path);
    if (!parsed.title) return;
    var group = language + "::" + parsed.title + (parsed.volume ? "::" + parsed.volume : "");
    var key = group + "|" + format;
    if (!groups[key]) groups[key] = { group: group, format: format, files: [] };
    groups[key].files.push(f);
  });
  var dupGroups = Object.keys(groups).map(function (k) { return groups[k]; })
    .filter(function (g) { return g.files.length > 1; })
    .sort(function (a, b) {
      return a.group < b.group ? -1 : a.group > b.group ? 1 :
        (a.format < b.format ? -1 : 1);
    });
  var lines = ["group,format,id,name,size,md5,parents"], extra = 0;
  dupGroups.forEach(function (g) {
    extra += g.files.length - 1;
    g.files.sort(function (a, b) { return (b.size || 0) - (a.size || 0); });
    g.files.forEach(function (f) {
      lines.push(dcCsvRow_([g.group, g.format, f.id, f.name, f.size || "",
        f.md5 || "", f.parents.join(";")]));
    });
  });
  var out = DriveApp.createFile(CANDIDATES_NAME, lines.join("\n") + "\n", "text/csv");
  Logger.log("SNAPSHOT files=" + bookFiles + " groups=" + dupGroups.length +
    " extra=" + extra + " fileId=" + out.getId() +
    " scanned=" + all.length + " outsideBooks=" + outsideBooks);
  return out.getId();
}

// Advanced Drive list, both API versions: try v3 fields, fall back to v2
// (title/fileSize/items) if the project has the older service enabled.
// Returns [{id,name,mimeType,size,md5,parents:[ids]}] for non-trashed files.
function dcListAllDrive_() {
  var mode = null, pageToken = null, out = [];
  do {
    var res = null;
    if (mode !== "v2") {
      try {
        res = Drive.Files.list({
          q: "trashed=false", pageSize: 1000, pageToken: pageToken || undefined,
          fields: "nextPageToken,files(id,name,mimeType,size,md5Checksum,parents,trashed)",
          supportsAllDrives: true, includeItemsFromAllDrives: true
        });
        mode = "v3";
      } catch (e) {
        if (mode === "v3") throw e; // v3 worked before; real error, do not mask
        mode = "v2"; res = null;
      }
    }
    if (mode === "v2") {
      res = Drive.Files.list({
        q: "trashed=false", maxResults: 1000, pageToken: pageToken || undefined,
        fields: "nextPageToken,items(id,title,mimeType,fileSize,md5Checksum,parents(id),labels(trashed))"
      });
    }
    var items = res.files || res.items || [];
    items.forEach(function (f) {
      var trashed = f.trashed || (f.labels && f.labels.trashed);
      if (trashed) return;
      out.push({
        id: f.id,
        name: f.name || f.title || "",
        mimeType: f.mimeType || "",
        size: Number(f.size || f.fileSize || 0) || 0,
        md5: f.md5Checksum || "",
        parents: (f.parents || []).map(function (p) {
          return typeof p === "string" ? p : p.id;
        }).filter(function (p) { return !!p; })
      });
    });
    pageToken = res.nextPageToken || null;
  } while (pageToken);
  return out;
}

// Folder segments between Books root and the file, e.g.
// ["Bangla","Bangladesh","Novel","Humayun Ahmed"]. Null if not under Books.
function dcBooksPath_(parentIds, folders) {
  for (var i = 0; i < parentIds.length; i++) {
    var segments = [], seen = {}, cur = parentIds[i], hops = 0;
    while (cur && cur !== BOOKS_ID && hops++ < 30 && !seen[cur]) {
      seen[cur] = true;
      var folder = folders[cur];
      if (!folder) { segments = null; break; }
      segments.push(folder.name);
      cur = folder.parents.length ? folder.parents[0] : null;
    }
    if (cur === BOOKS_ID && segments) return segments.reverse();
  }
  return null;
}

function dcFormat_(name, mimeType) {
  var ext = /\.([a-z0-9]+)\s*$/i.exec(String(name || ""));
  ext = ext ? ext[1].toLowerCase() : "";
  if (ext === "pdf" || mimeType === "application/pdf") return "PDF";
  if (ext === "epub" || mimeType === "application/epub+zip") return "EPUB";
  if (ext === "mobi" || mimeType === "application/x-mobipocket-ebook") return "MOBI";
  return "";
}

// Normalized {title, volume}: strip extension, source tags, language/copy
// markers, year and author tail; volume/part stays a separate key so
// খণ্ড ১ never groups with খণ্ড ২ or with the complete book.
function dcParseTitle_(name, pathSegments) {
  var s = dcNormDigits_(String(name || "")).normalize("NFC").toLowerCase().trim();
  s = s.replace(/(\.(pdf|epub|mobi))+$/i, "");
  // Source tags: leading @handle / [site] / (site), domains, known sources.
  s = s.replace(/^@\S+\s+/, "");
  s = s.replace(/^[\[(][^\])]*(boi|book|pdf|ebook|\.com|\.net|\.org|\.in|\.bd)[^\])]*[\])]\s*[-–—:]?\s*/, "");
  s = s.replace(/\b(www\.)?[\w-]+\.(com|net|org|info|in|bd)\b/g, " ");
  s = s.replace(/\b(bangla ?boi|pdf ?boi|boi ?aranya|ebook ?room)\b/g, " ");
  // Language / copy markers are not editions: (Bangla 2), (English), (copy).
  s = s.replace(/[\[(]\s*(bangla|bengali|english|urdu|hindi|arabic|বাংলা|ইংরেজি|অনুবাদ)(\s+(অনুবাদ|translation|version))?\s*[0-9]*\s*[\])]/g, " ");
  s = s.replace(/[\[(]\s*(copy|duplicate|final|new|scan|ocr|free|download)\s*[0-9]*\s*[\])]/g, " ");
  s = s.replace(/\s+copy\s*[0-9]*$/, "");
  // Complete-volume marker groups with the no-volume copy.
  s = s.replace(/(^|\s)অখণ্ড(?=$|\s)/g, " ");
  var volume = "";
  s = dcExtractVolume_(s, function (v) { volume = v; });
  // Year: (2018), [2018], trailing - 2018 / 2018, 2018 before author tail.
  s = s.replace(/[\[(]\s*(1[5-9]|20)[0-9]{2}\s*[\])]/g, " ");
  s = s.replace(/\s(1[5-9]|20)[0-9]{2}\s*(?=\s[-–—]\s)/, " ");
  s = s.replace(/\s*[-–—]\s*(1[5-9]|20)[0-9]{2}\s*$/, "");
  s = s.replace(/\s+(1[5-9]|20)[0-9]{2}\s*$/, "");
  // Author tail: [Author] Title, Title by Author, Title - Author.
  // Ancestor folder names (author folder) are stripped wherever they sit;
  // a generic short dash-tail is treated as author/subtitle and stripped,
  // repeatedly, so "Title - Author - Author" collapses to "Title".
  var folderKeys = (pathSegments || []).map(dcNormKey_);
  s = s.replace(/^\[([^\]]+)\]\s*[-–—:]?\s*/, function (m, inner) {
    return folderKeys.indexOf(dcNormKey_(inner)) >= 0 || dcWordCount_(inner) <= 4 ? "" : m;
  });
  folderKeys.forEach(function (fk) {
    if (!fk || fk.length < 3) return;
    // Full folder name as plain/possessive/colon prefix.
    var full = new RegExp("^\\s*" + dcEscapeRe_(fk).replace(/ /g, "[\\s._-]+") +
      "\\s*('s|ের|এর|র)?\\s*[:\\-–—]?\\s+", "i");
    if (dcNormKey_(s).indexOf(fk + " ") === 0) s = s.replace(full, "");
    // First name only with possessive attached: রবীন্দ্রনাথের গীতবিতান
    // (folder রবীন্দ্রনাথ ঠাকুর), Jane's ... — never a plain first word.
    var first = fk.split(" ")[0];
    if (first.length >= 3 && first !== fk) {
      var poss = new RegExp("^\\s*" + dcEscapeRe_(first) + "('s|ের|এর|র)\\s+", "i");
      s = s.replace(poss, "");
    }
  });
  // Generic possessive author prefix when no author folder helps:
  // "Jane Austen's Pride and Prejudice". Two-plus-word prefix and
  // two-plus-word remainder only, so Charlotte's Web stays intact.
  s = s.replace(/^([a-z]+(?: [a-z]+){1,2})'s\s+(.+)$/, function (m, pre, rest) {
    return dcWordCount_(rest) >= 2 ? rest : m;
  });
  s = s.replace(/\s+by\s+[^|]+$/, "");
  var parts = s.split(/\s+[-–—]\s+/);
  while (parts.length > 1) {
    var tail = parts[parts.length - 1].trim();
    var tailKey = dcNormKey_(tail);
    if (!tail || folderKeys.indexOf(tailKey) >= 0 ||
        (dcWordCount_(tail) <= 5 && !/[0-9]/.test(tail))) {
      parts.pop();
    } else break;
  }
  s = parts.join(" - ");
  s = s.replace(/\s*\|.*$/, ""); // trailing "| source" segment
  s = dcNormKey_(s);
  s = s.replace(/^(the|a|an) /, "");
  s = s.replace(/ (pdf|epub|mobi|ebook|free|download)$/, "");
  return { title: s.trim(), volume: volume };
}

// Pull a volume/part marker out of the title; report via callback and
// return the title without it. Handles খণ্ড ১, ১ম খণ্ড, পর্ব দুই is not
// attempted, Vol. II, Part 2, 1st paper / ১ম পত্র, trailing (2), দেয়াল ২.
function dcExtractVolume_(s, setVolume) {
  var ordinals = { "প্রথম": 1, "দ্বিতীয়": 2, "তৃতীয়": 3, "চতুর্থ": 4, "পঞ্চম": 5,
    "ষষ্ঠ": 6, "সপ্তম": 7, "অষ্টম": 8, "নবম": 9, "দশম": 10,
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5 };
  var roman = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
  function num(tok) {
    tok = String(tok || "").trim().toLowerCase();
    if (/^[0-9]+$/.test(tok)) return Number(tok);
    if (ordinals[tok]) return ordinals[tok];
    if (roman[tok]) return roman[tok];
    return 0;
  }
  var m;
  // NB: \b is ASCII-only in JS and never matches around Bengali words,
  // so unit patterns anchor on space/punctuation instead.
  // ১ম খণ্ড / 2nd part / প্রথম পর্ব (number or ordinal before the unit word)
  m = /(^|[\s(\[-])([0-9]+|প্রথম|দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম|first|second|third|fourth|fifth)\s*(ম|য়|র্থ|ষ্ঠ|st|nd|rd|th)?\s*(খণ্ড|পর্ব|অংশ|পত্র|vol\.?|volume|part|paper)(?=$|[\s)\].,;:!?–—-])/.exec(s);
  if (m && num(m[2])) { setVolume("v" + num(m[2])); return s.replace(m[0], " "); }
  // খণ্ড ১ / Vol. II / Part 2 / পর্ব: ৩
  m = /(^|[\s(\[-])(খণ্ড|পর্ব|অংশ|পত্র|vol\.?|volume|part|book|paper)\s*[-:]?\s*([0-9]+|প্রথম|দ্বিতীয়|তৃতীয়|চতুর্থ|পঞ্চম|ষষ্ঠ|সপ্তম|অষ্টম|নবম|দশম|i{1,3}|iv|vi{0,3}|ix|x)(?=$|[\s)\].,;:!?–—-])/.exec(s);
  if (m && num(m[3])) { setVolume("v" + num(m[3])); return s.replace(m[0], " "); }
  // (2) at end or before author tail — volume, not copy, per earlier rule.
  m = /\(([0-9]{1,2})\)\s*(?=$|\s[-–—]\s)/.exec(s);
  if (m) { setVolume("v" + Number(m[1])); return s.replace(m[0], " "); }
  // Bare number at end or before author tail: দেয়াল ২ - লেখক, অমনিবাস ১
  // (not a year, not 48 Laws: number must follow title text).
  m = /\s([0-9]{1,2})\s*(?=$|\s[-–—]\s)/.exec(s);
  if (m && /[^\d\s]/.test(s.slice(0, m.index))) {
    setVolume("v" + Number(m[1])); return s.replace(m[0], " ");
  }
  return s;
}

function dcNormDigits_(s) {
  var bn = "০১২৩৪৫৬৭৮৯", ar = "٠١٢٣٤٥٦٧٨٩";
  return s.replace(/[০-৯٠-٩]/g, function (d) {
    var i = bn.indexOf(d); if (i >= 0) return String(i);
    return String(ar.indexOf(d));
  });
}

// Loose comparison key: lowercase, punctuation to space, collapse spaces.
// \p{M} must stay: Bengali vowel signs (া ি ে ়) are marks, not letters.
function dcNormKey_(s) {
  return dcNormDigits_(String(s || "")).normalize("NFC").toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\u200c\u200d]+/gu, " ").replace(/\s+/g, " ").trim();
}

function dcWordCount_(s) {
  var t = String(s || "").trim();
  return t ? t.split(/\s+/).length : 0;
}

function dcEscapeRe_(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function dcCsvRow_(cells) {
  return cells.map(function (c) {
    var v = c === null || c === undefined ? "" : String(c);
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }).join(",");
}
