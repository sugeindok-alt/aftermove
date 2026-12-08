import { profileComponent } from "../dev/Profiler";
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Chessboard } from "react-chessboard";
import { TouchBackend } from "react-dnd-touch-backend";
/* The default desktop backend uses native HTML5 drag events, which browsers
   only fire about every 50 ms, so a held piece lagged behind the cursor. The
   pointer-driven backend moves it on every mouse/touch move instead. */
const DND_OPTIONS = {
  enableMouseEvents: true,
  enableTouchEvents: true,
  delayTouchStart: 0,
  // A few pixels of movement before a drag starts keeps click-to-move working.
  touchSlop: 3,
};
import { Chess } from "chess.js";
import type { Square } from "chess.js";
import type { Classification } from "../review/config";
import { ClassificationBadge } from "./ClassificationBadge";
import { AFTERMOVE_PIECES, PIECE_SETS, type PieceSet } from "./pieces";
import type { BoardFx } from "./boardFx";
/* The chosen piece set is app-wide; boards read it without prop drilling. */
const PIECE_KEY = "aftermove.piece-set.v1";
let pieceSetValue: PieceSet = (() => {
  try {
    const v = localStorage.getItem(PIECE_KEY) as PieceSet | null;
    return v && PIECE_SETS.includes(v) ? v : "aftermove";
  } catch {
    return "aftermove";
  }
})();
export const currentPieceSet = () => pieceSetValue;
export function savePieceSet(set: PieceSet) {
  pieceSetValue = set;
  try {
    localStorage.setItem(PIECE_KEY, set);
  } catch {
    /* Applies for this visit only. */
  }
}
export const BOARD_THEMES = [
  "sage",
  "walnut",
  "slate",
  "classic",
  "ocean",
  "sand",
  "rose",
  "lavender",
  "midnight",
] as const;
export type BoardTheme = (typeof BOARD_THEMES)[number];
type Arrow = [Square, Square, string?];
/* Arrow geometry on the 800×800 board grid (one square = 100). */
const ARROW_SHAFT = 19,
  HEAD_LENGTH = 40,
  HEAD_WIDTH = 52,
  HEAD_NOTCH = 7;
