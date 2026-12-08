/* Live commentary from the coach dog while a game is being played. Pure
   functions: the Play page supplies quick engine evaluations, this file
   decides the verdict and picks a line. */
import type { Classification } from "../review/config";

export type LiveMood = "proud" | "happy" | "meh" | "sad" | "shocked" | "thinking";
export type LiveComment = {
  text: string;
  mood: LiveMood;
  label?: Classification;
};

const PIECE: Record<string, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

const LINES = {
  start: [
    "New game. Fresh start. Same you, though.",
    "I'll be watching. Every. Single. Move.",
    "Let's see if you learned anything since last time. (You didn't.)",
    "Good luck. You'll need it more than most.",
    "Paws crossed. Mostly for your opponent's sake.",
  ],
  Best: [
    "{san}. That's the engine move. Who are you and what did you do with my owner?",
    "{san} is best. Screenshot it, it might not happen again.",
    "Perfect. Stockfish nodded. I wagged.",
    "{san}! Okay, I see you.",
    "Best move. Don't get cocky.",
    "That's the one. Even I'm impressed, and I lick windows.",
    "{san}. Engine-approved. Suspicious, honestly.",
    "Top move. Is someone whispering to you?",
    "Clean. Like the floor after I've licked it.",
  ],
  Good: [
    "{san}. Fine. Solid. Boring. Like your music taste.",
    "Decent. Not best, but you won't get roasted for it. Yet.",
    "{san} works. Nothing to bark about.",
    "Okay move. I've seen worse. Mostly from you.",
    "Playable. Keep going before you ruin it.",
  ],
  Inaccuracy: [
    "{san}? Eh. Close, but not quite. Like your last relationship.",
    "Slightly off. Like your sense of direction.",
    "{san} lets some of the advantage slip. Tighten up.",
    "Hmm. There was something better. There usually is with you.",
    "Not a disaster. Just... a bit mid.",
  ],
  Mistake: [
    "{san}?! Oh no. Oh no no no.",
    "That's a mistake. I covered my eyes with my paws.",
    "{san}. Bold. Wrong, but bold.",
    "Bro really thought {san} was it.",
    "You had a good position and chose violence against yourself.",
    "Mistake. I'm not mad, I'm just disappointed.",
  ],
  Blunder: [
    "{san}??? I need a minute.",
    "BLUNDER. I'm calling your mom.",
    "You blunder too much. That's why you blundered her.",
    "{san}. Even the bot is confused why you did that.",
    "Bro really hung it in front of everyone.",
    "That's not a move, that's a cry for help.",
    "I just watched you throw. Live. In 4K.",
    "{san}. I'm going to pretend I didn't see that.",
    "You hung it like it owed you money.",
    "Even I wouldn't play {san}, and I eat socks.",
  ],
  mateFound: [
    "{san} is MATE. I take back everything I said. Mostly.",
    "Checkmate! Who taught you that? Not me, clearly.",
  ],
  check: [
    "Check! Annoying the king, I like it.",
    "{san}+. Poke the king. Classic.",
  ],
  castle: [
    "Castled. King's tucked in, unlike your sleep schedule.",
    "Safety first. Shocking, coming from you.",
  ],
  youCaptured: [
    "Yoink. That {piece} is yours now.",
    "Free {piece}! Never say no to free food.",
    "You took the {piece}. Hope it wasn't poisoned.",
  ],
  botCaptured: [
    "They took your {piece}. Rude, but deserved.",
    "Your {piece} is gone. Like your chances.",
    "Bye bye {piece}. Didn't even get to say goodbye.",
    "Your {piece} just got deleted. Did you see that coming? (You didn't.)",
    "Another {piece} down. You're running a charity now?",
    "They ate your {piece}. I'm jealous, I'm hungry too.",
  ],
  botCheck: [
    "You're in check. Do something!",
    "Check! Your king is sweating. So am I.",
    "They're coming for your king. Panic responsibly.",
  ],
  win: [
    "You WON?! I'm telling everyone.",
    "Victory! Treats for everyone. Mostly me.",
    "GG. Even a broken clock wins sometimes.",
  ],
  loss: [
    "You lost. It happens. A lot. To you.",
    "GG. Go review it and see where it all went wrong. (Everywhere.)",
    "Lost again. Wanna talk about it? No? Me neither.",
  ],
  draw: [
    "A draw. Nobody wins, especially not me watching that.",
    "Draw. Peace was never an option, and yet here we are.",
  ],
};

function pick(lines: string[], seed: number) {
  return lines[Math.abs(seed) % lines.length];
}
function fill(line: string, san: string, piece?: string) {
  return line
    .split("{san}")
    .join(san)
    .split("{piece}")
    .join(piece ?? "piece");
}

/** Win-% loss → a live verdict, using the same scale as the full review. */
export function liveLabel(
  loss: number,
  isBest: boolean,
  isGood: boolean,
): Classification {
  if (isBest || loss <= 2) return "Best";
  if (isGood || loss <= 5) return "Good";
  if (loss <= 10) return "Inaccuracy";
  if (loss <= 20) return "Mistake";
  return "Blunder";
}
const MOOD: Partial<Record<Classification, LiveMood>> = {
  Best: "proud",
  Good: "happy",
  Inaccuracy: "meh",
  Mistake: "sad",
  Blunder: "shocked",
};

/** Comment on the player's own move once its quality is known. */
export function commentOnMove(input: {
  san: string;
  ply: number;
  loss: number;
  isBest: boolean;
  isGood: boolean;
  captured?: string;
}): LiveComment {
  const { san, ply } = input;
  if (san.includes("#"))
    return { text: fill(pick(LINES.mateFound, ply), san), mood: "proud", label: "Best" };
  const label = liveLabel(input.loss, input.isBest, input.isGood);
  // Fine moves with a capture, check or castle get the more specific line.
  if (label === "Best" || label === "Good") {
    if (input.captured && ply % 2 === 0)
      return {
        text: fill(pick(LINES.youCaptured, ply), san, PIECE[input.captured]),
        mood: "happy",
        label,
      };
    if (san.startsWith("O-O") && ply % 3 === 0)
      return { text: pick(LINES.castle, ply), mood: "happy", label };
    if (san.includes("+") && ply % 3 === 1)
      return { text: fill(pick(LINES.check, ply), san), mood: "happy", label };
  }
  return { text: fill(pick(LINES[label as keyof typeof LINES], ply * 7 + san.length), san), mood: MOOD[label] ?? "meh", label };
}

/** Comment on the opponent's move, only when something happened to you. */
export function commentOnReply(input: {
  san: string;
  ply: number;
  captured?: string;
}): LiveComment | undefined {
  const { san, ply, captured } = input;
  if (captured && captured !== "p")
    return {
      text: fill(pick(LINES.botCaptured, ply), san, PIECE[captured]),
      mood: "sad",
    };
  if (san.includes("+") && !san.includes("#"))
    return { text: pick(LINES.botCheck, ply), mood: "shocked" };
}

export function commentOnStart(seed: number): LiveComment {
  return { text: pick(LINES.start, seed), mood: "happy" };
}
export function commentOnEnd(outcome: "win" | "loss" | "draw", seed: number): LiveComment {
  return {
    text: pick(LINES[outcome], seed),
    mood: outcome === "win" ? "proud" : outcome === "loss" ? "sad" : "meh",
  };
}
export const LIVE_LINES = LINES;
