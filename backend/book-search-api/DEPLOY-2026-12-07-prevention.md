# DEPLOY SPEC — Book Search API index-prevention fixes (2026-12-07)

## Purpose

Apply the owner-approved prevention fixes for the 2026-12-07 outage (published
index expired ~04:04, 12 refresh timeouts, site showed 0 books until a manual
rebuild published 6,006 at 12:07). The code is already written and tested in
the LOCAL copy; this spec tells a browser task how to put it into the live
Apps Script project and redeploy. **Nothing here is deployed yet.**

- **Project:** Book Search API, script `11uqIqpparuWwnG6mi84P6CtFX9Zt8eWrglwtzoZfFZyzLzZDa_JBk9xC`
- **File to edit:** `ResumableIndex.gs` in the Apps Script editor
  (local copy: `~/workspace/boi-aranya-site/backend/book-search-api/ResumableIndex.js` — same content, `.js` vs `.gs` name only)
- **Local file status:** edited, `node --check` passes, 34/34 logic tests pass
  (harness `/tmp/index-prevention-test.js` — stubs only, never touched the live project)
- **Do NOT touch:** `Code.js`, `doGet`/`doPost`, `rebuildIndexFull`, `crawlStep_`,
  `finishIndex_`, `refreshIndex` (Code.gs), or any other file.

## Preconditions (browser task)

1. Sign in to Google / Apps Script **only as aranyaaabir@gmail.com** — if Google
   offers boiaranya1@gmail.com, reject it and choose aranyaaabir@gmail.com.
2. Open the project editor at
   `https://script.google.com/home/projects/11uqIqpparuWwnG6mi84P6CtFX9Zt8eWrglwtzoZfFZyzLzZDa_JBk9xC/edit`
   and open `ResumableIndex.gs`.
3. **Before editing, confirm the live file matches the local pre-edit file:**
   it must contain `function rebuildIndexFull(budgetMs)` and the header line
   `// ResumableIndex.gs - book-index refresh (added 2026-12-04; incremental sync added the same day).`
   If it does not match, STOP and report — do not apply edits to a different version.