type Point = { x: number; y: number };
/** Shaft and head paths; knight moves get an L-shaped arrow. */
export function arrowShape(start: Point, end: Point) {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  if (!dx && !dy) return null;
  const ax = Math.abs(dx),
    ay = Math.abs(dy);
  const knight = (ax === 100 && ay === 200) || (ax === 200 && ay === 100);
  // The long leg first, then the turn, like the knight's jump reads.
  const corner: Point | null = knight
    ? ay > ax
      ? { x: start.x, y: end.y }
      : { x: end.x, y: start.y }
    : null;
  const unit = (a: Point, b: Point) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  };
  const first = unit(start, corner ?? end),
    last = unit(corner ?? start, end);
  const from = { x: start.x + first.x * 14, y: start.y + first.y * 14 },
    tip = { x: end.x - last.x * 6, y: end.y - last.y * 6 },
    base = { x: tip.x - last.x * HEAD_LENGTH, y: tip.y - last.y * HEAD_LENGTH },
    n = { x: -last.y, y: last.x },
    w = HEAD_WIDTH / 2;
  const p = (q: Point) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  const shaftEnd = { x: base.x + last.x * 2, y: base.y + last.y * 2 };
  return {
    shaft: `M${p(from)}${corner ? ` L${p(corner)}` : ""} L${p(shaftEnd)}`,
    head: `M${p(tip)} L${p({ x: base.x + n.x * w, y: base.y + n.y * w })} L${p({
      x: base.x + last.x * HEAD_NOTCH,
      y: base.y + last.y * HEAD_NOTCH,
    })} L${p({ x: base.x - n.x * w, y: base.y - n.y * w })} Z`,
  };
}
type Props = {
  fen: string;
  flipped: boolean;
  theme: BoardTheme;
  onMove: (from: string, to: string, promotion: string) => boolean;
  disabled?: boolean;
  last?: { from: string; to: string };
  arrow?: string;
  hintSquare?: string;
  threats?: { from: string; to: string }[];
  premoveColor?: "w" | "b";
  onPremove?: (from: string, to: string, promotion: string) => boolean;
  premove?: { from: string; to: string };
  badge?: { square: string; classification: Classification };
  pieceSet?: PieceSet;
  /** A one-off celebration (checkmate, promotion, brilliant move). */
  fx?: BoardFx;
  /** Right-click while a premove is set cancels it (like chess.com). */
  onPremoveCancel?: () => void;
};
/* Right-click square marks: plain = red, Shift = green, Alt = blue, Ctrl = yellow. */
const MARK_COLORS = {
  red: "rgba(235, 97, 80, 0.8)",
  green: "rgba(105, 185, 75, 0.8)",
  blue: "rgba(80, 150, 230, 0.8)",
  yellow: "rgba(240, 200, 60, 0.85)",
} as const;
type MarkColor = keyof typeof MARK_COLORS;
function BoardView({
  fen,
  flipped,
  theme,
  onMove,
  disabled,
  last,
  arrow,
  hintSquare,
  threats = [],
  premoveColor,
  onPremove,
  premove,
  badge,
  pieceSet = currentPieceSet(),
  fx,
  onPremoveCancel,
}: Props) {
  const [marks, setMarks] = useState<Record<string, MarkColor>>({});
  const rightMods = useRef<MarkColor>("red");
  const boardId = useId().replace(/:/g, ""),
    wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520),
    [selected, setSelected] = useState<Square | null>(null),
    [promotion, setPromotion] = useState<{ from: string; to: string } | null>(
      null,
    ),
    [userArrows, setUserArrows] = useState<Arrow[]>([]),
    [arrowHost, setArrowHost] = useState<Element | null>(null);
  const game = useMemo(() => new Chess(fen), [fen]);
  const waiting = !!premoveColor && premoveColor !== game.turn();
  useEffect(() => {
    if (!wrap.current) return;
    const ob = new ResizeObserver(([entry]) =>
      setWidth(Math.max(1, Math.floor(entry.contentRect.width))),
    );
    ob.observe(wrap.current);
    return () => ob.disconnect();
  }, []);
  useLayoutEffect(() => {
    setArrowHost(
      wrap.current?.querySelector(".library-board [data-boardid]")
        ?.parentElement || null,
    );
  }, [width]);
  useEffect(() => {
    setSelected(null);
    setPromotion(null);
    setUserArrows([]);
    setMarks({});
  }, [fen]);
  const clearMarks = () => {
    setMarks((m) => (Object.keys(m).length ? {} : m));
  };
  const rightClick = (square: Square) => {
    if (premove && onPremoveCancel) {
      onPremoveCancel();
      return;
    }
    const color = rightMods.current;
    setMarks((m) => {
      const next = { ...m };
      // Same colour again removes the mark; another colour replaces it.
      if (next[square] === color) delete next[square];
      else next[square] = color;
      return next;
    });
  };
  const handleArrows = useCallback(
    (arrows: Arrow[]) => setUserArrows(arrows),
    [],
  );
  const attempt = (from: string, to: string) => {
    if (disabled) return false;
    if (waiting && onPremove) {
      const piece = game.get(from as Square);
      if (
        !piece ||
        piece.color !== premoveColor ||
        from === to ||
        game.get(to as Square)?.color === premoveColor
      )
        return false;
      if (piece.type === "p" && ["1", "8"].includes(to[1])) {
        setPromotion({ from, to });
        return false;
      }
      setSelected(null);
      return onPremove(from, to, "q");
    }
    const legal = game
      .moves({ verbose: true })
      .filter((m) => m.from === from && m.to === to);
    if (!legal.length) return false;
    if (legal[0].promotion) {
      setPromotion({ from, to });
      return false;
    }
    setSelected(null);
    return onMove(from, to, "q");
  };
  const styles: Record<string, CSSProperties> = {};
  if (hintSquare)
    styles[hintSquare] = {
      boxShadow: "inset 0 0 0 5px var(--accent)",
      backgroundColor: "var(--selected-square)",
    };
  if (last) {
    styles[last.from] = { backgroundColor: "var(--last-move)" };
    styles[last.to] = { backgroundColor: "var(--last-move)" };
  }
  if (premove) {
    styles[premove.from] = { backgroundColor: "var(--class-great)" };
    styles[premove.to] = { backgroundColor: "var(--class-great)" };
  }
  if (game.isCheck()) {
    const king = game
      .board()
      .flat()
      .find((p) => p?.type === "k" && p.color === game.turn());
    if (king)
      styles[king.square] = {
        background:
          "radial-gradient(ellipse, var(--check-center), var(--check-edge) 60%, transparent 75%)",
      };
  }
  if (selected) {
    styles[selected] = { backgroundColor: "var(--selected-square)" };
    for (const m of waiting
      ? []
      : game.moves({ square: selected, verbose: true }))
      styles[m.to] = {
        background: m.captured
          ? "radial-gradient(transparent 58%, var(--legal-dot) 60%, var(--legal-dot) 70%, transparent 72%)"
          : "radial-gradient(var(--legal-dot) 20%, transparent 22%)",
      };
  }
  for (const [square, color] of Object.entries(marks))
    styles[square] = {
      ...styles[square],
      boxShadow: `inset 0 0 0 200px ${MARK_COLORS[color]}`,
    };
  const coords = (square: string) => {
    const file = "abcdefgh".indexOf(square[0]),
      rank = 8 - Number(square[1]);
    return {
      x: (flipped ? 7 - file : file) * 100 + 50,
      y: (flipped ? 7 - rank : rank) * 100 + 50,
    };
  };
  const arrows = [
    ...threats.map((t) => ({ ...t, kind: "threat" })),
    ...userArrows.map((a) => ({ from: a[0], to: a[1], kind: "user" })),
    ...(arrow
      ? [{ from: arrow.slice(0, 2), to: arrow.slice(2, 4), kind: "best" }]
      : []),
  ];
  const badgePosition = badge ? coords(badge.square) : null;
  const arrowLayer = (
    <svg className="board-arrows" viewBox="0 0 800 800" aria-hidden="true">
      <defs>
        <filter
          id={`${boardId}-arrow-shadow`}
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
        >
          <feDropShadow
            dx="0"
            dy="3"
            stdDeviation="3.5"
            floodColor="#000"
            floodOpacity="0.45"
          />
        </filter>
      </defs>
      {arrows.map((a, i) => {
        const shape = arrowShape(coords(a.from), coords(a.to));
        if (!shape) return null;
        return (
          <g
            key={`${a.kind}-${a.from}-${a.to}-${i}`}
            className={`board-arrow arrow-${a.kind}`}
            filter={`url(#${boardId}-arrow-shadow)`}
          >
            <path
              className="arrow-shaft"
              d={shape.shaft}
              pathLength={1}
              fill="none"
              stroke={`var(--arrow-${a.kind})`}
              strokeWidth={ARROW_SHAFT}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              className="arrow-head"
              d={shape.head}
              fill={`var(--arrow-${a.kind})`}
              stroke={`var(--arrow-${a.kind})`}
              strokeWidth="5"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </svg>
  );
  return (
    <div
      className={`board-wrap theme-${theme}`}
      ref={wrap}
      // Pointer-driven dragging: stop the browser from starting a text
      // selection or a native drag of selected text, which froze the held
      // piece mid-drag and swallowed the drop.
      onMouseDown={(e) => {
        if (e.button === 0) {
          e.preventDefault();
          window.getSelection()?.removeAllRanges();
          // A normal click clears your right-click marks and arrows.
          clearMarks();
        }
        if (e.button === 2)
          rightMods.current = e.shiftKey ? "green" : e.altKey ? "blue" : e.ctrlKey || e.metaKey ? "yellow" : "red";
      }}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="library-board">
        <Chessboard
          id={boardId}
          position={fen}
          boardWidth={width}
          boardOrientation={flipped ? "black" : "white"}
          arePiecesDraggable={!disabled}
          customDndBackend={TouchBackend}
          customDndBackendOptions={DND_OPTIONS}
          onPieceDragBegin={(_piece, square) => {
            // Holding a piece shows the same legal-move dots as clicking it.
            const piece = game.get(square);
            setSelected(
              piece?.color === (waiting ? premoveColor : game.turn())
                ? square
                : null,
            );
          }}
          onPieceDrop={(from, to) => {
            const moved = attempt(from, to);
            if (!moved) setSelected(null);
            return moved;
          }}
          // Our own promotion picker is used; the library's overlay is disabled.
          onPromotionCheck={() => false}
          customDropSquareStyle={{
            boxShadow: "inset 0 0 0 4px var(--drop-ring)",
          }}
          onSquareClick={(s) => {
            if (disabled) return;
            if (selected && attempt(selected, s)) return;
            const piece = game.get(s);
            setSelected(
              piece?.color === (waiting ? premoveColor : game.turn())
                ? s
                : null,
            );
          }}
          customDarkSquareStyle={{
            backgroundColor: `var(--theme-${theme}-dark)`,
          }}
          customLightSquareStyle={{
            backgroundColor: `var(--theme-${theme}-light)`,
          }}
          customSquareStyles={styles}
          onArrowsChange={handleArrows}
          onSquareRightClick={rightClick}
          customArrowColor="var(--arrow-user)"
          customNotationStyle={{
            fontSize: "var(--text-coordinate)",
            opacity: "var(--coordinate-opacity)",
            fontWeight: 600,
          }}
          customBoardStyle={{ borderRadius: "var(--radius-sm)" }}
          customPieces={pieceSet === "aftermove" ? AFTERMOVE_PIECES : undefined}
          animationDuration={180}
        />
      </div>
      {arrowHost && createPortal(arrowLayer, arrowHost)}
      {badge && badgePosition && (
        <span
          className="square-badge"
          style={{
            left: `${(badgePosition.x + 43) / 8}%`,
            top: `${(badgePosition.y - 43) / 8}%`,
          }}
        >
          <ClassificationBadge value={badge.classification} />
        </span>
      )}
      {fx && (
        <div className={`board-fx fx-${fx.kind}`} key={fx.id} aria-hidden="true">
          <span
            className="fx-burst"
            style={{
              left: `${coords(fx.square).x / 8}%`,
              top: `${coords(fx.square).y / 8}%`,
            }}
          >
            <i className="fx-ring" />
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} className="fx-ray" style={{ "--a": `${i * 45}deg` } as CSSProperties} />
            ))}
            <b className="fx-icon">
              {fx.kind === "mate" ? "#" : fx.kind === "promotion" ? "♛" : fx.kind === "brilliant" ? "!!" : "!"}
            </b>
          </span>
          {fx.kind === "mate" && <span className="fx-banner">Checkmate</span>}
        </div>
      )}
      {promotion && (
        <div className="promotion">
          <span>Promote to</span>
          {["q", "r", "b", "n"].map((p, i) => (
            <button
              key={p}
              aria-label={`Promote to ${["queen", "rook", "bishop", "knight"][i]}`}
              onClick={() => {
                (waiting && onPremove ? onPremove : onMove)(
                  promotion.from,
                  promotion.to,
                  p,
                );
                setPromotion(null);
              }}
            >
              {["♛", "♜", "♝", "♞"][i]}
            </button>
          ))}
          <button
            aria-label="Cancel promotion"
            onClick={() => setPromotion(null)}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

/* react-chessboard re-renders all 64 squares and every piece whenever it
   renders, so the board must only render when something it shows changes.
   Parents re-render often (clocks, engine output) and pass fresh callbacks and
   objects each time; compare those by value and call handlers through a ref. */
const sameValue = (a: unknown, b: unknown) =>
  a === b ||
  (typeof a === "object" &&
    typeof b === "object" &&
    a !== null &&
    b !== null &&
    JSON.stringify(a) === JSON.stringify(b));
const BoardInner = profileComponent(
  "Board",
  memo(BoardView, (prev, next) =>
    (Object.keys({ ...prev, ...next }) as (keyof Props)[]).every((key) =>
      typeof next[key] === "function" || typeof prev[key] === "function"
        ? !!prev[key] === !!next[key]
        : sameValue(prev[key], next[key]),
    ),
  ),
);
export function Board(props: Props) {
  const handlers = useRef(props);
  handlers.current = props;
  const stable = useMemo(
    () => ({
      onMove: (from: string, to: string, promotion: string) =>
        handlers.current.onMove(from, to, promotion),
      onPremove: (from: string, to: string, promotion: string) =>
        handlers.current.onPremove?.(from, to, promotion) ?? false,
      onPremoveCancel: () => handlers.current.onPremoveCancel?.(),
    }),
    [],
  );
  return (
    <BoardInner
      {...props}
      pieceSet={props.pieceSet ?? currentPieceSet()}
      onMove={stable.onMove}
      onPremove={props.onPremove ? stable.onPremove : undefined}
      onPremoveCancel={props.onPremoveCancel ? stable.onPremoveCancel : undefined}
    />
  );
}
