/** All coach-facing prose lives here. Detectors supply only verified chess facts. */
export const PIECE_NAMES = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
export const MOTIF_LABELS = {
  defense: "Defense",
  hanging: "Hanging piece",
  capture: "Missed capture",
  fork: "Fork",
  pin: "Pin",
  skewer: "Skewer",
  discovered: "Discovered attack",
  backRank: "Back-rank weakness",
  missedMate: "Missed mate",
  allowedMate: "Allowed mate",
  trade: "Trading when ahead",
  kingSafety: "King safety",
  promotion: "Promotion threat",
} as const;
export type Motif = keyof typeof MOTIF_LABELS;
export const COACH = {
  defense: (san: string, piece: string, square: string) =>
    `${san} adds protection to the ${piece} on ${square}, which is under attack.`,
  sacrifice: (san: string, piece: string, square: string, score: string) =>
    `After ${san}, the ${piece} on ${square} can be captured, but Stockfish still evaluates the position at ${score}.`,
  mate: (san: string) => `${san} delivers checkmate.`,
  book: (san: string) => `${san} follows the opening book.`,
  forced: (san: string) => `${san} is the only legal move.`,
  hanging: (piece: string, square: string) =>
    `This leaves the ${piece} on ${square} undefended and available to capture.`,
  capture: (san: string, piece: string, square: string) =>
    `${san} would capture the ${piece} on ${square}.`,
  fork: (san: string, a: string, b: string) =>
    `${san} attacks the ${a} and the ${b} at once.`,
  pin: (san: string, a: string, b: string) =>
    `${san} pins the ${a} against the ${b}.`,
  skewer: (san: string, a: string, b: string) =>
    `${san} skewers the ${a}, exposing the ${b} behind it.`,
  discovered: (san: string, a: string, b: string) =>
    `${san} opens the ${a}’s line against the ${b}.`,
  backRank: (san: string) =>
    `${san} exploits a king boxed in on its back rank by its own pawns.`,
  missedMate: (n: number, line: string) =>
    `You missed a forced mate in ${n}: ${line}.`,
  allowedMate: (n: number, line: string) =>
    `This allows mate in ${n}: ${line}.`,
  trade: (san: string, n: number) =>
    `${san} trades material while you are ${n} points ahead.`,
  kingSafety: (square: string) =>
    `Moving the pawn from ${square} removes cover beside your king.`,
  promotion: (san: string, square: string) =>
    `${san} advances the pawn to ${square}, one step from promotion.`,
  promotes: (san: string) => `${san} promotes the pawn.`,
  best: (san: string, score: string) =>
    `${san} is Stockfish’s top continuation, keeping an evaluation of ${score}.`,
  loss: (san: string, loss: number) =>
    `${san} gives up ${loss.toFixed(1)} percentage points of estimated winning chance.`,
  alternative: (san: string, piece: string, square: string, score: string) =>
    `${san} places the ${piece} on ${square}, keeping an evaluation of ${score}.`,
};