4. Apply the edits top-to-bottom in order (each edit's anchor text is unique).
   After all edits, use the editor's own error checking: it must show **no errors**
   in `ResumableIndex.gs` before redeploying. If the editor flags an error, STOP
   and report the exact message — do not deploy.

## Edit 1 — Header comment (documents the owner rules)

Find this exact text (near the top, just above `var INDEX_BUILD_STATE_KEY`):

```js
// A script lock prevents two runs (e.g. the 4-hour starter and the 30-minute
// continuation) from crawling over each other.
```

Append immediately after it (blank line, then this block):

```js

// PREVENTION (2026-12-07, owner rules after the 2026-12-07 outage, when the
// published index expired ~04:04 and the site showed 0 books until a manual
// rebuild published 6,006 at 12:07):
//  (1) TTL REFRESH: runIncrementalSync_() republishes the index at the end of
//      EVERY successful run, even with zero changes, so the 6h cache TTL can
//      never expire while the 30-minute trigger is alive.
//  (2) DRIVE BACKUP: publishIndex_() also writes the index JSON to a single
//      Drive file (id in Script Properties INDEX_BACKUP_FILE_ID); if the cache
//      is ever empty, getCachedIndex_() restores from that backup in seconds
//      instead of a multi-hour rebuild.
//  (3) MONTHLY PAGED VERIFY: startMonthlyVerify() / continueMonthlyVerify()
//      re-walk the whole tree from the beginning once a month, at most 500
//      files per run, resumable across runs, ONLY ADDING entries the index is
//      missing (never deleting). NEVER a full scan in one run: the weekly
//      full-rebuild trigger was removed (owner decision 2026-12-07).
// rebuildIndexFull() is kept UNTOUCHED for manual use only.
```

## Edit 2 — `publishIndex_` writes the Drive backup (new helpers)

Find this exact function:

```js
function publishIndex_(items) {
  var json = JSON.stringify(items);
  var cache = CacheService.getScriptCache();
  var n = Math.ceil(json.length / CHUNK);
  for (var i = 0; i < n; i++) cache.put('idx_' + i, json.slice(i * CHUNK, (i + 1) * CHUNK), 21600);
  cache.put('idx_head', String(n), 21600);
}
```

Replace it with (one added line + two new helper functions after it):

```js
function publishIndex_(items) {
  var json = JSON.stringify(items);
  var cache = CacheService.getScriptCache();
  var n = Math.ceil(json.length / CHUNK);
  for (var i = 0; i < n; i++) cache.put('idx_' + i, json.slice(i * CHUNK, (i + 1) * CHUNK), 21600);
  cache.put('idx_head', String(n), 21600);
  backupIndexToDrive_(json); // DRIVE BACKUP (2026-12-07): best-effort only; never breaks publishing.
}

// DRIVE BACKUP (2026-12-07): keeps ONE Drive file holding the published index
// JSON (~1 MB). Created once; later publishes overwrite the same file via
// Drive.Files.update. Every failure is logged and swallowed — the cache
// publish above is what matters, and this must never break it.
var INDEX_BACKUP_FILE_ID_KEY = 'INDEX_BACKUP_FILE_ID';
var INDEX_BACKUP_FILE_NAME = 'Boi Aranya Index Backup.json';
function backupIndexToDrive_(json) {
  try {
    var props = PropertiesService.getScriptProperties();
    var fileId = props.getProperty(INDEX_BACKUP_FILE_ID_KEY);
    var blob = Utilities.newBlob(json, 'application/json', INDEX_BACKUP_FILE_NAME);
    if (fileId) {
      Drive.Files.update({ title: INDEX_BACKUP_FILE_NAME }, fileId, blob);
    } else {
      var f = Drive.Files.insert({ title: INDEX_BACKUP_FILE_NAME, mimeType: 'application/json' }, blob);
      if (f && f.id) props.setProperty(INDEX_BACKUP_FILE_ID_KEY, f.id);
    }
  } catch (e) { Logger.log('INDEX_BACKUP: write failed (cache publish unaffected): ' + e); }
}

// Reads the backup file written by backupIndexToDrive_(). Returns the item
// list, or null when there is no backup / it cannot be read or parsed.
function getBackupIndex_() {
  try {
    var fileId = PropertiesService.getScriptProperties().getProperty(INDEX_BACKUP_FILE_ID_KEY);
    if (!fileId) return null;
    var data = DriveApp.getFileById(fileId).getBlob().getDataAsString();
    var items = JSON.parse(data);
    if (!items || typeof items.length !== 'number') return null;
    return items;
  } catch (e) { Logger.log('INDEX_BACKUP: read failed: ' + e); return null; }
}
```

Notes: `Drive.Files.update` / `Drive.Files.insert` are the Advanced Drive service
(v2) calls — the project already uses `Drive.Files.get` / `Drive.Files.list` /
`Drive.Changes.*`, so no new service needs enabling. The backup file is created
in the owner's Drive root, ~1 MB. Every publish rewrites it (~48 writes/day
while the 30-min refresh runs — expected and harmless; Drive keeps revisions).

## Edit 3 — `getCachedIndex_` falls back to the Drive backup

Find this exact function start:

```js
function getCachedIndex_() {
  var cache = CacheService.getScriptCache();
  var head = cache.get('idx_head');
  if (!head) return null;
```

Replace ONLY the `if (!head) return null;` line with:

```js
  if (!head) {
    // DRIVE BACKUP fallback (2026-12-07): cache empty (expired/evicted) — restore
    // from the Drive backup in seconds instead of a multi-hour rebuild.
    var backup = getBackupIndex_();
    if (backup) { publishIndex_(backup); Logger.log('INDEX_BACKUP: restored ' + backup.length + ' entries from Drive backup into cache.'); return backup; }
    return null;
  }
```

The rest of `getCachedIndex_()` (the `var n = parseInt(head, 10);` part-loop and
the `try { return JSON.parse(...) }` return) stays exactly as it is.

