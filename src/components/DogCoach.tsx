import { createContext, useContext } from "react";
import { Chess } from "chess.js";
import type { Classification } from "../review/config";
import type { ReviewedMove } from "../review/review";
import { formatScore } from "../engine/protocol";
import { roastFor } from "../review/roasts";
import { ClassificationBadge } from "./ClassificationBadge";
import { useSkin, type SkinId } from "../profile/skins";

export type Mood = "proud" | "happy" | "meh" | "sad" | "shocked" | "thinking";

export function moodFor(c?: Classification): Mood {
  switch (c) {
    case "Brilliant":
    case "Great":
      return "proud";
    case "Best":
    case "Excellent":
    case "Book":
      return "happy";
    case "Good":
    case "Forced":
      return "meh";
    case "Inaccuracy":
    case "Mistake":
    case "Miss":
      return "sad";
    case "Blunder":
      return "shocked";
    default:
      return "happy";
  }
}

/** Accessories drawn over the dog, on the same 100×100 grid. */
export function SkinLayer({ skin }: { skin: SkinId }) {
  switch (skin) {
    case "bandana":
      return (
        <g>
          <path d="M28 80 Q50 92 72 80 L66 90 Q50 98 34 90 Z" fill="#d0463b" />
          <path d="M44 90 L50 100 L56 90 Z" fill="#b53a30" />
          <circle cx="40" cy="87" r="1.4" fill="#fff" />
          <circle cx="58" cy="88" r="1.4" fill="#fff" />
        </g>
      );
    case "bowtie":
      return (
        <g>
          <path d="M50 88 L36 81 L36 96 Z" fill="#2f6fd6" />
          <path d="M50 88 L64 81 L64 96 Z" fill="#2f6fd6" />
          <rect x="46" y="84.5" width="8" height="7.5" rx="2" fill="#1f4fa0" />
        </g>
      );
    case "party":
      return (
        <g>
          <path d="M50 2 L64 28 L36 28 Z" fill="#f2b632" />
          <path d="M43 15 L57 15 M40 21 L60 21" stroke="#e0563f" strokeWidth="3" />
          <circle cx="50" cy="3" r="3.5" fill="#e0563f" />
        </g>
      );
    case "sunglasses":
      return (
        <g>
          <path d="M24 42 H76" stroke="#111" strokeWidth="3" />
          <rect x="25" y="40" width="21" height="13" rx="5" fill="#111" />
          <rect x="54" y="40" width="21" height="13" rx="5" fill="#111" />
          <path d="M29 43 L35 43" stroke="#fff" strokeWidth="2" opacity="0.7" strokeLinecap="round" />
          <path d="M58 43 L64 43" stroke="#fff" strokeWidth="2" opacity="0.7" strokeLinecap="round" />
        </g>
      );
    case "headphones":
      return (
        <g>
          <path d="M16 50 Q16 14 50 14 Q84 14 84 50" stroke="#2b2b30" strokeWidth="6" fill="none" />
          <rect x="8" y="44" width="14" height="22" rx="6" fill="#e0563f" />
          <rect x="78" y="44" width="14" height="22" rx="6" fill="#e0563f" />
        </g>
      );
    case "chesscap":
      return (
        <g>
          <path d="M22 26 L50 14 L78 26 L50 36 Z" fill="#1f1d1b" />
          <rect x="36" y="27" width="28" height="9" rx="2" fill="#1f1d1b" />
          <path d="M72 28 V44" stroke="#f2b632" strokeWidth="2" />
          <circle cx="72" cy="46" r="3" fill="#f2b632" />
          <path d="M47 18 h6 v4 h-6 z" fill="#f6e3c8" />
        </g>
      );
    case "crown":
      return (
        <g>
          <path d="M30 28 L32 10 L41 20 L50 6 L59 20 L68 10 L70 28 Z" fill="#f2b632" stroke="#c98d17" strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="50" cy="20" r="2.6" fill="#d0463b" />
          <circle cx="39" cy="24" r="2" fill="#2f6fd6" />
          <circle cx="61" cy="24" r="2" fill="#2f6fd6" />
        </g>
      );
    case "medal":
      return (
        <g>
          <path d="M40 78 L50 92 L60 78" stroke="#2f6fd6" strokeWidth="5" fill="none" strokeLinejoin="round" />
          <circle cx="50" cy="95" r="7.5" fill="#f2b632" stroke="#c98d17" strokeWidth="1.5" />
          <path d="M50 90.5 l1.6 3.2 3.5 .5 -2.5 2.4 .6 3.5 -3.2 -1.7 -3.2 1.7 .6 -3.5 -2.5 -2.4 3.5 -.5 z" fill="#fff6d8" />
        </g>
      );
    case "scarf":
      return (
        <g>
          <path d="M27 79 Q50 91 73 79 L73 87 Q50 99 27 87 Z" fill="#2f9e8f" />
          <path d="M33 83 Q50 92 67 83" stroke="#f6e3c8" strokeWidth="2" fill="none" strokeDasharray="4 3" />
          <path d="M62 86 L68 102 L60 102 L56 89 Z" fill="#26857a" />
          <path d="M60 102 l1 4 M64 102 l0 4 M67.5 102 l.5 4" stroke="#26857a" strokeWidth="1.5" />
        </g>
      );
    default:
      return null;
  }
}

