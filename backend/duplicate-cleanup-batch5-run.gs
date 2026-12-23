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
var BATCH = [{"group_title": "bangla::আত্মার পরিচর্যা", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1G0OBMXoN3xUwf5JaDVnCv5wIh94lNQaK", "name": "আত্মার পরিচর্যা - যুলফিকার আহমদ নকশবন্দী (2010).pdf", "size_mb": 29.56, "path": "", "pages": "269", "decision_reason": "Full render keep: same work/edition, imprint July 2010, মূল যুলফিকার আহমদ নকশবন্দী, অনুবাদ ও সম্পাদনা মাওলানা এনামুল হক নূর, থানভী লাইব্রেরী, 275p, text ends printed 271 with closing dua, blanks + back cover. Hold 269p same edition ends printed 270 mid-dua, missing final printed 271. Keep complete 275p copy, trash incomplete hold."}, {"group_title": "bangla::আত্মার পরিচর্যা", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1enrBl8tJOS-9IIh1AeEA8lhsHxzuEIdh", "name": "আত্মার পরিচর্যা.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::ফ্লাইট 714", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1ApLh6D2e7oPZ8Xu1JTZNI3l_DKO5FjmM", "name": "ফ্লাইট ৭১৪ - হার্জে (1968).pdf", "size_mb": 13.46, "path": "", "pages": "56", "decision_reason": "Full render keep: Anand Bangla ফ্লাইট ৭১৪, 66p, story printed 61-62 with সমাপ্ত on p65, series back cover p66, complete. Hold same Anand album 56p missing about 8 story pages. Keep complete copy, trash incomplete hold."}, {"group_title": "bangla::ফ্লাইট 714", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1JpRVB0tdtlSvZHhYUrfoRu_jreSq-yaG", "name": "ফ্লাইট ৭১৪.pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}, {"group_title": "bangla::শারদীয়া এবং বৃত্তের বাইরে 1433", "format": "PDF", "provisional_role": "TRASH", "verified": "YES", "file_id": "1DwEpRZtpyizoiDav8aVAz8P4gJ68liVE", "name": "শারদীয়া এবং বৃত্তের বাইরে ১৪৩৩ (২০২৬) - এবং বৃত্তের বাইরে.pdf", "size_mb": 39.85, "path": "", "pages": "0", "decision_reason": "Full download exact size 39845888 and md5 cf84df49e720acaddbf037472cccd738 matches candidate ledger, so Drive file itself is truncated: no %%EOF/trailer, pdfinfo Couldnt find trailer dictionary / Couldnt read xref table, 0 pages renderable. Keep sibling 502p complete copy. Trash corrupt file."}, {"group_title": "bangla::শারদীয়া এবং বৃত্তের বাইরে 1433", "format": "PDF", "provisional_role": "KEEP", "verified": "YES", "file_id": "1ZOZgFwT2CfpWLgxVOQWrAlFHsXYUGjxc", "name": "শারদীয়া এবং বৃত্তের বাইরে ১৪৩৩ (2026).pdf", "size_mb": 0, "path": "", "pages": "", "decision_reason": "keep"}];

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
