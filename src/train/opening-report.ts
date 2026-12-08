/* "Fix your openings": which openings you score worst in, where you leave the
   book, and the opening mistake you keep making. Built from saved games. */
import type { SavedGame } from "../game/history";
import { START } from "../game/chess";
import { gameScore, humanSide } from "../stats/model";
import { isBookMove, openingAt } from "../review/openings";
import { findFamily, type Family } from "./openings";

/** Opening phase: the first 12 moves each. */
const OPENING_PLIES = 24;
const BAD = new Set(["Mistake", "Blunder", "Miss"]);

export type OpeningSlip = {
  /** Move number as written, e.g. "6...e5". */
  label: string;
  san: string;
  bestSan: string;
  classification: string;
  count: number;
};
export type OpeningReportRow = {
  family: string;
  side: "w" | "b";
  games: number;
  wins: number;
  draws: number;
  losses: number;
  /** Score in percent (draw = half). */
  rate: number;
  /** Average move number where you left the book. */
  leftBook: number | null;
  /** Opening mistakes per reviewed game. */
  mistakeRate: number;
  reviewed: number;
  slip?: OpeningSlip;
  /** The trainer family when this opening exists in the book. */
  trainable?: Family;
  /** A short sentence from the dog. */
  verdict: string;
};

const moveLabel = (ply: number, san: string) =>
  `${Math.floor((ply - 1) / 2) + 1}${ply % 2 ? "." : "..."}${san}`;

export function openingReport(games: SavedGame[]): OpeningReportRow[] {
  const rows = new Map<
    string,
    OpeningReportRow & { bookSum: number; bookCount: number; mistakes: number; slips: Map<string, OpeningSlip> }
  >();
  for (const g of games) {
    const side = humanSide(g);
    if (!side || g.initialFen !== START || g.moves.length < 4) continue;
    const score = gameScore(g.result, side);
    if (score === undefined) continue;
    const opening = g.review?.opening || openingAt(g.initialFen, g.moves);
    const family = opening?.name.split(":")[0].trim();
    if (!family) continue;
    const key = `${family}|${side}`;
    const row = rows.get(key) ?? {
      family,
      side,
      games: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      rate: 0,
      leftBook: null,
      mistakeRate: 0,
      reviewed: 0,
      trainable: findFamily(family),
      verdict: "",
      bookSum: 0,
      bookCount: 0,
      mistakes: 0,
      slips: new Map(),
    };
    row.games++;
    if (score === 1) row.wins++;
    else if (score === 0.5) row.draws++;
    else row.losses++;
    // Your first move that is no longer in the book.
    for (let ply = 1; ply <= Math.min(g.moves.length, OPENING_PLIES); ply++) {
      const mover = ply % 2 ? "w" : "b";
      if (mover === side && !isBookMove(START, g.moves.slice(0, ply))) {
        row.bookSum += Math.ceil(ply / 2);
        row.bookCount++;
        break;
      }
    }
    if (g.review && !g.review.partial) {
      row.reviewed++;
      for (const m of g.review.moves) {
        if (m.ply > OPENING_PLIES || m.color !== side || !BAD.has(m.classification)) continue;
        row.mistakes++;
        const id = `${m.ply}:${m.san}`;
        const slip = row.slips.get(id) ?? {
          label: moveLabel(m.ply, m.san),
          san: m.san,
          bestSan: m.bestSan,
          classification: m.classification,
          count: 0,
        };
        slip.count++;
        row.slips.set(id, slip);
      }
    }
    rows.set(key, row);
  }
  return [...rows.values()]
    .map(({ bookSum, bookCount, mistakes, slips, ...row }) => {
      const rate = ((row.wins + row.draws / 2) / row.games) * 100;
      const slip = [...slips.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))[0];
      const out: OpeningReportRow = {
        ...row,
        rate,
        leftBook: bookCount ? bookSum / bookCount : null,
        mistakeRate: row.reviewed ? mistakes / row.reviewed : 0,
        slip,
        verdict: "",
      };
      out.verdict = verdictFor(out);
      return out;
    })
    .sort((a, b) => weakness(b) - weakness(a) || b.games - a.games);
}

/** Higher = more worth fixing: low score, many games, many opening mistakes. */
function weakness(r: OpeningReportRow) {
  return (100 - r.rate) * Math.min(r.games, 6) + r.mistakeRate * 60;
}

function verdictFor(r: OpeningReportRow) {
  const color = r.side === "w" ? "White" : "Black";
  const pct = Math.round(r.rate);
  if (r.slip && r.slip.count > 1)
    return `You keep playing ${r.slip.label} here. ${r.slip.bestSan} was the move. Twice is a habit, not an accident.`;
  if (r.slip)
    return `Your slip was ${r.slip.label} (${r.slip.classification.toLowerCase()}). ${r.slip.bestSan} keeps you in the game.`;
  if (r.games >= 2 && pct < 40)
    return `${pct}% as ${color}. This opening is beating you before the middlegame even starts.`;
  if (pct >= 70)
    return `${pct}% as ${color}. Keep playing this. Your opponents clearly don't know it.`;
  if (r.leftBook !== null && r.leftBook <= 4)
    return `You leave theory around move ${Math.round(r.leftBook)}. Learn a few more moves and coast longer.`;
  return `${pct}% as ${color}. Solid enough, nothing on fire.`;
}
