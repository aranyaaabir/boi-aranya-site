/*
 * BACKUP - original refreshIndex code, copied from Code.gs on 2026-12-04
 * BEFORE the refresh was reworked into a resumable crawl.
 *
 * This whole file is a comment, so none of it runs. It exists only so the
 * original code can be restored by hand if the new resumable version ever
 * needs to be rolled back. The functions it backs up are refreshIndex,
 * buildIndex and walk. (findCover and applyCoverFallbacks_ were NOT changed
 * and still live in Code.gs; getIndex still reads the same cache keys
 * idx_head / idx_0..n with CHUNK-sized parts, so the index format and
 * storage location are unchanged.)
 *
 * To restore: copy the code below back into Code.gs, replacing the new
 * refreshIndex / buildIndex, and delete ResumableIndex.gs.
 */

/*
function refreshIndex() { buildIndex(); }

function buildIndex() { const t0 = new Date().getTime();
 const root = DriveApp.getFolderById(ROOT_ID);
 const items = [];
 ALL_IMAGES = []; walk(root, '', items); for (let i = 0; i < items.length; i++) items[i].c = findCover(items[i]); applyCoverFallbacks_(items, t0);
 const json = JSON.stringify(items);
 const cache = CacheService.getScriptCache();
 const n = Math.ceil(json.length / CHUNK);
 for (let i = 0; i < n; i++) cache.put('idx_' + i, json.slice(i * CHUNK, (i + 1) * CHUNK), 21600);
 cache.put('idx_head', String(n), 21600);
 return items;
}

function walk(folder, path, items) {
 const files = folder.getFiles();
 while (files.hasNext()) {
  const f = files.next(); if (f.isTrashed()) continue;
  const name = f.getName();
  if (name.slice(-4).toLowerCase() === '.zip') continue;
  if (/\.(jpg|jpeg|png|webp)$/i.test(name)) { ALL_IMAGES.push({ n: name.toLowerCase().replace(/_/g, ' '), id: f.getId(), f: path, nn: normName_(name) }); continue; }
  const rom = romanize(name + ' ' + path).replace(/\s+/g, '');
  items.push({ n: name, f: path, id: f.getId(), r: rom, s: skeleton(rom) });
 }
 const subs = folder.getFolders();
 while (subs.hasNext()) {
  const s = subs.next(); if (s.isTrashed()) continue;
  walk(s, path ? path + '/' + s.getName() : s.getName(), items);
 }
}
*/
