/* Endgame drills played against full-strength Stockfish. */
import { Chess } from "chess.js";

export type Goal = "mate" | "promote" | "hold";
export type Drill = {
  id: string;
  name: string;
  level: "Basic" | "Intermediate" | "Advanced";
  fen: string;
  goal: Goal;
  /** Moves you get (mate / promote), or must survive (hold). */
  moves: number;
  tip: string;
  /** Trades and sacrifices are part of the plan (pawn endings): don't fail on lost material. */
  allowTrades?: boolean;
  /** Grouping on the drill list. */
  topic?: "Checkmates" | "Pawn endings" | "Rook endings" | "Minor pieces" | "Queen endings" | "Defence";
};
export const DRILLS: Drill[] = [
  {
    id: "kq-k",
    name: "Queen mate",
    level: "Basic",
    fen: "8/8/8/4k3/8/8/8/3QK3 w - - 0 1",
    goal: "mate",
    moves: 15,
    tip: "Use the queen to box the king in, a knight's move away, then bring your king. Watch out for stalemate!",
  },
  {
    id: "rr-k",
    name: "Two-rook ladder",
    level: "Basic",
    fen: "8/8/8/4k3/8/8/8/R3K2R w - - 0 1",
    goal: "mate",
    moves: 10,
    tip: "Rooks take turns checking on neighbouring ranks. Keep them far from the king.",
  },
  {
    id: "kr-k",
    name: "Rook mate",
    level: "Basic",
    fen: "8/8/8/4k3/8/8/8/R3K3 w - - 0 1",
    goal: "mate",
    moves: 25,
    tip: "Cut the king off with the rook, use your king for opposition, shrink the box.",
  },
  {
    id: "kp-k",
    name: "King and pawn",
    level: "Intermediate",
    fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1",
    goal: "promote",
    moves: 12,
    tip: "Your king in front of the pawn wins. Use the opposition; never push too early.",
  },
  {
    id: "bb-k",
    name: "Two-bishop mate",
    level: "Intermediate",
    fen: "8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1",
    goal: "mate",
    moves: 30,
    tip: "Bishops side by side form a wall. Drive the king to a corner with your king's help.",
  },
  {
    id: "lucena",
    name: "Lucena: build a bridge",
    level: "Advanced",
    fen: "1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1",
    goal: "promote",
    moves: 15,
    tip: "Cut the king off, bring your rook to the 4th rank, then use it as a shield against checks.",
  },
  {
    id: "philidor",
    name: "Philidor: hold the draw",
    level: "Advanced",
    fen: "4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1",
    goal: "hold",
    moves: 20,
    tip: "Keep your rook on the 6th rank until the pawn advances, then check from behind.",
  },

  /* ——— more checkmates ——— */
  {
    id: "q-corner",
    name: "Queen mate: king in the corner",
    level: "Basic",
    topic: "Checkmates",
    fen: "7k/8/8/8/8/8/8/K2Q4 w - - 0 1",
    goal: "mate",
    moves: 10,
    tip: "The king is already cornered. Bring your king closer and keep the queen a knight's move away. No stalemate!",
  },
  {
    id: "rook-edge",
    name: "Rook mate on the edge",
    level: "Basic",
    topic: "Checkmates",
    fen: "3k4/8/4K3/8/8/8/8/7R w - - 0 1",
    goal: "mate",
    moves: 8,
    tip: "Mate comes on the back rank when your king faces theirs. Use waiting moves with the rook to get the opposition.",
  },
  {
    id: "qr-ladder",
    name: "Queen and rook ladder",
    level: "Basic",
    topic: "Checkmates",
    fen: "8/8/8/4k3/8/8/1R6/Q3K3 w - - 0 1",
    goal: "mate",
    moves: 8,
    tip: "Like the two-rook ladder: take turns checking on neighbouring ranks and walk the king to the edge.",
  },
  {
    id: "bn-k",
    name: "Bishop and knight mate",
    level: "Advanced",
    topic: "Checkmates",
    fen: "8/8/8/4k3/8/8/8/4KBN1 w - - 0 1",
    goal: "mate",
    moves: 40,
    tip: "The hardest basic mate: drive the king to a corner your bishop controls. The knight and king build the 'W' manoeuvre.",
  },

  /* ——— pawn endings ——— */
  {
    id: "king-sixth",
    name: "King on the sixth",
    level: "Basic",
    topic: "Pawn endings",
    fen: "3k4/8/3K4/3P4/8/8/8/8 w - - 0 1",
    goal: "promote",
    moves: 10,
    tip: "With your king on the 6th in front of the pawn, it's a win whoever moves. Push only when your king controls the queening path.",
  },
  {
    id: "opposition",
    name: "Take the opposition",
    level: "Intermediate",
    topic: "Pawn endings",
    fen: "8/8/3k4/8/8/3K4/3P4/8 w - - 0 1",
    goal: "promote",
    moves: 20,
    tip: "King first, pawn later. Get your king in front of the pawn and face their king with one square between (the opposition).",
  },
  {
    id: "two-pawns",
    name: "Two connected pawns",
    level: "Basic",
    topic: "Pawn endings",
    fen: "8/8/8/4k3/8/8/3PP3/4K3 w - - 0 1",
    goal: "promote",
    moves: 25,
    allowTrades: true,
    tip: "Side-by-side pawns protect each other. Advance them together with your king close behind.",
  },
  {
    id: "three-pawns",
    name: "Three pawns roll forward",
    level: "Basic",
    topic: "Pawn endings",
    fen: "8/8/8/4k3/8/8/PPP5/4K3 w - - 0 1",
    goal: "promote",
    moves: 25,
    allowTrades: true,
    tip: "Pawns that defend each other can't be stopped by a lone king. Don't let the king pick off a straggler.",
  },
  {
    id: "breakthrough",
    name: "The breakthrough",
    level: "Advanced",
    topic: "Pawn endings",
    fen: "7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1",
    goal: "promote",
    moves: 8,
    allowTrades: true,
    tip: "Three against three, kings far away. Sacrifice the middle pawn first (b6!), and one of yours runs through.",
  },
  {
    id: "outside-passer",
    name: "Outside passed pawn",
    level: "Intermediate",
    topic: "Pawn endings",
    fen: "8/6k1/6p1/8/P7/8/6PK/8 w - - 0 1",
    goal: "promote",
    moves: 30,
    allowTrades: true,
    tip: "Run with the a-pawn. Their king has to chase it, and then your king eats the kingside pawns.",
  },

  /* ——— minor pieces ——— */
  {
    id: "right-bishop",
    name: "The right bishop",
    level: "Intermediate",
    topic: "Minor pieces",
    fen: "7k/8/6K1/7P/8/8/8/2B5 w - - 0 1",
    goal: "promote",
    moves: 15,
    tip: "Your bishop covers h8 (a dark square), so the rook pawn queens. Take away g7 and h7 from their king, then push.",
  },
  {
    id: "bishop-pawn",
    name: "Bishop and pawn",
    level: "Basic",
    topic: "Minor pieces",
    fen: "8/8/8/4k3/8/8/4P3/4KB2 w - - 0 1",
    goal: "promote",
    moves: 25,
    tip: "Escort the pawn with your king. The bishop guards the squares in front of it from a distance.",
  },
  {
    id: "knight-pawn",
    name: "Knight and pawn",
    level: "Intermediate",
    topic: "Minor pieces",
    fen: "8/8/8/4k3/8/8/4P3/4KN2 w - - 0 1",
    goal: "promote",
    moves: 30,
    tip: "Knights are clumsy guards. Keep your king next to the pawn and use the knight to cover the square in front of it.",
  },

  /* ——— rook and queen endings ——— */
  {
    id: "rook-vs-pawn",
    name: "Rook stops the pawn",
    level: "Intermediate",
    topic: "Rook endings",
    fen: "8/8/8/8/3k4/8/3p4/R5K1 w - - 0 1",
    goal: "mate",
    moves: 40,
    tip: "Your rook holds the queening square while your king comes over to win the pawn. Then it's a normal rook mate.",
  },
  {
    id: "queen-vs-pawn",
    name: "Queen beats a pawn on the 7th",
    level: "Advanced",
    topic: "Queen endings",
    fen: "8/8/8/8/8/8/2kp4/K6Q w - - 0 1",
    goal: "mate",
    moves: 35,
    tip: "Check from far away until their king has to stand in front of its pawn. Every time it does, bring your king one step closer.",
  },

  /* ——— defence: hold the draw ——— */
  {
    id: "rook-pawn-corner",
    name: "Hold the corner",
    level: "Basic",
    topic: "Defence",
    fen: "k7/8/1K6/P7/8/8/8/8 b - - 0 1",
    goal: "hold",
    moves: 15,
    tip: "Against a rook pawn, a king in the corner can't be removed. Shuffle between a8 and b8 (or b7) and wait for stalemate.",
  },
  {
    id: "opposition-defence",
    name: "Defend with the opposition",
    level: "Intermediate",
    topic: "Defence",
    fen: "4k3/8/8/4P3/4K3/8/8/8 b - - 0 1",
    goal: "hold",
    moves: 20,
    tip: "Stay in front of the pawn. When their king steps up, face it with one square between: take the opposition.",
  },
  {
    id: "wrong-bishop",
    name: "The wrong bishop",
    level: "Intermediate",
    topic: "Defence",
    fen: "7k/8/6K1/7P/8/3B4/8/8 b - - 0 1",
    goal: "hold",
    moves: 20,
    tip: "Their bishop can't control h8 (wrong colour), so a king in the corner holds forever. Stay on h8/g8.",
  },
  {
    id: "queen-rook-pawn",
    name: "Queen can't beat this pawn",
    level: "Advanced",
    topic: "Defence",
    fen: "8/8/8/8/8/8/p7/1k4KQ b - - 0 1",
    goal: "hold",
    moves: 15,
    tip: "With a rook pawn on the 7th, hide in the corner: if they ever stop checking to bring the king, you're stalemated.",
  },
  {
    id: "knight-vs-pawn",
    name: "Knight stops the pawn",
    level: "Intermediate",
    topic: "Defence",
    fen: "8/8/8/8/8/2k5/p7/2N4K w - - 0 1",
    goal: "hold",
    moves: 20,
    allowTrades: true,
    tip: "Your knight on c1 watches a2 and b3. Keep it guarding the pawn's path. Giving it up for the pawn is a draw too.",
  },
];

