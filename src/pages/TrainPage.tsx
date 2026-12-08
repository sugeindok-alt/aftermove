import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  BookOpen,
  Crown,
  Lightbulb,
  RotateCcw,
  Search,
  Check,
  Sparkles,
} from "lucide-react";
import { FAMOUS_GAMES, type FamousGame } from "../train/famous-games";
import { guessComment, guessPoints } from "../train/guess";
import { winningChance } from "../review/math";
import { loadRecords, updateRecords } from "../profile/records";
import { Board, type BoardTheme } from "../components/Board";
import { DogAvatar, type Mood } from "../components/DogCoach";
import { Engine } from "../engine/Engine";
import { sound, reviewSound } from "../game/sound";
import { loadHistory } from "../game/history";
import { CourseGrid, CourseView } from "../components/OpeningCourse";
import type { Course } from "../train/courses";
import {
  FAMILIES,
  findFamily,
  bookMoves,
  lineName,
  loadOpeningProgress,
  pickBookReply,
  recordOpeningRun,
  type Family,
} from "../train/openings";
import { MiniBoard } from "../components/MiniBoard";
import {
  DRILLS,
  TOPICS,
  topicOf,
  drillState,
  loadDrillProgress,
  recordDrill,
  type Drill,
  type DrillState,
} from "../train/endgames";
import { logActivity } from "../train/daily";
import { openingReport, type OpeningReportRow } from "../train/opening-report";
import { DailyGoals } from "../components/DailyGoals";

type Say = { text: string; mood: Mood };
function Coach({ say }: { say: Say }) {
  return (
    <div className="dog-coach train-dog" aria-live="polite">
      <DogAvatar key={say.text} mood={say.mood} />
      <div className="dog-bubble">
        <p>{say.text}</p>
      </div>
    </div>
  );
}
const uciOf = (fen: string, san: string) => {
  const m = new Chess(fen).move(san);
  return m.from + m.to + (m.promotion || "");
};

export function TrainPage({
  theme,
  muted,
  onNavigate,
}: {
  theme: BoardTheme;
  muted: boolean;
  onNavigate: (page: string) => void;
}) {
  const [tab, setTab] = useState<"openings" | "endgames" | "guess">("openings");
  return (
    <div className="train-page">
      <div className="train-top">
        <div>
          <span className="eyebrow">TRAIN</span>
          <h2>Sharpen one thing at a time.</h2>
        </div>
        <DailyGoals onNavigate={onNavigate} />
      </div>
      <div className="segmented train-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === "openings"}
          className={tab === "openings" ? "active" : ""}
          onClick={() => setTab("openings")}
        >
          <BookOpen size={16} />
          Openings
        </button>
        <button
          role="tab"
          aria-selected={tab === "endgames"}
          className={tab === "endgames" ? "active" : ""}
          onClick={() => setTab("endgames")}
        >
          <Crown size={16} />
          Endgames
        </button>
        <button
          role="tab"
          aria-selected={tab === "guess"}
          className={tab === "guess" ? "active" : ""}
          onClick={() => setTab("guess")}
        >
          <Sparkles size={16} />
          Guess the move
        </button>
      </div>
      {tab === "openings" ? (
        <OpeningTrainer theme={theme} muted={muted} />
      ) : tab === "endgames" ? (
        <EndgameDrills theme={theme} muted={muted} />
      ) : (
        <GuessTheMove theme={theme} muted={muted} />
      )}
    </div>
  );
}

