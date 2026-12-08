/* The coach dog races you in Puzzle Rush. His run is simulated up front from
   a seed: a solve every 6–12.5 s, with the odd miss, three strikes and out. */
export type DogEvent = { at: number; ok: boolean };
export const RUSH_MS = 180000;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dogRun(seed: number): DogEvent[] {
  const rand = mulberry32(seed);
  const events: DogEvent[] = [];
  let t = 0,
    misses = 0,
    solved = 0;
  while (misses < 3) {
    // He slows down as the puzzles get harder.
    t += 6000 + rand() * 6500 + solved * 180;
    if (t >= RUSH_MS) break;
    const ok = rand() > 0.14;
    events.push({ at: Math.round(t), ok });
    if (ok) solved++;
    else misses++;
  }
  return events;
}
export function dogStatus(run: DogEvent[], elapsed: number) {
  const seen = run.filter((e) => e.at <= elapsed);
  const strikes = seen.filter((e) => !e.ok).length;
  return {
    score: seen.filter((e) => e.ok).length,
    strikes,
    done: strikes >= 3 || elapsed >= RUSH_MS,
  };
}

const TAUNTS = {
  dogAhead: [
    "I'm a dog and I'm beating you. Let that sink in.",
    "Woof. That means 'too slow' in dog.",
    "I solved that one with my nose.",
    "Are you even trying? I'm literally chewing a sock right now.",
    "Bark bark. Translation: skill issue.",
  ],
  youAhead: [
    "Okay, okay, you're ahead. For now.",
    "Lucky streak. It won't last.",
    "Hey! Slow down, my paws can't type that fast.",
    "Fine. You're good at this. Don't let it go to your head.",
  ],
  tied: [
    "Neck and neck. Paw and hand.",
    "Tied. The tension is unbearable. I'm drooling.",
    "Dead even. Next one decides everything.",
  ],
  dogMissed: ["Ugh, I missed one. Don't look at me.", "That puzzle was rigged."],
};
export function raceTaunt(you: number, dog: number, seed: number, dogJustMissed = false) {
  const pick = (lines: string[]) => lines[Math.abs(seed) % lines.length];
  if (dogJustMissed) return { text: pick(TAUNTS.dogMissed), mood: "sad" as const };
  if (dog > you) return { text: pick(TAUNTS.dogAhead), mood: "proud" as const };
  if (you > dog) return { text: pick(TAUNTS.youAhead), mood: "meh" as const };
  return { text: pick(TAUNTS.tied), mood: "happy" as const };
}
export function raceResult(you: number, dog: number) {
  if (you > dog)
    return { text: `You beat me ${you}–${dog}. I demand a rematch. And a treat.`, mood: "sad" as const, won: true };
  if (dog > you)
    return { text: `${dog}–${you} to the dog. Maybe stick to fetch?`, mood: "proud" as const, won: false };
  return { text: `${you}–${dog}. A draw. We're both winners. Mostly me.`, mood: "happy" as const, won: false };
}
