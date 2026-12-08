const cores = () =>
  typeof navigator === "undefined" ? 2 : navigator.hardwareConcurrency || 2;

/** Engine settings for whole-game reviews: use most cores, leave one for the page. */
export function reviewEngineOptions() {
  return { threads: Math.max(2, Math.min(6, cores() - 1)), hash: 64 };
}

/** The analysis board: more threads and hash than the old fixed 2/32 for deeper lines. */
export function analysisEngineOptions() {
  return { threads: Math.max(2, Math.min(4, cores() - 1)), hash: 64 };
}
