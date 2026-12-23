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
var BATCH = [{"group_title": "bangla::উম্মাহর কিংবদন্তিরা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1NK5U0FWyNdy6vM7SzbMrAhHjzHv0f_Yy", "name": "উম্মাহর কিংবদন্তিরা - মুহাম্মাদ আম্মারুল হক.pdf", "size_mb": 51.77, "path": "Books/Bangla/Bangladesh/Islamic/মুহাম্মাদ আম্মারুল হক", "pages": "186", "decision_reason": "same_pages=186_larger_or_duplicate_scan"}, {"group_title": "bangla::উম্মাহর কিংবদন্তিরা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "11-8UkjRCM_PX90RoNopadpIuGKkqxnmT", "name": "উম্মাহর কিংবদন্তিরা.pdf", "size_mb": 51.62, "path": "Books/Bangla/Bangladesh/Islamic", "pages": "186", "decision_reason": "keep_most_complete_pages=186_smallest_among_complete"}, {"group_title": "bangla::জিরো টু ওয়ান", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1-CwPRr2ey6NjCVVNvdqz-md4105wg5dh", "name": "জিরো টু ওয়ান - পিটার থিয়েল ও ব্লেক মাস্টারস (2019).pdf", "size_mb": 73.9, "path": "Books/Bangla/Bangladesh/প্রবন্ধ ও নন-ফিকশন/পিটার থিয়েল ও ব্লেক মাস্টারস", "pages": "221", "decision_reason": "keep_most_complete_pages=221_smallest_among_complete"}, {"group_title": "bangla::পূর্ব পশ্চিম::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1jFawQ3jL1s1ji-0IBkPPvsaFd-65hzBH", "name": "পূর্ব-পশ্চিম (১ম পর্ব) - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 32.48, "path": "Books/Bangla/India/উপন্যাস/সুনীল গঙ্গোপাধ্যায়", "pages": "1470", "decision_reason": "keep_most_complete_pages=1470_smallest_among_complete"}, {"group_title": "bangla::আত্মার পরিচর্যা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1enrBl8tJOS-9IIh1AeEA8lhsHxzuEIdh", "name": "আত্মার পরিচর্যা.pdf", "size_mb": 49.39, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "275", "decision_reason": "keep_most_complete_pages=275_smallest_among_complete"}, {"group_title": "arabic::صحيح البخاري::v3", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "11CIQY17HXTq5ZyWy2gLlJAbdIqt4O2Xz", "name": "صحيح البخاري - الفحل 3.pdf", "size_mb": 85.04, "path": "Books/Arabic/Islamic", "pages": "671", "decision_reason": "keep_most_complete_pages=671_smallest_among_complete"}, {"group_title": "bangla::সংক্ষিপ্ত বাংলা অভিধান", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1ANsIXhToW4kdbAqeOs6SFb6FCltbYm7c", "name": "বাংলা একাডেমি সংক্ষিপ্ত বাংলা অভিধান.pdf", "size_mb": 29.6, "path": "Books/Bangla/Bangladesh/ফোকলোর/বাংলা একাডেমি", "pages": "612", "decision_reason": "same_pages=612_larger_or_duplicate_scan"}, {"group_title": "bangla::সংক্ষিপ্ত বাংলা অভিধান", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1UHPT3_YcWh1Kkbe3CIZHOXl7yfRc_NON", "name": "সংক্ষিপ্ত বাংলা অভিধান - বাংলা একাডেমি.pdf", "size_mb": 29.3, "path": "Books/Bangla/Bangladesh/Non-fiction/বাংলা একাডেমি", "pages": "611", "decision_reason": "keep_most_complete_pages=611_smallest_among_complete"}, {"group_title": "bangla::গল্প সমগ্র অস্কার ওয়াইল্ড", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1KuSB0R6CH9UpH9Ge92QWfk8sEfIGzdB7", "name": "গল্প সমগ্র অস্কার ওয়াইল্ড.pdf", "size_mb": 32.69, "path": "Books/Bangla/Ireland/ছোটগল্প/অস্কার ওয়াইল্ড", "pages": "349", "decision_reason": "same_pages=349_larger_or_duplicate_scan"}, {"group_title": "bangla::গল্প সমগ্র অস্কার ওয়াইল্ড", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1W372oxZsqHrPf0g91NVq0CQHW0AsJ1O1", "name": "গল্প সমগ্র অস্কার ওয়াইল্ড.pdf", "size_mb": 28.19, "path": "Books/Bangla/Ireland/ছোটগল্প/অস্কার ওয়াইল্ড", "pages": "349", "decision_reason": "keep_most_complete_pages=349_smallest_among_complete"}, {"group_title": "arabic::صحيح البخاري::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1x0stlXO_NDbG9QhSVVrU_gSSo02E33cw", "name": "صحيح البخاري - الفحل 2.pdf", "size_mb": 77.2, "path": "Books/Arabic/Islamic", "pages": "647", "decision_reason": "keep_most_complete_pages=647_smallest_among_complete"}, {"group_title": "arabic::صحيح البخاري::v5", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "13ggevJZzjZvVQRSATyp2ItbG2WLw3YY0", "name": "صحيح البخاري 5.pdf", "size_mb": 27.4, "path": "Books/Arabic/Islamic", "pages": "584", "decision_reason": "keep_most_complete_pages=584_smallest_among_complete"}, {"group_title": "bangla::moonflower murders", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1KJfjQw-AT97yGM93WUDsIC9JOPkfHqQB", "name": "The Moonflower Murders (Bangla 2) - Anthony Horowitz.pdf", "size_mb": 37.78, "path": "Books/Bangla/England/গোয়েন্দা ও থ্রিলার/অ্যান্থনি হোরোউইটজ", "pages": "609", "decision_reason": "keep_most_complete_pages=609_smallest_among_complete"}, {"group_title": "bangla::moonflower murders", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1qP7jyfcoZmr_-J4tiqEmHYOnl4xxeT86", "name": "The Moonflower Murders (Bangla) - Anthony Horowitz.pdf", "size_mb": 26.74, "path": "Books/Bangla/England/গোয়েন্দা ও থ্রিলার/অ্যান্টনি হরোউইটয", "pages": "", "decision_reason": "broken_pdf_full_download_pdfinfo_failed_no_trailer_complete_copy_exists"}, {"group_title": "bangla::পূর্ব পশ্চিম::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1uqrhEl0plUtmu3DGRYUe-Kkf7A73NcIl", "name": "পূর্ব-পশ্চিম ২ - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 26.18, "path": "Books/Bangla/India/উপন্যাস/সুনীল গঙ্গোপাধ্যায়", "pages": "1174", "decision_reason": "keep_most_complete_pages=1174_smallest_among_complete"}, {"group_title": "bangla::প্রথম আলো::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1K-dCteg3UxNgBLbfoUSQ1mIc2ouKIDDW", "name": "প্রথম আলো (১) - সুনীল গঙ্গোপাধ্যায়.pdf", "size_mb": 26.17, "path": "Books/Bangla/India/উপন্যাস/সুনীল গঙ্গোপাধ্যায়", "pages": "419", "decision_reason": "keep_most_complete_pages=419_smallest_among_complete"}, {"group_title": "bangla::কোথাও কেউ নেই", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1cSlFvnJX_qtRU5DAnmFU0lQZrauYrfgs", "name": "কোথাও কেউ নেই - হুমায়ুন আহমেদ.pdf", "size_mb": 14.95, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "617", "decision_reason": "keep_most_complete_pages=617_smallest_among_complete"}, {"group_title": "bangla::চাচা চৌধুরী আর রাকা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1CVrbMr08y2u_tRuK12JvYzKqX8rMh-f6", "name": "চাচা চৌধুরী আর রাকা.pdf", "size_mb": 44.7, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "62", "decision_reason": "same_pages=62_larger_or_duplicate_scan"}, {"group_title": "bangla::চাচা চৌধুরী আর রাকা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1DBSykHQGbBydATPuqlwkXAr4rXO1AUzz", "name": "চাচা চৌধুরী আর রাকা - প্রাণ কুমার শর্মা.pdf", "size_mb": 24.81, "path": "Books/Bangla/India/শিশু ও কিশোর/প্রাণ কুমার শর্মা", "pages": "62", "decision_reason": "keep_most_complete_pages=62_smallest_among_complete"}, {"group_title": "bangla::harry potter and the order of the phoenix", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1w9-CzC9ON_2uIplh9yECbdGaVtBRmNBJ", "name": "Harry Potter and the Order of the Phoenix (Bangla 2) - J.K. Rowling.pdf", "size_mb": 18.51, "path": "Books/Bangla/England/শিশু ও কিশোর/জে কে রাওলিং", "pages": "688", "decision_reason": "same_pages_subpair=688_larger_duplicate_other_edition_held"}, {"group_title": "bangla::harry potter and the order of the phoenix", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Tgp66Pxc4AzRiVXFAKIrMyoqxLVJ6WeY", "name": "Harry Potter and the Order of the Phoenix - J.K. Rowling.pdf", "size_mb": 7.62, "path": "Books/Bangla/England/শিশু ও কিশোর/J.K. Rowling", "pages": "891", "decision_reason": "keep_most_complete_pages=891_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v6", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1vC_PKk6M9qvp9fa85lZji9CDNjp8gUUG", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ৬", "size_mb": 23.21, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "934", "decision_reason": "keep_most_complete_pages=934_smallest_among_complete"}, {"group_title": "english::bleak house", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Wcol1ZQKZyc9jkWSu7X57hm61P-fJA7X", "name": "bleak-house.pdf", "size_mb": 45.12, "path": "Books/English/England/Novel/Charles Dickens", "pages": "860", "decision_reason": "keep_most_complete_pages=860_smallest_among_complete"}, {"group_title": "english::bleak house", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1DdSK1ay_ssxZSjRiQ91EipSEPQkb8eG1", "name": "[Charles Dickens] Bleak House.pdf", "size_mb": 21.91, "path": "Books/English/England/Novel/Charles Dickens", "pages": "848", "decision_reason": "near_same_pages=848_vs_keep=860_ratio=0.99"}, {"group_title": "bangla::মিসির আলি অমনিবাস::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1f-qTM5eXMCGs4H8FuFLMTRWqhwsHfr_2", "name": "মিসির আলি অমনিবাস ১ - হুমায়ূন আহমেদ.pdf", "size_mb": 21.87, "path": "Books/Bangla/Bangladesh/প্রবন্ধ ও নন-ফিকশন/হুমায়ূন আহমেদ", "pages": "528", "decision_reason": "same_pages=528_larger_or_duplicate_scan"}, {"group_title": "bangla::মিসির আলি অমনিবাস::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1pGg9z4NoRNWuX9waFANtqzsIleUMIF_A", "name": "মিসির আলি অমনিবাস ১ - হুমায়ুন আহমেদ.pdf", "size_mb": 21.85, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "528", "decision_reason": "keep_most_complete_pages=528_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v5", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "10ZmGaxff_CrOZEWswrFcAiiHNdt4G5aS", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ৫", "size_mb": 21.44, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "915", "decision_reason": "keep_most_complete_pages=915_smallest_among_complete"}, {"group_title": "english::integrating landscapes agroforestry for biodiversity conservation and food sovereignty", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1PZp8Yr2DNUJ07EPvwf4xNZkEtXLIUrXt", "name": "Integrating Landscapes: Agroforestry for Biodiversity Conservation and Food Sovereignty - Florencia Montagnini.pdf", "size_mb": 45.17, "path": "Books/English/USA/Non-fiction/Florencia Montagnini", "pages": "736", "decision_reason": "keep_most_complete_pages=736_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v3", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1CIWrq_mGaJ0TeXZHpurmR2b7PmaP1Mw9", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ৩", "size_mb": 20.45, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "1297", "decision_reason": "keep_most_complete_pages=1297_smallest_among_complete"}, {"group_title": "english::7 habits of highly effective teens", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1vYQjvOr-EMecUtzASnSbPArxx0_2to4A", "name": "The 7 Habits of Highly Effective Teens - Sean Covey (1998).pdf", "size_mb": 20.45, "path": "Books/English/USA/Self-development/Sean Covey", "pages": "105", "decision_reason": "same_pages=105_larger_or_duplicate_scan"}, {"group_title": "english::7 habits of highly effective teens", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1hydaQ8Lqd6_Mxc7Bcr3Pwk8-R-Qorv6Q", "name": "The 7 Habits of Highly Effective Teens by Sean Covey copy.pdf", "size_mb": 20.44, "path": "Books/English/USA/Self-development/Sean Covey", "pages": "105", "decision_reason": "keep_most_complete_pages=105_smallest_among_complete"}, {"group_title": "bangla::ভারতবর্ষীয় উপাসক সম্প্রদায়::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1d8f_0ZAMzi6akGwrtt59lclSuJFeyYdU", "name": "ভারতবর্ষীয় উপাসক সম্প্রদায় - Part 1 - অক্ষয়কুমার দত্ত.pdf", "size_mb": 21.04, "path": "Books/Bangla/India/প্রবন্ধ ও নন-ফিকশন/অক্ষয়কুমার দত্ত", "pages": "466", "decision_reason": "keep_most_complete_pages=466_smallest_among_complete"}, {"group_title": "bangla::ভারতবর্ষীয় উপাসক সম্প্রদায়::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1QN7GWvIOgewOrsWE2pZcn71LGNhjtJZP", "name": "ভারতবর্ষীয় উপাসক সম্প্রদায় ১.pdf", "size_mb": 20.22, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "462", "decision_reason": "same_pages=462_larger_or_duplicate_scan"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v8", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1VbpgfoQ05NNvwADr8AjCkGz14ThM_4l2", "name": "রবীন্দ্র রচনাবলী খণ্ড ০৮ - রবীন্দ্রনাথ ঠাকুর.pdf", "size_mb": 21.59, "path": "Books/Bangla/India/রবীন্দ্রনাথ ঠাকুর", "pages": "569", "decision_reason": "keep_most_complete_pages=569_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v8", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1sM2RmPzqcARbLlolOL6Rynm5MkYCYyoE", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ৮.pdf", "size_mb": 19.8, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "563", "decision_reason": "near_same_pages=563_vs_keep=569_ratio=0.99"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v4", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "139-UFWCrufbr_Ghz8wvXHvRK2MIPiM6Y", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ৪", "size_mb": 19.28, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "1037", "decision_reason": "keep_most_complete_pages=1037_smallest_among_complete"}, {"group_title": "bangla::সোফির জগৎ", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1fEC5l3I3pXd7ySfNeSwsBvYjiDiLyJxl", "name": "সোফির জগৎ - ইয়োস্তাইন গোর্দার (1991).pdf", "size_mb": 19.38, "path": "Books/Bangla/Norway/প্রবন্ধ ও নন-ফিকশন/Jostein Gaarder", "pages": "516", "decision_reason": "same_pages=516_larger_or_duplicate_scan"}, {"group_title": "bangla::সোফির জগৎ", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "10VDOqqcGwGtVOJEt9ei-zLBZbX1wzfZA", "name": "সোফির জগৎ.pdf", "size_mb": 19.2, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "516", "decision_reason": "keep_most_complete_pages=516_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1uaG-DDV5dP48Ez6ewEiWHA20cuA61GxX", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ১", "size_mb": 18.51, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "1109", "decision_reason": "keep_most_complete_pages=1109_smallest_among_complete"}, {"group_title": "bangla::কঙ্গোয় টিনটিন", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1DA7EY7EbV70BJrE-YzUvE1A8yI7QvttY", "name": "কঙ্গোয় টিনটিন.pdf", "size_mb": 80.15, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::কঙ্গোয় টিনটিন", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "18k1gHEfSKQLVj1DaOCOjhr55BFYTgPhI", "name": "কঙ্গোয় টিনটিন - হার্জে (1931).pdf", "size_mb": 18.26, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::গোয়েন্দা ইন্দ্রনাথ রুদ্র সমগ্র", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "136fUd-zA6AyherVwH7lGMSk0zCwTWc-N", "name": "গোয়েন্দা ইন্দ্রনাথ রুদ্র সমগ্র - অদ্রীশ বর্ধন (1965).pdf", "size_mb": 17.77, "path": "Books/Bangla/India/অদ্রীশ বর্ধন", "pages": "230", "decision_reason": "same_pages=230_larger_or_duplicate_scan"}, {"group_title": "bangla::গোয়েন্দা ইন্দ্রনাথ রুদ্র সমগ্র", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1wpIXzT-hCBYFxUjARkXDpvsJexS61hzM", "name": "গোয়েন্দা ইন্দ্রনাথ রুদ্র সমগ্র - অদ্রীশ বর্ধন.pdf", "size_mb": 17.56, "path": "Books/Bangla/India/অদ্রীশ বর্ধন", "pages": "230", "decision_reason": "keep_most_complete_pages=230_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v10", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1Z6JKLQkN6JcQQsOn2cyRK-NZzd0ZzD1K", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ১০.pdf", "size_mb": 15.42, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "660", "decision_reason": "same_pages=660_larger_or_duplicate_scan"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v10", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1aIueUFiIb4qY6pcuYVLmDIH4wczNhOGp", "name": "রবীন্দ্র রচনাবলী ১০ম খণ্ড - রবীন্দ্রনাথ ঠাকুর.pdf", "size_mb": 15.38, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর", "pages": "660", "decision_reason": "keep_most_complete_pages=660_smallest_among_complete"}, {"group_title": "bangla::সায়েন্স ফিকশন সমগ্র::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1kZxp8cqoERBWmJtZX3UXWXE6HNW38CYL", "name": "সায়েন্স ফিকশন সমগ্র ১ - হুমায়ূন আহমেদ.pdf", "size_mb": 15.52, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "419", "decision_reason": "same_pages=419_larger_or_duplicate_scan"}, {"group_title": "bangla::সায়েন্স ফিকশন সমগ্র::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ZAtS0eUdzLyK07sPUHStopwTOJMs4G3O", "name": "সায়েন্স ফিকশন সমগ্র ১ - হুমায়ূন আহমেদ.pdf", "size_mb": 15.33, "path": "Books/Bangla/Bangladesh/উপন্যাস/হুমায়ূন আহমেদ", "pages": "419", "decision_reason": "keep_most_complete_pages=419_smallest_among_complete"}, {"group_title": "bangla::ফারাওয়ের চুরুট", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "12qL0HLdb7-Av0x8y0w1YEQPVATaUntAj", "name": "ফারাওয়ের চুরুট.pdf", "size_mb": 96.65, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "64", "decision_reason": "same_pages=64_larger_or_duplicate_scan"}, {"group_title": "bangla::ফারাওয়ের চুরুট", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ybe4Sq6DKpLtu1-IzkbHfiakrVoDvZhu", "name": "ফারাওয়ের চুরুট - হার্জে (1934).pdf", "size_mb": 15.28, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::ফায়ারফক্স", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1S2IgfSZcqjptmKESWrPLWZ7J4SJLO90i", "name": "ক্রেইগ টমাস ফায়ারফক্স.pdf", "size_mb": 15.37, "path": "Books/Bangla/Wales/উপন্যাস/ক্রেইগ টমাস", "pages": "10", "decision_reason": "same_pages=10_larger_or_duplicate_scan"}, {"group_title": "bangla::ফায়ারফক্স", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1RRtvHPZ4RFDT4-92RXHHDP_XlRMPul3t", "name": "ফায়ারফক্স - ক্রেইগ টমাস (2010).pdf", "size_mb": 15.26, "path": "Books/Bangla/Wales/উপন্যাস/ক্রেইগ টমাস", "pages": "10", "decision_reason": "keep_most_complete_pages=10_smallest_among_complete"}, {"group_title": "bangla::চাঁদে টিনটিন", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1HhkwtgvM5It-YEwC8QZ1X5zCntAAfLOU", "name": "চাঁদে টিনটিন.pdf", "size_mb": 60.28, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::চাঁদে টিনটিন", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1GTbxzqChT21iB_qNQzz2CMoWwkhUvsNV", "name": "চাঁদে টিনটিন - হার্জে (1954).pdf", "size_mb": 14.91, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::তিব্বতে টিনটিন", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1x2uZo461AfrhMQ8fztAcx8g4Xo2CRtqx", "name": "তিব্বতে টিনটিন.pdf", "size_mb": 75.95, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "64", "decision_reason": "same_pages=64_larger_or_duplicate_scan"}, {"group_title": "bangla::তিব্বতে টিনটিন", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1kqe1DZDW3QH8CQ-HI4AhQnkqdOUWITpu", "name": "তিব্বতে টিনটিন - হার্জে (1960).pdf", "size_mb": 14.8, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::আলোছায়ার খেলা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1B8sD30Jwq9HYgs8vMi5RrcsgNF_h5kg7", "name": "আলোছায়ার খেলা.pdf", "size_mb": 14.73, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "190", "decision_reason": "same_pages=190_larger_or_duplicate_scan"}, {"group_title": "bangla::আলোছায়ার খেলা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1SBiYrQSmcl4Sv5A6gTXQ5ZMpVBDW_jWr", "name": "আলোছায়ার খেলা - আগাথা ক্রিস্টি.pdf", "size_mb": 14.69, "path": "Books/Bangla/England/গোয়েন্দা ও থ্রিলার/আগাথা ক্রিস্টি", "pages": "188", "decision_reason": "keep_most_complete_pages=188_smallest_among_complete"}, {"group_title": "bangla::মোবাইল ফটোগ্রাফি", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1e3dVg_yYpsObaQZr5oiUuqJ07xe4LXCg", "name": "মোবাইল ফটোগ্রাফি by Sadman Sadiq.pdf", "size_mb": 19.14, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "104", "decision_reason": "same_pages=104_larger_or_duplicate_scan"}, {"group_title": "bangla::মোবাইল ফটোগ্রাফি", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ajAWJyd0dCmpB0EnMDFitiI4p-bwVMRr", "name": "মোবাইল ফটোগ্রাফি - সাদমান সাদিক.pdf", "size_mb": 14.5, "path": "Books/Bangla/Bangladesh/Non-fiction/আয়মান সাদিক ও সাদমান সাদিক", "pages": "104", "decision_reason": "keep_most_complete_pages=104_smallest_among_complete"}, {"group_title": "english::body language", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1qpx0vxcgODyyexLP39TNLPi1Ew7zxYvi", "name": "Body Language.pdf", "size_mb": 56.43, "path": "Books/English/USA/Self-development", "pages": "90", "decision_reason": "same_pages=90_larger_or_duplicate_scan"}, {"group_title": "english::body language", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1KckcEA_xK15_0wv_AUqmFfiDhtZiEdlE", "name": "Body Language - Allan Pease.pdf", "size_mb": 14.49, "path": "Books/English/Australia/Self-development/Allan Pease", "pages": "89", "decision_reason": "keep_most_complete_pages=89_smallest_among_complete"}, {"group_title": "bangla::সিক্রেটস অব জায়োনিজম", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "19cAfpD2a23GG3dibfiL5XOqJQH218qux", "name": "সিক্রেটস অব জায়োনিজম - হেনরি ফোর্ড (2020).pdf", "size_mb": 33.94, "path": "Books/Bangla/Bangladesh/Non-fiction/হেনরি ফোর্ড", "pages": "294", "decision_reason": "same_pages=294_larger_or_duplicate_scan"}, {"group_title": "bangla::সিক্রেটস অব জায়োনিজম", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1zvOrUXI3gdj9Yz4u79-TR2fgQHk_gSjB", "name": "সিক্রেটস অব জায়োনিজম - হেনরি ফোর্ড.pdf", "size_mb": 13.9, "path": "Books/Bangla/USA/Non-fiction/হেনরি ফোর্ড", "pages": "294", "decision_reason": "keep_most_complete_pages=294_smallest_among_complete"}, {"group_title": "bangla::বিজ্ঞানরহস্য", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1sEUuDSMP8VISh1jrv-uSOY7J84VMEl-X", "name": "বিজ্ঞানরহস্য.pdf", "size_mb": 38.91, "path": "Books/Bangla/Bangladesh/গোয়েন্দা ও থ্রিলার", "pages": "552", "decision_reason": "keep_most_complete_pages=552_smallest_among_complete"}, {"group_title": "bangla::hide and seek", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1NTu6RvO1NKOL-AxJhdC5h7Z44o6KcTF2", "name": "Hide and Seek (Bangla 2) - James Patterson.pdf", "size_mb": 15.49, "path": "Books/Bangla/USA/গোয়েন্দা ও থ্রিলার/জেমস প্যাটারসন", "pages": "330", "decision_reason": "keep_most_complete_pages=330_smallest_among_complete"}, {"group_title": "bangla::hide and seek", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1cwkMJjr2mGiSKO0vrGzL7law6wrJ_K3e", "name": "Hide and Seek (Bangla) - James Patterson.pdf", "size_mb": 13.5, "path": "Books/Bangla/USA/গোয়েন্দা ও থ্রিলার/জেমস প্যাটারসন", "pages": "", "decision_reason": "broken_pdf_full_download_pdfinfo_failed_no_trailer_complete_copy_exists"}, {"group_title": "bangla::ফ্লাইট 714", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1JpRVB0tdtlSvZHhYUrfoRu_jreSq-yaG", "name": "ফ্লাইট ৭১৪.pdf", "size_mb": 60.49, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "keep_most_complete_pages=66_smallest_among_complete"}, {"group_title": "bangla::এক ডজন গল্প আর্থার কোনান ডয়েল", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1Tun77VY-ATlBhFgHJAgqr6uJznwsF9V8", "name": "এক ডজন গল্প আর্থার কোনান ডয়েল.pdf", "size_mb": 13.14, "path": "Books/Bangla/England/গোয়েন্দা ও থ্রিলার/আর্থার কোনান ডয়েল", "pages": "172", "decision_reason": "same_pages=172_larger_or_duplicate_scan"}, {"group_title": "bangla::এক ডজন গল্প আর্থার কোনান ডয়েল", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1aeNhRUU1ZM_iJHT12MS-Ud8lme3-8sPr", "name": "এক ডজন গল্প আর্থার কোনান ডয়েল.pdf", "size_mb": 13.13, "path": "Books/Bangla/England/গোয়েন্দা ও থ্রিলার/আর্থার কোনান ডয়েল", "pages": "171", "decision_reason": "keep_most_complete_pages=171_smallest_among_complete"}, {"group_title": "bangla::মমির অভিশাপ", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1V6l1xP2WS15Z1MQcZmi0SQxmjGCVU9zn", "name": "মমির অভিশাপ.pdf", "size_mb": 67.02, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::মমির অভিশাপ", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1K9bNEdD06VXqBAYoiPnQ3pjjhb9oKWuD", "name": "মমির অভিশাপ - হার্জে (1948).pdf", "size_mb": 13.11, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "65", "decision_reason": "keep_most_complete_pages=65_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v11", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "14pu9zdTGFcprseCUtwtkxnXUHHO2Glsd", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ১১", "size_mb": 30.5, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "817", "decision_reason": "keep_most_complete_pages=817_smallest_among_complete"}, {"group_title": "bangla::কালো সোনার দেশে", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1IlfNVrbjsTRgFyUhNoLezjV-zhCZfzpD", "name": "কালো সোনার দেশে.pdf", "size_mb": 84.58, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::কালো সোনার দেশে", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1cWmeu1rw-5Ngzl90x_xySczvUu78b5M2", "name": "কালো সোনার দেশে - হার্জে (1950).pdf", "size_mb": 12.8, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::বিপ্লবীদের দঙ্গলে", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1WDAx6LIDm3F5AbnGQKcOWQ7rLiGcEJ-u", "name": "বিপ্লবীদের দঙ্গলে.pdf", "size_mb": 97.78, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "64", "decision_reason": "same_pages=64_larger_or_duplicate_scan"}, {"group_title": "bangla::বিপ্লবীদের দঙ্গলে", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1-TbLY9uuDRii0R-eLl6XhZeOfzUSRdUh", "name": "বিপ্লবীদের দঙ্গলে - হার্জে (1976).pdf", "size_mb": 12.77, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::আবার আমি আসব", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1MigQkDFT8Gj3V6zOj5o6B5I392Gx9cnU", "name": "আবার আমি আসব - আশুতোষ মুখোপাধ্যায়.pdf", "size_mb": 13.63, "path": "Books/Bangla/India/উপন্যাস/আশুতোষ মুখোপাধ্যায়", "pages": "218", "decision_reason": "keep_most_complete_pages=218_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v14", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1WJgzdkUiJoYDmjxVN9A1PP0m9CuUWUvK", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ১৪.pdf", "size_mb": 12.66, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "553", "decision_reason": "same_pages=553_larger_or_duplicate_scan"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v14", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1c7BtENLZ_LW6_BFT4gHG4mLKHiB256r_", "name": "রবীন্দ্র রচনাবলী খণ্ড ১৪ - রবীন্দ্রনাথ ঠাকুর.pdf", "size_mb": 12.62, "path": "Books/Bangla/India/রবীন্দ্রনাথ ঠাকুর", "pages": "553", "decision_reason": "keep_most_complete_pages=553_smallest_among_complete"}, {"group_title": "bangla::লাভিং ওয়াইফ", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1pDRzYupdrqdxf-by-K0Rt3g5oY7MinEr", "name": "লাভিং ওয়াইফ.pdf", "size_mb": 26.86, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "68", "decision_reason": "same_pages=68_larger_or_duplicate_scan"}, {"group_title": "bangla::লাভিং ওয়াইফ", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1StLQmv_yoNPfJwaXKS1l8zSgDmzAu3nm", "name": "লাভিং ওয়াইফ - জাকারিয়া মুস্তাফি.pdf", "size_mb": 12.59, "path": "Books/Bangla/Bangladesh/Islamic", "pages": "68", "decision_reason": "keep_most_complete_pages=68_smallest_among_complete"}, {"group_title": "bangla::think and grow rich", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1L6KF05Xqxeicn2VCWpRFHJzSIuKrlKiE", "name": "Think and Grow Rich (Bangla) - Napoleon Hill.pdf", "size_mb": 5.75, "path": "Books/Bangla/USA/আত্মউন্নয়ন/নেপোলিয়ন হিল", "pages": "173", "decision_reason": "same_pages=173_larger_or_duplicate_scan"}, {"group_title": "bangla::think and grow rich", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1HcvWibPX5krN0BVhD1qbeCMmeIFEYc57", "name": "Think and Grow Rich (Bangla) - Napoleon Hill.pdf", "size_mb": 5.61, "path": "Books/Bangla/USA/আত্মউন্নয়ন/নেপোলিয়ন হিল", "pages": "173", "decision_reason": "keep_most_complete_pages=173_smallest_among_complete"}, {"group_title": "bangla::think and grow rich", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1NXLFKcYsgV9CO43mtLPd119TgI_jtZCF", "name": "Think and Grow Rich (Bangla 2) - Napoleon Hill.pdf", "size_mb": 4.85, "path": "Books/Bangla/USA/আত্মউন্নয়ন/নেপোলিয়ন হিল", "pages": "", "decision_reason": "broken_pdf_full_download_pdfinfo_failed_no_trailer_complete_copy_exists"}, {"group_title": "bangla::think and grow rich", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1HkHxpXgQPKR2aZj08o-fmnHGz85v4Fda", "name": "Think and Grow Rich (Bangla 3) - Napoleon Hill.pdf", "size_mb": 2.1, "path": "Books/Bangla/USA/আত্মউন্নয়ন/নেপোলিয়ন হিল", "pages": "", "decision_reason": "broken_pdf_full_download_pdfinfo_failed_no_trailer_complete_copy_exists"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v9", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1WFVobSUOIg94EBcSv17QIr70gGlme1FA", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ৯.pdf", "size_mb": 12.51, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "565", "decision_reason": "same_pages=565_larger_or_duplicate_scan"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v9", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1jlBhCpK8zELFrP3K7HC3CL8rFw6rKMet", "name": "রবীন্দ্র রচনাবলী (খণ্ড ৯) - রবীন্দ্রনাথ ঠাকুর.pdf", "size_mb": 12.46, "path": "Books/Bangla/India/রবীন্দ্রনাথ ঠাকুর", "pages": "565", "decision_reason": "keep_most_complete_pages=565_smallest_among_complete"}, {"group_title": "bangla::good earth", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1qXtNnr6MifHmM125ntSw_Gf1cGgjhji3", "name": "The Good Earth (Bangla) - Pearl S. Buck.pdf", "size_mb": 12.44, "path": "Books/Bangla/USA/উপন্যাস/Pearl S. Buck", "pages": "304", "decision_reason": "keep_most_complete_pages=304_smallest_among_complete"}, {"group_title": "bangla::আমেরিকায় টিনটিন", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "12O-RAixdUthc5qdHePr8G0kOfrv-2jUl", "name": "আমেরিকায় টিনটিন.pdf", "size_mb": 65.98, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "65", "decision_reason": "same_pages=65_larger_or_duplicate_scan"}, {"group_title": "bangla::আমেরিকায় টিনটিন", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1nQ3jsdF-KFI9eiSSu4WRhDRFAHfXERu4", "name": "আমেরিকায় টিনটিন - হার্জে (1932).pdf", "size_mb": 12.38, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::মেঘ বলেছে যাব যাব", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "138hfGfk4jHl1shj6xA-BS38qlThTbS74", "name": "মেঘ বলেছে যাব যাব - হুমায়ুন আহমেদ.pdf", "size_mb": 12.87, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "248", "decision_reason": "same_pages=248_larger_or_duplicate_scan"}, {"group_title": "bangla::মেঘ বলেছে যাব যাব", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1CuW46FtsosBAkFyI-FP2tJZTGDUUwlCX", "name": "মেঘ বলেছে যাব যাব - হুমায়ূন আহমেদ (1993).pdf", "size_mb": 12.31, "path": "Books/Bangla/Bangladesh/উপন্যাস/Humayun Ahmed", "pages": "250", "decision_reason": "keep_most_complete_pages=250_smallest_among_complete"}, {"group_title": "bangla::বিভং", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1tp1T-qlmvCap76TAN2tVLspuDs2jUxrr", "name": "বিভং - নাবিল মুহতাসিম.pdf", "size_mb": 39.02, "path": "Books/Bangla/Bangladesh/নাবিল মুহতাসিম", "pages": "195", "decision_reason": "same_pages=195_larger_or_duplicate_scan"}, {"group_title": "bangla::বিভং", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1VUB6dZaeQBSIrjlcnteq0EOiQUF6P-rr", "name": "বিভং ( ) - নাবিল মুহতাসিম.pdf", "size_mb": 12.29, "path": "Books/Bangla/Bangladesh/নাবিল মুহতাসিম", "pages": "195", "decision_reason": "keep_most_complete_pages=195_smallest_among_complete"}, {"group_title": "bangla::atomic habits", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1pJp0fKtbOcyLvfxkW-VztFr6q90oSGt-", "name": "Atomic Habits (Bangla) - James Clear.pdf", "size_mb": 12.08, "path": "Books/Bangla/USA/আত্মউন্নয়ন/জেমস ক্লিয়ার", "pages": "295", "decision_reason": "keep_most_complete_pages=295_smallest_among_complete"}, {"group_title": "bangla::সূর্যদেবের বন্দি", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1w-IE0-s6WaBgrx9JcKjM0l1mUHSzTDwg", "name": "সূর্যদেবের বন্দি.pdf", "size_mb": 83.5, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::সূর্যদেবের বন্দি", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ZVZ4qSgDv8O6f7be0YTSnyiMJZJrhX31", "name": "সূর্যদেবের বন্দি - হার্জে (1949).pdf", "size_mb": 12.07, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "66", "decision_reason": "keep_most_complete_pages=66_smallest_among_complete"}, {"group_title": "bangla::absolute power", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1MKms1JtDIM6h_a23JVQaAHKB7DNTOCAv", "name": "Absolute Power (Bangla) - David Baldacci.pdf", "size_mb": 17.09, "path": "Books/Bangla/USA/গোয়েন্দা ও থ্রিলার/ডেভিড বালডাচি", "pages": "342", "decision_reason": "same_pages=342_larger_or_duplicate_scan"}, {"group_title": "bangla::absolute power", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1bvqCDxqWzkWTj-1U3w6gMnoLGETYiq88", "name": "Absolute Power (Bangla 2) - David Baldacci.pdf", "size_mb": 12.0, "path": "Books/Bangla/USA/গোয়েন্দা ও থ্রিলার/ডেভিড বালডাচি", "pages": "344", "decision_reason": "keep_most_complete_pages=344_smallest_among_complete"}, {"group_title": "bangla::বোম্বেটে জাহাজ", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1aHsIU5zhDoNn0iPLqtrRJDB1H5OhQcQu", "name": "বোম্বেটে জাহাজ.pdf", "size_mb": 62.21, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::বোম্বেটে জাহাজ", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1jywFmuyVdZpOVb-lnHrHylw4JDoVFLOx", "name": "বোম্বেটে জাহাজ - হার্জে (1943).pdf", "size_mb": 11.97, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::পরাশর সমগ্র", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1K45hrt023tDYT8SQ0w4plKn3v7NgdZGk", "name": "পরাশর সমগ্র - প্রেমেন্দ্র মিত্র.pdf", "size_mb": 14.72, "path": "Books/Bangla/India/গোয়েন্দা ও থ্রিলার/প্রেমেন্দ্র মিত্র", "pages": "193", "decision_reason": "keep_most_complete_pages=193_smallest_among_complete"}, {"group_title": "bangla::ওটোকারের রাজদন্ড", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1QDzVGmUg-HtYJ9kNOwaeARSIVIM1Rf4g", "name": "ওটোকারের রাজদন্ড.pdf", "size_mb": 93.89, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::ওটোকারের রাজদন্ড", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "18AIDjXr_Bnj0nLIH38MF_FBd0K0GBNTR", "name": "ওটোকারের রাজদন্ড - হার্জে (1939).pdf", "size_mb": 11.91, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "66", "decision_reason": "keep_most_complete_pages=66_smallest_among_complete"}, {"group_title": "bangla::এখন যৌবন যার", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "13dWpMF9hH_t5iEj4I4fNFt8vOAyAdkoL", "name": "এখন যৌবন যার - যুলফিকার আহমদ নকশবন্দী (2022).pdf", "size_mb": 22.22, "path": "Books/Bangla/Pakistan/Islamic", "pages": "367", "decision_reason": "keep_most_complete_pages=367_smallest_among_complete"}, {"group_title": "bangla::এখন যৌবন যার", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1JYI5lvLVAO8G0LogU-iPcJuii56wxLFo", "name": "এখন যৌবন যার - যুলফিকার আহমদ নকশবন্দী.pdf", "size_mb": 11.8, "path": "Books/Bangla/Pakistan/Islamic/যুলফিকার আহমদ নকশবন্দী", "pages": "", "decision_reason": "broken_pdf_full_download_pdfinfo_failed_no_trailer_complete_copy_exists"}, {"group_title": "bangla::miracle morning", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1v4EeMFjv0HfPyWL2IT_pCWWbMcK95L0T", "name": "The Miracle Morning (Bangla) - Hal Elrod.pdf", "size_mb": 30.69, "path": "Books/Bangla/USA/আত্মউন্নয়ন/হাল এলরড", "pages": "162", "decision_reason": "same_pages=162_larger_or_duplicate_scan"}, {"group_title": "bangla::miracle morning", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1uZcX8OHmO_rNL3Ph6sNMLr_FsWkZax6q", "name": "The Miracle Morning (Bangla 2) - Hal Elrod.pdf", "size_mb": 11.77, "path": "Books/Bangla/USA/আত্মউন্নয়ন/হ্যাল এলরড", "pages": "162", "decision_reason": "keep_most_complete_pages=162_smallest_among_complete"}, {"group_title": "bangla::ভ্রমণ অমনিবাস::v1", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1dEG6DhLRFUVFp-veZrU93c539TimBYP1", "name": "ভ্রমণ অমনিবাস [খণ্ড-১].pdf", "size_mb": 29.06, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "375", "decision_reason": "near_same_pages=375_vs_keep=380_ratio=0.99"}, {"group_title": "bangla::ভ্রমণ অমনিবাস::v1", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1rKpm9IaHxEqMhcKfEMQJc__Erjo280km", "name": "ভ্রমণ অমনিবাস ১ - উমাপ্রসাদ মুখোপাধ্যায়.pdf", "size_mb": 11.66, "path": "Books/Bangla/India/প্রবন্ধ ও নন-ফিকশন/উমাপ্রসাদ মুখোপাধ্যায়", "pages": "380", "decision_reason": "keep_most_complete_pages=380_smallest_among_complete"}, {"group_title": "bangla::নীলকমল", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "15ql2m66dppw9qjrhJcKGBYsoz_vEEaao", "name": "নীলকমল.pdf", "size_mb": 91.15, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "66", "decision_reason": "same_pages=66_larger_or_duplicate_scan"}, {"group_title": "bangla::নীলকমল", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1hafhNvGNf2q5a0iPHAaiX-xL47d7nxf3", "name": "নীলকমল - হার্জে (1936).pdf", "size_mb": 11.61, "path": "Books/Bangla/Belgium/শিশু ও কিশোর/Hergé", "pages": "64", "decision_reason": "keep_most_complete_pages=64_smallest_among_complete"}, {"group_title": "bangla::orientalism", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Ul9NVcFdEMyHqHJyemd-BT9TuseoYFsR", "name": "Orientalism (Bangla 2) - Edward Said.pdf", "size_mb": 16.52, "path": "Books/Bangla/USA/প্রবন্ধ ও নন-ফিকশন/এডওয়ার্ড সাঈদ", "pages": "427", "decision_reason": "keep_most_complete_pages=427_smallest_among_complete"}, {"group_title": "bangla::সায়েন্স ফিকশন সমগ্র::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "185hgYr_sUpqIIb76s4_mSEHsI8FB_tT_", "name": "সায়েন্স ফিকশন সমগ্র ২ - হুমায়ূন আহমেদ.pdf", "size_mb": 11.44, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "292", "decision_reason": "same_pages=292_larger_or_duplicate_scan"}, {"group_title": "bangla::সায়েন্স ফিকশন সমগ্র::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1jDOv18sFAI-eNMd5XMgnMdLuuGx13zNK", "name": "সায়েন্স ফিকশন সমগ্র ২ - হুমায়ূন আহমেদ.pdf", "size_mb": 11.33, "path": "Books/Bangla/Bangladesh/উপন্যাস/হুমায়ূন আহমেদ", "pages": "292", "decision_reason": "keep_most_complete_pages=292_smallest_among_complete"}, {"group_title": "bangla::নির্বাচিত ভুতের গল্প", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1uJxSw2sfAVBfQu0Kg17GHVaCLuHPSz2v", "name": "নির্বাচিত ভুতের গল্প - হুমায়ূন আহমেদ.pdf", "size_mb": 11.68, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "204", "decision_reason": "keep_most_complete_pages=204_smallest_among_complete"}, {"group_title": "bangla::নির্বাচিত ভুতের গল্প", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1hNTTI2ZVVthxDBD8PDUwLNIB11MXLugg", "name": "নির্বাচিত ভুতের গল্প - হুমায়ুন আহমেদ.pdf", "size_mb": 11.27, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "10", "decision_reason": "clear_partial_pages=10_vs_keep=204_ratio=0.05"}, {"group_title": "bangla::নবনী", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1sJFYOuAfWj3HP7b9Qs632tR01MEmQXYW", "name": "নবনী - হুমায়ূন আহমেদ.pdf", "size_mb": 12.18, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "105", "decision_reason": "same_pages=105_larger_or_duplicate_scan"}, {"group_title": "bangla::নবনী", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "15a-DIclLq6pJBX5aO_qew-eUH-P_MLk5", "name": "নবনী - হুমায়ূন আহমেদ (1993).pdf", "size_mb": 11.09, "path": "Books/Bangla/Bangladesh/উপন্যাস/Humayun Ahmed", "pages": "103", "decision_reason": "keep_most_complete_pages=103_smallest_among_complete"}, {"group_title": "bangla::নির্বাচিত ভূতের গল্প", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1LgnQOMZ94iIgoDtfhIKYMkehiy43jpRU", "name": "নির্বাচিত ভূতের গল্প.pdf", "size_mb": 20.4, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "409", "decision_reason": "keep_most_complete_pages=409_smallest_among_complete"}, {"group_title": "bangla::magic of thinking big", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1zT2504H8dh585zpkyAPCxg5UlgzNgOn3", "name": "The Magic of Thinking Big (Bangla) - David J. Schwartz.pdf", "size_mb": 11.47, "path": "Books/Bangla/USA/আত্মউন্নয়ন/David J. Schwartz", "pages": "188", "decision_reason": "keep_most_complete_pages=188_smallest_among_complete"}, {"group_title": "bangla::magic of thinking big", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1pSbtFVVH6eKgWRYx8S2Dan_zmomSo3BS", "name": "The Magic of Thinking Big (Bangla 3) - David J. Schwartz.pdf", "size_mb": 10.34, "path": "Books/Bangla/USA/আত্মউন্নয়ন/ডেভিড জে. শোয়ার্টজ", "pages": "174", "decision_reason": "near_same_pages=174_vs_keep=188_ratio=0.93"}, {"group_title": "bangla::magic of thinking big", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1RvWE_ojYY5lfPageZzC0hmV3kkDTHj3S", "name": "The Magic of Thinking Big (Bangla 2) - David J. Schwartz.pdf", "size_mb": 0.39, "path": "Books/Bangla/USA/আত্মউন্নয়ন/ডেভিড জে. শোয়ার্টজ", "pages": "", "decision_reason": "broken_pdf_full_download_pdfinfo_failed_no_trailer_complete_copy_exists"}, {"group_title": "bangla::আসহাবে রাসূলের জীবনকথা::v5", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "10wh9wGVF66imuKb8foWHzv2m7-UqjIdY", "name": "আসহাবে রাসূলের জীবনকথা - মুহাম্মদ আবদুল মা'বুদ - খণ্ড ৫", "size_mb": 10.74, "path": "Books/Bangla/Bangladesh/Islamic/আসহাবে রাসূলের জীবনকথা - মুহাম্মদ আবদুল মা'বুদ", "pages": "284", "decision_reason": "same_pages=284_larger_or_duplicate_scan"}, {"group_title": "bangla::আসহাবে রাসূলের জীবনকথা::v5", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1SQIJGvk10nYjRXyzCYenAw6zouV23c-p", "name": "আসহাবে রাসূলের জীবনকথা ৫ম খণ্ড - মুহাম্মদ আবদুল মা'বুদ.pdf", "size_mb": 10.69, "path": "Books/Bangla/Bangladesh/Islamic/আসহাবে রাসূলের জীবনকথা - মুহাম্মদ আবদুল মা'বুদ", "pages": "284", "decision_reason": "keep_most_complete_pages=284_smallest_among_complete"}, {"group_title": "bangla::আসহাবে রাসূলের জীবনকথা::v6", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "17q1pk0wMlMLM0_xFxEClHUtv5m8KSW4s", "name": "আসহাবে রাসূলের জীবনকথা - মুহাম্মদ আবদুল মা'বুদ - খণ্ড ৬", "size_mb": 10.84, "path": "Books/Bangla/Bangladesh/Islamic/আসহাবে রাসূলের জীবনকথা - মুহাম্মদ আবদুল মা'বুদ", "pages": "304", "decision_reason": "same_pages=304_larger_or_duplicate_scan"}, {"group_title": "bangla::আসহাবে রাসূলের জীবনকথা::v6", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1DrCCCmvojpJL8LZn6KhrPLNJEDcjLAMQ", "name": "আসহাবে রাসূলের জীবনকথা ৬ষ্ঠ খণ্ড - মুহাম্মদ আবদুল মা'বুদ.pdf", "size_mb": 10.68, "path": "Books/Bangla/Bangladesh/Islamic/আসহাবে রাসূলের জীবনকথা - মুহাম্মদ আবদুল মা'বুদ", "pages": "304", "decision_reason": "keep_most_complete_pages=304_smallest_among_complete"}, {"group_title": "bangla::জলপদ্ম", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ntCCK1arjAjQKqiPq1p4bFgWc8KTRUEA", "name": "জলপদ্ম - হুমায়ূন আহমেদ.pdf", "size_mb": 11.16, "path": "Books/Bangla/Bangladesh/হুমায়ুন আহমেদ", "pages": "101", "decision_reason": "keep_most_complete_pages=101_smallest_among_complete"}];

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
