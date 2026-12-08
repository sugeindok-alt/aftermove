/* Lightweight, non-interactive boards for the home page: a static position
   and a board that replays a game on loop with sliding pieces. */
import { useEffect, useMemo, useState } from "react";
import { Chess, type Move } from "chess.js";
import { AFTERMOVE_PIECES } from "./pieces";

const FILES = "abcdefgh";
type Piece = { id: number; type: string; color: "w" | "b"; sq: string; gone?: boolean };

function piecesOf(fen: string): Piece[] {
  let id = 0;
  return new Chess(fen)
    .board()
    .flat()
    .flatMap((p) => (p ? [{ id: id++, type: p.type.toUpperCase(), color: p.color, sq: p.square }] : []));
}
const pos = (sq: string, flipped: boolean) => {
  const f = FILES.indexOf(sq[0]),
    r = Number(sq[1]) - 1;
  return flipped ? { left: (7 - f) * 12.5, top: r * 12.5 } : { left: f * 12.5, top: (7 - r) * 12.5 };
};

function Squares({ flipped, highlight }: { flipped: boolean; highlight?: string[] }) {
  return (
    <>
      {Array.from({ length: 64 }, (_, i) => {
        const f = i % 8,
          r = 7 - Math.floor(i / 8);
        const sq = flipped ? FILES[7 - f] + (8 - r) : FILES[f] + (r + 1);
        return (
          <i
            key={i}
            className={`mb-sq ${(f + r) % 2 ? "light" : "dark"} ${highlight?.includes(sq) ? "hl" : ""}`}
          />
        );
      })}
    </>
  );
}

function PieceView({ p, flipped }: { p: Piece; flipped: boolean }) {
  const Draw = AFTERMOVE_PIECES[p.color + p.type];
  const { left, top } = pos(p.sq, flipped);
  return (
    <span className={`mb-piece ${p.gone ? "gone" : ""}`} style={{ left: `${left}%`, top: `${top}%` }}>
      {Draw && <Draw squareWidth={100} isDragging={false} />}
    </span>
  );
}

export function MiniBoard({ fen, flipped = false, className = "" }: { fen: string; flipped?: boolean; className?: string }) {
  const pieces = useMemo(() => piecesOf(fen), [fen]);
  return (
    <div className={`mini-board ${className}`} aria-hidden="true">
      <Squares flipped={flipped} />
      {pieces.map((p) => (
        <PieceView key={p.id} p={p} flipped={flipped} />
      ))}
    </div>
  );
}

/** Apply one move to the tracked pieces so each one slides to its square. */
function step(pieces: Piece[], m: Move): Piece[] {
  let next = pieces.filter((p) => !p.gone).map((p) => ({ ...p }));
  const capSq = m.flags.includes("e") ? m.to[0] + m.from[1] : m.to;
  if (m.captured) next = next.map((p) => (p.sq === capSq ? { ...p, gone: true, sq: p.sq } : p));
  next = next.map((p) =>
    p.sq === m.from && !p.gone ? { ...p, sq: m.to, type: m.promotion ? m.promotion.toUpperCase() : p.type } : p,
  );
  const rank = m.color === "w" ? "1" : "8";
  if (m.flags.includes("k")) next = next.map((p) => (p.sq === "h" + rank && p.type === "R" ? { ...p, sq: "f" + rank } : p));
  if (m.flags.includes("q")) next = next.map((p) => (p.sq === "a" + rank && p.type === "R" ? { ...p, sq: "d" + rank } : p));
  return next;
}

/** Replays `pgn` forever. `onPly` reports the move number shown. */
export function LiveBoard({
  pgn,
  interval = 1300,
  onPly,
  className = "",
}: {
  pgn: string;
  interval?: number;
  onPly?: (ply: number, san?: string) => void;
  className?: string;
}) {
  const moves = useMemo(() => {
    const c = new Chess();
    c.loadPgn(pgn);
    return c.history({ verbose: true });
  }, [pgn]);
  const start = useMemo(() => piecesOf(new Chess().fen()), []);
  const [state, setState] = useState({ ply: 0, pieces: start });
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let ply = 0,
      pieces = start,
      timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (ply >= moves.length) {
        ply = 0;
        pieces = start;
      } else {
        pieces = step(pieces, moves[ply]);
        ply++;
      }
      setState({ ply, pieces });
      onPly?.(ply, moves[ply - 1]?.san);
      // Linger on the final position before starting over.
      timer = setTimeout(tick, ply >= moves.length ? 4500 : ply === 0 ? 1500 : interval);
    };
    onPly?.(0);
    timer = setTimeout(tick, reduce ? 4000 : 1200);
    return () => clearTimeout(timer);
  }, [moves]);
  const last = state.ply ? moves[state.ply - 1] : undefined;
  return (
    <div className={`mini-board live ${className}`} aria-hidden="true">
      <Squares flipped={false} highlight={last ? [last.from, last.to] : []} />
      {state.pieces.map((p) => (
        <PieceView key={p.id} p={p} flipped={false} />
      ))}
    </div>
  );
}
