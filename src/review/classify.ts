import { THRESHOLDS as T } from "./config";
import { Chess } from "chess.js";
import type { Move } from "chess.js";
import type { Classification } from "./config";
import { VALUES } from "../game/chess";
import type { SacrificeSee } from "./see";
export type ClassificationInput = {
  loss: number;
  book?: boolean;
  forced?: boolean;
  best?: boolean;
  secondGap?: number;
  see?: SacrificeSee;
  alternativeWin?: number;
  alternativeMate?: boolean;
  forcesMate?: boolean;
  alternativesVerified?: boolean;
  winBefore: number;
  winAfter: number;
  previous?: Classification;
  checkmate?: boolean;
  recapture?: boolean;
  mateInOne?: boolean;
  onlyCheckEscape?: boolean;
  fewCheckReplies?: boolean;
  capturesHigher?: boolean;
};
export type RuleResult = {
  rule: string;
  passed: boolean;
  needsAlternative?: boolean;
};
export function brilliantRules(m: ClassificationInput): RuleResult[] {
  return [
    {
      rule: `SEE loss ≥ ${T.brilliantMinSacrifice}`,
      passed: (m.see?.loss ?? 0) >= T.brilliantMinSacrifice,
    },
    {
      rule: "Offers a minor piece or more",
      passed: VALUES[m.see?.offeredPiece ?? "p"] >= T.brilliantMinPieceValue,
    },
    {
      rule: `Best or within ${T.brilliantMaxLoss} win%`,
      passed:
        (!!m.best || m.loss <= T.brilliantMaxLoss) &&
        (!m.alternativesVerified ||
          (m.alternativeWin ?? 0) - m.winAfter <= T.brilliantMaxLoss),
    },
    {
      rule: `Win chance after ≥ ${T.brilliantMinAfter}%`,
      passed: m.winAfter >= T.brilliantMinAfter,
    },
    {
      rule: "No easy non-sacrificing win (or unique sacrificing mate)",
      needsAlternative: true,
      passed:
        !!m.alternativesVerified &&
        ((m.alternativeWin ?? 0) < T.brilliantMaxAlternative ||
          (!!m.forcesMate && !m.alternativeMate)),
    },
    { rule: "Not a recapture", passed: !m.recapture },
    { rule: "More than one legal move", passed: !m.forced },
    { rule: "Not mate in one", passed: !m.mateInOne && !m.checkmate },
    {
      rule: "Does not capture a higher-value piece",
      passed: !m.capturesHigher,
    },
    { rule: "Not one of just 1–2 check replies", passed: !m.fewCheckReplies },
  ];
}
/** Facts from legal moves, rather than SAN wording or engine score guesses. */
export function classificationFacts(
  fen: string,
  move: string,
  previous?: Move,
) {
  const board = new Chess(fen);
  const onlyCheckEscape = board.isCheck() && board.moves().length === 1;
  const fewCheckReplies =
    board.isCheck() && board.moves().length <= T.brilliantCheckReplies;
  const played = board.move(move);
  return {
    checkmate: board.isCheckmate(),
    mateInOne: board.isCheckmate(),
    recapture: !!(
      played.captured &&
      previous?.captured &&
      played.to === previous.to
    ),
    onlyCheckEscape,
    fewCheckReplies,
    capturesHigher:
      !!played.captured && VALUES[played.captured] > VALUES[played.piece],
  };
}
export function classify(m: ClassificationInput): Classification {
  if (m.checkmate) return "Best";
  if (m.forced) return "Forced";
  if (m.book) return "Book";
  if (brilliantRules(m).every((rule) => rule.passed)) return "Brilliant";
  if (
    m.best &&
    (m.secondGap || 0) >= T.greatGap &&
    m.winBefore <= T.greatMaxBefore &&
    !m.recapture &&
    !m.onlyCheckEscape &&
    !m.mateInOne &&
    m.winAfter >= T.greatMinAfter
  )
    return "Great";
  if (m.best) return "Best";
  if (
    (m.previous === "Mistake" || m.previous === "Blunder") &&
    m.loss >= T.missLoss
  )
    return "Miss";
  if (m.loss < T.excellent) return "Excellent";
  if (m.loss < T.good) return "Good";
  if (m.loss < T.inaccuracy) return "Inaccuracy";
  if (m.loss <= T.mistake) return "Mistake";
  return "Blunder";
}
