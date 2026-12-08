import { profileComponent } from "../dev/Profiler";
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { Classification } from "../review/config";
import { ClassificationBadge } from "./ClassificationBadge";
function MoveListView({
  moves,
  ply,
  onSelect,
  labels = {},
  initialFen,
  children,
}: {
  moves: string[];
  ply: number;
  onSelect: (ply: number) => void;
  labels?: Record<number, Classification>;
  initialFen?: string;
  children?: ReactNode;
}) {
  const offset = initialFen?.split(" ")[1] === "b" ? 1 : 0,
    startNumber = Number(initialFen?.split(" ")[5] || 1),
    current = useRef<HTMLButtonElement>(null),
    container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const item = current.current,
      list = container.current;
    if (!item || !list) return;
    const row = item.parentElement!;
    const top =
        row.getBoundingClientRect().top -
        list.getBoundingClientRect().top +
        list.scrollTop,
      bottom = top + row.offsetHeight;
    const rowHeight = row.offsetHeight;
    if (top < list.scrollTop)
      list.scrollTop = Math.floor(top / rowHeight) * rowHeight;
    else if (bottom > list.scrollTop + list.clientHeight)
      list.scrollTop =
        Math.ceil((bottom - list.clientHeight) / rowHeight) * rowHeight;
  }, [ply]);
  return (
    <div
      className="move-list"
      ref={container}
      aria-label="Game moves"
      onScroll={(e) => {
        const el = e.currentTarget;
        const row = el.querySelector<HTMLElement>(".move-row");
        if (!row) return;
        const h = row.offsetHeight;
        const hidden = Math.ceil(el.scrollTop / h) * h - el.scrollTop;
        el.style.setProperty(
          "--partial-row",
          hidden > 0.5 ? hidden + "px" : "0px",
        );
      }}
    >
      {!moves.length ? (
        <div className="empty-moves">
          <p>No moves yet</p>
          <small>Play a move or import a game.</small>
        </div>
      ) : (
        Array.from(
          { length: Math.ceil((moves.length + offset) / 2) },
          (_, i) => (
            <div className="move-row" key={i}>
              <span>{i + startNumber}.</span>
              {[i * 2 - offset, i * 2 + 1 - offset].map((index) =>
                moves[index] ? (
                  <button
                    ref={ply === index + 1 ? current : null}
                    className={ply === index + 1 ? "selected" : ""}
                    aria-current={ply === index + 1 ? "step" : undefined}
                    data-class={labels[index + 1]?.toLowerCase()}
                    key={index}
                    onClick={() => onSelect(index + 1)}
                  >
                    <span>{moves[index]}</span>
                    {labels[index + 1] &&
                      !["Good", "Book", "Excellent"].includes(
                        labels[index + 1],
                      ) && (
                        <ClassificationBadge
                          value={labels[index + 1]}
                          size="tiny"
                        />
                      )}
                  </button>
                ) : (
                  <span key={index}>{index < 0 ? "…" : ""}</span>
                ),
              )}
            </div>
          ),
        )
      )}
      {children}
    </div>
  );
}

export const MoveList = profileComponent("MoveList", MoveListView);