## Edit 4 — TTL fix in `runIncrementalSync_` (republish every run)

Find this exact block (near the end of `runIncrementalSync_`, after the
`while (pageToken ...)` loop):

```js
    if (touched > 0) publishIndex_(index);
    if (newToken && i >= changes.length) PropertiesService.getScriptProperties().setProperty(INDEX_CHANGE_TOKEN_KEY, newToken);
    Logger.log('INDEX_SYNC: done in ' + (new Date().getTime() - started) + 'ms; processed=' + processed + ' changes=' + touched + ' total=' + index.length + (touched > 0 ? ' published' : ' no publish needed'));
```

Replace it with:

```js
    publishIndex_(index); // TTL REFRESH (2026-12-07): republish on EVERY successful run, even with zero changes, so the 6h cache TTL can never expire (2026-12-07 outage: cache expired ~04:04, site showed 0 books).
    if (newToken && i >= changes.length) PropertiesService.getScriptProperties().setProperty(INDEX_CHANGE_TOKEN_KEY, newToken);
    Logger.log('INDEX_SYNC: done in ' + (new Date().getTime() - started) + 'ms; processed=' + processed + ' changes=' + touched + ' total=' + index.length + ' published (TTL refresh)');
```

Do NOT change the other `if (touched > 0) publishIndex_(index);` inside the
`while` loop — that one stays (mid-run publish when changes exist).

## Edit 5 — Append the monthly paged verify section (end of file)

Append the ENTIRE block below at the very end of `ResumableIndex.gs`, after
the last function (`countDriveBooks`). Do not modify any existing function.

