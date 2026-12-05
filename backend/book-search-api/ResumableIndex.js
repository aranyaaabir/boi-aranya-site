// ResumableIndex.gs - book-index refresh (added 2026-12-04; incremental sync added the same day).
//
// Problem: the old refreshIndex() / buildIndex() crawled the whole Drive
// Books folder in one run. Past ~3,300 files that exceeds the 6-minute
// Apps Script limit, so the run timed out and the published index went stale.
//
// How this works: each run (trigger or manual) gets a time budget of about
// 4.5 minutes (270,000 ms). It crawls folders from a queue until the budget
// runs out, then saves its progress and exits cleanly. The next run resumes
// where it stopped. When the queue is empty it builds the covers and
// publishes the completed index in one step, exactly the way buildIndex()
// used to: same item fields, same cache keys (idx_head / idx_0..n, CHUNK-sized
// parts, 21600 s TTL), so getIndex() / search / stats read it unchanged.
// doGet / doPost are NOT touched. Note: the web app deployment is a pinned version, so after editing this project redeploy it as a NEW VERSION on the same deployment (same /exec URL) for the web app to pick up the change.
//
// Progress storage: the small resumable state (phase, counts, startedAt) is
// kept in Script Properties under INDEX_BUILD_STATE. The bulky data - the
// folder queue plus the entries and cover images collected so far - is kept
// in Script Cache in CHUNK-sized parts (bld_0..n), the same chunking the
// live index itself uses. (A single Script Property value is capped at 9 KB
// and all properties together at 500 KB, which the ~700 KB of collected
// entries would exceed, so the bulk data cannot live in Properties.)
// If the saved bulk data is ever lost (cache eviction) or a crawl is older
// than 12 hours, the driver discards it and starts a fresh crawl.
// A script lock prevents two runs (e.g. the 4-hour starter and the 30-minute
// continuation) from crawling over each other.

var INDEX_BUILD_STATE_KEY = 'INDEX_BUILD_STATE';
var INDEX_BUILD_BULK_PREFIX = 'bld_';
var INDEX_BUILD_BULK_CHUNK = 25000;
var INDEX_BUILD_BUDGET_MS = 270000; // ~4.5 minutes per run
var INDEX_BUILD_WEB_BUDGET_MS = 45000; // short budget when called from a web request (buildIndex)
var INDEX_BUILD_TTL_SEC = 21600; // 6 hours, same as the published index
var INDEX_BUILD_MAX_AGE_MS = 12 * 3600 * 1000; // stale crawls restart from scratch

// Continuation trigger entry point. Does nothing unless a crawl is in progress.
function continueIndexBuild() {
  if (!loadBuildState_()) { Logger.log('INDEX_BUILD: no crawl in progress; nothing to do.'); return; }
  rebuildIndexFull(INDEX_BUILD_BUDGET_MS);
}

// Main driver. Runs one crawl chunk within budgetMs and returns the full
// published item list when a crawl completes, or null while it is still
// in progress. Called by refreshIndex() (4-hour trigger), by
// continueIndexBuild() (30-minute trigger) and by buildIndex() (web fallback).
function rebuildIndexFull(budgetMs) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { Logger.log('INDEX_BUILD: another run holds the lock; exiting.'); return null; }
  try {
    var started = new Date().getTime();
    var budget = budgetMs || INDEX_BUILD_BUDGET_MS;
    var state = loadBuildState_();
    var bulk = null;
    if (state) {
      if (started - state.startedAt > INDEX_BUILD_MAX_AGE_MS) {
        Logger.log('INDEX_BUILD: saved crawl is older than 12h; discarding and restarting.');
        clearBuildState_(state); state = null;
      } else {
        bulk = loadBuildBulk_(state);
        if (!bulk) { Logger.log('INDEX_BUILD: saved progress was lost; restarting crawl from scratch.'); clearBuildState_(state); state = null; }
      }
    }
    if (!state) {
      state = { v: 1, startedAt: started, phase: 'crawl', chunks: 0, items: 0, images: 0, queueLen: 1 };
      bulk = { queue: [{ id: ROOT_ID, path: '' }], items: [], images: [] };
      Logger.log('INDEX_BUILD: starting new crawl of root ' + ROOT_ID);
    }
    if (state.phase === 'crawl') {
      var finished = crawlStep_(bulk, started, budget);
      state.queueLen = bulk.queue.length;
      saveBuildState_(state, bulk);
      if (!finished) {
        Logger.log('INDEX_BUILD: paused crawl; items=' + bulk.items.length + ' images=' + bulk.images.length + ' foldersLeft=' + bulk.queue.length);
        return null;
      }
      state.phase = 'covers';
      saveBuildState_(state, bulk);
      Logger.log('INDEX_BUILD: crawl finished; items=' + bulk.items.length + ' images=' + bulk.images.length);
    }
    if (state.phase === 'covers') {
      var elapsed = new Date().getTime() - started; if (elapsed > 60000) { saveBuildState_(state, bulk); Logger.log('INDEX_BUILD: crawl used ' + elapsed + 'ms; covers phase runs next time.'); return null; }
      var items = finishIndex_(bulk, started);
      publishIndex_(items);
      clearBuildState_(state);
      Logger.log('INDEX_BUILD: published complete index; total=' + items.length);
      return items;
    }
    return null;
  } finally {
    lock.releaseLock();
  }
}