/* ——— Openings ——— */
function OpeningTrainer({ theme, muted }: { theme: BoardTheme; muted: boolean }) {
  const [query, setQuery] = useState(""),
    [family, setFamily] = useState<Family>(),
    [side, setSide] = useState<"w" | "b">("w"),
    [played, setPlayed] = useState<string[]>([]),
    [mistakes, setMistakes] = useState(0),
    [misses, setMisses] = useState(0),
    [hint, setHint] = useState(false),
    [done, setDone] = useState(false),
    [say, setSay] = useState<Say>({
      text: "Pick an opening. I'll play the other side straight from the book, and tell you when you leave theory.",
      mood: "happy",
    }),
    [progress, setProgress] = useState(loadOpeningProgress),
    [course, setCourse] = useState<Course>();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const report = useMemo(() => openingReport(loadHistory()), []);
  const game = useMemo(() => {
    const c = new Chess();
    played.forEach((m) => c.move(m));
    return c;
  }, [played]);
  const options = family ? bookMoves(family, played) : new Map<string, number>();

  function finishRun(moves: string[], f: Family) {
    setDone(true);
    setProgress(recordOpeningRun(f.name, mistakes));
    logActivity("drill");
    sound("great", !muted);
    setSay({
      text:
        mistakes === 0
          ? `Perfect run through the ${lineName(f, moves)}. I'm almost proud.`
          : `End of the book: ${lineName(f, moves)}. ${mistakes} slip${mistakes === 1 ? "" : "s"} on the way. Again?`,
      mood: mistakes === 0 ? "proud" : "meh",
    });
  }
  function trainerMove(moves: string[], f: Family) {
    const reply = pickBookReply(f, moves);
    if (!reply) return finishRun(moves, f);
    timer.current = setTimeout(() => {
      const next = [...moves, reply];
      setPlayed(next);
      sound(reviewSound("", reply), !muted);
      if (!bookMoves(f, next).size) finishRun(next, f);
    }, 450);
  }
  function start(f: Family, color: "w" | "b") {
    clearTimeout(timer.current);
    setFamily(f);
    setSide(color);
    setPlayed([]);
    setMistakes(0);
    setMisses(0);
    setHint(false);
    setDone(false);
    setSay({
      text: `${f.name}, as ${color === "w" ? "White" : "Black"}. Show me what you memorised.`,
      mood: "happy",
    });
    if (color === "b") trainerMove([], f);
  }
  function onMove(from: string, to: string, promotion: string) {
    if (!family || done || game.turn() !== side) return false;
    let san: string;
    try {
      san = new Chess(game.fen()).move({ from, to, promotion }).san;
    } catch {
      return false;
    }
    if (!options.has(san)) {
      setMistakes((n) => n + 1);
      setMisses((n) => n + 1);
      sound("mistake", !muted);
      const book = [...options.keys()];
      setSay({
        text:
          misses >= 1
            ? `Still not theory. The book says ${book.slice(0, 2).join(" or ")}. Follow the arrow.`
            : `${san}? That's not in the book. Try again.`,
        mood: "sad",
      });
      if (misses >= 1) setHint(true);
      return false;
    }
    const next = [...played, san];
    setPlayed(next);
    setMisses(0);
    setHint(false);
    sound(reviewSound("", san), !muted);
    setSay({ text: `${san}. Book move. ${lineName(family, next)}.`, mood: "happy" });
    if (!bookMoves(family, next).size) finishRun(next, family);
    else trainerMove(next, family);
    return true;
  }
  if (course && !family) {
    const f = course.family ? findFamily(course.family) : undefined;
    return (
      <CourseView
        course={course}
        theme={theme}
        muted={muted}
        onBack={() => setCourse(undefined)}
        onDrill={f ? () => start(f, course.side) : undefined}
      />
    );
  }
  if (!family) {
    const q = query.trim().toLowerCase();
    const list = FAMILIES.filter((f) => !q || f.name.toLowerCase().includes(q) || f.eco.toLowerCase().startsWith(q));
    return (
      <div className="train-browse">
        {!q && <CourseGrid onOpen={setCourse} />}
        <Coach say={say} />
        {report.length > 0 && !q && <OpeningReport rows={report} onTrain={start} />}
        <h3 className="train-subhead">Quiz yourself on any opening from the book</h3>
        <label className="train-search">
          <Search size={16} />
          <input
            placeholder="Search openings or ECO code"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search openings"
          />
        </label>
        <div className="family-grid">
          {list.map((f) => (
            <FamilyCard key={f.name} f={f} progress={progress[f.name]} onPick={start} />
          ))}
        </div>
      </div>
    );
  }
  const hintMove = hint && options.size ? uciOf(game.fen(), [...options.keys()][0]) : undefined;
  const last = game.history({ verbose: true }).at(-1);
  return (
    <div className="train-session">
      <section className="board-column">
        <Board
          fen={game.fen()}
          flipped={side === "b"}
          theme={theme}
          onMove={onMove}
          disabled={done || game.turn() !== side}
          last={last ? { from: last.from, to: last.to } : undefined}
          arrow={hintMove}
        />
      </section>
      <aside className="side-panel train-panel">
        <div className="train-panel-head">
          <button className="text-button" onClick={() => { clearTimeout(timer.current); setFamily(undefined); }}>
            <ArrowLeft size={15} /> All openings
          </button>
          <h3>{family.name}</h3>
          <small>
            {lineName(family, played)} · as {side === "w" ? "White" : "Black"}
          </small>
        </div>
        <Coach say={say} />
        <div className="train-stats">
          <div><small>Moves</small><strong>{played.length}</strong></div>
          <div><small>Slips</small><strong>{mistakes}</strong></div>
          <div><small>Book moves now</small><strong>{options.size}</strong></div>
        </div>
        <p className="train-line">{played.map((m, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${m}` : m)).join(" ") || "Start position"}</p>
        <div className="puzzle-tools">
          <button className="secondary" disabled={done || game.turn() !== side} onClick={() => setHint(true)}>
            <Lightbulb size={16} /> Hint
          </button>
          <button className="secondary" onClick={() => start(family, side)}>
            <RotateCcw size={16} /> {done ? "Again" : "Restart"}
          </button>
        </div>
        <button className="text-button" onClick={() => start(family, side === "w" ? "b" : "w")}>
          Switch to {side === "w" ? "Black" : "White"}
        </button>
      </aside>
    </div>
  );
}
/** Your openings, worst first, with the slip to fix and a button to drill it. */
function OpeningReport({
  rows,
  onTrain,
}: {
  rows: OpeningReportRow[];
  onTrain: (f: Family, side: "w" | "b") => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 3);
  return (
    <section className="opening-report">
      <div className="opening-report-head">
        <h3 className="train-subhead">Fix your openings</h3>
        <small>From {rows.reduce((s, r) => s + r.games, 0)} of your games · worst first</small>
      </div>
      {shown.map((r) => (
        <article key={r.family + r.side} className="opening-row">
          <div className="opening-row-main">
            <strong>
              <span aria-hidden="true">{r.side === "w" ? "♔" : "♚"}</span> {r.family}
            </strong>
            <small>
              {r.games} {r.games === 1 ? "game" : "games"} · {r.wins}W {r.draws}D {r.losses}L
              {r.leftBook !== null && ` · leaves book ~move ${Math.round(r.leftBook)}`}
            </small>
            <p>{r.verdict}</p>
          </div>
          <div className="opening-row-score">
            <b className={r.rate < 40 ? "bad" : r.rate >= 65 ? "good" : ""}>{Math.round(r.rate)}%</b>
            <i style={{ width: `${Math.max(4, r.rate)}%` }} />
            {r.trainable ? (
              <button className="secondary" onClick={() => onTrain(r.trainable!, r.side)}>
                Train this line
              </button>
            ) : (
              <small>Not in the trainer yet</small>
            )}
          </div>
        </article>
      ))}
      {rows.length > 3 && (
        <button className="text-button" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${rows.length} openings`}
        </button>
      )}
    </section>
  );
}
function FamilyCard({
  f,
  progress,
  onPick,
}: {
  f: Family;
  progress?: { runs: number; perfect: number };
  onPick: (f: Family, side: "w" | "b") => void;
}) {
  return (
    <div className="family-card">
      <button className="family-main" onClick={() => onPick(f, f.side)}>
        <small>{f.eco}</small>
        <strong>{f.name}</strong>
        <span>
          {f.lines.length} {f.lines.length === 1 ? "line" : "lines"}
          {progress ? ` · ${progress.runs} runs · ${progress.perfect} perfect` : ""}
        </span>
      </button>
      <div className="family-sides">
        <button onClick={() => onPick(f, "w")} aria-label={`Train ${f.name} as White`}>♔</button>
        <button onClick={() => onPick(f, "b")} aria-label={`Train ${f.name} as Black`}>♚</button>
      </div>
    </div>
  );
}

