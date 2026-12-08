/* Learn an opening: step through the main line with the idea behind each
   move, then play it from memory on a spaced schedule, plus plans and a trap. */
import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Lightbulb,
  RotateCcw,
  Skull,
  Star,
} from "lucide-react";
import { Board, type BoardTheme } from "./Board";
import { MiniBoard } from "./MiniBoard";
import { DogAvatar, type Mood } from "./DogCoach";
import { sound, reviewSound } from "../game/sound";
import { logActivity } from "../train/daily";
import {
  COURSES,
  INTERVALS,
  courseStatus,
  loadCourses,
  markLearned,
  positionAfter,
  recordPractice,
  type Course,
  type CourseProgress,
  type Step,
} from "../train/courses";

const uci = (fen: string, san: string) => {
  const m = new Chess(fen).move(san);
  return m.from + m.to + (m.promotion ?? "");
};
const moveLabel = (i: number, san: string) => (i % 2 === 0 ? `${i / 2 + 1}. ${san}` : san);
const STATUS_LABEL = { new: "New", due: "Practise now", learning: "Learning", mastered: "Mastered", review: "Review due" };

function Stars({ level }: { level: number }) {
  return (
    <span className="course-stars" aria-label={`${level} of 3 stars`}>
      {[0, 1, 2].map((i) => (
        <Star key={i} size={13} className={i < level ? "on" : ""} />
      ))}
    </span>
  );
}