// Walks folders from bulk.queue (stack, so the order matches the old
// depth-first walk) until the time budget runs out. Returns true when the
// queue is empty. A folder interrupted mid-listing is pushed back on the
// queue and re-walked next run; duplicates are removed when publishing.
function crawlStep_(bulk, started, budget) {
  while (bulk.queue.length > 0) {
    var cur = bulk.queue.pop();
    var folder;
    try { folder = DriveApp.getFolderById(cur.id); } catch (e) { continue; }
    var files = folder.getFiles();
    var count = 0;
    var interrupted = false;
    while (files.hasNext()) {
      var f = files.next();
      if (f.isTrashed()) continue;
      var name = f.getName();
      if (name.slice(-4).toLowerCase() === '.zip') continue;
      if (/\.(jpg|jpeg|png|webp)$/i.test(name)) { bulk.images.push({ n: name, id: f.getId(), f: cur.path }); continue; }
      bulk.items.push({ n: name, f: cur.path, id: f.getId() });
      if ((++count % 50) === 0 && new Date().getTime() - started > budget) { interrupted = true; break; }
    }
    if (interrupted) { bulk.queue.push(cur); return false; }
    var subs = folder.getFolders();
    var subList = [];
    while (subs.hasNext()) { var s = subs.next(); if (s.isTrashed()) continue; subList.push({ id: s.getId(), path: cur.path ? cur.path + '/' + s.getName() : s.getName() }); }
    for (var i = subList.length - 1; i >= 0; i--) bulk.queue.push(subList[i]);
    if (new Date().getTime() - started > budget) return false;
  }
  return true;
}

// Turns the collected raw entries into the published index format:
// romanized/searchable fields, cover lookup, EPUB-cover fallback, then
// publish. 'started' is passed to applyCoverFallbacks_ so its own 240 s
// EPUB-extraction window is measured from the start of this run, keeping
// the whole run inside the time budget. Deduplicates by file id.
function finishIndex_(bulk, started) {
  var seen = {};
  var items = [];
  for (var i = 0; i < bulk.items.length; i++) {
    var raw = bulk.items[i];
    if (seen[raw.id]) continue;
    seen[raw.id] = true;
    var rom = romanize(raw.n + ' ' + raw.f).replace(/\s+/g, '');
    items.push({ n: raw.n, f: raw.f, id: raw.id, r: rom, s: skeleton(rom) });
  }
  var seenImg = {};
  ALL_IMAGES = [];
  for (var j = 0; j < bulk.images.length; j++) {
    var im = bulk.images[j];
    if (seenImg[im.id]) continue;
    seenImg[im.id] = true;
    ALL_IMAGES.push({ n: im.n.toLowerCase().replace(/_/g, ' '), id: im.id, f: im.f, nn: normName_(im.n) });
  }
  var _prevIdx = getCachedIndex_() || []; var _prevById = {}; for (var _pi = 0; _pi < _prevIdx.length; _pi++) _prevById[_prevIdx[_pi].id] = _prevIdx[_pi]; for (var k = 0; k < items.length; k++) items[k].c = (_prevById[items[k].id] && _prevById[items[k].id].c) || ''; // COVERS CANCELLED (2026-12-05): keep any cover already stored for this book; never generate one.
  // COVERS CANCELLED (2026-12-05): no cover extraction or thumbnail fallback in the weekly rebuild either.
  return items;
}

