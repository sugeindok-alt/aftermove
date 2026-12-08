import type { Classification } from "./config";

/** Meme-style roast lines for the dog coach. {san} and {piece} are filled in.
 * Lines are picked deterministically per move so they don't change on re-render. */
export const ROASTS: Record<Classification, string[]> = {
  Brilliant: [
    "All these brilliants but you're still alone.",
    "All these brilliant moves but still can't make a move for her?",
    "{san}!! Big brain on the board, zero rizz in real life.",
    "You sacrificed your {piece} without hesitation. Shame you can't sacrifice your pride and text her back.",
    "Brilliant. Now try being this bold in the group chat.",
    "The engine is impressed. Your crush still isn't.",
    "You gave up your {piece} like it meant nothing. That's exactly what she did to you.",
    "Genius move. Somewhere, your ex just felt a disturbance.",
    "Brilliant! Put this on your dating profile, it's all you've got.",
    "You found {san}, but you still can't find a date for Friday.",
    "Magnus would be proud. Your mom would still ask why you're single.",
    "That's the kind of sacrifice nobody has ever made for you.",
    "Brilliant move. Still not brilliant enough to get her to reply.",
    "You see sacrifices 10 moves deep but didn't see her leaving coming.",
  ],
  Great: [
    "Only move, and you found it. If only you'd shown up like this for her.",
    "Great move. First time you're the one who didn't give up.",
    "{san}! You saw what nobody else saw. Still missed every red flag though.",
    "Clutch. Remember this feeling, it's rare for you.",
    "Great find. Don't let it go to your head, your rating hasn't.",
    "You held it together. Unlike your last relationship.",
    "Critical moment and you didn't choke. Character development.",
    "That was the only good move. You love an only option, don't you?",
    "Great move. Screenshot it, because nobody will believe you.",
    "Finally, a move with commitment. Wish you had that in real life.",
  ],
  Best: [
    "Best move. Finally, someone in your life is making good decisions.",
    "{san} is best. Enjoy it, it won't last.",
    "Engine approved. Your parents still don't.",
    "Perfect move. Shame perfect isn't what she was looking for.",
    "Stockfish nods. That's more attention than you've had all week.",
    "Best move. Don't get used to it.",
    "Textbook. You should try reading other books too.",
    "That's the move. Now go touch some grass.",
    "Best move. Even a broken clock is right twice a day.",
    "Correct. Write down the date, this doesn't happen often.",
    "Best move. Your {piece} finally feels appreciated. Somebody had to.",
  ],
  Excellent: [
    "Excellent. Almost perfect, just like your almost-relationship.",
    "Very good. Not best, but you're used to being second choice.",
    "Excellent move. Close enough, as she said about settling for you.",
    "Solid. Like the wall you talk to every night.",
    "Nearly the best move. 'Nearly' is your whole personality.",
    "Clean move. Your room could learn something from it.",
    "Excellent. Still not top choice, but hey, you're used to that.",
    "Great move, honestly. Who are you and what did you do with the real you?",
  ],
  Good: [
    "Good move. Not great. Just like your texting game.",
    "{san} is fine. Fine. That's what she says when you ask how she is.",
    "It works. Barely. Like your excuses.",
    "A good move. Participation trophy secured.",
    "Okay move. Giving 'replied after six hours' energy.",
    "Decent. Mid. Forgettable. Sound familiar?",
    "Good, not great. Story of your love life.",
    "It's a move. That's the nicest thing I can say about it.",
  ],
  Book: [
    "Book move. At least you read something.",
    "{san} is theory. You memorised this but not her birthday.",
    "Book move. You've played this opening more than you've been on dates.",
    "Straight from the book. The only thing you've ever followed through on.",
    "Theory. Enjoy it, you'll be on your own in three moves.",
    "Book move. Nice to see you follow instructions for once.",
    "Opening prep: strong. Opening a conversation with her: never.",
    "Book move. You know the opening, just not how to open up.",
    "Theory. Copying others again, I see.",
    "Book move. Still the most effort you've put into anything.",
  ],
  Forced: [
    "Only legal move. You had no choice, just like she had no choice but to leave.",
    "Forced. Don't act like you planned this.",
    "There was one move and you played it. Proud of you, I guess.",
    "No other options. Welcome to your love life.",
    "Forced move. Even the board is making decisions for you now.",
  ],
  Inaccuracy: [
    "Inaccurate. Like when you said 'I'm fine.'",
    "{san}?! Not a disaster. Just disappointing. Your specialty.",
    "Slightly off. Like your timing with everything.",
    "That's an inaccuracy. Small mistakes add up, ask your ex.",
    "You hesitated and it shows. Again.",
    "Close, but no. The story of your life.",
    "Not the worst. Not the best. Very you.",
    "Inaccuracy. You almost had it, like you almost had her.",
    "That move was like your texts: technically fine, emotionally empty.",
  ],
  Mistake: [
    "Mistake. You had a better move and ignored it, just like her texts.",
    "{san}? You were doing so well. Emphasis on were.",
    "A mistake. Your {piece} deserved better. So did she.",
    "That one hurt. Not as much as being left on read, but close.",
    "You saw the better move. You just didn't believe in yourself. Classic.",
    "Mistake. You're slipping, and nobody's here to catch you.",
    "That move had main-character confidence and side-character results.",
    "Wrong move. Some things you can't take back. Like what you said to her.",
    "Mistake. Your {piece} is now writing a sad poem about you.",
    "You overthought it. Overthinking is how you ended up single, too.",
  ],
  Miss: [
    "You missed it. Just like you missed your chance with her.",
    "They blundered and you didn't notice. You never notice when someone gives you an opening.",
    "Free material, and you walked right past it. Like every signal she sent.",
    "Missed win. You're great at missing what's right in front of you.",
    "Your opponent gift-wrapped it. You returned it unopened.",
    "Missed. Your aim is as bad on the board as it is in the DMs.",
    "It was right there. She was right there. You missed both.",
  ],
  Blunder: [
    "You blunder too much, that's why you blundered her.",
    "You made one stupid mistake, and it cost you your {piece}. Now you must watch someone else take what you failed to protect and love.",
    "{san}?? You hung your {piece} like you hung up on her.",
    "Blunder. Even your opponent feels bad for you.",
    "That {piece} trusted you. Big mistake on its part.",
    "You gave it all away for nothing. Seems to be a pattern.",
    "You didn't just lose a {piece}. You lost the plot.",
    "That's a blunder. Your {piece} is in a better place now, far away from you.",
    "If blunders were love letters, you'd finally be in a relationship.",
    "You left your {piece} alone and unprotected. Now you know how she felt.",
    "Stockfish just closed its eyes. It couldn't watch.",
    "Blunder. Uninstall. Touch grass. Text her back. In that order.",
    "Your {piece} deserved someone who would protect it. Just like she did.",
    "You blundered so hard my tail stopped wagging.",
  ],
};