```js

// ---------------------------------------------------------------------------
// MONTHLY PAGED VERIFY (added 2026-12-07; owner decision after the 2026-12-07
// outage). NEVER a full scan in one run: once a month, at a set time, a
// from-the-beginning re-check starts and walks the Books tree in chunks of
// at most 500 files per run, resumable across runs, until the whole tree has
// been checked. It ONLY ADDS index entries that are missing from the live
// index — it NEVER deletes anything, because a partial walk cannot prove a
// file is gone; deletions stay with the incremental sync (Drive Changes API).
// When a run adds entries it republishes the index (which also resets the
// 6h cache TTL). When the walk finishes it clears its state and stops until
// the next monthly start. The weekly full-rebuild trigger was REMOVED by the
// same owner decision; rebuildIndexFull() stays for manual use only.
// Triggers: monthly, 1st of the month 02:00 -> startMonthlyVerify(); every 30 min
// -> continueMonthlyVerify() (no-op when no verify is in progress).
// State: small state in Script Properties under INDEX_VERIFY_STATE; the
// folder queue lives in Script Cache chunks (ver_0..n), same pattern as the
// rebuild bulk state. A pass older than 7 days is discarded and restarted.
// A script lock (the same one the refresh/rebuild use) keeps verify runs
// from interleaving with refresh or rebuild runs.
// ---------------------------------------------------------------------------

var INDEX_VERIFY_STATE_KEY = 'INDEX_VERIFY_STATE';
var INDEX_VERIFY_BULK_PREFIX = 'ver_';
var INDEX_VERIFY_BULK_CHUNK = 25000;
var INDEX_VERIFY_MAX_FILES_PER_RUN = 500; // OWNER DECISION 2026-12-07: at most 500 files checked per run, from the beginning, once a month.
var INDEX_VERIFY_BUDGET_MS = 270000; // ~4.5 minutes per run, same as the rebuild.
var INDEX_VERIFY_MAX_AGE_MS = 7 * 24 * 3600 * 1000; // a pass older than 7 days restarts from scratch.

// Monthly trigger entry point. Starts a fresh pass, or continues one already
// in progress (so a late/duplicate trigger can never restart a live pass).
function startMonthlyVerify() {
  runVerifyChunk_();
}

// Continuation trigger entry point. Does nothing unless a verify pass is in progress.
function continueMonthlyVerify() {
  if (!loadVerifyState_()) { Logger.log('INDEX_VERIFY: no verify pass in progress; nothing to do.'); return; }
  runVerifyChunk_();
}

// Runs one verify chunk: checks up to INDEX_VERIFY_MAX_FILES_PER_RUN files
// (or until the ~4.5-minute budget runs out), adding any missing entries to
// the live index. Returns nothing; progress is logged and saved.
function runVerifyChunk_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { Logger.log('INDEX_VERIFY: another run holds the lock; exiting.'); return; }
  try {
    var started = new Date().getTime();
    var state = loadVerifyState_();
    var bulk = null;
    if (state) {
      if (started - state.startedAt > INDEX_VERIFY_MAX_AGE_MS) {
        Logger.log('INDEX_VERIFY: saved pass is older than 7 days; discarding and restarting.');
        clearVerifyState_(state); state = null;
      } else {
        bulk = loadVerifyBulk_(state);
        if (!bulk) { Logger.log('INDEX_VERIFY: saved progress was lost; restarting pass from scratch.'); clearVerifyState_(state); state = null; }
      }
    }
    if (!state) {
      state = { v: 1, startedAt: started, chunks: 0, checked: 0, added: 0, queueLen: 1 };
      bulk = { queue: [{ id: ROOT_ID, path: '' }], resume: null };
      Logger.log('INDEX_VERIFY: starting monthly pass from the beginning; root ' + ROOT_ID);
    }
    var index = getCachedIndex_();
    if (!index) {
      Logger.log('INDEX_VERIFY: no published index cached; cannot verify — leaving the pass paused for the next run (refresh will rebuild/restore).');
      saveVerifyState_(state, bulk);
      return;
    }
    var byId = {};
    for (var b = 0; b < index.length; b++) byId[index[b].id] = true;
    var res = verifyStep_(bulk, index, byId, started, INDEX_VERIFY_BUDGET_MS);
    state.checked += res.checked; state.added += res.added; state.queueLen = bulk.queue.length;
    if (res.added > 0) publishIndex_(index); // also resets the 6h cache TTL
    saveVerifyState_(state, bulk);
    if (!res.finished) {
      Logger.log('INDEX_VERIFY: paused; checked=' + state.checked + ' added=' + state.added + ' foldersLeft=' + bulk.queue.length);
      return;
    }
    clearVerifyState_(state);
    Logger.log('INDEX_VERIFY: pass complete; checked=' + state.checked + ' added=' + state.added + ' total=' + index.length);
  } finally {
    lock.releaseLock();
  }
}

// Walks folders from bulk.queue until 500 files have been checked or the
// time budget runs out. For each book file, adds it to the live index when
// it is missing (same entry format as the refresh path; covers stay '' per
// the 2026-12-05 covers-cancelled decision). A folder interrupted mid-listing
// is pushed back on the queue AND a resume offset (bulk.resume) records how
// many of its files were already consumed, so the next run skips them and
// the walk always makes progress — without this, a folder holding more than
// 500 files could never be finished, because every run would re-walk it from
// the start and stop at the same 500-file cap. Re-checking a file is harmless
// (upsert is idempotent). Drive does not guarantee a stable listing order, so
// if a folder changes between runs a file may be double-checked or skipped
// until the next monthly pass; the incremental sync covers new files.
// Returns {finished, checked, added}.
function verifyStep_(bulk, index, byId, started, budget) {
  var checked = 0; var added = 0;
  while (bulk.queue.length > 0) {
    var cur = bulk.queue.pop();
    var folder;
    try { folder = DriveApp.getFolderById(cur.id); } catch (e) { continue; }
    var files = folder.getFiles();
    var consumed = 0; // files pulled from this folder's listing (all kinds)
    var interrupted = false;
    var skip = (bulk.resume && bulk.resume.id === cur.id) ? bulk.resume.skip : 0;
    bulk.resume = null;
    while (files.hasNext()) {
      var f = files.next(); consumed++;
      if (skip > 0) { skip--; continue; }
      if (f.isTrashed()) continue;
      var name = f.getName();
      if (name.slice(-4).toLowerCase() === '.zip') continue;
      if (/\.(jpg|jpeg|png|webp)$/i.test(name)) continue;
      checked++;
      if (!byId[f.getId()]) {
        if (upsertEntry_(index, makeBookEntry_(name, cur.path, f.getId()))) { added++; byId[f.getId()] = true; }
      }
      if (checked >= INDEX_VERIFY_MAX_FILES_PER_RUN) { interrupted = true; break; }
      if ((checked % 50) === 0 && new Date().getTime() - started > budget) { interrupted = true; break; }
    }
    if (interrupted) { bulk.resume = { id: cur.id, path: cur.path, skip: consumed }; bulk.queue.push(cur); return { finished: false, checked: checked, added: added }; }
    var subs = folder.getFolders();
    var subList = [];
    while (subs.hasNext()) { var s = subs.next(); if (s.isTrashed()) continue; subList.push({ id: s.getId(), path: cur.path ? cur.path + '/' + s.getName() : s.getName() }); }
    for (var i = subList.length - 1; i >= 0; i--) bulk.queue.push(subList[i]);
    if (new Date().getTime() - started > budget) return { finished: false, checked: checked, added: added };
  }
  return { finished: true, checked: checked, added: added };
}

function loadVerifyState_() {
  var raw = PropertiesService.getScriptProperties().getProperty(INDEX_VERIFY_STATE_KEY);
  if (!raw) return null;
  try { var s = JSON.parse(raw); if (s && s.v === 1) return s; } catch (e) {}
  return null;
}

function loadVerifyBulk_(state) {
  var cache = CacheService.getScriptCache();
  var parts = [];
  for (var i = 0; i < state.chunks; i++) { var p = cache.get(INDEX_VERIFY_BULK_PREFIX + i); if (!p) return null; parts.push(p); }
  try { var b = JSON.parse(parts.join('')); if (b && b.queue) return b; } catch (e) {}
  return null;
}

function saveVerifyState_(state, bulk) {
  var json = JSON.stringify(bulk);
  var cache = CacheService.getScriptCache();
  var n = Math.ceil(json.length / INDEX_VERIFY_BULK_CHUNK);
  for (var i = 0; i < n; i++) cache.put(INDEX_VERIFY_BULK_PREFIX + i, json.slice(i * INDEX_VERIFY_BULK_CHUNK, (i + 1) * INDEX_VERIFY_BULK_CHUNK), INDEX_BUILD_TTL_SEC);
  for (var j = n; j < state.chunks; j++) cache.remove(INDEX_VERIFY_BULK_PREFIX + j);
  state.chunks = n;
  state.queueLen = bulk.queue.length;
  PropertiesService.getScriptProperties().setProperty(INDEX_VERIFY_STATE_KEY, JSON.stringify(state));
}

function clearVerifyState_(state) {
  PropertiesService.getScriptProperties().deleteProperty(INDEX_VERIFY_STATE_KEY);
  var cache = CacheService.getScriptCache();
  var n = state ? state.chunks : 0;
  for (var i = 0; i < n; i++) cache.remove(INDEX_VERIFY_BULK_PREFIX + i);
}

// Manual helper: run this to log whether a verify pass is in progress.
function logIndexVerifyStatus() {
  var s = loadVerifyState_();
  Logger.log(s ? 'INDEX_VERIFY status: ' + JSON.stringify(s) : 'INDEX_VERIFY status: no verify pass in progress');
}
```

