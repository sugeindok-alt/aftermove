import { Chess, type Square } from "chess.js";
import { VALUES } from "./chess";
export type Style = "aggressive" | "solid" | "gambit";
export type Bot = {
  id: string;
  name: string;
  elo: number;
  style: Style;
  description: string;
  start: string;
  good: string;
  end: string;
  shape: "fox" | "owl" | "robot";
};
export const BOTS: Bot[] = [
  {
    id: "pip",
    name: "Pip",
    elo: 600,
    style: "aggressive",
    description: "Small fox. Big ambitions.",
    shape: "fox",
    start: "Let’s make something happen on the board.",
    good: "That move gave me something to think about.",
    end: "A good adventure. Shall we play again?",
  },
  {
    id: "moss",
    name: "Moss",
    elo: 1000,
    style: "solid",
    description: "Patient, one square at a time.",
    shape: "owl",
    start: "No hurry. Every piece deserves a good home.",
    good: "Nicely placed. I’ll have to be careful.",
    end: "There’s a lesson in every game. Let’s find ours.",
  },
  {
    id: "spark",
    name: "Spark",
    elo: 1300,
    style: "gambit",
    description: "A pawn for a little possibility.",
    shape: "robot",
    start: "A little risk makes an opening interesting.",
    good: "You saw through that. Well calculated.",
    end: "Worth the risk! Let’s see what the engine thinks.",
  },
  {
    id: "rook",
    name: "Rook",
    elo: 1600,
    style: "solid",
    description: "Quiet moves. Clear plans.",
    shape: "owl",
    start: "I’ll build slowly. Show me your plan.",
    good: "A precise move. The position is getting interesting.",
    end: "A thoughtful game. There’s always another idea.",
  },
  {
    id: "ember",
    name: "Ember",
    elo: 1900,
    style: "aggressive",
    description: "Always looking toward your king.",
    shape: "fox",
    start: "Keep an eye on your king. I certainly will.",
    good: "Strong defense. Time to find a new way in.",
    end: "That was a battle. Let’s revisit the turning points.",
  },
  {
    id: "nova",
    name: "Nova",
    elo: 2300,
    style: "gambit",
    description: "Calculates before taking a leap.",
    shape: "robot",
    start: "Material is only part of the story.",
    good: "An excellent answer to a difficult question.",
    end: "Thanks for the game. Now for the discoveries.",
  },
];
export const styleName = (style: Style) =>
  style === "gambit"
    ? "Gambit lover"
    : style === "solid"
      ? "Solid"
      : "Aggressive";
export type Threat = { from: Square; to: Square; reason: string };
export function findThreats(fen: string): Threat[] {
  const board = new Chess(fen),
    side = board.turn(),
    opponent = side === "w" ? "b" : "w";
  const king = board
    .board()
    .flat()
    .find((p) => p?.color === side && p.type === "k");
  if (board.isCheck() && king)
    return board
      .attackers(king.square, opponent)
      .map((from) => ({ from, to: king.square, reason: "Check" }));
  const fields = fen.split(" ");
  fields[1] = opponent;
  fields[3] = "-";
  const threats: (Threat & { value: number })[] = [];
  try {
    const preview = new Chess(fields.join(" "));
    for (const m of preview.moves({ verbose: true })) {
      preview.move(m);
      const mate = preview.isCheckmate();
      const recapture = preview
        .moves({ verbose: true })
        .some((reply) => reply.to === m.to);
      const gain = m.captured
        ? VALUES[m.captured] - (recapture ? VALUES[m.piece] : 0)
        : 0;
      if (mate || gain >= 1)
        threats.push({
          from: m.from,
          to: m.to,
          reason: mate ? "Mate in one" : `Threatens ${m.san}`,
          value: mate ? 100 : gain,
        });
      preview.undo();
    }
  } catch {
    return [];
  }
  return threats.sort((a, b) => b.value - a.value).slice(0, 3);
}