/* ——— Guess the move ——— */
function GuessTheMove({ theme, muted }: { theme: BoardTheme; muted: boolean }) {
  const [game, setGame] = useState<FamousGame>(),
    [side, setSide] = useState<"w" | "b">("w"),
    [ply, setPly] = useState(0),
    [points, setPoints] = useState(0),
    [turns, setTurns] = useState(0),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [best, setBest] = useState(() => loadRecords().guess),
    [say, setSay] = useState<Say>({
      text: "Play through a legendary game. On your turn, guess the master's move. Ten points for an exact match, fewer the further off you are.",
      mood: "happy",
    });
  const engine = useRef<Engine>(),
    version = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    engine.current = new Engine({ flavor: "lite" });
    return () => {
      clearTimeout(timer.current);
      engine.current?.dispose();
    };
  }, []);
  const moves = game ? game.moves.split(" ") : [];
  const board = useMemo(() => {
    const c = new Chess();
    moves.slice(0, ply).forEach((m) => c.move(m));
    return c;
  }, [game, ply]);
  const last = board.history({ verbose: true }).at(-1);
  // Let the other side's moves play themselves.
  function advance(from: number, g: FamousGame, s: "w" | "b") {
    const list = g.moves.split(" ");
    let p = from;
    const c = new Chess();
    list.slice(0, p).forEach((m) => c.move(m));
    if (p >= list.length) return finish(g);
    if (c.turn() !== s) {
      timer.current = setTimeout(() => {
        sound(reviewSound("", list[p]), !muted);
        setPly(p + 1);
        if (p + 1 >= list.length) finish(g);
      }, 650);
    }
  }
  const tally = useRef({ points: 0, turns: 0 });
  function finish(g: FamousGame) {
    setDone(true);
    const { points: pt, turns: t } = tally.current;
    const pct = t ? Math.round((pt / (t * 10)) * 100) : 0;
    const next = updateRecords((r) => ({
      ...r,
      guess: { ...r.guess, [g.id]: Math.max(r.guess[g.id] ?? 0, pct) },
    }));
    setBest(next.guess);
    logActivity("drill");
    // Shown after the last move's own comment.
    timer.current = setTimeout(
      () =>
        setSay({
          text:
            pct >= 80
              ? `Final score ${pct}%. You basically are ${side === "w" ? g.white : g.black}. Respect.`
              : pct >= 50
                ? `Final score ${pct}%. Solid. History would mostly approve.`
                : `Final score ${pct}%. History is glad you weren't there.`,
          mood: pct >= 80 ? "proud" : pct >= 50 ? "happy" : "sad",
        }),
      1400,
    );
  }
  function start(g: FamousGame, s: "w" | "b") {
    version.current++;
    clearTimeout(timer.current);
    engine.current?.stop();
    setGame(g);
    setSide(s);
    setPly(0);
    tally.current = { points: 0, turns: 0 };
    setPoints(0);
    setTurns(0);
    setBusy(false);
    setDone(false);
    setSay({ text: `${g.title}, ${g.year}. You are ${s === "w" ? g.white : g.black}. ${g.story}`, mood: "happy" });
    if (s === "b") advance(0, g, s);
  }
  function onMove(from: string, to: string, promotion: string) {
    if (!game || busy || done || board.turn() !== side) return false;
    const fen = board.fen();
    let guess;
    try {
      guess = new Chess(fen).move({ from, to, promotion });
    } catch {
      return false;
    }
    const gm = moves[ply];
    const gmMove = new Chess(fen).move(gm);
    const p = ply;
    const finishTurn = (pts: number) => {
      tally.current = {
        points: tally.current.points + pts,
        turns: tally.current.turns + 1,
      };
      setPoints(tally.current.points);
      setTurns(tally.current.turns);
      setSay({ ...guessComment(pts, gm, p), text: `+${pts} · ${guessComment(pts, gm, p).text}` });
      sound(pts === 10 ? "great" : pts >= 6 ? "move" : "mistake", !muted);
      setBusy(false);
      setPly(p + 1);
      if (p + 1 >= moves.length) finish(game);
      else advance(p + 1, game, side);
    };
    if (guess.lan === gmMove.lan) {
      finishTurn(10);
      return false; // the board shows the master's move via `ply`
    }
    const v = ++version.current;
    setBusy(true);
    setSay({ text: `You picked ${guess.san}. Let me check it against the master…`, mood: "thinking" });
    const e = engine.current!;
    void Promise.all([
      e.analyze(fen, { depth: 12, movetime: 500, searchMoves: [guess.lan] }),
      e.analyze(fen, { depth: 12, movetime: 500, searchMoves: [gmMove.lan] }),
    ])
      .then(([mine, theirs]) => {
        if (v !== version.current) return;
        const loss = Math.max(
          0,
          winningChance(theirs.lines[0].score, side) -
            winningChance(mine.lines[0].score, side),
        );
        finishTurn(guessPoints(false, loss));
      })
      .catch(() => {
        if (v === version.current) finishTurn(guessPoints(false, 100));
      });
    return false;
  }
  if (!game)
    return (
      <div className="train-browse">
        <Coach say={say} />
        <div className="drill-grid">
          {FAMOUS_GAMES.map((g) => {
            const winner: "w" | "b" = g.result === "0-1" ? "b" : "w";
            return (
              <div key={g.id} className="drill-card famous-card">
                <span className="drill-level">{g.year}</span>
                <strong>{g.title}</strong>
                <small>
                  {g.white} – {g.black} · {g.result}
                </small>
                <p className="famous-story">{g.story}</p>
                {best[g.id] !== undefined && (
                  <span className="drill-done">
                    <Check size={14} /> Best score {best[g.id]}%
                  </span>
                )}
                <div className="famous-actions">
                  <button className="primary" onClick={() => start(g, winner)}>
                    Play as {winner === "w" ? g.white.split(" ").at(-1) : g.black.split(" ").at(-1)}
                  </button>
                  <button className="text-button" onClick={() => start(g, winner === "w" ? "b" : "w")}>
                    or the loser
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  const pct = turns ? Math.round((points / (turns * 10)) * 100) : 0;
  return (
    <div className="train-session">
      <section className="board-column">
        <Board
          fen={board.fen()}
          flipped={side === "b"}
          theme={theme}
          onMove={onMove}
          disabled={busy || done || board.turn() !== side}
          last={last ? { from: last.from, to: last.to } : undefined}
        />
      </section>
      <aside className="side-panel train-panel">
        <div className="train-panel-head">
          <button className="text-button" onClick={() => { version.current++; clearTimeout(timer.current); setGame(undefined); }}>
            <ArrowLeft size={15} /> All games
          </button>
          <h3>{game.title}</h3>
          <small>
            {game.white} – {game.black}, {game.year} · you are {side === "w" ? "White" : "Black"}
          </small>
        </div>
        <Coach say={say} />
        <div className="train-stats">
          <div><small>Points</small><strong>{points}</strong></div>
          <div><small>Guesses</small><strong>{turns}</strong></div>
          <div><small>Score</small><strong>{pct}%</strong></div>
        </div>
        <div className="guess-progress" aria-label="Game progress">
          <i style={{ width: `${(ply / moves.length) * 100}%` }} />
        </div>
        <div className="puzzle-tools">
          <button className="secondary" onClick={() => start(game, side)}>
            <RotateCcw size={16} /> {done ? "Play again" : "Restart"}
          </button>
        </div>
      </aside>
    </div>
  );
}

/* ——— Endgames ——— */
function EndgameDrills({ theme, muted }: { theme: BoardTheme; muted: boolean }) {
  const [topic, setTopic] = useState<(typeof TOPICS)[number] | "All">("All");
  const [drill, setDrill] = useState<Drill>(),
    [fen, setFen] = useState(""),
    [made, setMade] = useState(0),
    [state, setState] = useState<DrillState>(),
    [thinking, setThinking] = useState(false),
    [progress, setProgress] = useState(loadDrillProgress),
    [say, setSay] = useState<Say>({
      text: "Endgames: where good positions go to die. Pick a drill and I'll play the other side at full strength.",
      mood: "happy",
    });
  const engine = useRef<Engine>(),
    version = useRef(0);
  const [last, setLast] = useState<{ from: string; to: string }>();
  useEffect(() => {
    engine.current = new Engine({ flavor: "lite" });
    return () => engine.current?.dispose();
  }, []);
  const you = drill ? (new Chess(drill.fen).turn() as "w" | "b") : "w";
  function start(d: Drill) {
    version.current++;
    engine.current?.stop();
    setDrill(d);
    setFen(d.fen);
    setMade(0);
    setLast(undefined);
    setThinking(false);
    setState({ status: "playing", left: d.moves });
    setSay({ text: d.tip, mood: "happy" });
  }
  function judge(d: Drill, game: Chess, count: number) {
    const s = drillState(d, game, count);
    setState(s);
    if (s.status === "success") {
      setProgress(recordDrill(d.id, count));
      logActivity("drill");
      sound("brilliant", !muted);
      setSay({ text: `${s.reason} Good boy. I mean, good human.`, mood: "proud" });
    } else if (s.status === "fail") {
      sound("blunder", !muted);
      setSay({ text: `${s.reason} Again. I believe in you. Barely.`, mood: "sad" });
    }
    return s;
  }
  function onMove(from: string, to: string, promotion: string) {
    if (!drill || state?.status !== "playing" || thinking) return false;
    const game = new Chess(fen);
    let move;
    try {
      move = game.move({ from, to, promotion });
    } catch {
      return false;
    }
    sound(reviewSound("", move.san), !muted);
    const count = made + 1;
    setMade(count);
    setFen(game.fen());
    setLast({ from: move.from, to: move.to });
    const s = judge(drill, game, count);
    if (s.status !== "playing") return true;
    const v = ++version.current;
    setThinking(true);
    void engine.current!
      .analyze(game.fen(), { depth: 18, movetime: 450 })
      .then((r) => {
        if (v !== version.current) return;
        const reply = game.move(r.bestmove);
        sound(reviewSound("", reply.san), !muted);
        setFen(game.fen());
        setLast({ from: reply.from, to: reply.to });
        judge(drill, game, count);
      })
      .catch((err) => {
        if (v !== version.current || (err as Error).name === "AbortError") return;
        // Undo the player's move so the drill can simply be continued.
        game.undo();
        setFen(game.fen());
        setMade(count - 1);
        setState({ status: "playing", left: drill.moves - (count - 1) });
        setSay({ text: "The engine hiccuped. Play your move again.", mood: "meh" });
      })
      .finally(() => {
        if (v === version.current) setThinking(false);
      });
    return true;
  }
  if (!drill) {
    const solvedCount = DRILLS.filter((d) => progress[d.id]).length;
    const shown = DRILLS.filter((d) => topic === "All" || topicOf(d) === topic);
    return (
      <div className="train-browse">
        <Coach say={say} />
        <div className="drill-filters" role="group" aria-label="Endgame topic">
          {(["All", ...TOPICS] as const).map((t) => (
            <button key={t} className={topic === t ? "active" : ""} onClick={() => setTopic(t)}>
              {t}
              <small>{t === "All" ? DRILLS.length : DRILLS.filter((d) => topicOf(d) === t).length}</small>
            </button>
          ))}
          <span className="drill-solved">
            <Check size={14} /> {solvedCount}/{DRILLS.length} solved
          </span>
        </div>
        <div className="drill-grid">
          {shown.map((d) => (
            <button key={d.id} className={`drill-card ${progress[d.id] ? "solved" : ""}`} onClick={() => start(d)}>
              <span className="drill-preview">
                <MiniBoard fen={d.fen} flipped={d.fen.split(" ")[1] === "b"} />
              </span>
              <span className="drill-tags">
                <span className={`drill-level ${d.level.toLowerCase()}`}>{d.level}</span>
                <span className="drill-topic">{topicOf(d)}</span>
              </span>
              <strong>{d.name}</strong>
              <small>
                {d.goal === "mate"
                  ? `Checkmate within ${d.moves} moves`
                  : d.goal === "promote"
                    ? `Promote within ${d.moves} moves`
                    : `Hold the draw for ${d.moves} moves`}
              </small>
              {progress[d.id] ? (
                <span className="drill-done">
                  <Check size={14} /> Solved {progress[d.id].solved}× · best {progress[d.id].best} moves
                </span>
              ) : (
                <span className="drill-new">Not solved yet</span>
              )}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="train-session">
      <section className="board-column">
        <Board
          fen={fen}
          flipped={you === "b"}
          theme={theme}
          onMove={onMove}
          disabled={state?.status !== "playing" || thinking}
          last={last}
        />
      </section>
      <aside className="side-panel train-panel">
        <div className="train-panel-head">
          <button className="text-button" onClick={() => { version.current++; engine.current?.stop(); setDrill(undefined); }}>
            <ArrowLeft size={15} /> All drills
          </button>
          <h3>{drill.name}</h3>
          <small>
            You play {you === "w" ? "White" : "Black"} · Stockfish defends at full strength
          </small>
        </div>
        <Coach say={say} />
        <div className="train-stats">
          <div><small>Your moves</small><strong>{made}</strong></div>
          <div>
            <small>{drill.goal === "hold" ? "Survive" : "Moves left"}</small>
            <strong>{state?.status === "playing" ? state.left : "—"}</strong>
          </div>
          <div><small>Status</small><strong className={state?.status}>{thinking ? "…" : state?.status === "playing" ? "Your move" : state?.status === "success" ? "Solved" : "Failed"}</strong></div>
        </div>
        <div className="puzzle-tools">
          <button className="secondary" onClick={() => start(drill)}>
            <RotateCcw size={16} /> {state?.status === "playing" ? "Restart" : "Try again"}
          </button>
        </div>
      </aside>
    </div>
  );
}
