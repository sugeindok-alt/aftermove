/* The front door: a big "play" hero, then a dashboard of things to do next. */
import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Cpu,
  Crown,
  Flame,
  Globe,
  GraduationCap,
  Puzzle as PuzzleIcon,
  TrendingUp,
  Trophy,
  Upload,
  Users,
  Zap,
} from "lucide-react";
import { LiveBoard, MiniBoard } from "../components/MiniBoard";
import { BotAvatar } from "../components/BotAvatar";
import { PlayerAvatar } from "../online/rank";
import { BOTS } from "../game/bots";
import { gameOutcome, loadHistory, type SavedGame } from "../game/history";
import { DAILY_EVENT, dailyNumber, dailyStreak, loadDaily, pickDaily } from "../puzzles/daily";
import { loadPuzzleBank, type Puzzle } from "../puzzles/model";
import { localDay } from "../stats/model";
import { send, useOnline } from "../online/client";
import { dailySummary } from "../train/daily";
import { COURSES, courseStatus, loadCourses, positionAfter } from "../train/courses";
import { DRILLS, loadDrillProgress } from "../train/endgames";
import { loadCareer, ROUNDS } from "../train/career";
import type { TimeControl } from "../online/protocol";

/* Morphy's Opera Game (1858), played on a loop. */
const OPERA =
  "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#";
const QUICK: { time: TimeControl; label: string; icon: typeof Zap }[] = [
  { time: "1+0", label: "Bullet", icon: Zap },
  { time: "3+2", label: "Blitz", icon: Flame },
  { time: "5+0", label: "Blitz", icon: Flame },
  { time: "10+0", label: "Rapid", icon: Trophy },
];

type Nav = (page: string, tab?: string) => void;
let bankCache: Puzzle[] | undefined;

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86400000);
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : `${d} days ago`;
};

/** A tiny line chart of recent accuracy. */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <div className="hd-spark empty">Review a few games to see your trend.</div>;
  const min = Math.min(...values, 50),
    max = Math.max(...values, 100),
    w = 220,
    h = 54;
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * w,
    h - 4 - ((v - min) / Math.max(1, max - min)) * (h - 8),
  ]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg className="hd-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <path d={`${d} L${w},${h} L0,${h} Z`} className="area" />
      <path d={d} className="line" />
      <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r="3.5" className="dot" />
    </svg>
  );
}