const PIECES: Record<string, string> = {
  K: "king",
  Q: "queen",
  R: "rook",
  B: "bishop",
  N: "knight",
};

export function pieceName(san: string) {
  if (san.startsWith("O-O")) return "king";
  return PIECES[san[0]] ?? "pawn";
}

/** End-of-game verdicts, picked by the player's accuracy. */
export const SUMMARY_ROASTS: { min: number; lines: string[] }[] = [
  {
    min: 90,
    lines: [
      "{acc}%. Okay, who's sitting next to you? Be honest.",
      "That was clean. Suspiciously clean. I'm telling the fair-play team.",
      "{acc}% accuracy and still nobody texts you back. Tragic.",
      "Grandmaster energy. Now try that with your social life.",
    ],
  },
  {
    min: 80,
    lines: [
      "Solid game. Not great, not terrible. Very you.",
      "{acc}%. Respectable. Your mom would put this on the fridge.",
      "You played well enough that I only cried twice.",
      "Good game. I'd give you a treat, but I ate it.",
    ],
  },
  {
    min: 65,
    lines: [
      "{acc}%. You had moments. Most of them were bad, but you had them.",
      "Some good moves, some crimes. Mostly crimes.",
      "That game was like your dating life: promising start, then chaos.",
      "Mid. Painfully, aggressively mid.",
    ],
  },
  {
    min: 0,
    lines: [
      "{acc}% accuracy. I've seen squirrels with better plans.",
      "I need a walk after watching that. A long one.",
      "You blunder too much. That's why you blundered her.",
      "That game should come with a content warning.",
      "Let's never speak of this game again. Woof.",
    ],
  },
];
export function summaryRoast(accuracy: number, seed: number) {
  const band = SUMMARY_ROASTS.find((b) => accuracy >= b.min)!;
  return band.lines[Math.abs(Math.round(seed)) % band.lines.length]
    .split("{acc}")
    .join(accuracy.toFixed(1));
}

/** A stable choice for this move, so stepping back and forth keeps the same line. */
export function roastFor(
  classification: Classification,
  san: string,
  ply: number,
) {
  const lines = ROASTS[classification];
  let hash = ply * 31;
  for (const ch of san) hash = (hash * 33 + ch.charCodeAt(0)) >>> 0;
  return lines[hash % lines.length]
    .split("{san}")
    .join(san)
    .split("{piece}")
    .join(pieceName(san));
}
