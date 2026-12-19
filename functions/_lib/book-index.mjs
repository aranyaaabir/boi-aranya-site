// Stable across Node builds and Pages workers, even for Unicode titles.
export const BOOK_BUCKETS = 64;
export function bookBucket(slug) {
  let hash = 0;
  for (const ch of slug) hash = Math.imul(hash, 31) + ch.codePointAt(0);
  return (hash >>> 0) % BOOK_BUCKETS;
}