export function HomePage({
  onNavigate,
  onOpenGame,
  onImport,
}: {
  onNavigate: Nav;
  onOpenGame: (g: SavedGame) => void;
  onImport: () => void;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((n) => n + 1);
    const events = ["aftermove-history", DAILY_EVENT, "aftermove-activity", "aftermove-synced", "focus"];
    events.forEach((e) => window.addEventListener(e, bump));
    return () => events.forEach((e) => window.removeEventListener(e, bump));
  }, []);
  const [puzzle, setPuzzle] = useState<Puzzle | undefined>(() => (bankCache ? pickDaily(bankCache) : undefined));
  useEffect(() => {
    if (puzzle) return;
    let alive = true;
    loadPuzzleBank()
      .then((bank) => {
        bankCache = bank;
        if (alive) setPuzzle(pickDaily(bank));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const online = useOnline();
  const data = useMemo(() => {
    const all = loadHistory();
    const record = { win: 0, draw: 0, loss: 0 };
    for (const g of all) {
      const o = gameOutcome(g);
      if (o) record[o]++;
    }
    const accuracy = all
      .filter((g) => g.humanColor && (g.accuracy || g.review?.accuracy))
      .slice(0, 12)
      .reverse()
      .map((g) => (g.accuracy ?? g.review!.accuracy)[g.humanColor!]);
    const courses = loadCourses();
    const nextCourse =
      COURSES.find((c) => ["due", "review"].includes(courseStatus(courses[c.id]))) ??
      COURSES.find((c) => courseStatus(courses[c.id]) === "learning") ??
      COURSES.find((c) => courseStatus(courses[c.id]) === "new") ??
      COURSES[0];
    const drills = loadDrillProgress();
    const nextDrill = DRILLS.find((d) => !drills[d.id]);
    return {
      all,
      record,
      accuracy,
      streak: dailySummary().streak,
      dailyLog: loadDaily(),
      nextCourse,
      courseState: courseStatus(courses[nextCourse.id]),
      mastered: COURSES.filter((c) => courseStatus(courses[c.id]) === "mastered").length,
      drillsSolved: DRILLS.filter((d) => drills[d.id]).length,
      nextDrill,
      career: loadCareer(),
    };
  }, [tick]);
  const { all, record, accuracy, streak, dailyLog, nextCourse, courseState, mastered, drillsSolved, nextDrill, career } =
    data;
  const daily = dailyLog[localDay(new Date())];
  const dStreak = dailyStreak(dailyLog);
  const toMove = puzzle ? new Chess(puzzle.fen).turn() : "w";
  const played = record.win + record.draw + record.loss;
  const quickPlay = (time: TimeControl) => {
    onNavigate("online");
    if (online.me) send({ t: "seek", time });
  };
  const name = online.me?.name;

  return (
    <div className="home-min hd">
      {/* ——— Hero ——— */}
      <section className="hm-hero">
        <div className="hm-board">
          <LiveBoard pgn={OPERA} />
        </div>
        <div className="hm-copy">
          {all.length ? (
            <>
              <span className="hd-hello">
                {greeting()}
                {name ? `, ${name}` : ""}
              </span>
              <h2>
                Ready for
                <br />
                your next game?
              </h2>
            </>
          ) : (
            <h2>
              Play chess online.
              <br />
              Get better every game.
            </h2>
          )}
          <div className="hm-big">
            <button className="primary" onClick={() => onNavigate("online")}>
              <Globe size={34} />
              <span>
                <strong>Play Online</strong>
                <small>{online.me ? `Rated ${online.me.rating} · find an opponent` : "Play someone at your level"}</small>
              </span>
            </button>
            <button className="secondary" onClick={() => onNavigate("play", "computer")}>
              <Cpu size={34} />
              <span>
                <strong>Play Bots</strong>
                <small>Six bots from 600 to 2300</small>
              </span>
            </button>
          </div>
          <div className="hd-pills">
            {online.lobby.online > 0 && (
              <span>
                <i className="hd-live" /> {online.lobby.online} online now
              </span>
            )}
            {streak > 0 && (
              <span>
                <Flame size={14} /> {streak}-day streak
              </span>
            )}
            {played > 0 && (
              <span>
                {record.win}W · {record.draw}D · {record.loss}L
              </span>
            )}
          </div>
        </div>
      </section>

      {/* ——— Today ——— */}
      <section className="hd-row three">
        <article className="hd-card">
          <header>
            <h3>
              <PuzzleIcon size={18} /> Daily Puzzle
            </h3>
            <span className="hd-chip">#{dailyNumber()}</span>
          </header>
          <div className="hd-daily">
            <button className="hd-daily-board" onClick={() => onNavigate("puzzles", "daily")} aria-label="Open the daily puzzle">
              {puzzle ? <MiniBoard fen={puzzle.fen} flipped={toMove === "b"} /> : <span className="mini-board skeleton" />}
            </button>
            <div className="hd-daily-text">
              <strong>
                {daily?.done ? (daily.solved ? "Solved!" : "Done for today") : `${toMove === "w" ? "White" : "Black"} to move`}
              </strong>
              <small>{daily?.done ? "A new puzzle tomorrow." : "Everyone gets the same one today."}</small>
              {dStreak > 0 && (
                <span className="hd-chip warm">
                  <Flame size={13} /> {dStreak} days
                </span>
              )}
            </div>
          </div>
          <button className="primary hd-cta" onClick={() => onNavigate("puzzles", "daily")}>
            {daily?.done ? "See your result" : "Solve puzzle"}
          </button>
        </article>

        <article className="hd-card">
          <header>
            <h3>
              <Cpu size={18} /> Play a Bot
            </h3>
            <button className="text-button" onClick={() => onNavigate("play", "career")}>
              Career {career.round}/{ROUNDS} <ArrowRight size={14} />
            </button>
          </header>
          <div className="hd-bots">
            {BOTS.map((b) => (
              <button key={b.id} onClick={() => onNavigate("play", "bot:" + b.id)} title={`Play ${b.name}`}>
                <span className="hd-bot-avatar">
                  <BotAvatar bot={b} />
                </span>
                <strong>{b.name}</strong>
                <small>{b.elo}</small>
                <i className="hd-meter">
                  <i style={{ width: `${((b.elo - 400) / 2000) * 100}%` }} />
                </i>
              </button>
            ))}
          </div>
          <button className="secondary hd-cta" onClick={() => onNavigate("play", "computer")}>
            Choose a bot
          </button>
        </article>

        <article className="hd-card">
          <header>
            <h3>
              <Zap size={18} /> Quick Play
            </h3>
            {online.lobby.online > 0 && <span className="hd-chip">{online.lobby.online} online</span>}
          </header>
          <div className="hd-quick">
            {QUICK.map(({ time, label, icon: Icon }) => (
              <button key={time} onClick={() => quickPlay(time)}>
                <Icon size={18} />
                <strong>{time.replace("+", " + ")}</strong>
                <small>{label}</small>
              </button>
            ))}
          </div>
          <button className="secondary hd-cta" onClick={() => onNavigate("online")}>
            <Users size={16} /> Play a friend
          </button>
        </article>
      </section>

      {/* ——— You ——— */}
      <section className="hd-row two">
        <article className="hd-card">
          <header>
            <h3>
              <TrendingUp size={18} /> Your Progress
            </h3>
            <button className="text-button" onClick={() => onNavigate("stats")}>
              Stats <ArrowRight size={14} />
            </button>
          </header>
          <div className="hd-progress">
            <div className="hd-numbers">
              <div>
                <strong>{played}</strong>
                <small>Games</small>
              </div>
              <div>
                <strong>{played ? Math.round((record.win / played) * 100) : 0}%</strong>
                <small>Wins</small>
              </div>
              <div>
                <strong>{accuracy.length ? Math.round(accuracy.reduce((a, b) => a + b, 0) / accuracy.length) : "–"}</strong>
                <small>Avg accuracy</small>
              </div>
            </div>
            <div className="hd-wdl" aria-label={`${record.win} wins, ${record.draw} draws, ${record.loss} losses`}>
              {played ? (
                <>
                  <i className="w" style={{ flex: record.win || 0.0001 }} />
                  <i className="d" style={{ flex: record.draw || 0.0001 }} />
                  <i className="l" style={{ flex: record.loss || 0.0001 }} />
                </>
              ) : (
                <i className="none" style={{ flex: 1 }} />
              )}
            </div>
            <Sparkline values={accuracy} />
          </div>
        </article>

        <article className="hd-card">
          <header>
            <h3>
              <GraduationCap size={18} /> Keep Learning
            </h3>
            <button className="text-button" onClick={() => onNavigate("train")}>
              Train <ArrowRight size={14} />
            </button>
          </header>
          <button className="hd-lesson" onClick={() => onNavigate("train")}>
            <span className="hd-lesson-board">
              <MiniBoard fen={positionAfter(nextCourse.line, nextCourse.line.length).fen()} flipped={nextCourse.side === "b"} />
            </span>
            <span className="hd-lesson-text">
              <small>
                <BookOpen size={13} /> Opening course ·{" "}
                {courseState === "new" ? "start" : courseState === "learning" ? "in progress" : "review due"}
              </small>
              <strong>{nextCourse.name}</strong>
              <em>
                As {nextCourse.side === "w" ? "White" : "Black"} · {mastered}/{COURSES.length} mastered
              </em>
            </span>
            <ChevronRight size={18} />
          </button>
          <button className="hd-lesson" onClick={() => onNavigate("train")}>
            <span className="hd-lesson-icon">
              <Crown size={22} />
            </span>
            <span className="hd-lesson-text">
              <small>Endgame drills</small>
              <strong>{nextDrill ? nextDrill.name : "All drills solved!"}</strong>
              <em>
                {drillsSolved}/{DRILLS.length} solved
              </em>
            </span>
            <ChevronRight size={18} />
          </button>
        </article>
      </section>

      {/* ——— Recent games ——— */}
      <section className="hd-card hd-games">
        <header>
          <h3>Recent Games</h3>
          {all.length > 0 ? (
            <button className="text-button" onClick={() => onNavigate("history")}>
              View all <ArrowRight size={14} />
            </button>
          ) : (
            <button className="text-button" onClick={onImport}>
              <Upload size={14} /> Import games
            </button>
          )}
        </header>
        {all.length ? (
          all.slice(0, 5).map((g) => {
            const o = gameOutcome(g);
            const opp = g.online ? g.online.opponent : g.opponent;
            const bot = BOTS.find((b) => b.id === g.botId);
            return (
              <button key={g.id} className="hd-game" onClick={() => onOpenGame(g)}>
                <span className="hd-game-avatar">{bot ? <BotAvatar bot={bot} /> : <PlayerAvatar name={opp || "?"} size={36} />}</span>
                <span className="hd-game-who">
                  <strong>{opp}</strong>
                  <small>
                    {g.online ? "Online" : g.botId ? "Bot" : "Imported"} · {g.reason || g.result} · {ago(g.date)}
                  </small>
                </span>
                {g.accuracy && g.humanColor ? (
                  <span className="hd-acc">{Math.round(g.accuracy[g.humanColor])}%</span>
                ) : (
                  <span className="hd-acc muted">Review</span>
                )}
                <span className={`hd-result ${o ?? ""}`}>{o === "win" ? "Won" : o === "loss" ? "Lost" : o === "draw" ? "Draw" : "—"}</span>
              </button>
            );
          })
        ) : (
          <p className="hd-empty">Your games will show up here, each with a full move-by-move review.</p>
        )}
      </section>
    </div>
  );
}