## Trigger changes (Triggers page, left nav clock icon)

Current triggers (verify on the page first; names may differ slightly):

| Function | Type | Keep / change |
|---|---|---|
| `refreshIndex` | Time-driven, every 30 min | **KEEP** |
| `continueIndexBuild` | Time-driven, every 30 min | **KEEP** (rebuild continuation, manual-use only) |
| `rebuildIndexFull` | Time-driven, weekly, Sundays 02:00–03:00 | **REMOVE** (owner decision 2026-12-07: never a full scan on a schedule) |
| `startMonthlyVerify` | — | **ADD — monthly: Time-driven → Month timer → day 1 → 02:00–03:00** |
| `continueMonthlyVerify` | — | **ADD — Time-driven → Minutes timer → Every 30 minutes** |

Notes:
- The brief asked for "1st Sunday 02:00", but the Apps Script trigger UI only
  offers a day-of-month for monthly triggers — there is no "first Sunday"
  option (same in `ScriptApp` — only `onMonthDay`). So the monthly trigger is
  set for the **1st of the month, 02:00–03:00**. If the owner wants a Sunday,
  that needs a code wrapper; flag it, do not improvise one.
- `continueMonthlyVerify` no-ops (one log line) when no verify pass is in
  progress, so the extra 30-min trigger costs nothing most of the month.
