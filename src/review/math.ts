import type { Score } from "../engine/protocol";
const clamp = (x: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, x));
const WIN_COEFFICIENT = 0.00368208;
const probability = (cp: number) => 1 / (1 + Math.exp(-WIN_COEFFICIENT * cp));
export function winPercent(cp: number) {
  return 100 * probability(cp);
}
/** Stable subtraction when both win percentages round very close to 100. */
export function winPercentDifference(a: number, b: number) {
  return a > 0 && b > 0
    ? 100 * (probability(-b) - probability(-a))
    : 100 * (probability(a) - probability(b));
}
export function winSlopeScale(cp: number) {
  const tail = probability(-Math.abs(cp));
  return 4 * tail * (1 - tail);
}
export function winningChance(score: Score, color: "w" | "b") {
  const sign = color === "w" ? 1 : -1;
  return score.mate !== undefined
    ? score.cp * sign > 0
      ? 100
      : 0
    : winPercent(score.cp * sign);
}
export function moveAccuracy(before: number, after: number) {
  return clamp(
    103.1668 * Math.exp(-0.04354 * Math.max(0, before - after)) - 3.1669,
  );
}
/** Mean of a local-volatility weighted arithmetic mean and a harmonic mean. */
export function gameAccuracy(
  moves: { accuracy: number; winBefore: number; winAfter: number }[],
) {
  if (!moves.length) return 0;
  const weights = moves.map((_, i) => {
    const window = moves
      .slice(Math.max(0, i - 3), i + 4)
      .flatMap((m) => [m.winBefore, m.winAfter]);
    const mean = window.reduce((a, b) => a + b, 0) / window.length;
    return clamp(
      Math.sqrt(
        window.reduce((a, b) => a + (b - mean) ** 2, 0) / window.length,
      ),
      0.5,
      12,
    );
  });
  const weighted =
    moves.reduce((n, m, i) => n + m.accuracy * weights[i], 0) /
    weights.reduce((a, b) => a + b, 0);
  const harmonic = moves.some((m) => m.accuracy === 0)
    ? 0
    : moves.length / moves.reduce((n, m) => n + 1 / m.accuracy, 0);
  return clamp((weighted + harmonic) / 2);
}