export const TOPICS = ["Checkmates", "Pawn endings", "Rook endings", "Minor pieces", "Queen endings", "Defence"] as const;
/** The original drills predate topics; infer theirs. */
export function topicOf(d: Drill): (typeof TOPICS)[number] {
  if (d.topic) return d.topic;
  if (d.goal === "hold") return "Defence";
  if (d.id === "lucena") return "Rook endings";
  if (d.goal === "promote") return "Pawn endings";
  return "Checkmates";
}

export type DrillState =
  | { status: "playing"; left: number }
  | { status: "success" | "fail"; reason: string };

const totalMaterial = (game: Chess, color: "w" | "b") =>
  game
    .board()
    .flat()
    .filter((p) => p && p.color === color && p.type !== "k").length;

/** Judge the drill after every move. `made` counts the player's own moves. */
export function drillState(
  drill: Drill,
  game: Chess,
  made: number,
): DrillState {
  const you = new Chess(drill.fen).turn();
  const them = you === "w" ? "b" : "w";
  const startMaterial = totalMaterial(new Chess(drill.fen), you);
  if (game.isCheckmate())
    return game.turn() === them
      ? drill.goal === "hold"
        ? { status: "success", reason: "You even delivered mate. Show-off." }
        : { status: "success", reason: "Checkmate!" }
      : { status: "fail", reason: "You got checkmated." };
  if (drill.goal === "promote") {
    const last = game.history({ verbose: true }).at(-1);
    if (last?.promotion && last.color === you)
      return { status: "success", reason: "Promoted! The win is yours." };
  }
  if (drill.goal === "hold") {
    const last = game.history({ verbose: true }).at(-1);
    if (last?.promotion && last.color === them)
      return { status: "fail", reason: "They promoted. The draw slipped away." };
    if (!drill.allowTrades && startMaterial > 0 && totalMaterial(game, you) < startMaterial)
      return { status: "fail", reason: "You lost material, and with it the draw." };
    if (game.isDraw())
      return { status: "success", reason: "Draw secured. Textbook." };
    if (made >= drill.moves)
      return { status: "success", reason: `Held for ${drill.moves} moves. Draw!` };
    return { status: "playing", left: drill.moves - made };
  }
  if (game.isStalemate())
    return { status: "fail", reason: "Stalemate! So close, and yet." };
  // Losing material explains the result better than "draw", so check it first.
  if (!drill.allowTrades && totalMaterial(game, you) < startMaterial)
    return drill.goal === "promote"
      ? { status: "fail", reason: "Your pawn fell. That's a draw." }
      : { status: "fail", reason: "You lost a piece. That makes it a draw." };
  if (game.isDraw()) return { status: "fail", reason: "The game ended in a draw." };
  if (made >= drill.moves)
    return { status: "fail", reason: `Out of moves (${drill.moves}). Try a faster plan.` };
  return { status: "playing", left: drill.moves - made };
}

export type DrillProgress = Record<string, { solved: number; best?: number }>;
const KEY = "aftermove.endgame-drills.v1";
export function loadDrillProgress(): DrillProgress {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}
export function recordDrill(id: string, moves: number) {
  const all = loadDrillProgress();
  const row = all[id] ?? { solved: 0 };
  all[id] = {
    solved: row.solved + 1,
    best: row.best === undefined ? moves : Math.min(row.best, moves),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* Progress is optional. */
  }
  return all;
}