// Publishes the completed index, byte-for-byte the way buildIndex() did:
// JSON in CHUNK-sized Script Cache parts plus idx_head, TTL 21600 s.
function publishIndex_(items) {
  var json = JSON.stringify(items);
  var cache = CacheService.getScriptCache();
  var n = Math.ceil(json.length / CHUNK);
  for (var i = 0; i < n; i++) cache.put('idx_' + i, json.slice(i * CHUNK, (i + 1) * CHUNK), 21600);
  cache.put('idx_head', String(n), 21600);
}

// Reads the published index from the cache (same keys getIndex() uses).
// Returns the item list, or null when no complete index is cached.
function getCachedIndex_() {
  var cache = CacheService.getScriptCache();
  var head = cache.get('idx_head');
  if (!head) return null;
  var n = parseInt(head, 10);
  var parts = [];
  for (var i = 0; i < n; i++) { var part = cache.get('idx_' + i); if (!part) return null; parts.push(part); }
  try { return JSON.parse(parts.join('')); } catch (e) { return null; }
}

function loadBuildState_() {
  var raw = PropertiesService.getScriptProperties().getProperty(INDEX_BUILD_STATE_KEY);
  if (!raw) return null;
  try { var s = JSON.parse(raw); if (s && s.v === 1 && s.phase) return s; } catch (e) {}
  return null;
}

function loadBuildBulk_(state) {
  var cache = CacheService.getScriptCache();
  var parts = [];
  for (var i = 0; i < state.chunks; i++) { var p = cache.get(INDEX_BUILD_BULK_PREFIX + i); if (!p) return null; parts.push(p); }
  try { var b = JSON.parse(parts.join('')); if (b && b.queue && b.items && b.images) return b; } catch (e) {}
  return null;
}

function saveBuildState_(state, bulk) {
  var json = JSON.stringify(bulk);
  var cache = CacheService.getScriptCache();
  var n = Math.ceil(json.length / INDEX_BUILD_BULK_CHUNK);
  for (var i = 0; i < n; i++) cache.put(INDEX_BUILD_BULK_PREFIX + i, json.slice(i * INDEX_BUILD_BULK_CHUNK, (i + 1) * INDEX_BUILD_BULK_CHUNK), INDEX_BUILD_TTL_SEC);
  for (var j = n; j < state.chunks; j++) cache.remove(INDEX_BUILD_BULK_PREFIX + j);
  state.chunks = n;
  state.items = bulk.items.length;
  state.images = bulk.images.length;
  state.queueLen = bulk.queue.length;
  PropertiesService.getScriptProperties().setProperty(INDEX_BUILD_STATE_KEY, JSON.stringify(state));
}

function clearBuildState_(state) {
  PropertiesService.getScriptProperties().deleteProperty(INDEX_BUILD_STATE_KEY);
  var cache = CacheService.getScriptCache();
  var n = state ? state.chunks : 0;
  for (var i = 0; i < n; i++) cache.remove(INDEX_BUILD_BULK_PREFIX + i);
}

// Manual helper: run this to log whether a crawl is in progress.
function logIndexBuildStatus() {
  var s = loadBuildState_();
  Logger.log(s ? 'INDEX_BUILD status: ' + JSON.stringify(s) : 'INDEX_BUILD status: no crawl in progress');
}


// ---------------------------------------------------------------------------
// INCREMENTAL SYNC (added 2026-12-04; primary refresh, every 30 minutes).
// refreshIndex() (in Code.gs) calls runRefresh_() here instead of a full
// rebuild. A Drive Changes API page token is kept in Script Properties
// under INDEX_CHANGE_TOKEN. Each run pages the changes feed since that
// token and upserts/removes just the changed files inside the Books tree,
// then publishes the updated index atomically (same location and format
// as before) and only then saves the new token. With no token, or a token
// the feed rejects (expired/invalid), runRefresh_() falls back to
// rebuildIndexFull() for a fresh baseline and saves a fresh token after
// it publishes. The chunked full rebuild also runs weekly for
// reconciliation. Never leaves the index half-updated: changes are applied
// to the in-memory index, published in one step, and only then is the
// token saved after each fully processed page (max 100 changes/run), so a failure replays only unprocessed pages.
// ---------------------------------------------------------------------------

