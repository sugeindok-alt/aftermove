/* Online ranks (by rating) and colourful player avatars. */
import { AFTERMOVE_PIECES } from "../components/pieces";

export const RANKS = [
  { name: "Pawn", piece: "P", from: 0, to: 900 },
  { name: "Knight", piece: "N", from: 900, to: 1100 },
  { name: "Bishop", piece: "B", from: 1100, to: 1300 },
  { name: "Rook", piece: "R", from: 1300, to: 1500 },
  { name: "Queen", piece: "Q", from: 1500, to: 1800 },
  { name: "King", piece: "K", from: 1800, to: 2400 },
] as const;

export function rankFor(rating: number) {
  const i = Math.max(0, RANKS.findIndex((r) => rating < r.to));
  const r = RANKS[rating >= 2400 ? RANKS.length - 1 : i];
  const next = RANKS[RANKS.indexOf(r) + 1];
  const progress = Math.min(1, Math.max(0, (rating - r.from) / (r.to - r.from)));
  return { ...r, next, progress, toNext: next ? r.to - rating : 0 };
}

export function RankPiece({ rating, size = 28 }: { rating: number; size?: number }) {
  const Draw = AFTERMOVE_PIECES["w" + rankFor(rating).piece];
  return (
    <span className="rank-piece" style={{ width: size, height: size }} aria-hidden="true">
      <Draw squareWidth={size} isDragging={false} />
    </span>
  );
}

/** A stable hue per name, so friends are easy to tell apart. */
function hue(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}
export function PlayerAvatar({
  name,
  size = 40,
  status,
}: {
  name: string;
  size?: number;
  status?: "online" | "playing" | "offline";
}) {
  const h = hue(name.toLowerCase());
  return (
    <span
      className={`player-avatar ${status ?? ""}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.44,
        background: `linear-gradient(135deg, hsl(${h} 70% 62%), hsl(${(h + 40) % 360} 60% 42%))`,
      }}
      aria-hidden="true"
    >
      {name[0]?.toUpperCase()}
      {status && <i className="player-avatar-status" />}
    </span>
  );
}
