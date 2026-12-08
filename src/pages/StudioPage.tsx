import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  Repeat2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Download,
  GitBranch,
  Cpu,
  ArrowLeft,
  ScanSearch,
  Play,
  Pause,
} from "lucide-react";
import { canReview, spendReview, usePlan } from "../plan/plan";
import { navigate } from "../router";
import { Board } from "../components/Board";
import { fxForMove } from "../components/boardFx";
import { OpeningName } from "../components/OpeningName";
import type { BoardTheme } from "../components/Board";
import { EvalBar } from "../components/EvalBar";
import { MoveList } from "../components/MoveList";
import { Engine } from "../engine/Engine";
import { formatScore } from "../engine/protocol";
import type { EngineLine } from "../engine/protocol";
import { sanLine } from "../game/chess";
import type { GameData } from "../game/chess";
import { addVariation, createTree, pathTo, treePgn } from "../game/tree";
import type { Tree } from "../game/tree";
import { ReviewPanel } from "../components/ReviewPanel";
import { EvalGraph } from "../components/EvalGraph";
import { reviewGame, REVIEW_BUDGET_MS, REVIEW_DEPTH, REVIEW_VERSION } from "../review/review";
import type { Review, ReviewedMove, Progress } from "../review/review";
import { PlayerBar } from "../components/PlayerBar";
import { loadHistory, saveGame } from "../game/history";
import { getReviewJob, subscribeReviewJobs } from "../review/background";
import { analysisEngineOptions } from "../engine/threads";
import { EnginePool } from "../engine/pool";
import { useFlavor } from "../engine/strength";
import { EngineStrength } from "../components/EngineStrength";
import { isOwnName } from "../game/online";
import { logActivity } from "../train/daily";
import { ShareReplay } from "../components/ShareReplay";
import { boardColors } from "../share/colors";
import { sound, reviewSound } from "../game/sound";
type Props = {
  data: GameData;
  theme: BoardTheme;
  visible: boolean;
  reviewMode: boolean;
  exportAction?: { id: number; type: "pgn" | "fen" };
  gameId?: string;
  muted?: boolean;
  /** Start the review as soon as the page opens (games fetched online). */
  autoReview?: boolean;
  /** Main-line ply to show first (e.g. opened from the weekly report). */
  startPly?: number;
  /** Open puzzles made from this game's mistakes. */
  onLearn?: (gameId: string) => void;
  /** Review the moves played on the analysis board as a game. */
  onReviewMoves?: (data: GameData) => void;
  /** Puzzles for one pattern from this game (coach report). */
  onPractice?: (motif: string, gameId: string) => void;
  /** Find a chess.com player and pick one of their games to review. */
  onSearchPlayer?: () => void;
};
const BAD_MOVES = ["Inaccuracy", "Mistake", "Miss", "Blunder"];
/** When the game was played (PGN date headers), falling back to now. */
function gameDate(headers: Record<string, string>) {
  const raw = headers.UTCDate || headers.Date || "";
  const m = /^(\d{4})\.(\d{2})\.(\d{2})$/.exec(raw);
  if (m) {
    const time = /^(\d{2}):(\d{2}):(\d{2})$/.exec(headers.UTCTime || "");
    const d = new Date(
      Date.UTC(+m[1], +m[2] - 1, +m[3], time ? +time[1] : 12, time ? +time[2] : 0),
    );
    if (!Number.isNaN(d.getTime()) && d.getTime() <= Date.now()) return d.toISOString();
  }
  return new Date().toISOString();
}
export function StudioPage({
  data,
  theme,
  visible,
  reviewMode,
  exportAction,
  gameId,
  muted = false,
  autoReview = false,
  startPly = 0,
  onLearn,
  onReviewMoves,
  onPractice,
  onSearchPlayer,
}: Props) {
  usePlan();
  const [tree, setTree] = useState(() => createTree(data)),
    [selected, setSelected] = useState(() =>
      startPly > 0 ? (createTree(data).main[startPly] ?? "root") : "root",
    ),
    [flipped, setFlipped] = useState(false),
    [enabled, setEnabled] = useState(true),
    [depth, setDepth] = useState("16"),
    [multiPv, setMultiPv] = useState(2),
    [lines, setLines] = useState<EngineLine[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [engineMode, setEngineMode] = useState("");
  const flavor = useFlavor();
  const [exportText, setExportText] = useState<string | null>(null),
    [exportNotice, setExportNotice] = useState("");
  const engine = useRef<Engine>(),
    request = useRef(0);
  // The line played on the board: up to the current move, then on to the end
  // of that line, so stepping back to look at a move doesn't shorten it.
  const playedLine = useMemo(() => {
    const moves = pathTo(tree, selected);
    for (let n = tree.nodes[selected]; n?.children.length; ) {
      n = tree.nodes[n.children[0]];
      moves.push(n.san);
    }
    return moves;
  }, [tree, selected]);
  const node = tree.nodes[selected],
    fen = node.fen,
    game = useMemo(() => new Chess(fen), [fen]),
    mainPly = node.mainPly ?? -1;
  const [review, setReview] = useState<Review | null>(() => {
      const r = loadHistory().find((g) => g.id === gameId)?.review;
      return r?.version === REVIEW_VERSION ? r : null;
    }),
    [progress, setProgress] = useState<Progress | null>(null),
    [reviewDepth, setReviewDepth] = useState(REVIEW_DEPTH),
    [retry, setRetry] = useState<ReviewedMove | null>(null),
    [retryMessage, setRetryMessage] = useState("");
  const reviewEngine = useRef<EnginePool>(),
    controller = useRef<AbortController>(),
    savedId = useRef(gameId || crypto.randomUUID());
  const [autoplay, setAutoplay] = useState(false);
  // Inside a variation, keep coaching the main-line move it branched from.
  let anchor = node;
  while (anchor.mainPly === undefined && anchor.parent)
    anchor = tree.nodes[anchor.parent];
  const anchorPly = anchor.mainPly ?? 0;
  const current =
    retry ??
    (review && anchorPly > 0 ? review.moves[anchorPly - 1] : undefined);
  const score =
    reviewMode && mainPly >= 0 ? review?.positions[mainPly] : lines[0]?.score;
  const labels = useMemo(
    () =>
      Object.fromEntries(
        (review?.moves || []).map((m) => [m.ply, m.classification]),
      ),
    [review],
  );
  const lastUci = node.uci;
  const last = useMemo(
    () =>
      lastUci ? { from: lastUci.slice(0, 2), to: lastUci.slice(2, 4) } : undefined,
    [lastUci],
  );
  useEffect(() => {
    let previousProgress: Progress | null | undefined;
    let previousReview: Review | undefined;
    let previousPartial: Review | undefined;
    const update = () => {
      const job = getReviewJob(gameId);
      if (!job) return;
      if (job.progress !== previousProgress) {
        setProgress(job.progress);
        previousProgress = job.progress;
      }
      // Show the moves already labelled while the background review runs.
      if (job.progress && job.partial && job.partial !== previousPartial) {
        setReview((current) =>
          !current || current.partial ? job.partial! : current,
        );
        previousPartial = job.partial;
      }
      if (
        job.review?.version === REVIEW_VERSION &&
        job.review !== previousReview
      ) {
        // A saved manual re-review can be newer than this completed job.
        setReview((current) =>
          !current || current.partial ? job.review! : current,
        );
        previousReview = job.review;
      }
      if (job.error) setNotice(job.error);
    };
    update();
    return subscribeReviewJobs(update);
  }, [gameId]);
  useEffect(() => {
    reviewEngine.current = new EnginePool();
    if (reviewMode) reviewEngine.current.warm();
    if (autoReview && !review && data.moves.length) void runReview();
    return () => {
      controller.current?.abort();
      reviewEngine.current?.dispose();
    };
  }, []);
  async function runReview() {
    if (!data.moves.length) {
      setError(
        "Import a PGN with moves, or finish a game first. A FEN position can be explored in Analysis.",
      );
      return;
    }
    // Free plan: one full review a day (re-running a counted game is free).
    if (!spendReview(savedId.current)) return;
    getReviewJob(gameId)?.cancel();
    controller.current?.abort();
    reviewEngine.current?.stop();
    const ctrl = new AbortController();
    controller.current = ctrl;
    setError("");
    setRetry(null);
    setReview(null);
    setProgress({ done: 0, total: data.moves.length + 1, cached: 0 });
    try {
      const result = await reviewGame(
        data,
        reviewDepth,
        reviewEngine.current!,
        (p) => {
          if (!ctrl.signal.aborted) setProgress(p);
        },
        ctrl.signal,
        (partial) => {
          if (!ctrl.signal.aborted) setReview(partial);
        },
        REVIEW_BUDGET_MS,
      );
      if (ctrl.signal.aborted) return;
      setReview(result);
      const own = isOwnName(data.headers.White)
        ? ("w" as const)
        : isOwnName(data.headers.Black)
          ? ("b" as const)
          : undefined;
      const previous = loadHistory().find((g) => g.id === savedId.current);
      try {
        saveGame(
          previous
            ? { ...previous, accuracy: result.accuracy, review: result }
            : {
                ...data,
                id: savedId.current,
                date: gameDate(data.headers),
                opponent:
                  (own === "b" ? data.headers.White : data.headers.Black) ||
                  "Imported game",
                result: data.headers.Result || "*",
                reason: "Imported review",
                accuracy: result.accuracy,
                review: result,
                // Games fetched from the player's own chess.com / Lichess
                // account count toward their personal stats.
                humanColor: own,
              },
        );
      } catch {
        setNotice(
          "Review complete. Browser storage is full; download the annotated PGN to keep it.",
        );
      }
    } catch (e) {
      if (!ctrl.signal.aborted && (e as Error).name !== "AbortError")
        setError((e as Error).message);
    } finally {
      if (!ctrl.signal.aborted) setProgress(null);
    }
  }
  function cancelReview() {
    getReviewJob(gameId)?.cancel();
    controller.current?.abort();
    reviewEngine.current?.stop();
    setProgress(null);
  }
  function selectPly(p: number) {
    stopPlayback();
    setRetry(null);
    setRetryMessage("");
    setSelected(tree.main[Math.min(p, tree.main.length - 1)]);
  }
  /* Animated lines: the coach plays the moves on the board one by one. */
  const playback = useRef<ReturnType<typeof setTimeout>>();
  const [share, setShare] = useState<ReviewedMove>();
  const [playing, setPlaying] = useState(false);
  function stopPlayback() {
    clearTimeout(playback.current);
    playback.current = undefined;
    setPlaying(false);
  }
  useEffect(() => () => clearTimeout(playback.current), []);
  function animateLine(startId: string, moves: string[]) {
    stopPlayback();
    let next = tree,
      id = startId;
    const ids: string[] = [];
    for (const move of moves) {
      try {
        const result = addVariation(next, id, move);
        next = result.tree;
        id = result.id;
        ids.push(id);
      } catch {
        break;
      }
    }
    if (!ids.length) return;
    setTree(next);
    setRetry(null);
    setRetryMessage("");
    setSelected(startId);
    setPlaying(true);
    setNotice("");
    let i = 0;
    const tick = () => {
      setSelected(ids[i]);
      i++;
      if (i < ids.length) playback.current = setTimeout(tick, 750);
      else {
        playback.current = undefined;
        setPlaying(false);
      }
    };
    playback.current = setTimeout(tick, 450);
  }
  function bestLine() {
    if (!current) return;
    animateLine(tree.main[current.ply - 1], current.pv.slice(0, 8));
  }
  function threatLine() {
    if (!current?.reply?.length) return;
    animateLine(tree.main[current.ply], current.reply.slice(0, 6));
  }
  function nextMoment() {
    const keys =
      review?.moves.filter((m) =>
        ["Mistake", "Blunder", "Miss"].includes(m.classification),
      ) || [];
    const next = keys.find((m) => m.ply > mainPly) || keys[0];
    if (next) selectPly(next.ply);
    else
      setNotice("No mistakes or blunders at this review depth. Nicely played.");
  }
  useEffect(() => {
    engine.current = new Engine(analysisEngineOptions());
    return () => engine.current?.dispose();
  }, []);
  useEffect(() => {
    const e = engine.current!,
      id = ++request.current;
    e.stop();
    setLines([]);
    if (!enabled || !visible || reviewMode || game.isGameOver()) {
      setBusy(false);
      return;
    }
    setBusy(true);
    setError("");
    // Stockfish streams dozens of info lines per second; repainting the whole
    // studio for each one made the page stutter. Show at most ~8 per second.
    let lastPaint = 0,
      pending: EngineLine[] | null = null,
      timer: ReturnType<typeof setTimeout> | undefined;
    const paint = () => {
      timer = undefined;
      lastPaint = performance.now();
      setEngineMode(e.mode);
      if (pending && id === request.current) setLines(pending);
      pending = null;
    };
    void e
      .analyze(fen, {
        depth: depth === "infinite" ? undefined : +depth,
        infinite: depth === "infinite",
        multiPv,
        onInfo: (lines) => {
          if (id !== request.current) return;
          pending = lines;
          if (timer) return;
          const wait = 120 - (performance.now() - lastPaint);
          if (wait <= 0) paint();
          else timer = setTimeout(paint, wait);
        },
      })
      .then((result) => {
        clearTimeout(timer);
        setEngineMode(e.mode);
        if (id === request.current) {
          setLines(result.lines);
          setBusy(false);
        }
      })
      .catch((err) => {
        if (id === request.current && (err as Error).name !== "AbortError") {
          setError((err as Error).message);
          setBusy(false);
        }
      });
    return () => {
      clearTimeout(timer);
      request.current++;
      e.stop();
    };
  }, [fen, enabled, depth, multiPv, visible, reviewMode, flavor]);
  // Autoplay: step through the game, lingering on the moves that matter.
  useEffect(() => {
    if (!autoplay) return;
    if (!reviewMode || !visible || mainPly < 0 || mainPly >= data.moves.length) {
      setAutoplay(false);
      return;
    }
    const cur = mainPly > 0 ? review?.moves[mainPly - 1] : undefined;
    const slow =
      cur && ["Brilliant", "Great", "Mistake", "Miss", "Blunder"].includes(cur.classification);
    const t = setTimeout(() => selectPly(mainPly + 1), slow ? 2600 : 1100);
    return () => clearTimeout(t);
  }, [autoplay, mainPly, reviewMode, visible, review]);
  // "Review a game" daily goal: counts once you step into a finished review.
  const reviewLogged = useRef(false);
  useEffect(() => {
    if (
      reviewMode &&
      visible &&
      review &&
      !review.partial &&
      mainPly > 0 &&
      !reviewLogged.current
    ) {
      reviewLogged.current = true;
      logActivity("review");
    }
  }, [mainPly, reviewMode, visible, review]);
  // Move sounds while stepping, with chess.com-style reactions in review.
  const heard = useRef(selected);
  useEffect(() => {
    if (heard.current === selected) return;
    const back = node.ply < (tree.nodes[heard.current]?.ply ?? 0);
    heard.current = selected;
    if (!visible || back || !node.san) return;
    const reviewed =
      reviewMode && node.mainPly !== undefined && review
        ? review.moves[node.mainPly - 1]
        : undefined;
    sound(
      reviewed
        ? reviewSound(reviewed.classification, reviewed.san)
        : reviewSound("", node.san),
      !muted,
    );
    if (reviewed?.classification === "Brilliant") {
      const bark = setTimeout(() => sound("mistake", !muted), 420);
      return () => clearTimeout(bark);
    }
  }, [selected]);
  function step(direction: number) {
    stopPlayback();
    setRetry(null);
    setRetryMessage("");
    if (direction === -2) setSelected("root");
    else if (direction === 2) {
      let n = node;
      while (n.children[0]) n = tree.nodes[n.children[0]];
      setSelected(n.id);
    } else if (direction < 0 && node.parent) setSelected(node.parent);
    else if (direction > 0 && node.children[0]) setSelected(node.children[0]);
  }
  useEffect(() => {
    if (!visible) return;
    const key = (e: KeyboardEvent) => {
      if (
        (e.target as HTMLElement).matches(
          "input,textarea,select,[contenteditable]",
        ) ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        step(
          e.key === "ArrowLeft"
            ? -1
            : e.key === "ArrowRight"
              ? 1
              : e.key === "ArrowUp"
                ? -2
                : 2,
        );
      }
      if (e.key.toLowerCase() === "f") setFlipped((f) => !f);
      if (e.key === " " && reviewMode && review) {
        e.preventDefault();
        setAutoplay((a) => !a);
      }
      if (e.key.toLowerCase() === "k" && reviewMode) {
        e.preventDefault();
        nextMoment();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [visible, node, tree, review, reviewMode, mainPly]);
  const moveRef = useRef(move);
  moveRef.current = move;
  // Stable identity so the memoized board does not re-render on engine updates.
  const onBoardMove = useCallback(
    (from: string, to: string, promotion: string) =>
      moveRef.current(from, to, promotion),
    [],
  );
  function move(from: string, to: string, promotion: string) {
    try {
      const legal = new Chess(fen).move({ from, to, promotion });
      const uci = legal.from + legal.to + (legal.promotion || "");
      if (retry && uci !== retry.best) {
        setRetryMessage(
          "A legal idea, but this exercise is looking for the engine’s first choice. Try another move.",
        );
        return false;
      }
      const result = addVariation(tree, selected, uci);
      setTree(result.tree);
      setSelected(result.id);
      if (retry) {
        setNotice(`Found it! ${retry.bestSan} is the strongest continuation.`);
        setRetry(null);
        setRetryMessage("");
      }
      return true;
    } catch {
      return false;
    }
  }
  function playLine(pv: string[]) {
    let next = tree,
      id = selected;
    for (const move of pv.slice(0, 10)) {
      try {
        const result = addVariation(next, id, move);
        next = result.tree;
        id = result.id;
      } catch {
        break;
      }
    }
    setTree(next);
    setSelected(id);
  }
  function download() {
    const comments = Object.fromEntries(
      (review?.moves || []).map((m) => [
        m.ply,
        `${m.classification}. Accuracy ${m.accuracy.toFixed(1)}%. ${m.explanation} [%eval ${m.after.mate !== undefined ? "#" + m.after.mate : (m.after.cp / 100).toFixed(2)}]`,
      ]),
    );
    setExportText(treePgn(tree, data, comments));
    setExportNotice("");
  }
  function downloadPgn() {
    const url = URL.createObjectURL(
        new Blob([exportText || ""], {
          type: "application/x-chess-pgn",
        }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = "aftermove-game.pgn";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportNotice("Download requested. You can also copy the PGN below.");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(fen);
      setNotice("FEN copied");
    } catch {
      setNotice("Clipboard unavailable. FEN: " + fen);
    }
    setTimeout(() => setNotice(""), 5000);
  }
  useEffect(() => {
    if (!exportAction || !visible) return;
    if (exportAction.type === "pgn") download();
    else void copy();
  }, [exportAction]);
  return (
    <div
      className={`workspace studio-workspace ${reviewMode ? "review-workspace" : ""}`}
    >
      <section className="board-column">
        <PlayerBar
          color={flipped ? "w" : "b"}
          data={data}
          fen={fen}
          ply={mainPly}
          active={game.turn() === (flipped ? "w" : "b")}
        />
        <div className="board-with-eval">
          <EvalBar score={score} flipped={flipped} />
          <Board
            fen={fen}
            flipped={flipped}
            theme={theme}
            onMove={onBoardMove}
            last={last}
            arrow={
              retry || playing
                ? undefined
                : reviewMode
                  ? mainPly > 0
                    ? current?.best
                    : undefined
                  : enabled
                    ? lines[0]?.pv[0]
                    : undefined
            }
            threats={
              reviewMode &&
              current &&
              !retry &&
              !playing &&
              mainPly > 0 &&
              BAD_MOVES.includes(current.classification) &&
              current.reply?.[0]
                ? [
                    {
                      from: current.reply[0].slice(0, 2),
                      to: current.reply[0].slice(2, 4),
                    },
                  ]
                : undefined
            }
            badge={
              reviewMode && current && !retry && mainPly > 0
                ? {
                    square: current.uci.slice(2, 4),
                    classification: current.classification,
                  }
                : undefined
            }
            fx={
              reviewMode && current && !retry && !playing && mainPly > 0
                ? current.classification === "Brilliant" || current.classification === "Great"
                  ? {
                      kind: current.classification === "Brilliant" ? "brilliant" : "great",
                      square: current.uci.slice(2, 4),
                      id: `${current.ply}:${current.uci}`,
                    }
                  : fxForMove(
                      game,
                      { to: current.uci.slice(2, 4), promotion: current.uci[4] },
                      `${current.ply}:${current.uci}`,
                    )
                : undefined
            }
          />
        </div>
        <PlayerBar
          color={flipped ? "b" : "w"}
          data={data}
          fen={fen}
          ply={mainPly}
          active={game.turn() === (flipped ? "b" : "w")}
        >
          <button
            className="icon-button player-flip"
            aria-label="Flip board"
            title="Flip board (F)"
            onClick={() => setFlipped(!flipped)}
          >
            <Repeat2 size={18} />
          </button>
        </PlayerBar>
        {retry && (
          <button
            className="retry-exit secondary"
            onClick={() => {
              setRetry(null);
              setRetryMessage("");
            }}
          >
            Exit retry
          </button>
        )}
      </section>
      <aside className="side-panel studio">
        {reviewMode && review && (
          <EvalGraph
            review={review}
            ply={mainPly}
            onSelect={selectPly}
            plies={data.moves.length}
          />
        )}
        {reviewMode ? (
          <ReviewPanel
            whiteName={data.headers.White}
            blackName={data.headers.Black}
            review={review}
            progress={progress}
            depth={reviewDepth}
            setDepth={setReviewDepth}
            onRun={() => void runReview()}
            onCancel={cancelReview}
            current={current}
            ply={anchorPly}
            result={data.headers.Result}
            onBest={bestLine}
            onThreat={threatLine}
            onStopPlayback={stopPlayback}
            playing={playing}
            onStart={() => selectPly(1)}
            onJump={selectPly}
            onPractice={(motif) => onPractice?.(motif, savedId.current)}
            locked={!canReview(savedId.current)}
            onPlans={() => navigate("plans")}
            onSearchPlayer={onSearchPlayer}
            onLearn={() => onLearn?.(savedId.current)}
            onShare={(move) => {
              stopPlayback();
              setShare(move);
            }}
            onRetry={() => {
              if (current) {
                stopPlayback();
                setRetry(current);
                setSelected(tree.main[current.ply - 1]);
                setRetryMessage(
                  "Your turn. Find the strongest continuation for this position.",
                );
              }
            }}
            retryMessage={retryMessage}
          />
        ) : (
          <div className="engine-section">
            <div className="section-title">
              <span>
                <Cpu size={16} />
                Stockfish 19 <small>{flavor === "full" ? "Max" : "Lite"}</small>
              </span>
              <button
                className={`toggle ${enabled ? "on" : ""}`}
                aria-label="Toggle engine"
                aria-pressed={enabled}
                onClick={() => setEnabled(!enabled)}
              >
                <i />
              </button>
            </div>
            <details className="engine-controls calm-details">
              <summary>
                <span className="engine-status">
                  <i className={`status-dot ${busy ? "pulse" : ""}`} />
                  {!enabled
                    ? "Paused"
                    : busy
                      ? "Thinking"
                      : lines.length
                        ? `Depth ${lines[0].depth}`
                        : "Idle"}
                </span>
                <span>Settings</span>
              </summary>
              <EngineStrength />
              {engineMode && <small className="engine-mode">{engineMode}</small>}
              <label>
                Depth
                <select
                  aria-label="Analysis depth"
                  value={depth}
                  onChange={(e) => setDepth(e.target.value)}
                >
                  {["10", "14", "16", "18", "22", "infinite"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Lines
                <select
                  aria-label="Engine lines"
                  value={multiPv}
                  onChange={(e) => setMultiPv(+e.target.value)}
                >
                  {[1, 2, 3, 4, 5].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </details>
            <div className="engine-lines">
              {lines.map((line, i) => (
                <button
                  key={line.multiPv}
                  onClick={() => playLine(line.pv)}
                  title="Play this engine line"
                >
                  <b className={i === 0 ? "best-eval" : ""}>
                    {formatScore(line.score)}
                  </b>
                  <span>{sanLine(fen, line.pv).join(" ")}</span>
                </button>
              ))}
              {!lines.length && (
                <p className="micro">
                  {!enabled
                    ? "Turn the engine on to explore this position."
                    : game.isGameOver()
                      ? "This position is complete."
                      : "The engine is finding the strongest continuations…"}
                </p>
              )}
            </div>
          </div>
        )}
        <div className="notation-area">
          <div className="section-title">
            <span>Moves</span>
          </div>
          <OpeningName moves={pathTo(tree, selected)} initialFen={data.initialFen} />
          <MoveList
            initialFen={data.initialFen}
            moves={data.moves}
            ply={mainPly}
            onSelect={selectPly}
            labels={reviewMode ? labels : {}}
          >
            {Object.values(tree.nodes).some((n) => n.mainPly === undefined) && (
              <div className="variation-section">
                <div className="section-title">
                  <span>
                    <GitBranch size={15} />
                    Variations
                  </span>
                  <button
                    onClick={() =>
                      selectPly(Math.min(node.ply, data.moves.length))
                    }
                  >
                    <ArrowLeft size={13} />
                    Main line
                  </button>
                </div>
                <VariationTree
                  tree={tree}
                  selected={selected}
                  onSelect={(id) => {
                    setRetry(null);
                    setSelected(id);
                  }}
                />
              </div>
            )}
          </MoveList>
        </div>
        <div className="review-navigation">
          {reviewMode && (
            <button
              className={`secondary autoplay ${autoplay ? "on" : ""}`}
              disabled={!review}
              onClick={() => setAutoplay((a) => !a)}
              aria-pressed={autoplay}
              aria-label={autoplay ? "Pause autoplay" : "Autoplay the game"}
              title="Autoplay (Space)"
            >
              {autoplay ? <Pause size={17} /> : <Play size={17} />}
            </button>
          )}
          {reviewMode && (
            <button
              className="primary next-key"
              disabled={!review}
              onClick={nextMoment}
              title="Next key moment (K)"
            >
              Next key moment <kbd>K</kbd>
            </button>
          )}
          {!reviewMode && onReviewMoves && playedLine.length >= 2 && (
            <button
              className="primary next-key"
              onClick={() =>
                onReviewMoves({
                  initialFen: data.initialFen,
                  moves: playedLine,
                  headers: {
                    ...data.headers,
                    White: data.headers.White || "White",
                    Black: data.headers.Black || "Black",
                    Event: data.headers.Event || "Analysis board",
                    Result: "*",
                  },
                })
              }
              title="Review every move played on this board"
            >
              <ScanSearch size={17} /> Review these {Math.ceil(playedLine.length / 2)} moves
            </button>
          )}
          <div className="navigation panel-navigation">
            <button
              className="icon-button"
              aria-label="First move"
              title="First move (↑)"
              disabled={!node.parent}
              onClick={() => step(-2)}
            >
              <ChevronsLeft />
            </button>
            <button
              className="icon-button"
              aria-label="Previous move"
              title="Previous move (←)"
              disabled={!node.parent}
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </button>
            <span className="move-counter">
              {node.ply} / {data.moves.length}
            </span>
            <button
              className="icon-button"
              aria-label="Next move"
              title="Next move (→)"
              disabled={!node.children.length}
              onClick={() => step(1)}
            >
              <ChevronRight />
            </button>
            <button
              className="icon-button"
              aria-label="Last move"
              title="Last move (↓)"
              disabled={!node.children.length}
              onClick={() => step(2)}
            >
              <ChevronsRight />
            </button>
          </div>
        </div>
        {notice && (
          <p role="status" className="notice">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </aside>
      {share && (
        <ShareReplay
          moment={{
            data,
            move: share,
            flipped,
            colors: boardColors(theme),
          }}
          onClose={() => setShare(undefined)}
        />
      )}
      {exportText !== null && (
        <div className="modal-backdrop">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label="Export game"
          >
            <span className="eyebrow">KEEP YOUR GAME</span>
            <h2>Your annotated PGN.</h2>
            <p>
              Includes the main line, explored variations and completed review
              annotations.
            </p>
            <textarea aria-label="Exported PGN" readOnly value={exportText} />
            <button className="primary full" onClick={downloadPgn}>
              <Download size={16} />
              Download PGN
            </button>
            <button
              className="secondary full"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(exportText);
                  setExportNotice("PGN copied.");
                } catch {
                  setExportNotice(
                    "Select the PGN text above and copy it manually.",
                  );
                }
              }}
            >
              <Copy size={15} />
              Copy PGN
            </button>
            {exportNotice && <p role="status">{exportNotice}</p>}
            <button className="text-button" onClick={() => setExportText(null)}>
              Back to the board
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
function VariationTree({
  tree,
  selected,
  onSelect,
}: {
  tree: Tree;
  selected: string;
  onSelect: (id: string) => void;
}) {
  function render(id: string, level: number): React.ReactNode {
    const n = tree.nodes[id];
    return n.children.map((child) => {
      const c = tree.nodes[child];
      return (
        <div
          key={child}
          style={{
            marginLeft: c.mainPly === undefined ? Math.min(level, 4) * 8 : 0,
          }}
        >
          {c.mainPly === undefined && (
            <button
              className={selected === child ? "selected" : ""}
              onClick={() => onSelect(child)}
            >
              {Math.ceil(c.ply / 2)}
              {c.ply % 2 ? " . " : " … "}
              {c.san}
            </button>
          )}
          {render(child, c.mainPly === undefined ? level + 1 : 0)}
        </div>
      );
    });
  }
  return <div className="variation-tree">{render("root", 0)}</div>;
}