/** The course picker shown at the top of Train → Openings. */
export function CourseGrid({ onOpen }: { onOpen: (c: Course) => void }) {
  const [progress, setProgress] = useState(loadCourses);
  useEffect(() => {
    const bump = () => setProgress(loadCourses());
    window.addEventListener("aftermove-activity", bump);
    window.addEventListener("aftermove-synced", bump);
    return () => {
      window.removeEventListener("aftermove-activity", bump);
      window.removeEventListener("aftermove-synced", bump);
    };
  }, []);
  const due = COURSES.filter((c) => ["due", "review"].includes(courseStatus(progress[c.id])));
  const mastered = COURSES.filter((c) => courseStatus(progress[c.id]) === "mastered").length;
  return (
    <section className="course-section">
      <div className="course-section-head">
        <div>
          <h3 className="train-subhead">
            <GraduationCap size={18} /> Learn an opening
          </h3>
          <small>
            Understand every move, then practise it until it sticks · {mastered}/{COURSES.length} mastered
          </small>
        </div>
        {due.length > 0 && (
          <button className="primary course-due" onClick={() => onOpen(due[0])}>
            <Brain size={16} /> {due.length} to review
          </button>
        )}
      </div>
      <div className="course-grid">
        {COURSES.map((c) => {
          const p = progress[c.id],
            status = courseStatus(p);
          return (
            <button key={c.id} className={`course-card status-${status}`} onClick={() => onOpen(c)}>
              <span className="course-board">
                <MiniBoard fen={positionAfter(c.line, c.line.length).fen()} flipped={c.side === "b"} />
              </span>
              <span className="course-text">
                <span className="course-tags">
                  <i className={`course-side ${c.side}`}>{c.side === "w" ? "♔ White" : "♚ Black"}</i>
                  <i>{c.level}</i>
                </span>
                <strong>{c.name}</strong>
                <small>{c.blurb}</small>
                <span className="course-foot">
                  <b className={`course-status ${status}`}>{STATUS_LABEL[status]}</b>
                  {p?.learned && <Stars level={p.level} />}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

type Mode = "learn" | "practice" | "ideas";

export function CourseView({
  course,
  theme,
  muted,
  onBack,
  onDrill,
}: {
  course: Course;
  theme: BoardTheme;
  muted: boolean;
  onBack: () => void;
  /** Open the book trainer for this opening's family. */
  onDrill?: () => void;
}) {
  const [progress, setProgress] = useState<CourseProgress | undefined>(() => loadCourses()[course.id]);
  const [mode, setMode] = useState<Mode>(progress?.learned ? "practice" : "learn");
  return (
    <div className="train-session course-view">
      {mode === "practice" ? (
        <Practice
          key={course.id + "practice"}
          course={course}
          theme={theme}
          muted={muted}
          progress={progress}
          onDone={setProgress}
          header={<CourseHeader course={course} mode={mode} setMode={setMode} onBack={onBack} progress={progress} />}
          onDrill={onDrill}
        />
      ) : (
        <Walkthrough
          key={course.id + mode}
          steps={mode === "learn" ? course.line : course.trap?.moves ?? []}
          side={course.side}
          theme={theme}
          muted={muted}
          intro={mode === "learn" ? course.blurb : course.trap?.lesson ?? ""}
          header={<CourseHeader course={course} mode={mode} setMode={setMode} onBack={onBack} progress={progress} />}
          extra={
            mode === "ideas" ? (
              <div className="course-ideas">
                <h4>
                  <Lightbulb size={15} /> Plans to remember
                </h4>
                <ul>
                  {course.ideas.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
                {course.trap && (
                  <h4 className="course-trap-title">
                    <Skull size={15} /> Trap: {course.trap.name}
                  </h4>
                )}
              </div>
            ) : null
          }
          finish={
            mode === "learn"
              ? {
                  label: "Now play it from memory",
                  action: () => {
                    setProgress(markLearned(course.id)[course.id]);
                    setMode("practice");
                  },
                }
              : undefined
          }
          interactive={mode === "learn"}
        />
      )}
    </div>
  );
}

function CourseHeader({
  course,
  mode,
  setMode,
  onBack,
  progress,
}: {
  course: Course;
  mode: Mode;
  setMode: (m: Mode) => void;
  onBack: () => void;
  progress?: CourseProgress;
}) {
  return (
    <div className="train-panel-head course-head">
      <button className="text-button" onClick={onBack}>
        <ArrowLeft size={15} /> All openings
      </button>
      <h3>{course.name}</h3>
      <small>
        As {course.side === "w" ? "White" : "Black"} · {course.level}
        {progress?.learned && (
          <>
            {" "}
            · <Stars level={progress.level} />
          </>
        )}
      </small>
      <div className="course-modes" role="tablist">
        {(
          [
            ["learn", "Learn", BookOpen],
            ["practice", "Practise", Brain],
            ["ideas", course.trap ? "Ideas & trap" : "Ideas", Lightbulb],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            className={mode === id ? "active" : ""}
            onClick={() => setMode(id)}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Coach({ text, mood }: { text: string; mood: Mood }) {
  return (
    <div className="dog-coach train-dog course-coach" aria-live="polite">
      <DogAvatar key={text} mood={mood} />
      <div className="dog-bubble">
        <p>{text}</p>
      </div>
    </div>
  );
}

/** Step through a line with notes. On your own moves you can play it on the board. */
function Walkthrough({
  steps,
  side,
  theme,
  muted,
  intro,
  header,
  extra,
  finish,
  interactive,
}: {
  steps: Step[];
  side: "w" | "b";
  theme: BoardTheme;
  muted: boolean;
  intro: string;
  header: React.ReactNode;
  extra: React.ReactNode;
  finish?: { label: string; action: () => void };
  interactive: boolean;
}) {
  const [n, setN] = useState(0),
    [nudge, setNudge] = useState("");
  const game = useMemo(() => positionAfter(steps, n), [steps, n]);
  const last = game.history({ verbose: true }).at(-1);
  const next = steps[n];
  const go = (to: number) => {
    const k = Math.max(0, Math.min(steps.length, to));
    if (k === n + 1 && steps[n]) sound(reviewSound("", steps[n].san), !muted);
    setN(k);
    setNudge("");
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") go(n + 1);
      if (e.key === "ArrowLeft") go(n - 1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const yourTurn = !!next && game.turn() === side;
  const onMove = (from: string, to: string, promotion: string) => {
    if (!interactive || !next) return false;
    let san = "";
    try {
      san = new Chess(game.fen()).move({ from, to, promotion }).san;
    } catch {
      return false;
    }
    if (san === next.san) {
      go(n + 1);
      return true;
    }
    sound("mistake", !muted);
    setNudge(`${san} isn't the book move here. Follow the arrow: ${next.san}.`);
    return false;
  };
  const note = nudge || (n === 0 ? intro : steps[n - 1].note || `${steps[n - 1].san}.`);
  return (
    <>
      <section className="board-column">
        <Board
          fen={game.fen()}
          flipped={side === "b"}
          theme={theme}
          onMove={onMove}
          disabled={!interactive || !next}
          last={last ? { from: last.from, to: last.to } : undefined}
          arrow={next ? uci(game.fen(), next.san) : undefined}
        />
      </section>
      <aside className="side-panel train-panel">
        {header}
        {extra}
        <Coach text={note} mood={nudge ? "sad" : n === steps.length ? "proud" : "happy"} />
        {interactive && next && (
          <p className="course-hint">
            {yourTurn ? `Your move: play ${next.san} on the board, or press Next.` : `Next: their reply ${next.san}.`}
          </p>
        )}
        <ol className="course-moves">
          {steps.map((s, i) => (
            <li key={i}>
              <button className={i === n - 1 ? "now" : i < n ? "done" : ""} onClick={() => go(i + 1)}>
                {moveLabel(i, s.san)}
              </button>
            </li>
          ))}
        </ol>
        <div className="course-nav">
          <button className="secondary" disabled={n === 0} onClick={() => go(n - 1)} aria-label="Previous move">
            <ChevronLeft size={18} />
          </button>
          <span>
            {n} / {steps.length}
          </span>
          {n < steps.length ? (
            <button className="primary" onClick={() => go(n + 1)}>
              Next <ChevronRight size={18} />
            </button>
          ) : finish ? (
            <button className="primary" onClick={finish.action}>
              {finish.label} <ChevronRight size={18} />
            </button>
          ) : (
            <button className="secondary" onClick={() => go(0)}>
              <RotateCcw size={16} /> Again
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

/** Play your side of the line from memory. Two misses on a move shows the arrow. */
function Practice({
  course,
  theme,
  muted,
  progress,
  onDone,
  header,
  onDrill,
}: {
  course: Course;
  theme: BoardTheme;
  muted: boolean;
  progress?: CourseProgress;
  onDone: (p: CourseProgress) => void;
  header: React.ReactNode;
  onDrill?: () => void;
}) {
  const line = course.line;
  const [n, setN] = useState(0),
    [mistakes, setMistakes] = useState(0),
    [misses, setMisses] = useState(0),
    [result, setResult] = useState<CourseProgress>(),
    [say, setSay] = useState<{ text: string; mood: Mood }>({
      text: progress?.learned
        ? `From memory now. Play the ${course.name} as ${course.side === "w" ? "White" : "Black"}.`
        : "Haven't learned it yet? No problem: two misses and I'll show you the move.",
      mood: "happy",
    });
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const game = useMemo(() => positionAfter(line, n), [line, n]);
  const last = game.history({ verbose: true }).at(-1);
  const next = line[n];
  // The other side replies straight from the line.
  useEffect(() => {
    if (result || !next || game.turn() === course.side) return;
    timer.current = setTimeout(() => {
      sound(reviewSound("", next.san), !muted);
      setN((k) => k + 1);
    }, n === 0 ? 600 : 450);
    return () => clearTimeout(timer.current);
  }, [n, result]);
  useEffect(() => {
    if (n < line.length || result) return;
    const p = recordPractice(course.id, mistakes);
    logActivity("drill");
    sound(mistakes ? "end" : "great", !muted);
    setResult(p);
    onDone(p);
    setSay({
      text: mistakes
        ? `Done, with ${mistakes} slip${mistakes === 1 ? "" : "s"}. Run it again until it's clean.`
        : p.level >= 3
          ? "Perfect. You've mastered this one. I'll check on you in a week."
          : "Clean run! That's a star. Come back when it's due and earn the next one.",
      mood: mistakes ? "meh" : "proud",
    });
  }, [n]);
  const restart = () => {
    clearTimeout(timer.current);
    setN(0);
    setMistakes(0);
    setMisses(0);
    setResult(undefined);
    setSay({ text: "Again, from the top.", mood: "happy" });
  };
  const onMove = (from: string, to: string, promotion: string) => {
    if (result || !next || game.turn() !== course.side) return false;
    let san = "";
    try {
      san = new Chess(game.fen()).move({ from, to, promotion }).san;
    } catch {
      return false;
    }
    if (san === next.san) {
      sound(reviewSound("", san), !muted);
      setN(n + 1);
      setMisses(0);
      setSay({ text: next.note, mood: "happy" });
      return true;
    }
    sound("mistake", !muted);
    setMistakes((m) => m + 1);
    setMisses((m) => m + 1);
    setSay({
      text: misses >= 1 ? `It's ${next.san}. Follow the arrow.` : `${san}? Not in this line. Think about the idea and try again.`,
      mood: "sad",
    });
    return false;
  };
  const days = result ? Math.round(INTERVALS[result.level] / 86400000) : 0;
  return (
    <>
      <section className="board-column">
        <Board
          fen={game.fen()}
          flipped={course.side === "b"}
          theme={theme}
          onMove={onMove}
          disabled={!!result || !next || game.turn() !== course.side}
          last={last ? { from: last.from, to: last.to } : undefined}
          arrow={misses >= 2 && next ? uci(game.fen(), next.san) : undefined}
        />
      </section>
      <aside className="side-panel train-panel">
        {header}
        <Coach text={say.text} mood={say.mood} />
        <div className="course-progress-bar" aria-label={`${n} of ${line.length} moves`}>
          <i style={{ width: `${(n / line.length) * 100}%` }} />
        </div>
        <div className="train-stats">
          <div>
            <small>Moves</small>
            <strong>
              {n}/{line.length}
            </strong>
          </div>
          <div>
            <small>Slips</small>
            <strong>{mistakes}</strong>
          </div>
          <div>
            <small>Level</small>
            <strong>
              <Stars level={result?.level ?? progress?.level ?? 0} />
            </strong>
          </div>
        </div>
        {result ? (
          <div className={`course-result ${mistakes ? "" : "clean"}`}>
            <strong>{mistakes ? "Keep at it" : result.level >= 3 ? "Mastered!" : "Clean run!"}</strong>
            <small>
              {mistakes
                ? "Clean runs earn stars."
                : days
                  ? `Next review in ${days} day${days === 1 ? "" : "s"}.`
                  : "Practise again any time."}
            </small>
            <div className="course-result-actions">
              <button className="primary" onClick={restart}>
                <RotateCcw size={16} /> Again
              </button>
              {onDrill && (
                <button className="secondary" onClick={onDrill}>
                  <Check size={16} /> All book lines
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="puzzle-tools">
            <button
              className="secondary"
              disabled={!next || game.turn() !== course.side}
              onClick={() => {
                setMisses(2);
                setMistakes((m) => m + 1);
              }}
            >
              <Lightbulb size={16} /> Show move
            </button>
            <button className="secondary" onClick={restart}>
              <RotateCcw size={16} /> Restart
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
