# DEPLOY — Resumable sync fix (lifetime-auto) — 2026-12-07

Owner order (2026-12-07 14:48, WhatsApp): the 30-minute index sync must NEVER
time out again and must NEVER need Muse watching it. If Muse's limit/credit
runs out, nobody watches it — so the sync itself has to be self-sustaining
for a lifetime. This deploy fixes the root cause found after the morning's
prevention deploy (Version 41).

## Root cause (verified from the live code + execution logs)

`runIncrementalSync_` in `ResumableIndex.gs` already had a 300 s time guard —
but the guard is only checked BETWEEN changes. ONE folder change could eat
the whole run:

- `applyChangeToIndex_` called `upsertFolderContents_()` for every changed
  folder. That function RECURSIVELY re-listed the folder's whole subtree
  with DriveApp iterators (one API round trip per file) and NO time check.
  A change to the Books root folder = re-listing all 6,000+ books.
- The change token is saved only after a WHOLE page is processed. A timeout
  mid-page saved NOTHING — the next run reprocessed the same page and died
  on the same folder change. Infinite death loop.
- Observed: manual sync 2:20 PM and trigger sync 2:38 PM both hit Apps
  Script's 6-minute limit ("Exceeded maximum execution time", ~360 s) and
  logged only removed-folder lines, then nothing. The 10 filing workers
  moving hundreds of files keep the changes feed full of folder changes,
  so this will keep happening until the folder re-list is gone.
- Secondary waste: `publishIndex_()` ran after EVERY page inside the loop
  (full 6,000-entry serialise + 2 MB Drive backup write per page).

## The fix (5 edits, ResumableIndex.gs only)

1. Folder changes are SKIPPED (no subtree re-list). File adds/moves arrive
   as their own change entries and carry the correct path via
   `drivePathForFile_`, so skipping folder changes loses nothing day to day.
   Folder renames/moves leave stale `f` paths until the monthly paged
   verify reconciles them — that is the verify's job. Deleted/trashed
   folders still go through `removeFolderFromIndex_` (unchanged).
2. `upsertFolderContents_` becomes a stub (logs + returns false) so no
   caller can accidentally re-enable the slow path.
3. Per-page `publishIndex_()` inside the loop is REMOVED. Only the final
   publish after the loop runs (TTL refresh, from the morning's Edit 4).
4. Time budget 300 s → 240 s in both loop guards, leaving a 2-minute
   margin for the final publish + Drive backup before the 360 s hard limit.
5. Final log line now reports whether the feed is exhausted or more pages
   remain, so any future diagnosis needs no guessing.

No trigger changes. No other file changes. Same deployment, same /exec URL.

## Preconditions (verify in the live editor BEFORE editing)

- Project: Book Search API, script ID
  `11uqIqpparuWwnG6mi84P6CtFX9Zt8eWrglwtzoZfFZyzLzZDa_JBk9xC`
- Signed in ONLY as `aranyaaabir@gmail.com`.
- Open `ResumableIndex.gs`. Confirm it contains `function
  runIncrementalSync_(token)` and the morning's prevention edits (e.g. the
  line `publishIndex_(index); // TTL REFRESH (2026-12-07)` after the while
  loop, and `function startMonthlyVerify` further down). If any of these is
  missing, STOP and report — do not improvise.
- Each Find & Replace anchor below must match exactly 1 of 1. If an anchor
  matches 0 or more than 1, STOP and report which one.

## Edit 1 — skip folder changes in applyChangeToIndex_

OLD (exact):
```
  if (mime === 'application/vnd.google-apps.folder') {
    if (deleted || trashed) return removeFolderFromIndex_(index, fileId);
    var loc = drivePathForFolder_(fileId);
    if (!loc.inTree) return removeFolderFromIndex_(index, fileId);
    return upsertFolderContents_(index, fileId, loc.path);
  }
```

NEW (exact):
```
  if (mime === 'application/vnd.google-apps.folder') {
    if (deleted || trashed) return removeFolderFromIndex_(index, fileId);
    // SYNC FIX 2026-12-07: never re-list a folder's subtree here. A folder
    // change used to call upsertFolderContents_(), which recursively listed
    // the whole subtree (the Books root = all 6,000+ books) with no time
    // check, so ONE change could eat the whole 6-minute run and the token
    // was never saved — every retry died on the same page. File adds/moves
    // arrive as their own change entries and carry the correct path, so
    // folder renames/moves are left for the monthly paged verify.
    return false;
  }
```

## Edit 2 — stub out upsertFolderContents_

OLD (exact, whole function):
```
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
```

NEW (exact):
```
function upsertFolderContents_(index, folderId, folderPath) {
  // DISABLED 2026-12-07 (see applyChangeToIndex_): recursive subtree
  // re-listing caused the 6-minute sync timeouts. Kept as a stub so no
  // caller can accidentally re-enable the slow path.
  Logger.log('INDEX_SYNC: upsertFolderContents_ disabled; folder ' + folderId + ' skipped.');
  return false;
}
```

