/* "Guess the move" scoring: exact match is 10, otherwise points by how much
   winning chance the guess gives up compared with the master's move. */
export function guessPoints(exact: boolean, loss: number) {
  if (exact) return 10;
  if (loss <= 2) return 8;
  if (loss <= 5) return 6;
  if (loss <= 10) return 4;
  if (loss <= 20) return 2;
  return 0;
}
export function guessComment(points: number, gm: string, seed: number) {
  const pick = (xs: string[]) => xs[Math.abs(seed) % xs.length];
  if (points === 10)
    return { text: pick([`${gm}! Exactly what the master played.`, "Spot on. Are you secretly a grandmaster?", "Same move as the legend. I'm shook."]), mood: "proud" as const };
  if (points >= 6)
    return { text: pick([`Close! They played ${gm}, but yours is almost as good.`, `Good move. The master chose ${gm}.`]), mood: "happy" as const };
  if (points >= 2)
    return { text: pick([`Hmm. ${gm} was the move. Yours is a bit worse.`, `Not quite. History went ${gm}.`]), mood: "meh" as const };
  return { text: pick([`Oof. ${gm} was played. Yours loses a lot.`, `The master played ${gm}. You played... something.`]), mood: "sad" as const };
}
