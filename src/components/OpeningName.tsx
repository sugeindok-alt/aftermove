/* Which opening and variation is on the board, and whether you're still in book. */
import { useMemo } from "react";
import { BookOpen } from "lucide-react";
import { START } from "../game/chess";
import { isBookMove, openingAt } from "../review/openings";

export function openingInfo(moves: string[], ply = moves.length, initialFen = START) {
  if (initialFen !== START) return null;
  const shown = moves.slice(0, ply);
  const opening = openingAt(START, shown);
  // The first move (within what's shown) that isn't in any book line.
  let left = -1;
  for (let i = 0; i < shown.length; i++)
    if (!isBookMove(START, shown.slice(0, i + 1))) {
      left = i;
      break;
    }
  const [family, ...rest] = (opening?.name ?? "").split(":");
  return {
    eco: opening?.eco,
    family: family.trim(),
    variation: rest.join(":").trim(),
    inBook: left < 0,
    leftAt: left < 0 ? undefined : { ply: left + 1, san: shown[left] },
  };
}

export function OpeningName({
  moves,
  ply,
  initialFen,
  compact,
}: {
  moves: string[];
  ply?: number;
  initialFen?: string;
  compact?: boolean;
}) {
  const info = useMemo(() => openingInfo(moves, ply, initialFen), [moves, ply, initialFen]);
  if (!info) return null;
  if (!info.family)
    return (
      <div className={`opening-name empty ${compact ? "compact" : ""}`}>
        <BookOpen size={15} />
        <span>{moves.length ? "Unusual start" : "Starting position"}</span>
      </div>
    );
  const moveNo = info.leftAt && `${Math.ceil(info.leftAt.ply / 2)}${info.leftAt.ply % 2 ? "." : "…"} ${info.leftAt.san}`;
  return (
    <div className={`opening-name ${compact ? "compact" : ""}`} title={`${info.eco} · ${info.family}${info.variation ? ": " + info.variation : ""}`}>
      <span className="opening-eco">{info.eco}</span>
      <span className="opening-text">
        <strong>{info.family}</strong>
        {info.variation && <small>{info.variation}</small>}
      </span>
      <span className={`opening-book ${info.inBook ? "in" : "out"}`}>
        {info.inBook ? "In book" : `Left book: ${moveNo}`}
      </span>
    </div>
  );
}