var INDEX_CHANGE_TOKEN_KEY = 'INDEX_CHANGE_TOKEN'; var INDEX_SYNC_PAGE_TOKEN_KEY = 'INDEX_SYNC_PAGE_TOKEN'; var FOLDER_PATH_CACHE_ = {}; // per-run cache of parent folder objects, so bulk moves into one folder resolve its path once

// Primary refresh entry point (called by refreshIndex in Code.gs).
function runRefresh_() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty(INDEX_CHANGE_TOKEN_KEY);
  if (!token) {
    Logger.log('INDEX_SYNC: no change token stored; establishing baseline with a full rebuild.');
    var freshToken = getChangesStartToken_();
    var items = rebuildIndexFull(INDEX_BUILD_BUDGET_MS);
    if (items) {
      props.setProperty(INDEX_CHANGE_TOKEN_KEY, freshToken);
      Logger.log('INDEX_SYNC: baseline published; change token saved.');
    } else {
      Logger.log('INDEX_SYNC: baseline rebuild still in progress; token will be saved when it publishes.');
    }
    return;
  }
  runIncrementalSync_(token);
}

function getChangesStartToken_() {
  var resp = Drive.Changes.getStartPageToken();
  if (!resp || !resp.startPageToken) throw new Error('INDEX_SYNC: Drive.Changes.getStartPageToken returned no token.');
  return resp.startPageToken;
}

function isChangeTokenError_(e) {
  var m = String((e && e.message) || e || '');
  return /invalid|expired|gone|410|page token/i.test(m);
}

function runIncrementalSync_(token) {
  var started = new Date().getTime();
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) { Logger.log('INDEX_SYNC: another run holds the lock; exiting.'); return; }
  var released = false;
  try {
    var index = getCachedIndex_();
    if (!index) {
      Logger.log('INDEX_SYNC: no published index cached; falling back to full rebuild.');
      PropertiesService.getScriptProperties().deleteProperty(INDEX_CHANGE_TOKEN_KEY); PropertiesService.getScriptProperties().deleteProperty(INDEX_SYNC_PAGE_TOKEN_KEY);
      lock.releaseLock(); released = true;
      runRefresh_();
      return;
    }
    var pageToken = token; // USER DECISION 2026-12-05: INDEX_CHANGE_TOKEN itself is the resume point; it advances only past fully processed pages.
    var newToken = null;
    var touched = 0; var processed = 0; var MAX_CHANGES_PER_RUN = 500; // OWNER DECISION 2026-12-05 22:00: at most 500 changes per refresh run (raised from 100; cover extraction is disabled so runs are fast; the 300s budget still self-limits)
    var guard = 0;
    while (pageToken && guard++ < 100 && processed < MAX_CHANGES_PER_RUN && new Date().getTime() - started < 300000) {
      var resp;
      try {
        resp = Drive.Changes.list({ pageToken: pageToken, maxResults: 100, pageSize: 100, includeRemoved: true, includeDeleted: true });
      } catch (e) {
        if (isChangeTokenError_(e)) {
          Logger.log('INDEX_SYNC: change token invalid/expired; falling back to full rebuild.');
          PropertiesService.getScriptProperties().deleteProperty(INDEX_CHANGE_TOKEN_KEY); PropertiesService.getScriptProperties().deleteProperty(INDEX_SYNC_PAGE_TOKEN_KEY);
          lock.releaseLock(); released = true;
          runRefresh_();
          return;
        }
        throw e;
      }
      var changes = resp.items || resp.changes || [];
      for (var i = 0; i < changes.length && processed < MAX_CHANGES_PER_RUN && new Date().getTime() - started < 300000; i++) { processed++; try { if (applyChangeToIndex_(index, changes[i])) touched++; } catch (e) { Logger.log('INDEX_SYNC: skipping bad change ' + i + ': ' + e); } }
      newToken = resp.newStartPageToken || null; if (touched > 0) publishIndex_(index); if (newToken && i >= changes.length) PropertiesService.getScriptProperties().setProperty(INDEX_CHANGE_TOKEN_KEY, newToken);
      pageToken = resp.nextPageToken || null; if (i >= changes.length && pageToken) PropertiesService.getScriptProperties().setProperty(INDEX_CHANGE_TOKEN_KEY, pageToken);
    }
    if (touched > 0) publishIndex_(index);
    if (newToken && i >= changes.length) PropertiesService.getScriptProperties().setProperty(INDEX_CHANGE_TOKEN_KEY, newToken);
    Logger.log('INDEX_SYNC: done in ' + (new Date().getTime() - started) + 'ms; processed=' + processed + ' changes=' + touched + ' total=' + index.length + (touched > 0 ? ' published' : ' no publish needed'));
  } finally {
    if (!released) { try { lock.releaseLock(); } catch (e) {} }
  }
}