- Do NOT delete any other trigger. After the changes, list the triggers and
  report the final list.

## Redeploy (same deployment, same /exec URL)

1. In the editor: **Deploy → Manage deployments**.
2. Open the existing web app deployment (the one the site uses — same `/exec`
   URL as before; do NOT create a new deployment).
3. Click the pencil/edit icon → **Version: New version** → add description
   `Index prevention 2026-12-07: TTL refresh + Drive backup + monthly paged verify` → **Deploy**.
4. Confirm the deployment still shows the SAME `/exec` URL as before.
   If the URL changed, STOP and report immediately — the site's
   `functions/_shared.js` holds the old URL.

## Verification (after redeploy — all must pass)

1. **Live stats:** open `https://boi-aranya.pages.dev/api/stats` — total must be
   non-zero (expect **6,006**; PDF 2,531, EPUB 1,985, MOBI 284, writers 1,087;
   small growth from filing is fine, zero is not).
2. **Search works:** open `https://boi-aranya.pages.dev/` and search for a known
   book (e.g. `পথের পাঁচালী`) — results must appear. Also open
   `https://boi-aranya.pages.dev/api/all` — `"total":6006` (approx).
3. **TTL refresh is live:** in the Executions page, wait for the next
   `refreshIndex` run (within 30 min) and confirm its log ends with
   `published (TTL refresh)` — even when it processed 0 changes.
4. **Backup file exists:** in Drive (aranyaaabir@gmail.com), a file named
   `Boi Aranya Index Backup.json` (~1 MB) must exist in My Drive root after
   the first publish. Report its size.
5. **No weekly rebuild:** the Triggers page must NOT list any weekly
   `rebuildIndexFull` trigger. In Executions, no `rebuildIndexFull` run may
   have started after the deploy (only manual runs are allowed, and none
   should be run during verification).
6. **Verify functions present, not running:** run `logIndexVerifyStatus` once
   from the editor — it must log `INDEX_VERIFY status: no verify pass in
   progress`. Do NOT run `startMonthlyVerify` (that would start a real monthly
   pass; the first real pass starts on the 1st of next month).
7. **Close the browser window when done.**

## Rollback

- If anything breaks after the redeploy: **Deploy → Manage deployments** →
  edit the same deployment → set **Version** back to the previous version →
  Deploy. The `/exec` URL stays the same.
- The previous version is the code as of the 2026-12-07 manual rebuild
  (web app Version 40 era, index publishing 6,006). Apps Script also keeps
  file version history if a single function needs restoring.
- If the editor shows a syntax error after the edits: do NOT deploy. Report
  the exact error and which edit it points at.

## Known limitations (found while preparing — no action, for the record)

- `crawlStep_` (the rebuild's walker, untouched) re-walks an interrupted folder
  from the start and only checks its time budget every 50 files. If one
  folder's listing ever took longer than a run budget, the rebuild would stall
  the same way the verify used to — not observed in practice (the Dec 6–7
  rebuild progressed across runs), and the rebuild is manual-only now.
- The verify's resume offset assumes a roughly stable Drive listing order. If
  a folder changes between runs, a file may be double-checked (harmless) or
  skipped until the next monthly pass; new files are covered by the
  incremental sync in the meantime.
- The backup file is rewritten on every publish (~48/day). If Drive ever
  rejects the write, it is only logged — the cache publish is unaffected.
