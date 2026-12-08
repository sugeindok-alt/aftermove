import { Chess } from "chess.js";
import type { Color, Square, PieceSymbol } from "chess.js";
import type { ReviewedMove } from "./review";
import { COACH, PIECE_NAMES, type Motif } from "./templates";
import { VALUES, material, sanLine } from "../game/chess";
import { formatScore } from "../engine/protocol";
export type MotifEvidence = { type: Motif; text: string; squares: Square[] };
export type CoachExplanation = {
  text: string;
  idea?: string;
  tags: Motif[];
  evidence: MotifEvidence[];
};
const other = (c: Color): Color => (c === "w" ? "b" : "w");
const pieces = (b: Chess) =>
  b
    .board()
    .flat()
    .filter((p) => p !== null);
const value = (p: PieceSymbol) => (p === "k" ? 100 : VALUES[p]);
const name = (p: { type: PieceSymbol; square: Square }) =>
  `${PIECE_NAMES[p.type]} on ${p.square}`;
const xy = (s: Square) => [s.charCodeAt(0) - 97, +s[1] - 1];
const sq = (x: number, y: number) =>
  (String.fromCharCode(97 + x) + (y + 1)) as Square;
/** Geometric threats are checked against chess.js attack maps and legal captures. */
export function detectMoveMotifs(fen: string, uci: string): MotifEvidence[] {
  const before = new Chess(fen),
    side = before.turn(),
    enemy = other(side),
    after = new Chess(fen),
    move = after.move(uci),
    found: MotifEvidence[] = [];
  const add = (type: Motif, text: string, squares: Square[]) =>
    found.push({ type, text, squares });
  const targets = pieces(after).filter(
    (p) =>
      p.color === enemy &&
      (p.type === "k" || VALUES[p.type] >= 3) &&
      after.attackers(p.square, side).includes(move.to),
  );
  if (targets.length >= 2) {
    targets.sort((a, b) => value(b.type) - value(a.type));
    add("fork", COACH.fork(move.san, name(targets[0]), name(targets[1])), [
      move.to,
      targets[0].square,
      targets[1].square,
    ]);
  }
  if (["b", "r", "q"].includes(move.piece)) {
    const dirs =
      move.piece === "b"
        ? [
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
          ]
        : move.piece === "r"
          ? [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]
          : [
              [1, 1],
              [1, -1],
              [-1, 1],
              [-1, -1],
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ];
    for (const [dx, dy] of dirs) {
      let [x, y] = xy(move.to);
      const ray = [];
      while ((x += dx) >= 0 && x < 8 && (y += dy) >= 0 && y < 8) {
        const p = after.get(sq(x, y));
        if (p) ray.push({ ...p, square: sq(x, y) });
        if (ray.length === 2) break;
      }
      if (ray.length === 2 && ray.every((p) => p.color === enemy)) {
        const [a, b] = ray;
        if (b.type === "k" || value(b.type) > value(a.type))
          add("pin", COACH.pin(move.san, name(a), name(b)), [
            move.to,
            a.square,
            b.square,
          ]);
        else if (
          VALUES[b.type] >= 3 &&
          (a.type === "k" || value(a.type) > value(b.type))
        )
          add("skewer", COACH.skewer(move.san, name(a), name(b)), [
            move.to,
            a.square,
            b.square,
          ]);
      }
    }
  }
  for (const target of pieces(after).filter(
    (p) => p.color === enemy && (p.type === "k" || VALUES[p.type] >= 3),
  )) {
    const source = after
      .attackers(target.square, side)
      .find(
        (s) =>
          s !== move.to &&
          ["b", "r", "q"].includes(after.get(s)!.type) &&
          !before.attackers(target.square, side).includes(s),
      );
    if (source)
      add(
        "discovered",
        COACH.discovered(
          move.san,
          name({ ...after.get(source)!, square: source }),
          name(target),
        ),
        [source, target.square],
      );
  }
  const king = pieces(after).find((p) => p.color === enemy && p.type === "k")!;
  if (
    king &&
    +king.square[1] === (enemy === "w" ? 1 : 8) &&
    after.isCheck() &&
    ["q", "r"].includes(move.piece)
  ) {
    const [kx, ky] = xy(king.square),
      front = ky + (enemy === "w" ? 1 : -1);
    const exits = [kx - 1, kx, kx + 1].filter((x) => x >= 0 && x < 8);
    if (
      exits.every((x) => {
        const p = after.get(sq(x, front));
        return p?.color === enemy && p.type === "p";
      })
    )
      add("backRank", COACH.backRank(move.san), [king.square, move.to]);
  }
  if (move.captured && material(before, side) >= 2) {
    const reply = after
      .moves({ verbose: true })
      .find(
        (m) =>
          m.to === move.to &&
          m.captured &&
          VALUES[m.captured] === VALUES[move.captured!],
      );
    if (reply)
      add("trade", COACH.trade(move.san, material(before, side)), [move.to]);
  }
  if (move.piece === "p") {
    const ownKing = pieces(before).find(
      (p) => p.color === side && p.type === "k",
    )!;
    const [kx, ky] = xy(ownKing.square),
      [fx, fy] = xy(move.from);
    if (
      Math.abs(kx - fx) <= 1 &&
      fy === ky + (side === "w" ? 1 : -1) &&
      +ownKing.square[1] === (side === "w" ? 1 : 8)
    )
      add("kingSafety", COACH.kingSafety(move.from), [
        ownKing.square,
        move.from,
      ]);
    if (move.promotion) add("promotion", COACH.promotes(move.san), [move.to]);
    else if (+move.to[1] === (side === "w" ? 7 : 2))
      add("promotion", COACH.promotion(move.san, move.to), [move.to]);
  }
  for (const target of pieces(after).filter(
    (p) => p.color === side && p.type !== "k" && p.square !== move.to,
  )) {
    if (
      before.isAttacked(target.square, enemy) &&
      after.attackers(target.square, side).includes(move.to) &&
      !before.attackers(target.square, side).includes(move.from)
    ) {
      add(
        "defense",
        COACH.defense(move.san, PIECE_NAMES[target.type], target.square),
        [move.to, target.square],
      );
      break;
    }
  }
  return found;
}
export function explainMove(
  m: ReviewedMove,
  replyPv: string[] = [],
): CoachExplanation {
  const board = new Chess(m.fenBefore),
    side = board.turn(),
    after = new Chess(m.fenAfter),
    played = board.move(m.uci),
    sign = side === "w" ? 1 : -1;
  const evidence: MotifEvidence[] = [];
  const line = (fen: string, pv: string[]) => {
    const sans = sanLine(fen, pv, 8);
    return sans.join(" ") + (sans.at(-1)?.endsWith("#") ? "" : " …");
  };
  const winningMate = (score: typeof m.before) =>
    score.mate !== undefined && score.cp * sign > 0;
  const losingMate = (score: typeof m.before) =>
    score.mate !== undefined && score.cp * sign < 0;
  if (winningMate(m.before) && !winningMate(m.after))
    evidence.push({
      type: "missedMate",
      text: COACH.missedMate(Math.abs(m.before.mate!), line(m.fenBefore, m.pv)),
      squares: [],
    });
  if (
    losingMate(m.after) &&
    (!losingMate(m.before) ||
      Math.abs(m.after.mate!) < Math.abs(m.before.mate!))
  )
    evidence.push({
      type: "allowedMate",
      text: COACH.allowedMate(
        Math.abs(m.after.mate!),
        line(m.fenAfter, replyPv),
      ),
      squares: [],
    });
  const hanging = after
    .moves({ verbose: true })
    .find(
      (c) =>
        c.captured && VALUES[c.captured] >= 3 && !after.isAttacked(c.to, side),
    );
  if (hanging)
    evidence.push({
      type: "hanging",
      text: COACH.hanging(PIECE_NAMES[hanging.captured!], hanging.to),
      squares: [hanging.to],
    });
  let bestMotifs: MotifEvidence[] = [];
  let idea: string | undefined;
  if (m.uci !== m.best) {
    try {
      const b = new Chess(m.fenBefore),
        best = b.move(m.best);
      bestMotifs = detectMoveMotifs(m.fenBefore, m.best).filter(
        (x) => x.type !== "kingSafety",
      );
      if (best.captured)
        bestMotifs.push({
          type: "capture",
          text: COACH.capture(best.san, PIECE_NAMES[best.captured], best.to),
          squares: [best.to],
        });
      idea =
        bestMotifs[0]?.text ??
        COACH.alternative(
          best.san,
          PIECE_NAMES[best.piece],
          best.to,
          formatScore(m.before),
        );
    } catch {
      /* Terminal or incomplete line: no invented alternative. */
    }
  }
  const playedMotifs = detectMoveMotifs(m.fenBefore, m.uci);
  const isError = ["Inaccuracy", "Mistake", "Miss", "Blunder"].includes(
    m.classification,
  );
  const relevant = playedMotifs.filter((e) =>
    isError ? e.type === "kingSafety" : e.type !== "kingSafety",
  );
  const offered = after
    .moves({ verbose: true })
    .find(
      (c) =>
        c.captured &&
        VALUES[c.captured] >= 3 &&
        VALUES[c.piece] < VALUES[c.captured],
    );
  const primary =
    m.classification === "Brilliant" && offered
      ? COACH.sacrifice(
          m.san,
          PIECE_NAMES[offered.captured!],
          offered.to,
          formatScore(m.after),
        )
      : (evidence[0]?.text ?? relevant[0]?.text);
  const text = after.isCheckmate()
    ? COACH.mate(played.san)
    : m.classification === "Book"
      ? COACH.book(m.san)
      : m.classification === "Forced"
        ? COACH.forced(m.san)
        : (primary ??
          (m.uci === m.best
            ? COACH.best(m.san, formatScore(m.before))
            : COACH.loss(m.san, m.loss)));
  // Retain all evidence for local stats and practice filters, show at most two sentences.
  const all = [...evidence, ...relevant, ...bestMotifs];
  return {
    text,
    idea: idea === text ? undefined : idea,
    tags: [...new Set(all.map((e) => e.type))],
    evidence: all,
  };
}