// Applies one Drive change to the in-memory index. Returns true when the index changed.
function applyChangeToIndex_(index, change) {
  var file = change.file || null;
  var fileId = change.fileId || (file && file.id) || null;
  if (!fileId) return false;
  var deleted = change.deleted === true;
  if (!file) return removeIndexEntry_(index, fileId);
  var name = fileTitle_(file);
  var mime = file.mimeType || '';
  var trashed = isTrashedFile_(file);
  if (mime === 'application/vnd.google-apps.folder') {
    if (deleted || trashed) return removeFolderFromIndex_(index, fileId);
    var loc = drivePathForFolder_(fileId);
    if (!loc.inTree) return removeFolderFromIndex_(index, fileId);
    return upsertFolderContents_(index, fileId, loc.path);
  }
  if (deleted || trashed) return removeIndexEntry_(index, fileId);
  if (name.slice(-4).toLowerCase() === '.zip') return removeIndexEntry_(index, fileId);
  if (/\.(jpg|jpeg|png|webp)$/i.test(name)) return false; // COVERS CANCELLED (2026-12-05): image-only changes do not alter book entries.
  var loc2 = drivePathForFile_(file);
  if (!loc2.inTree) return removeIndexEntry_(index, fileId);
  return upsertBookEntry_(index, file, loc2);
}

function fileTitle_(f) { return f.title || f.name || ''; }
function isTrashedFile_(f) { return !!(f.trashed || (f.labels && f.labels.trashed)); }
function parentIdOf_(p) { return (typeof p === 'string') ? p : (p && p.id); }

function drivePathForFile_(file) {
  var parents = file.parents || [];
  if (!parents.length) return { inTree: false };
  var folderId = parentIdOf_(parents[0]);
  var names = [];
  var cur = file;
  var guard = 0;
  while (cur && guard++ < 40) {
    var ps = cur.parents || [];
    if (!ps.length) return { inTree: false };
    var pid = parentIdOf_(ps[0]);
    if (pid === ROOT_ID) { names.reverse(); return { inTree: true, path: names.join('/'), folderId: folderId }; }
    var parent;
    try { parent = FOLDER_PATH_CACHE_[pid] || Drive.Files.get(pid); FOLDER_PATH_CACHE_[pid] = parent; } catch (e) { return { inTree: false }; }
    names.push(fileTitle_(parent));
    cur = parent;
  }
  return { inTree: false };
}

function drivePathForFolder_(folderId) {
  var folder;
  try { folder = Drive.Files.get(folderId); } catch (e) { return { inTree: false }; }
  var loc = drivePathForFile_(folder);
  if (!loc.inTree) return loc;
  var name = fileTitle_(folder);
  return { inTree: true, path: loc.path ? loc.path + '/' + name : name, folderId: folderId };
}

function makeBookEntry_(name, path, id) {
  var rom = romanize(name + ' ' + path).replace(/\s+/g, '');
  var item = { n: name, f: path, id: id, r: rom, s: skeleton(rom) };
  item.c = ''; // COVERS CANCELLED (2026-12-05): no cover extraction in the fast refresh path; upsertEntry_ keeps any cover already stored.
  // COVERS CANCELLED (2026-12-05): no cover extraction or thumbnail fallback in the refresh path.
  return item;
}

function upsertEntry_(index, item) {
  for (var i = 0; i < index.length; i++) {
    if (index[i].id === item.id) {
      if (!item.c) item.c = index[i].c; if (index[i].n === item.n && index[i].f === item.f && index[i].r === item.r && index[i].s === item.s && index[i].c === item.c) return false;
      index[i] = item;
      return true;
    }
  }
  index.push(item);
  return true;
}

function removeIndexEntry_(index, fileId) {
  for (var i = 0; i < index.length; i++) {
    if (index[i].id === fileId) { index.splice(i, 1); return true; }
  }
  return false;
}

