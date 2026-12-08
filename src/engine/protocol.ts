export type Score = { cp: number; mate?: number };
export type EngineLine = {
  depth: number;
  multiPv: number;
  score: Score;
  pv: string[];
};
/** The ONLY side-to-move -> White perspective conversion. */
export function normalizeScore(
  cp: number,
  mate: number | undefined,
  turn: "w" | "b",
): Score {
  const sign = turn === "w" ? 1 : -1;
  return mate === undefined
    ? { cp: cp * sign }
    : { cp: (mate >= 0 ? 100000 : -100000) * sign, mate: mate * sign };
}
export function parseInfo(line: string, turn: "w" | "b"): EngineLine | null {
  const depth = line.match(/\bdepth (\d+)/),
    score = line.match(/\bscore (cp|mate) (-?\d+)/),
    pv = line.match(/\bpv (.+)/);
  if (!depth || !score || !pv || /\b(upperbound|lowerbound)\b/.test(line))
    return null;
  const n = Number(score[2]);
  return {
    depth: Number(depth[1]),
    multiPv: Number(line.match(/\bmultipv (\d+)/)?.[1] || 1),
    score: normalizeScore(
      score[1] === "cp" ? n : 0,
      score[1] === "mate" ? n : undefined,
      turn,
    ),
    pv: pv[1].trim().split(/\s+/),
  };
}
export function formatScore(score?: Score) {
  if (!score) return "—";
  if (score.mate !== undefined)
    return `${score.cp < 0 ? "−" : ""}M${Math.abs(score.mate)}`;
  return `${score.cp >= 0 ? "+" : "−"}${(Math.abs(score.cp) / 100).toFixed(1)}`;
}
