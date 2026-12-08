/* Small personal records that have no other home (rush races, guess games). */
export type Records = {
  dogRaces: number;
  dogWins: number;
  /** Best Guess-the-move score per famous game, in percent. */
  guess: Record<string, number>;
  weeklySeen?: string;
};
const KEY = "aftermove.records.v1";
export const RECORDS_EVENT = "aftermove-records";
export function loadRecords(): Records {
  try {
    return { dogRaces: 0, dogWins: 0, guess: {}, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { dogRaces: 0, dogWins: 0, guess: {} };
  }
}
export function updateRecords(change: (r: Records) => Records) {
  const next = change(loadRecords());
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(RECORDS_EVENT));
  } catch {
    /* Records are optional. */
  }
  return next;
}