function removeFolderFromIndex_(index, folderId) {
  var loc = null;
  try { loc = drivePathForFolder_(folderId); } catch (e) { loc = null; }
  if (!loc || !loc.inTree) {
    Logger.log('INDEX_SYNC: removed folder ' + folderId + ' path unknown; leaving entries for weekly reconciliation.');
    return false;
  }
  var before = index.length;
  for (var i = index.length - 1; i >= 0; i--) {
    if (index[i].f === loc.path || index[i].f.indexOf(loc.path + '/') === 0) index.splice(i, 1);
  }
  return index.length !== before;
}

function setFolderImages_(folderId, path) {
  ALL_IMAGES = [];
  try {
    var folder = DriveApp.getFolderById(folderId);
    var files = folder.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      if (f.isTrashed()) continue;
      var name = f.getName();
      if (/\.(jpg|jpeg|png|webp)$/i.test(name)) ALL_IMAGES.push({ n: name.toLowerCase().replace(/_/g, ' '), id: f.getId(), f: path, nn: normName_(name) });
    }
  } catch (e) {}
}

function upsertBookEntry_(index, file, loc) {
  // COVERS CANCELLED (2026-12-05): setFolderImages_ skipped (it only feeds findCover).
  return upsertEntry_(index, makeBookEntry_(fileTitle_(file), loc.path, file.id));
}

function upsertFolderContents_(index, folderId, folderPath) {
  var changed = false;
  // COVERS CANCELLED (2026-12-05): setFolderImages_ skipped (it only feeds findCover).
  var folder = DriveApp.getFolderById(folderId);
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    if (f.isTrashed()) continue;
    var name = f.getName();
    if (name.slice(-4).toLowerCase() === '.zip') continue;
    if (/\.(jpg|jpeg|png|webp)$/i.test(name)) continue;
    if (upsertEntry_(index, makeBookEntry_(name, folderPath, f.getId()))) changed = true;
  }
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    var s = subs.next();
    if (s.isTrashed()) continue;
    if (upsertFolderContents_(index, s.getId(), folderPath ? folderPath + '/' + s.getName() : s.getName())) changed = true;
  }
  return changed;
}

function refreshCoversForImage_(index, fileId, file) { return false; /* COVERS CANCELLED (2026-12-05): no cover/thumbnail generation. */
  var loc = drivePathForFile_(file);
  if (!loc.inTree) return reassignCoversForImage_(index, fileId);
  // COVERS CANCELLED (2026-12-05): setFolderImages_ skipped (it only feeds findCover).
  var changed = false;
  for (var i = 0; i < index.length; i++) {
    var it = index[i];
    if (it.f !== loc.path) continue;
    if (!it.c || it.c === ('thumb:' + it.id)) {
      var c = findCover(it);
      if (c && c !== it.c) { it.c = c; changed = true; }
    }
  }
  return changed;
}

function reassignCoversForImage_(index, imageId) { return false; /* COVERS CANCELLED (2026-12-05): no cover/thumbnail generation. */
  var changed = false;
  for (var i = 0; i < index.length; i++) {
    if (index[i].c === imageId) {
      index[i].c = '';
      applyCoverFallbacks_([index[i]], new Date().getTime());
      changed = true;
    }
  }
  return changed;
}

// Independent cross-check: counts book files under ROOT_ID using the Drive
// API (Drive.Files.list), not DriveApp, with the same inclusion rules as
// the crawl (skip .zip, skip images, skip trashed). Logs DRIVE_COUNT.
function countDriveBooks() {
  var total = 0;
  var images = 0;
  var folders = 0;  var seenIds = {};  var dupes = 0;
  var queue = [ROOT_ID];
  while (queue.length > 0) {
    var fid = queue.pop();
    var pageToken = null;
    do {
      var resp = Drive.Files.list({ q: "'" + fid + "' in parents and trashed = false", pageSize: 1000, maxResults: 1000, pageToken: pageToken });
      var files = resp.items || resp.files || [];
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        if ((f.mimeType || '') === 'application/vnd.google-apps.folder') { queue.push(f.id); folders++; continue; }
        var name = f.title || f.name || '';
        if (name.slice(-4).toLowerCase() === '.zip') continue;
        if (/\.(jpg|jpeg|png|webp)$/i.test(name)) { images++; continue; }
        if (seenIds[f.id]) { dupes++; continue; } seenIds[f.id] = true; total++;
      }
      pageToken = resp.nextPageToken;
    } while (pageToken);
  }
  Logger.log('DRIVE_COUNT: books=' + total + ' images=' + images + ' folders=' + folders + ' dupes=' + dupes);
  return total;
}