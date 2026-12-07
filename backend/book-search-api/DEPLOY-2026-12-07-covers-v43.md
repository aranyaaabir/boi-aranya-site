# DEPLOY SPEC — Book Search API manual covers (Version 43, 2026-12-07)

## Purpose
Owner decision 2026-12-07 17:35: covers show again on the site, added MANUALLY only
(2026-12-05 auto-generation cancellation still stands). One small code change:
`applyManualCovers_()` is called inside `publishIndex_()` on every publish, so
covers survive rebuilds (the Dec 7 outage wiped all `c` because the old preserved-c
mechanism died when the cache was empty). Local code is written and `node --check`
passes. **Nothing here is deployed yet.**

- **Project:** Book Search API, script `11uqIqpparuWwnG6mi84P6CtFX9Zt8eWrglwtzoZfFZyzLzZDa_JBk9xC`
- **File to edit:** `ResumableIndex.gs` (local copy `~/workspace/boi-aranya-site/backend/book-search-api/ResumableIndex.js`)
- **Do NOT touch:** `Code.js`, `doGet`/`doPost`, `rebuildIndexFull`, `crawlStep_`, `finishIndex_`, `refreshIndex`, triggers, or any other file. No trigger changes in this deploy.

## Preconditions
1. Sign in only as aranyaaabir@gmail.com (reject boiaranya1@gmail.com if offered).
2. Open the editor at `https://script.google.com/home/projects/11uqIqpparuWwnG6mi84P6CtFX9Zt8eWrglwtzoZfFZyzLzZDa_JBk9xC/edit`, open `ResumableIndex.gs`.
3. **Before editing, confirm the live file is the Version 42 code:** it must contain
   `backupIndexToDrive_(json); // DRIVE BACKUP (2026-12-07)` inside `publishIndex_`.
   If it does not match, STOP and report — do not apply edits to a different version.

## The edit (one block + one line)
Find this exact function start:

```js
// Publishes the completed index, byte-for-byte the way buildIndex() did:
// JSON in CHUNK-sized Script Cache parts plus idx_head, TTL 21600 s.
function publishIndex_(items) {
  var json = JSON.stringify(items);
```

Insert the whole block below immediately BEFORE that comment, and add the one
marked line inside `publishIndex_`:

```js
// MANUAL COVERS (2026-12-07, owner decision): covers are added manually only —
// never generated or extracted (the 2026-12-05 cancellation stands). Two sources:
// (1) the "Boi Aranya Covers" folder: files named <bookFileId>.jpg/.png are the
// EPUB covers extracted before the cancellation; (2) the "Covers" tab of the Book
// Registry workbook: bookFileId -> coverFileId rows written by the matching work
// (manual tab wins over the folder). Applied inside publishIndex_ so EVERY publish
// (incremental, rebuild, monthly verify) carries the covers — a rebuild can never
// wipe them again (2026-12-07 outage lesson: the old preserved-c mechanism died
// when the cache was empty).
var COVERS_REGISTRY_ID = '1wAnt7lsyoQPQyUmTaOkJAzugJnGPh1nxr_VYKLBrHts';
function applyManualCovers_(items) {
  var map = {};
  try { var fm = _coversFileMap_(); for (var k in fm) map[k] = fm[k]; } catch (e) { Logger.log('MANUAL_COVERS: covers-folder read failed: ' + e); }
  try {
    var sh = SpreadsheetApp.openById(COVERS_REGISTRY_ID).getSheetByName('Covers');
    if (sh) {
      var vals = sh.getDataRange().getValues();
      for (var i = 1; i < vals.length; i++) {
        var bookId = String(vals[i][0] || '').trim();
        var coverId = String(vals[i][1] || '').trim();
        if (bookId && coverId) map[bookId] = coverId;
      }
    }
  } catch (e) { Logger.log('MANUAL_COVERS: registry read failed: ' + e); }
  var n = 0;
  for (var j = 0; j < items.length; j++) { var c = map[items[j].id]; if (c) { items[j].c = c; n++; } }
  Logger.log('MANUAL_COVERS: applied=' + n + ' of ' + items.length);
}
```

And inside `publishIndex_`, as its FIRST line (before `var json = ...`):

```js
  applyManualCovers_(items); // MANUAL COVERS (2026-12-07): apply on every publish.
```

After the edit, the editor must show **no errors** in `ResumableIndex.gs`. If it flags
an error, STOP and report the exact message — do not deploy.

## Redeploy (same deployment, same /exec URL)
1. **Deploy → Manage deployments**. Open the existing web app deployment (same `/exec` URL as before; do NOT create a new deployment).
2. Pencil/edit → **Version: New version** → description `Manual covers 2026-12-07: applyManualCovers_ on every publish (EPUB folder map + Covers tab)` → **Deploy**.
3. Confirm the deployment still shows the SAME `/exec` URL. If the URL changed, STOP and report immediately.

## Verification (after redeploy — all must pass)
1. **Manual refresh:** in the editor, run `refreshIndex` once. In Executions, its log must end with `published (TTL refresh)` AND contain a `MANUAL_COVERS: applied=N of M` line with **N around 900** (890 EPUB-folder covers + ~48 tab rows; a small difference is fine, 0 is not). If N is 0, STOP and report — do not run anything else.
2. **Live stats:** `https://boi-aranya.pages.dev/api/stats` — total must be non-zero (expect ~6,100+).
3. **Cover shows live:** open `https://boi-aranya.pages.dev/api/search?q=পথের পাঁচালী` and find the EPUB entry (id `1gQkG7a2o0Yv2-kqpaMkAsStCtleExOLj`) — its `cover` field must be a non-empty URL. Also check দেবদাস (id `1BmBhz98Klv3jls4pjCjJbh0SAsqLq8V2`). Report the exact cover values found.
4. **Site search works:** open the homepage and search পথের পাঁচালী — results must appear.
5. **Close the browser window when done.**

## Rollback
If anything breaks: Deploy → Manage deployments → edit the same deployment → set Version back to **42** → Deploy. The `/exec` URL stays the same.
