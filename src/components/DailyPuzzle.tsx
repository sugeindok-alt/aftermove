import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Chess } from "chess.js";
import { CalendarDays, Copy, Eye, Lightbulb, Check } from "lucide-react";
import { Board, type BoardTheme } from "./Board";
import { celebrate } from "./confetti";
import { DogAvatar, type Mood } from "./DogCoach";
import { sound } from "../game/sound";
import { isCorrectMove, type Puzzle } from "../puzzles/model";
import {
  dailyComment,
  dailyNumber,
  dailyStreak,
  loadDaily,
  pickDaily,
  saveDailyEntry,
  shareText,
  type DailyEntry,
} from "../puzzles/daily";
import { localDay } from "../stats/model";
import { logActivity } from "../train/daily";


/** One puzzle per day, the same for everyone, with a Wordle-style grid. */
export function DailyPuzzle({
  bank,
  theme,
  muted,
  tabs,
}: {
  bank: Puzzle[];
  theme: BoardTheme;
  muted: boolean;
  tabs: ReactNode;
}) {
  const today = localDay(new Date()),
    number = dailyNumber();
  const puzzle = useMemo(() => pickDaily(bank), [bank]);
  const [entry, setEntry] = useState<DailyEntry>(
    () => loadDaily()[today] ?? { marks: [], solved: false, done: false },
  );
  // Replay to where you are: solver moves already found plus their replies.
  const found = entry.marks.filter((m) => m !== "miss").length;
  const [fen, setFen] = useState(""),
    [index, setIndex] = useState(0),
    [busy, setBusy] = useState(false),
    [hint, setHint] = useState(false),
    [feedback, setFeedback] = useState(""),
    [copied, setCopied] = useState(false),
    [say, setSay] = useState<{ text: string; mood: Mood }>();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!puzzle) return;
    const c = new Chess(puzzle.fen);
    const plies = entry.done ? puzzle.line.length : Math.min(puzzle.line.length, found * 2);
    for (const m of puzzle.line.slice(0, plies)) c.move(m);
    setFen(c.fen());
    setIndex(plies);
    // Only on first load: later moves update fen directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => setFeedback(""), 650);
    return () => clearTimeout(t);
  }, [feedback]);
  function update(next: DailyEntry) {
    setEntry(next);
    saveDailyEntry(today, next);
  }
  function finish(next: DailyEntry) {
    update({ ...next, done: true, at: new Date().toISOString() });
    if (next.solved) logActivity("puzzle");
    sound(next.solved ? "great" : "end", !muted);
    setSay(undefined);
  }
  function move(from: string, to: string, promotion: string) {
    if (!puzzle || busy || entry.done) return false;
    const uci =
      from +
      to +
      (new Chess(fen).get(from as never)?.type === "p" && ["1", "8"].includes(to[1]) ? promotion : "");
    if (!isCorrectMove(fen, uci, puzzle.line[index])) {
      const marks = [...entry.marks, "miss" as const];
      update({ ...entry, marks });
      setFeedback("wrong");
      sound("mistake", !muted);
      setSay({
        text: marks.filter((m) => m === "miss").length >= 3 ? "That's a lot of red. Want a hint?" : "Nope. That's a red square on your grid.",
        mood: "sad",
      });
      return false;
    }
    const game = new Chess(fen);
    game.move(uci);
    setFen(game.fen());
    setFeedback("correct");
    sound("check", !muted);
    const marks = [...entry.marks, hint ? ("hint" as const) : ("ok" as const)];
    setHint(false);
    if (index + 1 >= puzzle.line.length || game.isCheckmate()) {
      finish({ ...entry, marks, solved: true });
      celebrate(0.7);
      setIndex(puzzle.line.length);
      return true;
    }
    update({ ...entry, marks });
    setSay({ text: "Correct. Keep going, there's more.", mood: "happy" });
    setBusy(true);
    timer.current = setTimeout(() => {
      game.move(puzzle.line[index + 1]);
      setFen(game.fen());
      setIndex(index + 2);
      setBusy(false);
    }, 500);
    return true;
  }
  function giveUp() {
    if (!puzzle) return;
    const c = new Chess(fen);
    const rest = puzzle.line.slice(index);
    const left = Math.ceil(rest.length / 2);
    rest.forEach((m) => c.move(m));
    setFen(c.fen());
    setIndex(puzzle.line.length);
    finish({ ...entry, marks: [...entry.marks, ...Array(left).fill("miss")], solved: false });
  }
  const log = loadDaily(),
    streak = dailyStreak({ ...log, [today]: entry }),
    text = shareText(entry, number, streak);
  if (!puzzle)
    return (
      <div className="workspace puzzle-workspace">
        <p className="subtle">Loading today's puzzle…</p>
      </div>
    );
  const solver = new Chess(puzzle.fen).turn(),
    moves = Math.ceil(puzzle.line.length / 2);
  const comment = say ?? { text: dailyComment(entry), mood: (entry.done ? (entry.solved ? "proud" : "sad") : "happy") as Mood };
  return (
    <div className="workspace puzzle-workspace daily-workspace">
      <section className="board-column">
        <div className="player-row puzzle-player">
          <div className="avatar">
            <CalendarDays size={22} />
          </div>
          <div className="player-identity">
            <strong>Daily puzzle #{number}</strong>
            <small>
              {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} · same puzzle for everyone
            </small>
          </div>
        </div>
        <div className={`puzzle-board ${feedback}`}>
          <Board
            fen={fen || puzzle.fen}
            flipped={solver === "b"}
            theme={theme}
            onMove={move}
            disabled={busy || entry.done}
            hintSquare={hint && !entry.done ? puzzle.line[index]?.slice(0, 2) : undefined}
          />
        </div>
        <div className="player-row">
          <div className={`avatar ${solver === "w" ? "light" : ""}`}>{solver === "w" ? "♔" : "♚"}</div>
          <div className="player-identity">
            <strong>
              {entry.done
                ? entry.solved
                  ? "Solved"
                  : "Solution shown"
                : `Find the best move for ${solver === "w" ? "White" : "Black"}`}
            </strong>
            <small>
              {Math.min(moves, Math.floor(index / 2) + (entry.done ? 0 : 1))} / {moves} moves
            </small>
          </div>
        </div>
      </section>
      <aside className="side-panel puzzle-panel">
        <div className="panel-heading">
          <div className="label-line">
            <h2>Today's puzzle</h2>
            <CalendarDays size={22} />
          </div>
          <p>One a day. Everyone gets the same one.</p>
        </div>
        <div className="puzzle-body">
          {tabs}
          <div className="dog-coach" aria-live="polite">
            <DogAvatar key={comment.text} mood={comment.mood} />
            <div className="dog-bubble">
              <p>{comment.text}</p>
            </div>
          </div>
          <div className="daily-grid" aria-label="Your result grid">
            {entry.marks.map((m, i) => (
              <span key={i} className={`daily-square ${m}`} aria-label={m} />
            ))}
            {!entry.done &&
              Array.from({ length: Math.max(0, moves - found) }, (_, i) => (
                <span key={"e" + i} className="daily-square empty" />
              ))}
          </div>
          <div className="puzzle-metrics">
            <div>
              <small>Daily streak</small>
              <strong>
                {streak} {streak === 1 ? "day" : "days"}
              </strong>
            </div>
            <div>
              <small>Rating</small>
              <strong>{puzzle.rating}</strong>
            </div>
          </div>
          {!entry.done ? (
            <div className="puzzle-tools">
              <button className="secondary" disabled={hint || busy} onClick={() => setHint(true)}>
                <Lightbulb size={16} /> Hint
              </button>
              <button className="secondary" disabled={busy} onClick={giveUp}>
                <Eye size={16} /> Show solution
              </button>
            </div>
          ) : (
            <div className="daily-share">
              <pre>{text}</pre>
              <button
                className="primary full"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? "Copied!" : "Copy result"}
              </button>
              <small className="subtle">Next puzzle at midnight.</small>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
