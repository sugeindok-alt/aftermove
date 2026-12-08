import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { navigate, useTabRequest } from "../router";
import { Chess } from "chess.js";
import {
  Lightbulb,
  ScanLine,
  ArrowRight,
  Timer,
  Trophy,
  Check,
  X,
  Repeat2,
  CalendarDays,
  Swords,
  Target,
  Zap,
  Star,
  Heart,
  Flame,
  Play,
  Crown,
} from "lucide-react";
import { rankFor, RankPiece } from "../online/rank";
import { Board, type BoardTheme } from "../components/Board";
import { loadHistory } from "../game/history";
import { sound } from "../game/sound";
import { logActivity } from "../train/daily";
import {
  dogRun,
  dogStatus,
  raceResult,
  raceTaunt,
  RUSH_MS,
  type DogEvent,
} from "../puzzles/dog-rush";
import { updateRecords } from "../profile/records";
import { DogAvatar, type Mood } from "../components/DogCoach";
import type { GameData } from "../game/chess";
import { START } from "../game/chess";
import {
  fromGames,
  loadProgress,
  loadPuzzleBank,
  recordAttempt,
  markSolved,
  isCorrectMove,
  saveProgress,
  rushOver,
  themeName,
  type Puzzle,
  type PuzzleMode,
} from "../puzzles/model";
import { DailyPuzzle } from "../components/DailyPuzzle";
import { countPuzzle, countRush, puzzlesLeft, rushLeft, usePlan, FREE_PUZZLES_PER_DAY } from "../plan/plan";
export type PracticeRequest = { theme: string; id: number; gameId?: string };
export function PuzzlesPage({
  theme,
  muted,
  visible,
  onAnalyze,
  practice,
}: {
  theme: BoardTheme;
  muted: boolean;
  visible: boolean;
  onAnalyze: (game: GameData) => void;
  practice?: PracticeRequest;
}) {
  const [mode, setMode] = useState<PuzzleMode>("training"),
    [daily, setDaily] = useState(false),
    [bank, setBank] = useState<Puzzle[]>([]),
    [own, setOwn] = useState(() => fromGames(loadHistory())),
    [progress, setProgress] = useState(loadProgress);
  const [filter, setFilter] = useState("all"),
    [difficulty, setDifficulty] = useState("all"),
    [puzzle, setPuzzle] = useState<Puzzle>(),
    [fen, setFen] = useState(START),
    [index, setIndex] = useState(0),
    [hint, setHint] = useState(0),
    [status, setStatus] = useState(""),
    [feedback, setFeedback] = useState(""),
    [complete, setComplete] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    /** Only puzzles from one reviewed game ("Learn from your mistakes"). */
    [gameFilter, setGameFilter] = useState<string>();
  const [rush, setRush] = useState<{
      deadline: number;
      score: number;
      strikes: number;
      done: boolean;
    }>(),
    [now, setNow] = useState(Date.now()),
    [flipped, setFlipped] = useState(false),
    [limit, setLimit] = useState<"puzzles" | "rush">();
  usePlan();
  useTabRequest((tab) => {
    if (tab !== "daily") return false;
    setDaily(true);
  });
  const loaded = useRef(false),
    recorded = useRef(false),
    version = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout>>(),
    seen = useRef(new Set<string>()),
    liveProgress = useRef(progress),
    failed = useRef(false),
    assisted = useRef(false);
  function persist(value: typeof progress) {
    liveProgress.current = value;
    setProgress(value);
    try {
      saveProgress(value);
    } catch {
      setError(
        "Browser storage is full; this session’s results cannot be saved.",
      );
    }
  }
  useEffect(() => {
    if (!feedback) return;
    const flash = setTimeout(() => setFeedback(""), 650);
    return () => clearTimeout(flash);
  }, [feedback]);
  useEffect(() => {
    const update = () => setOwn(fromGames(loadHistory()));
    window.addEventListener("aftermove-history", update);
    return () => window.removeEventListener("aftermove-history", update);
  }, []);
  useEffect(() => {
    if (!visible || loaded.current) return;
    loaded.current = true;
    loadPuzzleBank()
      .then(setBank)
      .catch((e) => {
        setError(e.message);
        loaded.current = false;
      });
  }, [visible]);
  useEffect(
    () => () => {
      version.current++;
      clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    if (!practice) return;
    setDaily(false);
    setMode("games");
    setFilter(practice.theme);
    setGameFilter(practice.gameId);
    reset();
  }, [practice]);
  useEffect(() => {
    if (!rush || rush.done) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rush?.deadline, rush?.done]);
  useEffect(() => {
    if (rush && !rush.done && rushOver(rush.deadline, rush.strikes, now)) {
      version.current++;
      clearTimeout(timer.current);
      setBusy(false);
      setRush({ ...rush, done: true });
      setStatus("Run complete");
      persist({
        ...liveProgress.current,
        highScore: Math.max(liveProgress.current.highScore, rush.score),
      });
      if (dogRace.current) {
        // The dog always finishes his full three minutes.
        const final = dogStatus(dogRace.current, RUSH_MS).score;
        const won = raceResult(rush.score, final).won;
        updateRecords((r) => ({
          ...r,
          dogRaces: r.dogRaces + 1,
          dogWins: r.dogWins + (won ? 1 : 0),
        }));
        sound(won ? "great" : "bark", !muted);
      }
    }
  }, [now, rush]);
  // Race state: where the dog is right now in his simulated run.
  const dogRace = useRef<DogEvent[]>();
  // The dog race is off: the dog only appears in bot games now.
  const race = false;
  const rushElapsed = rush ? RUSH_MS - Math.max(0, rush.deadline - now) : 0;
  const dog =
    rush && dogRace.current
      ? dogStatus(dogRace.current, rush.done ? RUSH_MS : rushElapsed)
      : undefined;
  const lastDogEvent = dogRace.current
    ?.filter((e) => e.at <= rushElapsed)
    .at(-1);
  const taunt =
    rush && dog
      ? rush.done
        ? raceResult(rush.score, dog.score)
        : raceTaunt(
            rush.score,
            dog.score,
            rush.score * 3 + dog.score,
            !!lastDogEvent && !lastDogEvent.ok && rushElapsed - lastDogEvent.at < 4000,
          )
      : undefined;
  const pool = (mode === "games" ? own : bank).filter(
    (p) =>
      (mode !== "games" ||
        !gameFilter ||
        p.id.startsWith(`game:${gameFilter}:`)) &&
      (filter === "all" || p.themes.includes(filter)) &&
      (difficulty === "all" ||
        (p.rating >= +difficulty && p.rating < +difficulty + 600)),
  );
  const due = pool.filter(
    (p) => (progress.schedules[p.id]?.due || 0) <= Date.now(),
  );
  function reset() {
    version.current++;
    clearTimeout(timer.current);
    setPuzzle(undefined);
    setComplete(false);
    setHint(0);
    setBusy(false);
    setStatus("");
    setFeedback("");
    setRush(undefined);
  }
  function choose(target?: number) {
    if (mode !== "rush" && puzzlesLeft() <= 0) {
      reset();
      setLimit("puzzles");
      return;
    }
    const source = mode === "games" ? due : pool;
    let choices = source.filter((p) => !seen.current.has(p.id));
    if (!choices.length) {
      seen.current.clear();
      choices = source.filter((p) => p.id !== puzzle?.id);
    }
    if (!choices.length) choices = source;
    if (target !== undefined)
      choices = [...choices]
        .sort(
          (a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target),
        )
        .slice(0, 20);
    const next = choices[Math.floor(Math.random() * choices.length)];
    if (!next) {
      setStatus(
        mode === "games"
          ? "All caught up. Failed puzzles return in 5 minutes; solved puzzles return on a later day."
          : "No puzzles match these filters.",
      );
      return;
    }
    version.current++;
    clearTimeout(timer.current);
    seen.current.add(next.id);
    recorded.current = false;
    failed.current = false;
    assisted.current = false;
    if (mode !== "rush") countPuzzle();
    setLimit(undefined);
    setPuzzle(next);
    setFen(next.fen);
    setFlipped(new Chess(next.fen).turn() === "b");
    setIndex(0);
    setHint(0);
    setComplete(false);
    setBusy(false);
    setStatus("");
    setFeedback("");
  }
  function report(correct: boolean) {
    if (!puzzle || recorded.current) return;
    recorded.current = true;
    persist(
      recordAttempt(
        liveProgress.current,
        puzzle,
        correct,
        assisted.current,
        mode,
      ),
    );
  }
  function move(from: string, to: string, promotion: string) {
    if (
      !puzzle ||
      busy ||
      complete ||
      (mode === "rush" && (!rush || rush.done || Date.now() >= rush.deadline))
    )
      return false;
    const uci =
      from +
      to +
      (new Chess(fen).get(from as never)?.type === "p" &&
      ["1", "8"].includes(to[1])
        ? promotion
        : "");
    if (!isCorrectMove(fen, uci, puzzle.line[index])) {
      failed.current = true;
      report(false);
      setFeedback("wrong");
      setStatus("Not quite. Look for a stronger move.");
      sound("capture", !muted);
      if (mode === "rush" && rush) {
        setRush({ ...rush, strikes: rush.strikes + 1 });
        setBusy(true);
        timer.current = setTimeout(
          () => choose(700 + Math.min(2000, rush.score * 75)),
          650,
        );
      }
      return false;
    }
    const game = new Chess(fen);
    game.move(uci);
    setFen(game.fen());
    setFeedback("correct");
    sound("check", !muted);
    if (index + 1 >= puzzle.line.length || game.isCheckmate()) {
      report(true);
      logActivity("puzzle");
      persist(markSolved(liveProgress.current, puzzle.id));
      setComplete(true);
      setStatus(
        failed.current
          ? "Solved after a retry · scheduled again in 5 minutes"
          : assisted.current
            ? "Solved with a hint · unrated"
            : "Correct. Well found!",
      );
      if (mode === "rush" && rush) {
        setRush({ ...rush, score: rush.score + 1 });
        setBusy(true);
        timer.current = setTimeout(
          () => choose(700 + Math.min(2000, (rush.score + 1) * 75)),
          650,
        );
      }
    } else {
      setBusy(true);
      setStatus("Correct. Find the continuation…");
      const token = version.current;
      timer.current = setTimeout(() => {
        if (token !== version.current) return;
        game.move(puzzle.line[index + 1]);
        setFen(game.fen());
        setIndex(index + 2);
        setHint(0);
        setBusy(false);
        setFeedback("");
      }, 500);
    }
    return true;
  }
  const solver = puzzle ? new Chess(puzzle.fen).turn() : "w",
    themes = [
      ...new Set((mode === "games" ? own : bank).flatMap((p) => p.themes)),
    ].sort();
  const remaining = rush
    ? Math.max(0, Math.ceil((rush.deadline - now) / 1000))
    : 180;
  const MODES = [
    { id: "daily", label: "Daily", sub: "One a day", Icon: CalendarDays },
    {
      id: "games",
      label: "Your games",
      sub: own.length
        ? `${own.filter((p) => (progress.schedules[p.id]?.due || 0) <= Date.now()).length} due`
        : "Review a game first",
      Icon: Swords,
    },
    { id: "training", label: "Training", sub: "Rated", Icon: Target },
    {
      id: "rush",
      label: "Rush",
      sub: progress.highScore ? `Best ${progress.highScore}` : "3 minutes",
      Icon: Zap,
    },
  ] as const;
  const tabs = (
    <div className="pz-modes" role="tablist" aria-label="Puzzle mode">
      {MODES.map(({ id, label, sub, Icon }) => {
        const active = id === "daily" ? daily : !daily && mode === id;
        return (
          <button
            key={id}
            role="tab"
            aria-selected={active}
            className={`pz-mode mode-${id} ${active ? "active" : ""}`}
            onClick={() => {
              if (id === "daily") {
                setDaily(true);
                reset();
                return;
              }
              setDaily(false);
              setMode(id);
              setFilter("all");
              setDifficulty("all");
              setGameFilter(undefined);
              reset();
            }}
          >
            <span className="pz-mode-icon">
              <Icon size={17} />
            </span>
            <span className="pz-mode-text">
              <strong>{label}</strong>
              <small>{sub}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
  if (daily) return <DailyPuzzle bank={bank} theme={theme} muted={muted} tabs={tabs} />;
  const rank = rankFor(progress.rating);
  const recent = progress.attempts.slice(-10);
  let streak = 0;
  for (let i = progress.attempts.length - 1; i >= 0 && progress.attempts[i].correct; i--)
    streak++;
  const today = new Date().toDateString();
  const solvedToday = progress.attempts.filter(
    (a) => a.correct && new Date(a.date).toDateString() === today,
  ).length;
  const steps = puzzle ? Math.ceil(puzzle.line.length / 2) : 0,
    stepDone = complete ? steps : Math.floor(index / 2);
  const mood: Mood = rush?.done
    ? "happy"
    : feedback === "wrong"
      ? "sad"
      : complete
        ? "proud"
        : puzzle
          ? "thinking"
          : "happy";
  const headline = rush?.done
    ? "Time to take a breath."
    : complete
      ? "That’s the idea."
      : puzzle
        ? feedback === "wrong"
          ? "Not that one…"
          : "Find the strongest move."
        : mode === "games"
          ? "Turn mistakes into progress."
          : mode === "rush"
            ? "How far can you go?"
            : "Your next small breakthrough.";
  const start = () => {
    if (mode === "rush") {
      if (rushLeft() <= 0) {
        reset();
        setLimit("rush");
        return;
      }
      countRush();
      setLimit(undefined);
      const time = Date.now();
      dogRace.current = race ? dogRun(time) : undefined;
      setNow(time);
      setRush({
        deadline: time + 180000,
        score: 0,
        strikes: 0,
        done: false,
      });
      choose(700);
    } else choose();
  };
  const canStart = mode === "games" ? own.length > 0 : bank.length > 0;
  return (
    <div className="workspace puzzle-workspace">
      <section className="board-column">
        <div className="player-row puzzle-player">
          <div className={`avatar pz-head-icon mode-${mode}`}>
            {mode === "rush" ? (
              <Zap size={21} />
            ) : mode === "games" ? (
              <Swords size={21} />
            ) : (
              <Target size={21} />
            )}
          </div>
          <div className="player-identity">
            <strong>
              {mode === "rush"
                ? "Puzzle Rush"
                : mode === "games"
                  ? "A second chance"
                  : "Training"}
            </strong>
            <small>
              {puzzle
                ? puzzle.source === "game"
                  ? puzzle.title
                  : `Lichess #${puzzle.id}`
                : "Find the move that changes the game."}
            </small>
          </div>
          {puzzle && puzzle.source !== "game" && (
            <span className="pz-rating-chip" title="Puzzle rating">
              <Star size={13} /> {puzzle.rating}
            </span>
          )}
          {mode === "rush" && rush && !rush.done && (
            <span className={`pz-rush-clock ${remaining <= 20 ? "low" : ""}`}>
              <Timer size={14} />
              {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
            </span>
          )}
        </div>
        <div className="board-stage">
          <div className={`puzzle-board ${feedback}`} key={puzzle?.id || "empty"}>
            <Board
              fen={fen}
              flipped={flipped}
              theme={theme}
              onMove={move}
              disabled={!puzzle || busy || complete || !!rush?.done}
              hintSquare={hint > 0 ? puzzle?.line[index]?.slice(0, 2) : undefined}
              arrow={hint > 1 ? puzzle?.line[index] : undefined}
            />
          </div>
          {limit && !puzzle && (limit === "rush") === (mode === "rush") && (
            <div className="pz-intro pz-limit" key="limit">
              <span className="pz-intro-icon">
                <Crown size={34} />
              </span>
              <span className="matchup-kicker">Free plan</span>
              <h3>
                {limit === "rush"
                  ? "You've had today's Puzzle Rush."
                  : `You've used today's ${FREE_PUZZLES_PER_DAY} free puzzles.`}
              </h3>
              <p>Come back tomorrow, or get Pro for unlimited puzzles and Rush runs.</p>
              <button className="primary matchup-start" onClick={() => navigate("plans")}>
                <Crown size={18} /> See Pro
              </button>
              <button className="text-button" onClick={() => setDaily(true)}>
                The daily puzzle is always free
              </button>
            </div>
          )}
          {!puzzle && !rush?.done && !(limit && (limit === "rush") === (mode === "rush")) && (
            <div className={`pz-intro mode-${mode}`} key={mode}>
              <span className="pz-intro-icon">
                {mode === "rush" ? (
                  <Zap size={34} />
                ) : mode === "games" ? (
                  <Swords size={34} />
                ) : (
                  <Target size={34} />
                )}
              </span>
              <span className="matchup-kicker">
                {mode === "rush"
                  ? "Puzzle Rush"
                  : mode === "games"
                    ? "From your games"
                    : "Rated training"}
              </span>
              <h3>{headline}</h3>
              <p>
                {mode === "games"
                  ? own.length
                    ? `${own.length} positions from your reviewed games. ${due.length} ready now.`
                    : "Review a game and your mistakes turn into puzzles here."
                  : mode === "rush"
                    ? "Three minutes. Three strikes. Each solve gets harder."
                    : `${bank.length.toLocaleString()} real positions, matched to your ${progress.rating} rating.`}
              </p>
              {mode === "rush" ? (
                <div className="pz-intro-chips">
                  <span>
                    <Timer size={14} /> 3:00
                  </span>
                  <span>
                    <Heart size={14} /> 3 lives
                  </span>
                  <span>
                    <Trophy size={14} /> Best {progress.highScore}
                  </span>
                </div>
              ) : (
                <div className="pz-intro-chips">
                  <span>
                    <RankPiece rating={progress.rating} size={18} /> {rank.name}
                  </span>
                  {streak > 1 && (
                    <span className="hot">
                      <Flame size={14} /> {streak} in a row
                    </span>
                  )}
                  <span>
                    <Check size={14} /> {solvedToday} today
                  </span>
                </div>
              )}
              <button
                className="primary matchup-start"
                disabled={!canStart}
                onClick={start}
              >
                <Play size={18} />
                {mode === "rush" ? "Start Rush" : "Start solving"}
              </button>
            </div>
          )}
          {rush?.done && (
            <div className="pz-intro pz-result" key="result">
              <span className="pz-intro-icon">
                <Trophy size={34} />
              </span>
              <span className="matchup-kicker">Run complete</span>
              <div className="pz-result-score">
                <strong>{rush.score}</strong>
                <small>
                  solved
                  {rush.score >= progress.highScore && rush.score > 0
                    ? " · new best!"
                    : ` · best ${progress.highScore}`}
                </small>
              </div>
              <button className="primary matchup-start" onClick={start}>
                <Repeat2 size={18} /> Run it back
              </button>
            </div>
          )}
          {feedback && puzzle && (
            <div className="pz-stamp-wrap" key={`${feedback}-${index}`}>
              <span className={`pz-stamp ${feedback} ${complete ? "solved" : ""}`}>
                {feedback === "wrong" ? (
                  <>
                    <X size={30} /> Miss
                  </>
                ) : complete ? (
                  <>
                    <Check size={30} /> Solved!
                  </>
                ) : (
                  <Check size={30} />
                )}
              </span>
            </div>
          )}
        </div>
        <div className="player-row pz-turn-row">
          <div className={`avatar ${solver === "w" ? "light" : ""}`}>
            {solver === "w" ? "♔" : "♚"}
          </div>
          <div className="player-identity">
            <strong>
              {!puzzle
                ? "Ready when you are"
                : complete
                  ? "Puzzle solved"
                  : `${solver === "w" ? "White" : "Black"} to move`}
            </strong>
            {puzzle ? (
              <span className="pz-steps" aria-label={`${stepDone} of ${steps} moves found`}>
                {Array.from({ length: steps }, (_, i) => (
                  <i
                    key={i}
                    className={
                      i < stepDone ? "done" : i === stepDone && !complete ? "now" : ""
                    }
                  />
                ))}
              </span>
            ) : (
              <small>Choose a puzzle to begin</small>
            )}
          </div>
          <button
            className="icon-button"
            aria-label="Flip board"
            onClick={() => setFlipped(!flipped)}
          >
            <Repeat2 size={18} />
          </button>
        </div>
      </section>
      <aside className="side-panel puzzle-panel">
        <div className="pz-hero">
          <div className="pz-hero-top">
            <span className="pz-hero-rank">
              <RankPiece rating={progress.rating} size={34} />
            </span>
            <div>
              <small>Puzzle rating · {rank.name}</small>
              <strong>{progress.rating}</strong>
            </div>
            <div className="pz-hero-side">
              <span className={streak > 1 ? "hot" : ""} title="Solved in a row">
                <Flame size={14} /> {streak}
              </span>
              <span title="Solved today">
                <Check size={14} /> {solvedToday}
              </span>
            </div>
          </div>
          <div className="ol-progress">
            <i style={{ width: `${Math.round(rank.progress * 100)}%` }} />
          </div>
          <div className="pz-hero-foot">
            <small>
              {rank.next ? `${rank.toNext} to ${rank.next.name}` : "Top rank"}
            </small>
            <span className="pz-recent" aria-label="Last 10 attempts">
              {Array.from({ length: 10 }, (_, i) => {
                const a = recent[i - (10 - recent.length)];
                return (
                  <i
                    key={i}
                    className={a ? (a.correct ? "ok" : "miss") : ""}
                  />
                );
              })}
            </span>
          </div>
        </div>
        <div className="puzzle-body">
          {tabs}
          {mode === "games" && gameFilter && (
            <div className="learn-banner">
              <span>
                <strong>Learn from your mistakes</strong>
                <small>
                  {pool.length} {pool.length === 1 ? "position" : "positions"}{" "}
                  from the game you just reviewed. Find the move you missed.
                </small>
              </span>
              <button
                className="text-button"
                onClick={() => {
                  setGameFilter(undefined);
                  reset();
                }}
              >
                All games
              </button>
            </div>
          )}
          {mode !== "rush" && (
            <div className="puzzle-filters">
              <label>
                Theme
                <select
                  aria-label="Puzzle theme"
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    reset();
                  }}
                >
                  <option value="all">All themes</option>
                  {themes.map((t) => (
                    <option key={t} value={t}>
                      {themeName(t)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {mode === "training" && (
            <div className="pz-levels" role="group" aria-label="Puzzle difficulty">
              {[
                ["all", "Any"],
                ["400", "Easy"],
                ["1000", "Medium"],
                ["1600", "Hard"],
                ["2200", "Expert"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  className={`pz-level lv-${label.toLowerCase()} ${difficulty === value ? "active" : ""}`}
                  aria-pressed={difficulty === value}
                  title={value === "all" ? "All levels" : `${value}–${+value + 599}`}
                  onClick={() => {
                    setDifficulty(value);
                    reset();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {mode === "rush" && (
            <div className="pz-rush">
              <div
                className={`pz-rush-ring ${rush && !rush.done && remaining <= 20 ? "low" : ""}`}
                style={{ "--left": `${(remaining / 180) * 100}%` } as CSSProperties}
              >
                <strong>
                  {Math.floor(remaining / 60)}:
                  {String(remaining % 60).padStart(2, "0")}
                </strong>
              </div>
              <div className="pz-rush-score">
                <strong key={rush?.score || 0}>{rush?.score || 0}</strong>
                <small>Solved</small>
              </div>
              <div
                className="pz-lives"
                aria-label={`${3 - (rush?.strikes || 0)} of 3 lives left`}
              >
                {[0, 1, 2].map((n) => (
                  <Heart
                    key={n}
                    size={20}
                    className={n < 3 - (rush?.strikes || 0) ? "live" : "lost"}
                  />
                ))}
                <small>Lives</small>
              </div>
            </div>
          )}
          {mode === "rush" && dog && taunt && (
            <div className="dog-race" aria-live="polite">
              <div className="race-board">
                <span className={rush!.score >= dog.score ? "lead" : ""}>
                  <small>You</small>
                  <strong>{rush!.score}</strong>
                </span>
                <span className="race-vs">vs</span>
                <span className={dog.score > rush!.score ? "lead" : ""}>
                  <small>Dog{dog.done && !rush!.done ? " (out)" : ""}</small>
                  <strong>{dog.score}</strong>
                </span>
                <span className="race-dog-strikes" aria-label={`Dog has ${dog.strikes} strikes`}>
                  {[0, 1, 2].map((n) => (
                    <i key={n} className={n < dog.strikes ? "used" : ""} />
                  ))}
                </span>
              </div>
              <div className="dog-coach">
                <DogAvatar key={taunt.text} mood={taunt.mood} />
                <div className="dog-bubble">
                  <p>{taunt.text}</p>
                </div>
              </div>
            </div>
          )}
          {!(mode === "rush" && dog && taunt) && (
            <div
              className={`pz-coach ${complete ? "is-solved" : feedback === "wrong" ? "is-wrong" : ""}`}
              aria-live="polite"
            >
              <DogAvatar key={`${mood}-${puzzle?.id ?? ""}`} mood={mood} />
              <div className="pz-coach-bubble">
                <strong>{headline}</strong>
                <p>
                  {status ||
                    (mode === "games"
                      ? `${own.length} positions from reviewed games. Missed puzzles return in 5 minutes.`
                      : mode === "rush"
                        ? "Three minutes. Three strikes. Each solve raises the challenge."
                        : puzzle
                          ? `Play the best move for ${solver === "w" ? "White" : "Black"} and follow the line.`
                          : `${bank.length.toLocaleString()} real positions. Play the best move and follow the line.`)}
                </p>
                {complete && puzzle?.explanation && <p>{puzzle.explanation}</p>}
              </div>
            </div>
          )}
          {(!puzzle || (complete && mode !== "rush") || rush?.done) && (
            <button
              className="primary full pz-next"
              disabled={!canStart}
              onClick={start}
            >
              {mode === "rush"
                ? rush?.done
                  ? "Run it back"
                  : "Start 3-minute Rush"
                : puzzle
                  ? "Next puzzle"
                  : "Start solving"}
              <ArrowRight size={18} />
            </button>
          )}
          {puzzle && (
            <div className="puzzle-tools">
              <button
                className="secondary"
                disabled={complete || busy || mode === "rush"}
                onClick={() => {
                  assisted.current = true;
                  setHint(Math.min(2, hint + 1));
                  setStatus(
                    hint === 0
                      ? "The highlighted piece can find the answer."
                      : "Follow the arrow, then calculate the continuation.",
                  );
                }}
              >
                <Lightbulb size={17} />
                {hint ? "Show square" : "Hint"}
              </button>
              <button
                className="secondary"
                disabled={mode === "rush" && !rush?.done}
                onClick={() =>
                  onAnalyze({
                    initialFen: fen,
                    moves: [],
                    headers: { Event: "Puzzle analysis" },
                  })
                }
              >
                <ScanLine size={17} />
                Analyze
              </button>
            </div>
          )}
          {hint > 0 && <small>Hints make this attempt unrated.</small>}
          {puzzle && complete && (
            <div className="theme-tags">
              {puzzle.themes.map((t) => (
                <span key={t}>{themeName(t)}</span>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="puzzle-credit">
            <span className="status-dot" />
            Progress stays on this device.
            <a
              href="https://database.lichess.org/#puzzles"
              target="_blank"
              rel="noreferrer"
            >
              Training positions: Lichess · CC0 ↗
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
