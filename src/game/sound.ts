let context: AudioContext | undefined;
export type SoundKind =
  | "move"
  | "capture"
  | "check"
  | "castle"
  | "end"
  // Game review reactions
  | "brilliant"
  | "great"
  | "book"
  | "mistake"
  | "blunder"
  | "bark";
type Note = { hz: number; at: number; len: number; type?: OscillatorType; gain?: number; slide?: number };
const n = (hz: number, at: number, len = 0.11, extra: Partial<Note> = {}): Note => ({ hz, at, len, ...extra });
const SOUNDS: Record<SoundKind, Note[]> = {
  move: [n(330, 0)],
  capture: [n(190, 0), n(270, 0.09)],
  check: [n(620, 0), n(830, 0.09)],
  castle: [n(330, 0), n(490, 0.09)],
  end: [n(330, 0), n(440, 0.09), n(660, 0.18)],
  // A bright rising sparkle.
  brilliant: [n(660, 0, 0.1), n(880, 0.07, 0.1), n(1175, 0.14, 0.12), n(1568, 0.22, 0.22, { gain: 0.05 })],
  great: [n(587, 0, 0.1), n(880, 0.08, 0.16)],
  book: [n(440, 0, 0.14, { type: "triangle", gain: 0.05 })],
  // A sad two-note "womp womp" for mistakes, lower and longer for blunders.
  mistake: [n(330, 0, 0.16, { type: "triangle", slide: 300 }), n(277, 0.17, 0.22, { type: "triangle", slide: 250 })],
  blunder: [
    n(262, 0, 0.18, { type: "sawtooth", gain: 0.035, slide: 233 }),
    n(220, 0.2, 0.18, { type: "sawtooth", gain: 0.035, slide: 196 }),
    n(185, 0.4, 0.38, { type: "sawtooth", gain: 0.035, slide: 131 }),
  ],
  // Two quick, pitched-down yips for the coach dog.
  bark: [
    n(520, 0, 0.07, { type: "square", gain: 0.03, slide: 300 }),
    n(560, 0.11, 0.08, { type: "square", gain: 0.03, slide: 320 }),
  ],
};
export function sound(kind: SoundKind, enabled = true) {
  if (!enabled) return;
  try {
    context ??= new AudioContext();
    void context.resume();
    for (const note of SOUNDS[kind]) {
      const osc = context.createOscillator(),
        gain = context.createGain(),
        t = context.currentTime + note.at;
      osc.type = note.type ?? "sine";
      osc.frequency.setValueAtTime(note.hz, t);
      if (note.slide)
        osc.frequency.exponentialRampToValueAtTime(note.slide, t + note.len);
      gain.gain.setValueAtTime(note.gain ?? 0.065, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + note.len);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(t);
      osc.stop(t + note.len + 0.01);
    }
  } catch {
    /* Audio is optional. */
  }
}
/** The sound for stepping onto a reviewed move, chess.com style. */
export function reviewSound(classification: string, san: string): SoundKind {
  if (classification === "Brilliant") return "brilliant";
  if (classification === "Great") return "great";
  if (classification === "Blunder") return "blunder";
  if (classification === "Mistake" || classification === "Miss") return "mistake";
  if (san.includes("#") || san.includes("+")) return "check";
  if (san.startsWith("O-O")) return "castle";
  if (san.includes("x")) return "capture";
  return "move";
}
