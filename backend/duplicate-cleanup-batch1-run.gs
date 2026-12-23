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
var BATCH = [{"group_title": "bangla::033 034 বিদেশী গুপ্তচর মাসুদ রানা সিরিজ", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1S3SLSmQ7-wprUrYS-0k2ZHNSYBR-UbkJ", "name": "০৩৩_০৩৪_বিদেশী_গুপ্তচর_মাসুদ_রানা_সিরিজ.pdf", "size_mb": 0.49, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::033 034 বিদেশী গুপ্তচর মাসুদ রানা সিরিজ", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1uncs_1MyhPd_6zCFsbtC_l3aN1k9LOw9", "name": "০৩৩ ০৩৪ বিদেশী গুপ্তচর মাসুদ রানা সিরিজ.pdf", "size_mb": 0.49, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::অবিশ্বাসী কাঠগড়ায় রাফান আহমেদ", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1k0ani8_uvHdByeqChx367qeD1SJqabLQ", "name": "অবিশ্বাসী_কাঠগড়ায়_রাফান_আহমেদ.pdf", "size_mb": 51.02, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "258", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::অবিশ্বাসী কাঠগড়ায় রাফান আহমেদ", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1oxDhePf9L11wXpHLzEMllcgVwl5Jf3Cc", "name": "অবিশ্বাসী কাঠগড়ায় রাফান আহমেদ.pdf", "size_mb": 51.02, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "258", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::আর রাহিকুল মাখতুম আল কোরআন একাডেমী লন্ডন", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1iB1ThmiaPY8G9c6MzRGxvMfBOhaES8Qx", "name": "আর_রাহিকুল_মাখতুম_আল_কোরআন_একাডেমী_লন্ডন.pdf", "size_mb": 19.13, "path": "Books/Bangla/Bangladesh/Islamic", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::আর রাহিকুল মাখতুম আল কোরআন একাডেমী লন্ডন", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1zwVWxrWiIUFgQfxmzVmtuk0D-dHKuRT6", "name": "আর রাহিকুল মাখতুম আল কোরআন একাডেমী লন্ডন.pdf", "size_mb": 19.13, "path": "Books/Bangla/Bangladesh/Islamic", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::আর রাহীকুল মাখতুম তাওহীদ পাবলিকেশন্স", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1zz6Fo0zuLZC3eQ2jVwMYYc7tbbwTvpjk", "name": "আর_রাহীকুল_মাখতুম_তাওহীদ_পাবলিকেশন্স.pdf", "size_mb": 31.65, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::আর রাহীকুল মাখতুম তাওহীদ পাবলিকেশন্স", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1jGL8G6zLcIRvoSWgq6Oe7bjwViJ3UIQS", "name": "আর রাহীকুল মাখতুম তাওহীদ পাবলিকেশন্স.pdf", "size_mb": 31.65, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::ইনকারনেশন নাজিম উদ দৌলা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "12KRf8yIAWYzYWqwvkhuQYbGc123UTS9C", "name": "ইনকারনেশন_নাজিম_উদ_দৌলা.pdf", "size_mb": 14.2, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::ইনকারনেশন নাজিম উদ দৌলা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1btjLQZdIkr0ujVvRhDV7dWeM5hyUZ1j8", "name": "ইনকারনেশন নাজিম উদ দৌলা.pdf", "size_mb": 14.2, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::গল্পে গল্পে অর্থনীতি", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1G3_f_AshpZXlfEHIkXj9SMU2LNQIdE1J", "name": "গল্পে গল্পে অর্থনীতি.pdf", "size_mb": 33.77, "path": "Books/Bangla/Bangladesh/ছোটগল্প", "pages": "136", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::গল্পে গল্পে অর্থনীতি", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "14P-DUK2cvVxc2KTnCqriidmCYCOWJFyV", "name": "গল্পে গল্পে অর্থনীতি.pdf", "size_mb": 33.77, "path": "Books/Bangla/Bangladesh/প্রবন্ধ ও নন-ফিকশন", "pages": "136", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::গালিভারের ভ্রমণ বৃত্তান্ত জোনাথন সুইফট", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1pySVTpWm5hpFenHxeze58IMwP5CGspv2", "name": "গালিভারের_ভ্রমণ_বৃত্তান্ত_জোনাথন_সুইফট.pdf", "size_mb": 27.78, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::গালিভারের ভ্রমণ বৃত্তান্ত জোনাথন সুইফট", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1kIuvQ7v06jZAW5ZIyivF0v_S9EXW-7IB", "name": "গালিভারের ভ্রমণ বৃত্তান্ত জোনাথন সুইফট.pdf", "size_mb": 27.78, "path": "Books/Bangla/England/উপন্যাস/জোনাথন সুইফট", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::বৈজ্ঞানিক ও যৌক্তিক দৃষ্টিকোন থেকে কুরআনের কথা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "16jJG8ST5byv1KfvRLIs9nckyrovUbKPp", "name": "বৈজ্ঞানিক_ও_যৌক্তিক_দৃষ্টিকোন_থেকে_কুরআনের_কথা.pdf", "size_mb": 16.38, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::বৈজ্ঞানিক ও যৌক্তিক দৃষ্টিকোন থেকে কুরআনের কথা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_F5SZUaU0kH94DFxCa5uhOmDToVD7dGJ", "name": "বৈজ্ঞানিক ও যৌক্তিক দৃষ্টিকোন থেকে কুরআনের কথা.pdf", "size_mb": 16.38, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::ভারত অভিযান::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1_lvgMcEBfLfff6dzVO_zCjXaxzdBViZ3", "name": "ভারত অভিযান (দ্বিতীয় খণ্ড) - এনায়েতুল্লাহ আলতামাস.pdf", "size_mb": 10.56, "path": "Books/Bangla/Pakistan/এনায়েতুল্লাহ আলতামাস", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::ভারত অভিযান::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1kykeZJNOi53ZeXQxfF2qlJ052a1sYTpF", "name": "ভারত অভিযান - এনায়েতুল্লাহ (2007) - খণ্ড ২.pdf", "size_mb": 10.56, "path": "Books/Bangla/Bangladesh/উপন্যাস/Enayetullah/ভারত অভিযান - এনায়েতুল্লাহ", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::ভারত অভিযান::v3", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "193OWV43iFSJJ5jzk7spbSkSQkoWCsVJr", "name": "ভারত অভিযান তৃতীয় খণ্ড - এনায়েতুল্লাহ আলতামাস.pdf", "size_mb": 12.55, "path": "Books/Bangla/Pakistan/এনায়েতুল্লাহ আলতামাস", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::ভারত অভিযান::v3", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Fjv8yjZ07sZWrHAgfc90Mr5t-hh0R2eC", "name": "ভারত অভিযান - এনায়েতুল্লাহ (2008) - খণ্ড ৩.pdf", "size_mb": 12.55, "path": "Books/Bangla/Bangladesh/উপন্যাস/Enayetullah/ভারত অভিযান - এনায়েতুল্লাহ", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::ভারত অভিযান::v5", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1-y4qPvqtBuWcI7sKOmO2Bclm9h5i-N9t", "name": "ভারত অভিযান (পঞ্চম খণ্ড) - এনায়েতুল্লাহ আলতামাস.pdf", "size_mb": 12.08, "path": "Books/Bangla/Pakistan/এনায়েতুল্লাহ আলতামাস", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::ভারত অভিযান::v5", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1q-3dNieWP4yQrAMha0xDYlusk_J1nW2l", "name": "ভারত অভিযান - এনায়েতুল্লাহ - খণ্ড ৫", "size_mb": 12.08, "path": "Books/Bangla/Bangladesh/উপন্যাস/Enayetullah/ভারত অভিযান - এনায়েতুল্লাহ", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::মুক্তিযুদ্ধ ও তারপরঃ একটি নির্দলীয় ইতিহাস", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1uaBeCHCD7dLAEOV2EfXutLoxrOJxO261", "name": "মুক্তিযুদ্ধ_ও_তারপরঃ_একটি_নির্দলীয়_ইতিহাস.pdf", "size_mb": 31.27, "path": "Books/Bangla/Bangladesh/ইতিহাস", "pages": "261", "decision_reason": "exact_md5_identical_file"}, {"group_title": "bangla::মুক্তিযুদ্ধ ও তারপরঃ একটি নির্দলীয় ইতিহাস", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1LXmv8PySjiJBpI-l6heg2s8uDE-d74cM", "name": "মুক্তিযুদ্ধ ও তারপরঃ একটি নির্দলীয় ইতিহাস.pdf", "size_mb": 31.27, "path": "Books/Bangla/Bangladesh/ইতিহাস", "pages": "261", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::cat on a hot tin roof", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1-yUxgpah9toIhoFzM8SPprzege6KjHhy", "name": "[Tennessee Williams] Cat on a Hot Tin Roof.pdf", "size_mb": 0.52, "path": "", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::cat on a hot tin roof", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "16kYJYKL5WJ_MP2tbNb19R6jH3pbV8qjL", "name": "[Tennessee Williams] Cat on a Hot Tin Roof.pdf", "size_mb": 0.52, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::decolonization and the decolonized", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1gGmOBqRsnEyUOckpztpA-lnqZVXq91zh", "name": "[Memmi]Decolonization and the Decolonized.pdf", "size_mb": 0.49, "path": "", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::decolonization and the decolonized", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1A_FhkJ5G4nix1vhDHHyPAke4l3SBxyxl", "name": "[Memmi]Decolonization and the Decolonized.pdf", "size_mb": 0.49, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::inferno", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1tY2djiLYQTb3q9cI_KSSSQRb7biff-jO", "name": "INFERNO - NAZIM UDDIN (www.amarbooks.com).pdf", "size_mb": 14.67, "path": "", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::inferno", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1RR5X2RrQhOFIq7N3IPseIIqzSLI0R4Wh", "name": "INFERNO - NAZIM UDDIN (www.amarbooks.com).pdf", "size_mb": 14.67, "path": "Books/English/USA/Non-fiction/NAZIM UDDIN", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::kicking a dead horse a play", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1RXmNrjrP3oyWZU3UBRz8WeiBoWiov_M6", "name": "[Sam Shepard] Kicking a Dead Horse__A Play.pdf", "size_mb": 0.5, "path": "", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::kicking a dead horse a play", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1OJLnFSw1FAppI_LS29eW47CETANQSLkP", "name": "[Sam Shepard] Kicking a Dead Horse A Play.pdf", "size_mb": 0.5, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::modern novel a short introduction", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "17FatMKoAQDlOoBKcugrwg1mBDTs9otP0", "name": "The Modern Novel_A Short Introduction.pdf", "size_mb": 0.51, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::modern novel a short introduction", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Rzof4AEW-FKJyI5Sa9eE7M-5M1jfSDmC", "name": "The Modern Novel A Short Introduction.pdf", "size_mb": 0.51, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::modern novel a short introduction", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1GR0ieZOyKG_mpRxegpYsdupSyS2iwJ3o", "name": "The Modern Novel A Short Introduction.pdf", "size_mb": 0.51, "path": "Books/English/USA/Novel", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::nadine gordimer july s people", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "13wGOYdUY--8E_CjJ9Pko6amIDXnwzW84", "name": "Nadine Gordimer__July's People.pdf", "size_mb": 0.51, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::nadine gordimer july s people", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_7UFW6Y0TMQMuQFrWtYq7SJMm6gK1jcU", "name": "Nadine Gordimer July's People.pdf", "size_mb": 0.51, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::ngugi wa thiong o something torn", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1mQ3_XWKG-r66fYIv67DFUAeXIPaNtLVe", "name": "Ngugi_wa_Thiong'o_Something_Torn.pdf", "size_mb": 0.52, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::ngugi wa thiong o something torn", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1mokn-Qd0MKlRSWFaqwo5HGdiWejbMhrC", "name": "Ngugi wa Thiong'o Something Torn.pdf", "size_mb": 0.52, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::revolt of islam", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "19Eu5r41V3ZHjz9ayvxzJODGP_nIPk9Np", "name": "The_Revolt_of_Islam.pdf", "size_mb": 0.49, "path": "Books/English/USA/Islamic", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::revolt of islam", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1CXg2Wb34xURlnS70EinucILqhDFyGBIf", "name": "The Revolt of Islam.pdf", "size_mb": 0.49, "path": "Books/English/USA/Islamic", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::time s arrow", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1GJO3rUfTHIBQ0McB3Gc3gc1bP0WB-gzE", "name": "[Martin Amis] Time's Arrow.pdf", "size_mb": 0.49, "path": "", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::time s arrow", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1eu_VzIEssvNgOA50GB6IFrUYWj4YWKJ_", "name": "[Martin Amis] Time's Arrow.pdf", "size_mb": 0.49, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "english::wole soyinka climate of fear the", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1IEBv19MlOfJC6ynYYzsT-rmwS2aDrGfO", "name": "Wole_Soyinka_Climate_of_Fear_The.pdf", "size_mb": 0.53, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_identical_file"}, {"group_title": "english::wole soyinka climate of fear the", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Nl7yVYDCPsVExCR0BhdSOX7_eP-Fp-T_", "name": "Wole Soyinka Climate of Fear The.pdf", "size_mb": 0.53, "path": "Books/English/USA/Non-fiction", "pages": "", "decision_reason": "exact_md5_keep_best_name_path"}, {"group_title": "bangla::বাঙ্গালা ভাষার অভিধান", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Hh-_SfG0-Qc1YguUVN-jLUBHND_RnwlV", "name": "বাঙ্গালা ভাষার অভিধান - জ্ঞানেন্দ্রমোহন দাস.pdf", "size_mb": 177.87, "path": "", "pages": "1628", "decision_reason": "keep_most_complete_pages=1628_smallest_among_complete"}, {"group_title": "bangla::বাঙ্গালা ভাষার অভিধান", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1NIuGVLKwaSen2XUVK9nVXwk0G92ygfe1", "name": "বাঙ্গালা ভাষার অভিধান.pdf", "size_mb": 177.45, "path": "Books/Bangla/India/প্রবন্ধ ও নন-ফিকশন", "pages": "1603", "decision_reason": "fewer_pages=1603_vs_keep=1628_partial_or_different_edition_check"}, {"group_title": "bangla::শারদীয়া শুকতারা 1433", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "11-p-dtHyVjRXwcg1ytw30FA5jQwNeJs_", "name": "শারদীয়া শুকতারা ১৪৩৩ (2026).pdf", "size_mb": 233.32, "path": "Books/Bangla/India/শুকতারা", "pages": "340", "decision_reason": "same_pages=340_larger_file_duplicate_scan"}, {"group_title": "bangla::শারদীয়া শুকতারা 1433", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1wotHYBzHeR2HDR05M-0dcIKWolZff4LX", "name": "শারদীয়া শুকতারা ১৪৩৩ - শুকতারা.pdf", "size_mb": 168.4, "path": "Books/Bangla/India/শুকতারা", "pages": "340", "decision_reason": "keep_most_complete_pages=340_smallest_among_complete"}, {"group_title": "bangla::48 laws of power", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1dxVbBNp0l6FiJwOlc_eg8QxFoUMASw72", "name": "The 48 Laws of Power (Bangla 2) - Robert Greene.pdf", "size_mb": 167.87, "path": "Books/Bangla/USA/আত্মউন্নয়ন/রবার্ট গ্রিন", "pages": "474", "decision_reason": "same_pages=474_larger_file_duplicate_scan"}, {"group_title": "bangla::48 laws of power", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1OIBhvlLb_DwMgkym8-_740IxE0Xg15nY", "name": "The 48 Laws of Power (Bangla 3) - Robert Greene.pdf", "size_mb": 164.1, "path": "Books/Bangla/USA/আত্মউন্নয়ন/রবার্ট গ্রীন", "pages": "474", "decision_reason": "keep_most_complete_pages=474_smallest_among_complete"}, {"group_title": "bangla::48 laws of power", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1ZhshV1_gDFBjqEw-LN_i2CC7ozYcItqt", "name": "The 48 Laws of Power (Bangla) - Robert Greene.pdf", "size_mb": 0.9, "path": "Books/Bangla/USA/আত্মউন্নয়ন/রবার্ট গ্রিন", "pages": "22", "decision_reason": "fewer_pages=22_vs_keep=474_partial_or_different_edition_check"}, {"group_title": "bangla::জীবনানন্দ রচনাবলী::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1svw3s6KXX6CFxA9oPbqwcE7nUDtaGGHi", "name": "জীবনানন্দ রচনাবলী (খণ্ড ২) - জীবনানন্দ দাশ.pdf", "size_mb": 98.5, "path": "Books/Bangla/Bangladesh/রচনাবলী/জীবনানন্দ দাশ", "pages": "1086", "decision_reason": "same_pages=1086_larger_file_duplicate_scan"}, {"group_title": "bangla::জীবনানন্দ রচনাবলী::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1PuhAxyvFS8D2AqXmswY1K6OIXQWHnbAq", "name": "জীবনানন্দ রচনাবলী ২য় খণ্ড - জীবনানন্দ দাশ.pdf", "size_mb": 98.33, "path": "Books/Bangla/Bangladesh/উপন্যাস/জীবনানন্দ দাশ", "pages": "1088", "decision_reason": "keep_most_complete_pages=1088_smallest_among_complete"}, {"group_title": "bangla::how to talk to anyone", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "166PXM0BFTQ5WE-Rov4Xi16m8J-HBZ_9R", "name": "How to Talk to Anyone (Bangla 2) - Leil Lowndes.pdf", "size_mb": 51.95, "path": "Books/Bangla/USA/আত্মউন্নয়ন/লেইল লাউন্ডেস", "pages": "242", "decision_reason": "same_pages=242_larger_file_duplicate_scan"}, {"group_title": "bangla::how to talk to anyone", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "11wPBKrcc-dZ0IXz_Ar9NtewEX7YbIofr", "name": "How to Talk to Anyone (Bangla 2) - Leil Lowndes.pdf", "size_mb": 46.01, "path": "Books/Bangla/USA/আত্মউন্নয়ন/Leil Lowndes", "pages": "242", "decision_reason": "same_pages=242_larger_file_duplicate_scan"}, {"group_title": "bangla::how to talk to anyone", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1UU-yyzNmAR06tVDUSMn70E_-VWdoPtl5", "name": "How to Talk to Anyone (Bangla) - Leil Lowndes.pdf", "size_mb": 41.79, "path": "Books/Bangla/USA/আত্মউন্নয়ন/Leil Lowndes", "pages": "242", "decision_reason": "keep_most_complete_pages=242_smallest_among_complete"}, {"group_title": "bangla::how to win friends and influence people", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1xTj40uwerJq2QYZN_nUeA0zpL6w_RMf_", "name": "How to Win Friends and Influence People (Bangla 2) - Dale Carnegie.pdf", "size_mb": 185.94, "path": "Books/Bangla/USA/আত্মউন্নয়ন/ডেল কার্নেগি", "pages": "331", "decision_reason": "keep_most_complete_pages=331_smallest_among_complete"}, {"group_title": "bangla::শারদীয়া প্রতিদিন 1433", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1Nayixu9hpYtu339omn_NboQPUrv-QP2G", "name": "শারদীয়া প্রতিদিন ১৪৩৩ (2026).pdf", "size_mb": 218.99, "path": "Books/Bangla/India/প্রতিদিন", "pages": "444", "decision_reason": "same_pages=444_larger_file_duplicate_scan"}, {"group_title": "bangla::শারদীয়া প্রতিদিন 1433", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ePAGW1fuBsEhegdyQy8_e_a4_rBDPrUR", "name": "শারদীয়া প্রতিদিন ১৪৩৩ - প্রতিদিন.pdf", "size_mb": 65.67, "path": "Books/Bangla/India/প্রতিদিন", "pages": "444", "decision_reason": "keep_most_complete_pages=444_smallest_among_complete"}, {"group_title": "bangla::শারদীয়া পত্রিকা 1433", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ZjajfteWl06txibSBtcBRxR_Gem8KQpi", "name": "শারদীয়া পত্রিকা ১৪৩৩ (2026).pdf", "size_mb": 65.24, "path": "Books/Bangla/India/পত্রিকা", "pages": "701", "decision_reason": "keep_most_complete_pages=701_smallest_among_complete"}, {"group_title": "bangla::সংশয়বাদী", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1CB2DFeWhRBMPedlHSzyJre_RF-ACIQwI", "name": "সংশয়বাদী - ডেনিয়েল হাকিকাতজু (2021).pdf", "size_mb": 65.19, "path": "Books/Bangla/Bangladesh/Islamic/ডেনিয়েল হাকিকাতজু", "pages": "267", "decision_reason": "same_pages=267_larger_file_duplicate_scan"}, {"group_title": "bangla::সংশয়বাদী", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1_sn4OpCpRxqan4FOn0FhN5GM4GEibqt8", "name": "সংশয়বাদী - ডেনিয়েল হাকিকাতজু.pdf", "size_mb": 47.21, "path": "Books/Bangla/Bangladesh/Islamic/ডেনিয়েল হাকিকাতজু", "pages": "268", "decision_reason": "keep_most_complete_pages=268_smallest_among_complete"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v3", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1bLh7YHZsKTLZcoL8XAQeupfGbGB9kasa", "name": "শতবর্ষের সেরা রহস্য উপন্যাস ৩.pdf", "size_mb": 76.86, "path": "Books/Bangla/Bangladesh/গোয়েন্দা ও থ্রিলার", "pages": "794", "decision_reason": "same_pages=794_larger_file_duplicate_scan"}, {"group_title": "bangla::শতবর্ষের সেরা রহস্য উপন্যাস::v3", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1pSosE8JNd94nCTZkfCJvB2SDudH6EKu6", "name": "শতবর্ষের সেরা রহস্য উপন্যাস - অনীশ দেব - খণ্ড ৩.pdf", "size_mb": 43.01, "path": "Books/Bangla/India/উপন্যাস/অনীশ দেব", "pages": "795", "decision_reason": "keep_most_complete_pages=795_smallest_among_complete"}, {"group_title": "bangla::ভারতবর্ষীয় উপাসক সম্প্রদায়::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1htJIIWbxypgK9MqtwmSc0EnIqFiJCVXs", "name": "ভারতবর্ষীয় উপাসক সম্প্রদায় ২.pdf", "size_mb": 40.8, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "622", "decision_reason": "same_pages=622_larger_file_duplicate_scan"}, {"group_title": "bangla::ভারতবর্ষীয় উপাসক সম্প্রদায়::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1jT2Fzo-Lk-MkASkp_kWinjmqQxf3TGFf", "name": "ভারতবর্ষীয় উপাসক সম্প্রদায় - Part 2 - অক্ষয়কুমার দত্ত.pdf", "size_mb": 40.76, "path": "Books/Bangla/India/প্রবন্ধ ও নন-ফিকশন/অক্ষয়কুমার দত্ত", "pages": "626", "decision_reason": "keep_most_complete_pages=626_smallest_among_complete"}, {"group_title": "bangla::এখনো কি ফিরে আসার সময় হয়নি", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1d3uXeg3bk-uZM_zGE3ITlNSxXBlRm2KW", "name": "এখনো কি ফিরে আসার সময় হয়নি - খালিদ আর-রাশিদ.pdf", "size_mb": 39.26, "path": "Books/Bangla/Bangladesh/Islamic", "pages": "273", "decision_reason": "same_pages=273_larger_file_duplicate_scan"}, {"group_title": "bangla::এখনো কি ফিরে আসার সময় হয়নি", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1MxrXr9gkFq6iUR731xWkJu5Z1XFo_M9n", "name": "এখনো কি ফিরে আসার সময় হয়নি.pdf", "size_mb": 39.24, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "273", "decision_reason": "keep_most_complete_pages=273_smallest_among_complete"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v2", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1GynzQOsBbKrCSlamQrvmsa50Jkcddos5", "name": "রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর - খণ্ড ২", "size_mb": 15.6, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর/রবীন্দ্র রচনাবলী - রবীন্দ্রনাথ ঠাকুর", "pages": "1004", "decision_reason": "same_pages=1004_larger_file_duplicate_scan"}, {"group_title": "bangla::রবীন্দ্র রচনাবলী::v2", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1DtDBSA7_Ljp_4YTxIU2sWUkBgp_L8WNw", "name": "রবীন্দ্র রচনাবলী (২য় খণ্ড) - রবীন্দ্রনাথ ঠাকুর.pdf", "size_mb": 15.53, "path": "Books/Bangla/India/উপন্যাস/রবীন্দ্রনাথ ঠাকুর", "pages": "1004", "decision_reason": "keep_most_complete_pages=1004_smallest_among_complete"}, {"group_title": "bangla::আপনিও হবেন পৃথিবীর সবচেয়ে সুখী নারী", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1fs7BWOxFaEac4xzXmebImHVWI_qMcc3M", "name": "আপনিও হবেন পৃথিবীর সবচেয়ে সুখী নারী - আবু মুহাম্মাদ নাঈম, আবু যারীফ.pdf", "size_mb": 30.02, "path": "Books/Bangla/Bangladesh/Islamic", "pages": "209", "decision_reason": "same_pages=209_larger_file_duplicate_scan"}, {"group_title": "bangla::আপনিও হবেন পৃথিবীর সবচেয়ে সুখী নারী", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1OHrguAzBe_qDjGQsCSbMuHb2g07r8RZI", "name": "আপনিও হবেন পৃথিবীর সবচেয়ে সুখী নারী.pdf", "size_mb": 29.97, "path": "Books/Bangla/Bangladesh/উপন্যাস", "pages": "209", "decision_reason": "keep_most_complete_pages=209_smallest_among_complete"}, {"group_title": "english::48 laws of power", "format": "EPUB", "provisional_role": "TRASH", "verified": "YES", "file_id": "1jze7HlnymH0OsVnLnd3a0-Pur_DhppFt", "name": "48 Laws of Power - Robert Greene.epub", "size_mb": 1.59, "path": "Books/English/USA/Self-development/Robert Greene", "pages": "52", "decision_reason": "fewer_pages=52_vs_keep=69_partial_or_different_edition_check epub_html_bytes_similar=1570545_vs_max=1587480"}, {"group_title": "english::48 laws of power", "format": "EPUB", "provisional_role": "KEEP", "verified": "YES", "file_id": "1RJg5VQCye1ulX-XTQSuoDFftd8yxEroe", "name": "The 48 Laws of Power - Robert Greene.epub", "size_mb": 0.73, "path": "Books/English/USA/Self-development/Robert Greene", "pages": "69", "decision_reason": "keep_most_complete_pages=69_smallest_among_complete epub_html_bytes_similar=1587480_vs_max=1587480"}, {"group_title": "english::48 laws of power", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1HZeOx-xtErjMmdZ1Q-qTgjvm_jxhLBZu", "name": "48 Laws of Power - Robert Greene.pdf", "size_mb": 3.03, "path": "Books/English/USA/Self-development/Robert Greene", "pages": "651", "decision_reason": "fewer_pages=651_vs_keep=705_partial_or_different_edition_check"}, {"group_title": "english::48 laws of power", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1Q3J2SuOZxjgvKA_8I8MRQDeH915uyPZ9", "name": "The 48 Laws of Power - Robert Greene - Robert Greene.pdf", "size_mb": 2.34, "path": "Books/English/USA/Self-development/Robert Greene", "pages": "705", "decision_reason": "keep_most_complete_pages=705_smallest_among_complete"}];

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