/** The dog only appears where this is provided: after a game against a bot. */
export const DogZone = createContext(false);

/** Original puppy coach artwork. Expression follows the move quality. */
export function DogAvatar({ mood, skin }: { mood: Mood; skin?: SkinId }) {
  const equipped = useSkin();
  if (!useContext(DogZone)) return null;
  const eyeY = mood === "sad" ? 50 : 48;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={`dog-avatar mood-${mood}`}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Coach dog"
    >
      {/* ears */}
      <path d="M18 28 C6 34 4 58 14 70 C22 66 26 50 30 36 Z" fill="#8a5a3b" />
      <path d="M82 28 C94 34 96 58 86 70 C78 66 74 50 70 36 Z" fill="#8a5a3b" />
      {/* head */}
      <ellipse cx="50" cy="52" rx="33" ry="31" fill="#e2a86b" />
      {/* blaze and muzzle */}
      <path d="M50 24 C45 34 44 44 44 56 L56 56 C56 44 55 34 50 24 Z" fill="#f6e3c8" />
      <ellipse cx="50" cy="68" rx="18" ry="13" fill="#f6e3c8" />
      {/* eyebrows */}
      {mood === "sad" && (
        <>
          <path d="M30 40 L40 36" stroke="#5b3a26" strokeWidth="3" strokeLinecap="round" />
          <path d="M70 40 L60 36" stroke="#5b3a26" strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {mood === "shocked" && (
        <>
          <path d="M29 35 Q35 30 41 34" stroke="#5b3a26" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M71 35 Q65 30 59 34" stroke="#5b3a26" strokeWidth="3" fill="none" strokeLinecap="round" />
        </>
      )}
      {/* eyes */}
      {mood === "happy" || mood === "proud" ? (
        <>
          <path d="M30 49 Q36 41 42 49" stroke="#2a1a10" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M58 49 Q64 41 70 49" stroke="#2a1a10" strokeWidth="4" fill="none" strokeLinecap="round" />
        </>
      ) : mood === "meh" ? (
        <>
          <path d="M30 48 L42 48" stroke="#2a1a10" strokeWidth="4" strokeLinecap="round" />
          <path d="M58 48 L70 48" stroke="#2a1a10" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : mood === "thinking" ? (
        <>
          <circle cx="38" cy="45" r="5" fill="#2a1a10" />
          <circle cx="66" cy="45" r="5" fill="#2a1a10" />
          <circle cx="39.5" cy="43.5" r="1.6" fill="#fff" />
          <circle cx="67.5" cy="43.5" r="1.6" fill="#fff" />
        </>
      ) : (
        <>
          <circle cx="36" cy={eyeY} r={mood === "shocked" ? 7 : 6} fill="#2a1a10" />
          <circle cx="64" cy={eyeY} r={mood === "shocked" ? 7 : 6} fill="#2a1a10" />
          <circle cx="38" cy={eyeY - 2} r="2" fill="#fff" />
          <circle cx="66" cy={eyeY - 2} r="2" fill="#fff" />
        </>
      )}
      {/* cheeks */}
      {(mood === "happy" || mood === "proud") && (
        <>
          <circle cx="27" cy="60" r="4" fill="#f08a7a" opacity="0.55" />
          <circle cx="73" cy="60" r="4" fill="#f08a7a" opacity="0.55" />
        </>
      )}
      {/* nose */}
      <ellipse cx="50" cy="61" rx="6" ry="4.5" fill="#2a1a10" />
      <ellipse cx="48.5" cy="59.5" rx="1.8" ry="1.1" fill="#fff" opacity="0.7" />
      {/* mouth */}
      {mood === "shocked" ? (
        <ellipse cx="50" cy="74" rx="5" ry="6" fill="#5b2a22" />
      ) : mood === "sad" ? (
        <path d="M42 76 Q50 70 58 76" stroke="#2a1a10" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      ) : mood === "meh" || mood === "thinking" ? (
        <path d="M44 73 L56 73" stroke="#2a1a10" strokeWidth="2.5" strokeLinecap="round" />
      ) : (
        <>
          <path d="M42 70 Q46 75 50 70 Q54 75 58 70" stroke="#2a1a10" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M46 73 Q50 84 54 73 Z" fill="#ef7f86" />
        </>
      )}
      {/* sparkle when proud */}
      {mood === "proud" && (
        <path
          d="M86 14 L88 20 L94 22 L88 24 L86 30 L84 24 L78 22 L84 20 Z"
          fill="#ffd66b"
        />
      )}
      {/* sweat drop when shocked */}
      {mood === "shocked" && (
        <path d="M78 34 Q82 42 78 46 Q74 42 78 34 Z" fill="#8fd0ff" />
      )}
      <SkinLayer skin={skin ?? equipped} />
      {/* thought dots while the engine is still working */}
      {mood === "thinking" && (
        <g className="dog-thinking" fill="#d6c7b2">
          <circle cx="80" cy="22" r="3" />
          <circle cx="88" cy="14" r="4" />
          <circle cx="94" cy="5" r="4.5" />
        </g>
      )}
    </svg>
  );
}

export const verb: Record<Classification, string> = {
  Brilliant: "is brilliant",
  Great: "is a great move",
  Best: "is best",
  Excellent: "is excellent",
  Good: "is good",
  Book: "is a book move",
  Forced: "is forced",
  Inaccuracy: "is an inaccuracy",
  Mistake: "is a mistake",
  Miss: "is a miss",
  Blunder: "is a blunder",
};

const BAD: Classification[] = ["Inaccuracy", "Mistake", "Miss", "Blunder"];
/** SAN of the opponent's best answer to a bad move, shown as "the threat". */
export function replySan(move: ReviewedMove) {
  if (!BAD.includes(move.classification) || !move.reply?.[0]) return;
  try {
    return new Chess(move.fenAfter).move(move.reply[0]).san;
  } catch {
    return;
  }
}

export function DogCoach({
  move,
  pending,
  message,
  mood: forcedMood,
}: {
  move?: ReviewedMove;
  /** The review has not reached this move yet. */
  pending?: boolean;
  /** Free text instead of a move verdict (intro, summary). */
  message?: string;
  mood?: Mood;
}) {
  const zone = useContext(DogZone);
  const mood = forcedMood ?? (pending ? "thinking" : moodFor(move?.classification));
  const reply = move && !pending ? replySan(move) : undefined;
  return (
    <div className={`dog-coach ${zone ? "with-dog" : "plain"}`}>
      {/* Re-keyed per move so the reaction animation plays every time. */}
      <DogAvatar key={`${move?.ply ?? "intro"}-${mood}`} mood={mood} />
      <div className="dog-bubble">
        {pending ? (
          <p className="dog-pending">Analysing this move…</p>
        ) : move && !message ? (
          <>
            <div className="dog-bubble-head">
              <ClassificationBadge value={move.classification} size="small" />
              <strong>
                {move.san} {verb[move.classification]}
              </strong>
              <b className="dog-eval">{formatScore(move.after)}</b>
            </div>
            {zone && <p>{roastFor(move.classification, move.san, move.ply)}</p>}
            {reply && (
              <p className="dog-threat">
                <i aria-hidden="true" /> Their best answer is <b>{reply}</b>
              </p>
            )}
          </>
        ) : (
          <p>
            {message ?? "Step through the moves to see each one explained."}
          </p>
        )}
      </div>
    </div>
  );
}
