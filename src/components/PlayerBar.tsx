import { useMemo, type ReactNode } from "react";
import { Chess } from "chess.js";
import type { Color, PieceSymbol } from "chess.js";
import { material, position } from "../game/chess";
import type { GameData } from "../game/chess";

export function playerName(name: string | undefined, fallback: string) {
  return name && name !== "?" ? name : fallback;
}
export function PlayerBar({
  color,
  data,
  fen,
  ply,
  active,
  children,
}: {
  color: Color;
  data: GameData;
  fen: string;
  ply: number;
  active: boolean;
  children?: ReactNode;
}) {
  const name = playerName(
    data.headers[color === "w" ? "White" : "Black"],
    color === "w" ? "White" : "Black",
  );
  const rating = data.headers[color === "w" ? "WhiteElo" : "BlackElo"];
  // Replaying the game is costly; only redo it when the position changes.
  const captures = useMemo(
    () =>
      position(data.initialFen, data.moves, Math.max(0, ply))
        .history({ verbose: true })
        .filter((m) => m.color === color && m.captured)
        .map((m) => m.captured!),
    [data.initialFen, data.moves, ply, color],
  );
  const symbols: Record<PieceSymbol, string> = {
    p: "♟",
    n: "♞",
    b: "♝",
    r: "♜",
    q: "♛",
    k: "",
  };
  const advantage = useMemo(() => material(new Chess(fen), color), [fen, color]);
  return (
    <div className="player-row">
      <div
        className={`avatar ${color === "w" ? "light" : ""}`}
        aria-hidden="true"
      >
        {name[0].toUpperCase()}
      </div>
      <div className="player-identity">
        <strong>
          {name}
          {active && (
            <i className="turn-dot" title="To move" aria-label="To move" />
          )}
        </strong>
        <small>
          {rating && rating !== "?" ? `${rating} · ` : ""}
          {color === "w" ? "White" : "Black"}
        </small>
      </div>
      <div
        className="player-material"
        aria-label={`${captures.length} pieces captured${advantage > 0 ? `, material advantage ${advantage}` : ""}`}
      >
        <span className="captured" aria-hidden="true">
          {captures.map((p) => symbols[p]).join("")}
        </span>
        {advantage > 0 && <span className="material">+{advantage}</span>}
      </div>
      {children}
    </div>
  );
}
