export const THRESHOLDS = {
  excellent: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 20,
  greatGap: 15,
  brilliantMaxLoss: 2,
  brilliantMinSacrifice: 2,
  brilliantMinPieceValue: 3,
  /** chess.com: "you shouldn't be completely winning even without the sacrifice". */
  brilliantMaxAlternative: 95,
  /** chess.com: "you shouldn't be in a bad position after". */
  brilliantMinAfter: 45,
  brilliantCheckReplies: 2,
  nonSacrificeMaxLoss: 0,
  greatMaxBefore: 90,
  greatMinAfter: 45,
  missLoss: 5,
};
export const CLASSES = {
  Brilliant: { icon: "!!", color: "#55c9c4" },
  Great: { icon: "!", color: "#82b8e0" },
  Best: { icon: "★", color: "#a9d77e" },
  Excellent: { icon: "✓", color: "#8ebd73" },
  Good: { icon: "•", color: "#94a88b" },
  Book: { icon: "▤", color: "#b4a27f" },
  Forced: { icon: "→", color: "#9aa7ad" },
  Inaccuracy: { icon: "?!", color: "#e3bd66" },
  Mistake: { icon: "?", color: "#eb9960" },
  Blunder: { icon: "??", color: "#e87570" },
  Miss: { icon: "×", color: "#d9988d" },
} as const;
export type Classification = keyof typeof CLASSES;
