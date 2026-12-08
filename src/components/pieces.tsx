/* "Aftermove" piece set: original artwork drawn for this app.
   Soft, rounded silhouettes with a gentle top-down gradient. 45×45 grid. */
import type { ReactElement } from "react";

export const PIECE_SETS = ["aftermove", "classic"] as const;
export type PieceSet = (typeof PIECE_SETS)[number];
export const PIECE_SET_NAMES: Record<PieceSet, string> = {
  aftermove: "Aftermove",
  classic: "Classic",
};

type Color = "w" | "b";
type Kind = "P" | "N" | "B" | "R" | "Q" | "K";
const INK: Record<Color, { top: string; line: string; detail: string }> = {
  w: { top: "#fbf7ee", line: "#2b2520", detail: "#2b2520" },
  b: { top: "#2f2a26", line: "#0e0c0b", detail: "#d9cdb8" },
};

// One shared base plinth for every piece.
const BASE = "M10.5 39.5h24a1 1 0 0 0 1-1v-2.2c0-1.6-1.3-2.8-2.9-2.8H12.4c-1.6 0-2.9 1.2-2.9 2.8v2.2a1 1 0 0 0 1 1z";

function shapes(kind: Kind, c: Color) {
  const { detail } = INK[c];
  const accent = { fill: "none", stroke: detail, strokeWidth: 1.3, strokeLinecap: "round" as const };
  switch (kind) {
    case "P":
      return (
        <>
          <path d="M15.5 33.5c.6-5.6 3.3-8.9 4.6-11.6h4.8c1.3 2.7 4 6 4.6 11.6z" />
          <ellipse cx="22.5" cy="21" rx="6.2" ry="2.1" />
          <circle cx="22.5" cy="13.2" r="5.3" />
        </>
      );
    case "R":
      return (
        <>
          <path d="M14.5 33.5l1.2-15.5h13.6l1.2 15.5z" />
          <path d="M12.5 9.5h4.2v3.2h3.4V9.5h4.8v3.2h3.4V9.5h4.2v6.6c0 1-.8 1.9-1.9 1.9H14.4c-1.1 0-1.9-.9-1.9-1.9z" />
          <path d="M16.6 22.5h11.8M16.2 28h12.6" {...accent} />
        </>
      );
    case "B":
      return (
        <>
          <path d="M14.8 33.5c-.4-6.6 2.6-12.2 7.7-17.8 5.1 5.6 8.1 11.2 7.7 17.8z" />
          <path d="M22.5 15.7c-1.4-1.1-2.1-2.4-2.1-3.9a2.1 2.1 0 1 1 4.2 0c0 1.5-.7 2.8-2.1 3.9z" />
          <circle cx="22.5" cy="7.6" r="2.2" />
          <path d="M25 20.5l-4.3 5.2" {...accent} />
          <ellipse cx="22.5" cy="30.6" rx="7.4" ry="1.9" />
        </>
      );
    case "N":
      return (
        <>
          <path d="M15.2 33.5c-.3-4.6 1.6-7.6 5.6-10.2-2.8 1.3-6.2 1.6-8.6.3-1.2-.7-1.6-2.2-.8-3.4l4.7-6.4c.8-1.1 1.9-1.9 3.2-2.3l-.4-3.6 3.2 2.2 2.2-3 1.4 3.5c5 1.7 8.6 6.6 8.6 13.1v9.8z" />
          <path d="M26.6 13.4c2.8 2.3 4.3 6 4.2 11.2" {...accent} />
          <circle cx="20.6" cy="15.6" r="1.25" fill={detail} stroke="none" />
          <circle cx="13.6" cy="20.6" r=".8" fill={detail} stroke="none" />
        </>
      );
    case "Q":
      return (
        <>
          <path d="M14 33.5l-2.4-15.8 5.7 8.6 1.9-11.6 3.3 10.5 3.3-10.5 1.9 11.6 5.7-8.6L31 33.5z" />
          <circle cx="11.4" cy="15.6" r="2" />
          <circle cx="19.1" cy="12.6" r="2" />
          <circle cx="25.9" cy="12.6" r="2" />
          <circle cx="33.6" cy="15.6" r="2" />
          <path d="M15.4 29.6c4.8-1.6 9.4-1.6 14.2 0" {...accent} />
        </>
      );
    case "K":
      return (
        <>
          <path d="M14.3 33.5c-1-6.4.4-11.6 8.2-11.6s9.2 5.2 8.2 11.6z" />
          <path d="M17.2 22.2c0-3.6 2.4-5.2 5.3-5.2s5.3 1.6 5.3 5.2z" />
          <path d="M21.3 5.5h2.4v3.2h3.1v2.4h-3.1V17h-2.4v-5.9h-3.1V8.7h3.1z" />
          <path d="M15.6 29.4c4.6-1.5 9.2-1.5 13.8 0" {...accent} />
        </>
      );
  }
}

function drawPiece(kind: Kind, c: Color) {
  const ink = INK[c];
  // Solid fills: a shared gradient id would break when another copy of it
  // sits inside a hidden element (e.g. the closed theme menu).
  return function Piece({ squareWidth }: { squareWidth: number }): ReactElement {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 45 45"
        width={squareWidth}
        height={squareWidth}
        style={{ display: "block" }}
        aria-hidden="true"
      >
        <g
          fill={ink.top}
          stroke={ink.line}
          strokeWidth="1.5"
          strokeLinejoin="round"
        >
          <path d={BASE} />
          {shapes(kind, c)}
        </g>
      </svg>
    );
  };
}

const KINDS: Kind[] = ["P", "N", "B", "R", "Q", "K"];
/** react-chessboard `customPieces` for the Aftermove set (stable object). */
export const AFTERMOVE_PIECES = Object.fromEntries(
  (["w", "b"] as Color[]).flatMap((c) =>
    KINDS.map((k) => [`${c}${k}`, drawPiece(k, c)]),
  ),
) as Record<string, (args: { squareWidth: number; isDragging: boolean }) => ReactElement>;

/** Small preview used in the theme picker. */
export function PiecePreview({ set }: { set: PieceSet }) {
  if (set === "aftermove") {
    const WhiteKnight = AFTERMOVE_PIECES.wN,
      BlackKnight = AFTERMOVE_PIECES.bN;
    return (
      <span className="piece-preview">
        <WhiteKnight squareWidth={30} isDragging={false} />
        <BlackKnight squareWidth={30} isDragging={false} />
      </span>
    );
  }
  return (
    <span className="piece-preview classic" aria-hidden="true">
      ♘♞
    </span>
  );
}
