/* Which saved data travels between devices. Shared by the browser and the server. */
export const SYNC_KEY = /^aftermove\.[a-z0-9.-]{1,60}$/;
/** Never synced: the account secret, the big engine cache, and sync's own bookkeeping. */
export const NOT_SYNCED = new Set([
  "aftermove.online.v1",
  "aftermove.engine-cache.v1",
  "aftermove.sync.v1",
]);
export const isSyncedKey = (k: string) => SYNC_KEY.test(k) && !NOT_SYNCED.has(k);
/** Games deleted on any device, so a merge never brings them back. */
export const DELETED_GAMES = "aftermove.deleted-games.v1";