## Edit 3 — time budget 300 s → 240 s (while-loop guard)

OLD (exact):
```
    while (pageToken && guard++ < 100 && processed < MAX_CHANGES_PER_RUN && new Date().getTime() - started < 300000) {
```

NEW (exact):
```
    while (pageToken && guard++ < 100 && processed < MAX_CHANGES_PER_RUN && new Date().getTime() - started < 240000) {
```

## Edit 4 — time budget 300 s → 240 s (for-loop guard) + remove per-page publish

OLD (exact, two lines):
```
      for (var i = 0; i < changes.length && processed < MAX_CHANGES_PER_RUN && new Date().getTime() - started < 300000; i++) { processed++; try { if (applyChangeToIndex_(index, changes[i])) touched++; } catch (e) { Logger.log('INDEX_SYNC: skipping bad change ' + i + ': ' + e); } }
      newToken = resp.newStartPageToken || null; if (touched > 0) publishIndex_(index); if (newToken && i >= changes.length) PropertiesService.getScriptProperties().setProperty(INDEX_CHANGE_TOKEN_KEY, newToken);
```

NEW (exact, two lines):
```
      for (var i = 0; i < changes.length && processed < MAX_CHANGES_PER_RUN && new Date().getTime() - started < 240000; i++) { processed++; try { if (applyChangeToIndex_(index, changes[i])) touched++; } catch (e) { Logger.log('INDEX_SYNC: skipping bad change ' + i + ': ' + e); } }
      newToken = resp.newStartPageToken || null; if (newToken && i >= changes.length) PropertiesService.getScriptProperties().setProperty(INDEX_CHANGE_TOKEN_KEY, newToken);
```

## Edit 5 — final log reports feed state

OLD (exact):
```
    Logger.log('INDEX_SYNC: done in ' + (new Date().getTime() - started) + 'ms; processed=' + processed + ' changes=' + touched + ' total=' + index.length + ' published (TTL refresh)');
```

NEW (exact):
```
    Logger.log('INDEX_SYNC: done in ' + (new Date().getTime() - started) + 'ms; processed=' + processed + ' changes=' + touched + ' total=' + index.length + ' published (TTL refresh); feed=' + (pageToken ? 'more pages remain, next run resumes' : 'exhausted'));
```

## Deploy

- Save. Editor must show "Saved to Drive" with NO error flags. If any
  error flag appears, STOP and report the exact message — do not deploy.
- Manage deployments → edit the active web app deployment → Version: New
  version, description: "Sync fix 2026-12-07: no folder re-list, 240s
  budget, single publish" → Deployment updated. Note the new version
  number (expect Version 42; morning deploy was Version 41). The
  Deployment ID and /exec URL must NOT change.
- Do NOT touch: `Code.js`, `doGet`/`doPost`, `rebuildIndexFull`,
  `crawlStep_`, `finishIndex_`, `refreshIndex`, the monthly verify
  functions, or any trigger. Triggers stay exactly as they are:
  refreshIndex (30 min), startMonthlyVerify (day 1, 02:00–03:00),
  continueMonthlyVerify (every 30 min).

## Verification (all must pass; report each)

1. All 5 edits applied (each anchor matched 1 of 1), no editor errors.
2. New deployment version number + same /exec URL (confirm the Deployment
   ID is unchanged from Version 41:
   `AKfycbw0EZE6brQOmhdtcTQ4MjfcsekQQwYevawZDUYzkTTvLsfOVQWUuaLKhOAXEv_-V0DmDQ`).
3. Run the sync once manually (Run `runRefresh_` in the editor, or wait
   for the next 30-minute trigger run) and check Executions: the run must
   FINISH (Completed, not "Exceeded maximum execution time") and log an
   `INDEX_SYNC: done in ...ms` line with the time well under 360 s and
   `feed=exhausted` or `feed=more pages remain, next run resumes`. If it
   still times out, STOP and report the log — do not retry blindly.
4. `/api/stats` (`https://boi-aranya.pages.dev/api/stats`) returns total
   non-zero, around 6,022 or higher (10 filing workers are adding books,
   so growth is expected).
5. Site search works (search পথের পাঁচালী → results appear).
6. `logIndexVerifyStatus` still reports "no verify pass in progress".
7. No `upsertFolderContents_ disabled` log line appears in the sync run
   (nothing should call the stub any more); if it does appear, report it.

Note on the current backlog: 10 filing workers are moving hundreds of
files right now, so the changes feed backlog is large. After this fix each
run processes up to 500 changes and saves the token per page, so the
backlog drains over a few 30-minute runs. That is expected — do NOT run a
full rebuild to clear it.

## After deploy

Report back: version number, /exec URL unchanged (yes/no), the sync run's
"done in ...ms" line, /api/stats total, and whether the backlog is
draining (feed=exhausted vs more pages remain). Then update the local
HANDOVER.md copy and the GitHub repo copy with the Version 42 note and
this fix's one-line summary.
