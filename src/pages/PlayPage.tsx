import { useEffect, useMemo, useRef, useState } from "react";
import { useTabRequest } from "../router";
import { celebrate } from "../components/confetti";
import {
  ArrowRight,
  Lightbulb,
  ShieldAlert,
  Check,
  X,
  RotateCcw,
  Flag,
  Handshake,
  Repeat2,
  Play,
  Cpu,
  Users,
  Clock3,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";
import { Board } from "../components/Board";
import { fxForMove } from "../components/boardFx";
import { OpeningName } from "../components/OpeningName";
import type { BoardTheme } from "../components/Board";
import { MoveList } from "../components/MoveList";
import {
  START,
  gameResult,
  material,
  position,
  timeoutResult,
} from "../game/chess";
import type { GameData } from "../game/chess";
import { sound } from "../game/sound";
import { Engine } from "../engine/Engine";
import { saveGame, loadHistory, record } from "../game/history";
import { Matchup } from "../components/Matchup";

const timeLabel = (t: string) =>
  t === "none" ? "Unlimited" : t === "custom" ? "Custom clock" : `${t.replace("+", " + ")}`;
import type { SavedGame } from "../game/history";
import { BOTS, findThreats, styleName } from "../game/bots";
import { pickHumanMove } from "../game/human-bot";
import { BotAvatar } from "../components/BotAvatar";
import { queueGameReview } from "../review/background";
import type { Score } from "../engine/protocol";
import { commentOnEnd, type LiveComment } from "../game/live-coach";
import { DogAvatar, DogZone } from "../components/DogCoach";
import { ClassificationBadge } from "../components/ClassificationBadge";
import { logActivity } from "../train/daily";
import { checkBlunder, type BlunderWarning } from "../game/blunder-check";
import { CareerLadder } from "../components/CareerLadder";
import {
  loadCareer,
  recordRound,
  roundBot,
  roundColor,
  seasonTime,
  type RoundOutcome,
} from "../train/career";
import { Trophy } from "lucide-react";
type QueuedMove = { from: string; to: string; promotion: string };
function readSettings() {
  try {
    return {
      takebacks: true,
      premoves: true,
      confirm: false,
      coach: true,
      blunderCheck: false,
      ...JSON.parse(localStorage.getItem("aftermove.play-settings.v1") || "{}"),
    };
  } catch {
    return { takebacks: true, premoves: true, confirm: false, coach: true, blunderCheck: false };
  }
}
/** The coach dog's live speech bubble during a game. */
function LiveDog({ comment }: { comment: LiveComment }) {
  return (
    <div className="dog-coach live-dog" aria-live="polite">
      <DogAvatar key={comment.text} mood={comment.mood} />
      <div className="dog-bubble">
        {comment.label && (
          <div className="dog-bubble-head">
            <ClassificationBadge value={comment.label} size="small" />
            <strong>{comment.label}</strong>
          </div>
        )}
        <p>{comment.text}</p>
      </div>
    </div>
  );
}
type Props = {
  theme: BoardTheme;
  muted: boolean;
  onReview: (data: GameData, id?: string) => void;
};
export function PlayPage({ theme, muted, onReview }: Props) {
  const [mode, setMode] = useState<"bot" | "local">("bot"),
    [careerTab, setCareerTab] = useState(false),
    [careerOutcome, setCareerOutcome] = useState<RoundOutcome>(),
    [color, setColor] = useState("w"),
    [botId, setBotId] = useState("spark"),
    [time, setTime] = useState("10+0"),
    [customMin, setCustomMin] = useState(10),
    [customInc, setCustomInc] = useState(5);
  const [moves, setMoves] = useState<string[]>([]),
    [ply, setPly] = useState(0),
    [active, setActive] = useState(false),
    [human, setHuman] = useState("w"),
    [flipped, setFlipped] = useState(false),
    [thinking, setThinking] = useState(false),
    [error, setError] = useState(""),
    [end, setEnd] = useState<{ result: string; reason: string } | null>(null),
    [showEnd, setShowEnd] = useState(false),
    [drawOffer, setDrawOffer] = useState(false);
  useTabRequest((tab) => {
    if (tab.startsWith("bot:") && BOTS.some((b) => b.id === tab.slice(4))) {
      setMode("bot");
      setCareerTab(false);
      setBotId(tab.slice(4));
      return;
    }
    if (tab !== "career" && tab !== "computer" && tab !== "local") return false;
    setMode(tab === "local" ? "local" : "bot");
    setCareerTab(tab === "career");
  });
  const bot = BOTS.find((b) => b.id === botId)!,
    elo = bot.elo;
  const matchBot = careerTab ? roundBot(loadCareer()) : bot;
  // Your record against each bot, for the cards and the matchup screen.
  const [historyVersion, setHistoryVersion] = useState(0);
  useEffect(() => {
    const bump = () => setHistoryVersion((n) => n + 1);
    window.addEventListener("aftermove-history", bump);
    return () => window.removeEventListener("aftermove-history", bump);
  }, []);
  const records = useMemo(() => {
    const games = loadHistory();
    return Object.fromEntries(BOTS.map((b) => [b.id, record((g) => g.botId === b.id, games)]));
  }, [historyVersion]);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(false), 1100);
    return () => clearTimeout(t);
  }, [flash]);
  const [settings, setSettings] = useState(readSettings),
    [queued, setQueued] = useState<QueuedMove>(),
    [pending, setPending] = useState<QueuedMove>(),
    [showThreats, setShowThreats] = useState(false),
    [hintLevel, setHintLevel] = useState(0),
    [chat, setChat] = useState(""),
    [assistNotice, setAssistNotice] = useState("");
  const [advice, setAdvice] = useState<{
    fen: string;
    best: string;
    good: string[];
    score?: Score;
  }>();
  const hintEngine = useRef<Engine>(),
    coachEngine = useRef<Engine>(),
    [live, setLive] = useState<LiveComment>(),
    [warning, setWarning] = useState<
      BlunderWarning & { move: QueuedMove }
    >();
  useEffect(() => {
    try {
      localStorage.setItem(
        "aftermove.play-settings.v1",
        JSON.stringify(settings),
      );
    } catch {
      /* Settings still apply this session. */
    }
  }, [settings]);
  const [clocks, setClocks] = useState({ w: 600000, b: 600000 });
  const clock = useRef({ w: 600000, b: 600000 });
  const clockHistory = useRef<{ w: number; b: number }[]>([]);
  const tick = useRef(Date.now());
  const increment = useRef(0),
    timed = useRef(false),
    engine = useRef<Engine>(),
    gameId = useRef(""),
    saved = useRef(false),
    generation = useRef(0),
    /** Career round (1-based) of the running game, if it is a career game. */
    careerRound = useRef<number>();
  const game = position(START, moves),
    shown = position(START, moves, ply),
    fen = game.fen(),
    last = shown.history({ verbose: true }).at(-1),
    turn = game.turn();
  useEffect(() => {
    engine.current = new Engine({ flavor: "lite" });
    hintEngine.current = new Engine({ flavor: "lite" });
    // A light single-thread engine so commentary never slows the bot down.
    return () => {
      engine.current?.dispose();
      hintEngine.current?.dispose();
      coachEngine.current?.dispose();
    };
  }, []);
  function finish(
    result: { result: string; reason: string },
    finalMoves = moves,
  ) {
    setActive(false);
    setQueued(undefined);
    setPending(undefined);
    setHintLevel(0);
    setChat(bot.end);
    setEnd(result);
    setShowEnd(true);
    engine.current?.stop();
    coachEngine.current?.stop();
    sound("end", !muted);
    if (mode === "bot" && result.result !== "1/2-1/2" && (result.result === "1-0") === (human === "w"))
      celebrate(careerRound.current ? 1.4 : 1);
    if (mode === "bot" && settings.coach)
      setLive(
        commentOnEnd(
          result.result === "1/2-1/2"
            ? "draw"
            : (result.result === "1-0") === (human === "w")
              ? "win"
              : "loss",
          finalMoves.length,
        ),
      );
    if (!saved.current && careerRound.current && mode === "bot") {
      const score =
        result.result === "1/2-1/2" ? 0.5 : (result.result === "1-0") === (human === "w") ? 1 : 0;
      // Resigning before a move is a forfeit; it still counts as a loss.
      setCareerOutcome(recordRound(score));
    }
    if (!saved.current) {
      saved.current = true;
      if (finalMoves.length) logActivity("game");
      const record: SavedGame = {
        initialFen: START,
        moves: finalMoves,
        headers: {
          White:
            mode === "local"
              ? "White"
              : human === "w"
                ? "You"
                : `${bot.name} (${elo})`,
          Black:
            mode === "local"
              ? "Black"
              : human === "b"
                ? "You"
                : `${bot.name} (${elo})`,
          Result: result.result,
        },
        id: gameId.current,
        date: new Date().toISOString(),
        opponent: mode === "local" ? "Local player" : `${bot.name} · ${elo}`,
        humanColor: mode === "bot" ? (human as "w" | "b") : undefined,
        botId: mode === "bot" ? bot.id : undefined,
        careerRound: careerRound.current,
        ...result,
      };
      try {
        saveGame(record);
        queueGameReview(record);
      } catch {
        setError(
          "Your browser storage is full. Export this game from the analysis board.",
        );
      }
    }
  }
  function commit(from: string, to: string, promotion = "q") {
    try {
      const current = position(START, moves);
      if (timed.current) {
        const elapsed = Date.now() - tick.current;
        clock.current = {
          ...clock.current,
          [current.turn()]: Math.max(
            0,
            clock.current[current.turn()] - elapsed,
          ),
        };
        if (clock.current[current.turn()] <= 0) {
          finish(timeoutResult(current, current.turn()));
          return false;
        }
      }
      const beforeFen = current.fen();
      const move = current.move({ from, to, promotion });
      // The coach stays quiet during the game; it only speaks once it's over.
      if (
        mode === "bot" &&
        move.color === human &&
        advice?.fen === beforeFen &&
        advice.good.includes(move.lan)
      )
        setChat(bot.good);
      setPending(undefined);
      setHintLevel(0);
      setAssistNotice("");
      clockHistory.current.push({ ...clock.current });
      if (timed.current)
        clock.current = {
          ...clock.current,
          [move.color]: clock.current[move.color] + increment.current,
        };
      tick.current = Date.now();
      setClocks({ ...clock.current });
      const next = current.history();
      setMoves(next);
      setPly(next.length);
      sound(
        current.isCheck()
          ? "check"
          : move.isKingsideCastle() || move.isQueensideCastle()
            ? "castle"
            : move.captured
              ? "capture"
              : "move",
        !muted,
      );
      const result = gameResult(current);
      if (result) finish(result, next);
      return true;
    } catch {
      return false;
    }
  }
  useEffect(() => {
    if (!active || !timed.current) return;
    const id = setInterval(() => {
      const now = Date.now(),
        elapsed = now - tick.current;
      tick.current = now;
      clock.current = {
        ...clock.current,
        [turn]: Math.max(0, clock.current[turn] - elapsed),
      };
      setClocks({ ...clock.current });
      if (clock.current[turn] === 0)
        finish(timeoutResult(position(START, moves), turn));
    }, 100);
    return () => clearInterval(id);
  }, [active, turn, moves]);
  useEffect(() => {
    if (!active || mode !== "bot" || turn === human) return;
    let cancelled = false;
    const ctrl = new AbortController();
    const e = engine.current!,
      version = generation.current;
    setThinking(true);
    setError("");
    void (async () => {
      try {
        const decision = await pickHumanMove(e, fen, elo, bot.style, {
          ply: moves.length,
          previous: game.history({ verbose: true }).at(-1),
          signal: ctrl.signal,
        });
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, decision.delayMs);
          ctrl.signal.addEventListener(
            "abort",
            () => {
              clearTimeout(timer);
              resolve(undefined);
            },
            { once: true },
          );
        });
        if (cancelled || generation.current !== version) return;
        const best = decision.move;
        commit(best.slice(0, 2), best.slice(2, 4), best[4] || "q");
      } catch (err) {
        if (!cancelled && (err as Error).name !== "AbortError")
          setError((err as Error).message);
      } finally {
        if (!cancelled) setThinking(false);
      }
    })();
    return () => {
      cancelled = true;
      ctrl.abort();
      e.stop();
      setThinking(false);
    };
  }, [fen, active, mode, human, elo, bot.style]);
  useEffect(() => {
    setHintLevel(0);
    setAdvice(undefined);
    const e = hintEngine.current!;
    e.stop();
    if (!active || (mode === "bot" && turn !== human)) return;
    let cancelled = false;
    void e
      .analyze(fen, { depth: 12, movetime: 650, multiPv: 3 })
      .then((result) => {
        if (cancelled) return;
        const first = result.lines[0],
          sign = turn === "w" ? 1 : -1;
        setAdvice({
          fen,
          score: first?.score,
          best: result.bestmove,
          good: result.lines
            .filter((l) => first && (first.score.cp - l.score.cp) * sign <= 35)
            .map((l) => l.pv[0]),
        });
      })
      .catch((err) => {
        if (!cancelled && err.name !== "AbortError")
          setAssistNotice("Hints are unavailable: " + err.message);
      });
    return () => {
      cancelled = true;
      e.stop();
    };
  }, [fen, active, human, mode, turn]);
  useEffect(() => {
    if (!active || mode !== "bot" || turn !== human || !queued) return;
    const next = queued;
    setQueued(undefined);
    try {
      const test = position(START, moves);
      test.move(next);
      if (settings.confirm) setPending(next);
      else commit(next.from, next.to, next.promotion);
    } catch {
      setAssistNotice("Premove cancelled: that move is no longer legal.");
    }
  }, [fen, active, queued, mode, human, turn]);
  const threats = useMemo(
    () =>
      active && showThreats && (mode === "local" || turn === human)
        ? findThreats(fen)
        : [],
    [active, showThreats, fen, mode, turn, human],
  );
  function humanMove(from: string, to: string, promotion: string) {
    if (settings.blunderCheck) {
      const warn = checkBlunder(fen, { from, to, promotion });
      if (warn) {
        setWarning({ move: { from, to, promotion }, ...warn });
        sound("mistake", !muted);
        return false;
      }
    }
    setWarning(undefined);
    if (settings.confirm) {
      setPending({ from, to, promotion });
      return false;
    }
    return commit(from, to, promotion);
  }
  const playSettings = (
    <details className="play-settings">
      <summary>Play settings</summary>
      <div>
        {(
          [
            ["takebacks", "Allow takebacks"],
            ["premoves", "Allow premoves"],
            ["confirm", "Confirm each move"],
            ["coach", "Coach comments after the game"],
            ["blunderCheck", "Blunder check (training)"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={settings[key]}
              onChange={(e) => {
                setSettings({ ...settings, [key]: e.target.checked });
                if (key === "premoves") setQueued(undefined);
                if (key === "confirm") setPending(undefined);
              }}
            />
            {label}
          </label>
        ))}
      </div>
    </details>
  );
  function reviewCurrent() {
    const record = loadHistory().find((g) => g.id === gameId.current);
    onReview(
      record || {
        initialFen: START,
        moves,
        headers: { Result: end?.result || "*" },
      },
      gameId.current,
    );
  }
  function start(career = false) {
    // Career games pick the opponent, colour and clock from the ladder.
    const c = career ? loadCareer() : undefined;
    const opponent = c ? roundBot(c) : bot,
      chosenColor = c ? roundColor(c.round) : color,
      chosenTime = c ? seasonTime(c.season) : time;
    careerRound.current = c ? c.round + 1 : undefined;
    setCareerOutcome(undefined);
    if (c) {
      setMode("bot");
      setBotId(opponent.id);
    }
    generation.current++;
    engine.current?.stop();
    setQueued(undefined);
    setPending(undefined);
    setHintLevel(0);
    setChat(opponent.start);
    setLive(undefined);
    coachEngine.current?.stop();
    setWarning(undefined);
    setAssistNotice("");
    const side = chosenColor === "random" ? (Math.random() < 0.5 ? "w" : "b") : chosenColor;
    setHuman(side);
    setFlipped(side === "b");
    setMoves([]);
    setPly(0);
    setEnd(null);
    setShowEnd(false);
    setError("");
    setDrawOffer(false);
    saved.current = false;
    gameId.current = crypto.randomUUID();
    const [minutes, inc] =
      chosenTime === "custom"
        ? [customMin, customInc]
        : chosenTime === "none"
          ? [0, 0]
          : chosenTime.split("+").map(Number);
    increment.current = inc * 1000;
    timed.current = minutes > 0;
    clock.current = { w: minutes * 60000, b: minutes * 60000 };
    clockHistory.current = [];
    setClocks({ ...clock.current });
    tick.current = Date.now();
    setActive(true);
    setFlash(true);
  }
  function undo() {
    if (!settings.takebacks) return;
    setQueued(undefined);
    setPending(undefined);
    generation.current++;
    engine.current?.stop();
    const count = mode === "local" ? 1 : turn === human ? 2 : 1;
    const keep = Math.max(0, moves.length - count);
    clock.current = clockHistory.current[keep] || clock.current;
    clockHistory.current = clockHistory.current.slice(0, keep);
    tick.current = Date.now();
    setClocks({ ...clock.current });
    setMoves(moves.slice(0, keep));
    setPly(keep);
  }
  const formatTime = (ms: number) =>
    `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
  const name = (c: "w" | "b") =>
    mode === "local"
      ? c === "w"
        ? "White pieces"
        : "Black pieces"
      : c === human
        ? "You"
        : `${bot.name} (${elo})`;
  const player = (c: "w" | "b") => (
    <div className="player-row">
      <div className={`avatar ${c === "w" ? "light" : ""}`}>
        {mode === "bot" && c !== human ? <BotAvatar bot={bot} /> : name(c)[0]}
      </div>
      <div className="player-identity">
        <strong>
          {name(c)}
          {active && c === turn && (
            <i className="turn-dot" title="To move" aria-label="To move" />
          )}
        </strong>
        <small>
          {c === turn && thinking
            ? "Thinking…"
            : c === "w"
              ? "White pieces"
              : "Black pieces"}
        </small>
      </div>
      <div className="player-material">
        <Captured moves={moves.slice(0, ply)} color={c} />
        {material(shown, c) > 0 && (
          <b className="material">+{material(shown, c)}</b>
        )}
      </div>
      <span className={`clock ${active && c === turn ? "running" : ""}`}>
        <Clock3 size={14} />
        {timed.current ? formatTime(clocks[c]) : "∞"}
      </span>
    </div>
  );
  return (
    <div className="workspace play-workspace">
      <section className="board-column">
        {player(flipped ? "w" : "b")}
        <div className="board-stage">
        <Board
          fen={shown.fen()}
          flipped={flipped}
          theme={theme}
          disabled={
            !active ||
            ply !== moves.length ||
            (mode === "bot" && turn !== human && !settings.premoves)
          }
          last={last}
          fx={ply === moves.length ? fxForMove(shown, last, `${gameId.current}:${moves.length}`) : undefined}
          onMove={humanMove}
          hintSquare={
            warning
              ? warning.squares[0]
              : hintLevel > 0 && advice?.fen === fen
              ? advice.best.slice(0, 2)
              : undefined
          }
          arrow={
            pending
              ? pending.from + pending.to
              : hintLevel > 1 && advice?.fen === fen
                ? advice.best
                : undefined
          }
          threats={ply === moves.length ? threats : []}
          premoveColor={
            active && mode === "bot" && settings.premoves
              ? (human as "w" | "b")
              : undefined
          }
          premove={queued}
          onPremove={(from, to, promotion) => {
            setQueued({ from, to, promotion });
            setAssistNotice("Premove queued. It will play if still legal. Right-click to cancel.");
            return false;
          }}
          onPremoveCancel={() => {
            setQueued(undefined);
            setAssistNotice("Premove cancelled.");
          }}
        />
        {!active && !end && (
          <Matchup
            bot={matchBot}
            local={mode === "local"}
            career={careerTab ? { round: loadCareer().round + 1, rounds: BOTS.length } : undefined}
            color={careerTab ? roundColor(loadCareer().round) : color}
            time={timeLabel(careerTab ? seasonTime(loadCareer().season) : time)}
            rec={records[matchBot.id] ?? { win: 0, draw: 0, loss: 0 }}
            onStart={() => start(careerTab)}
          />
        )}
        {flash && (
          <div className="game-on" aria-hidden="true">
            <span>Game on!</span>
          </div>
        )}
        </div>
        {player(flipped ? "b" : "w")}
        <div className="board-toolbar">
          <span className="subtle">
            {active
              ? shown.isCheck()
                ? "Check — protect your king"
                : `${turn === "w" ? "White" : "Black"} to move`
              : end?.reason || "Ready to play"}
          </span>
          <button
            className="icon-button"
            title="Flip board"
            onClick={() => setFlipped(!flipped)}
          >
            <Repeat2 size={18} />
          </button>
        </div>
      </section>
      <aside className="side-panel">
        <div className="panel-heading">
          <h2>
            {active ? "Current game" : end ? "Game complete" : "New game"}
          </h2>
          <p>
            {active
              ? "Play a move on the board."
              : end
                ? end.reason
                : "Choose an opponent and time control."}
          </p>
        </div>
        {!active && !end ? (
          <div className="setup">
            <div className="segmented">
              <button
                className={mode === "bot" && !careerTab ? "active" : ""}
                onClick={() => {
                  setMode("bot");
                  setCareerTab(false);
                }}
              >
                <Cpu size={17} />
                Computer
              </button>
              <button
                className={careerTab ? "active" : ""}
                onClick={() => {
                  setMode("bot");
                  setCareerTab(true);
                }}
              >
                <Trophy size={17} />
                Career
              </button>
              <button
                className={mode === "local" ? "active" : ""}
                onClick={() => {
                  setMode("local");
                  setCareerTab(false);
                }}
              >
                <Users size={17} />
                Pass &amp; play
              </button>
            </div>
            {careerTab && (
              <>
                <CareerLadder onPlay={() => start(true)} />
                {playSettings}
              </>
            )}
            {mode === "bot" && !careerTab && (
              <>
                <label>YOUR COLOR</label>
                <div className="color-options">
                  {[
                    ["w", "♔", "White"],
                    ["random", "◐", "Random"],
                    ["b", "♚", "Black"],
                  ].map(([value, icon, label]) => (
                    <button
                      key={value}
                      className={color === value ? "active" : ""}
                      onClick={() => setColor(value)}
                    >
                      <span>{icon}</span>
                      {label}
                    </button>
                  ))}
                </div>
                <label>CHOOSE YOUR OPPONENT</label>
                <div className="bot-grid">
                  {BOTS.map((b) => (
                    <button
                      className={
                        b.id === botId ? "bot-card active" : "bot-card"
                      }
                      key={b.id}
                      onClick={() => setBotId(b.id)}
                      aria-pressed={b.id === botId}
                    >
                      <BotAvatar bot={b} />
                      <span>
                        <strong>
                          {b.name}
                          <small>{b.elo}</small>
                        </strong>
                        <small>
                          {styleName(b.style)}
                          {records[b.id] && records[b.id].win + records[b.id].draw + records[b.id].loss > 0 && (
                            <em className={`bot-record ${records[b.id].win > records[b.id].loss ? "up" : records[b.id].win < records[b.id].loss ? "down" : ""}`}>
                              {records[b.id].win}–{records[b.id].loss}
                            </em>
                          )}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="bot-description">
                  {bot.description} <span>Approximate strength.</span>
                </p>
              </>
            )}
            {!careerTab && (
            <>
            <label>TIME CONTROL</label>
            <div className="time-options">
              {["none", "3+2", "5+0", "10+0", "15+10", "custom"].map((t) => (
                <button
                  key={t}
                  className={time === t ? "active" : ""}
                  onClick={() => setTime(t)}
                >
                  {t === "none"
                    ? "Unlimited"
                    : t === "custom"
                      ? "Custom"
                      : t.replace("+", " + ")}
                </button>
              ))}
            </div>
            {time === "custom" && (
              <div className="custom-time">
                <label>
                  Minutes
                  <input
                    type="number"
                    min="1"
                    max="180"
                    value={customMin}
                    onChange={(e) =>
                      setCustomMin(Math.max(1, Math.min(180, +e.target.value)))
                    }
                  />
                </label>
                <label>
                  Increment (s)
                  <input
                    type="number"
                    min="0"
                    max="60"
                    value={customInc}
                    onChange={(e) =>
                      setCustomInc(Math.max(0, Math.min(60, +e.target.value)))
                    }
                  />
                </label>
              </div>
            )}
            {playSettings}
            <button className="primary full" onClick={() => start()}>
              <Play size={17} fill="currentColor" />
              Start game
              <ArrowRight size={19} />
            </button>
            </>
            )}
            <div className="privacy-note">
              <span className="status-dot" />
              Saved locally after the game.
            </div>
          </div>
        ) : (
          <>
            {mode === "bot" && (
              <div className="bot-chat">
                <BotAvatar bot={bot} />
                <p>
                  <strong>{bot.name}</strong>
                  <span>{chat}</span>
                </p>
              </div>
            )}
            {mode === "bot" && settings.coach && live && end && !active && (
              <DogZone.Provider value={true}>
                <LiveDog comment={live} />
              </DogZone.Provider>
            )}
            {active && warning && (
              <div className="blunder-warning" role="alert">
                <p className="blunder-text">{warning.text}</p>
                <div className="blunder-actions">
                  <button
                    className="secondary"
                    onClick={() => setWarning(undefined)}
                  >
                    Take it back
                  </button>
                  <button
                    className="text-button"
                    onClick={() => {
                      const m = warning.move;
                      setWarning(undefined);
                      if (settings.confirm) setPending(m);
                      else commit(m.from, m.to, m.promotion);
                    }}
                  >
                    Play it anyway
                  </button>
                </div>
              </div>
            )}
            {active && (
              <div className="play-assists">
                <div className="puzzle-tools">
                  <button
                    className="secondary"
                    disabled={
                      !advice || advice.fen !== fen || ply !== moves.length
                    }
                    onClick={() => setHintLevel(Math.min(2, hintLevel + 1))}
                  >
                    <Lightbulb size={17} />
                    {hintLevel ? "Show move" : "Hint"}
                  </button>
                  <button
                    className={showThreats ? "secondary active" : "secondary"}
                    aria-pressed={showThreats}
                    onClick={() => setShowThreats(!showThreats)}
                  >
                    <ShieldAlert size={17} />
                    Show threats
                  </button>
                </div>
                {showThreats && (
                  <small>
                    {turn !== human && mode === "bot"
                      ? "Threats update on your turn."
                      : threats.length
                        ? "Red arrows show immediate material or mate threats."
                        : "No immediate material or mate threat found."}
                  </small>
                )}
                {hintLevel > 0 && (
                  <small>
                    {hintLevel === 1
                      ? "Try the highlighted piece."
                      : "Follow the green arrow."}
                  </small>
                )}
                {pending && (
                  <div className="confirm-move">
                    <span>
                      Play {pending.from} → {pending.to}?
                    </span>
                    <button
                      className="primary"
                      onClick={() =>
                        commit(pending.from, pending.to, pending.promotion)
                      }
                    >
                      <Check size={16} />
                      Confirm
                    </button>
                    <button
                      className="icon-button"
                      aria-label="Cancel move"
                      onClick={() => setPending(undefined)}
                    >
                      <X size={17} />
                    </button>
                  </div>
                )}
                {queued && (
                  <button
                    className="cancel-premove secondary full"
                    onClick={() => {
                      setQueued(undefined);
                      setAssistNotice("");
                    }}
                  >
                    Cancel premove · {queued.from} → {queued.to}
                  </button>
                )}
                {assistNotice && <small role="status">{assistNotice}</small>}
              </div>
            )}
            <div className="section-title">
              <span>Moves</span>
              <span>{Math.ceil(moves.length / 2)} played</span>
            </div>
            <OpeningName moves={moves} ply={ply} />
            <MoveList moves={moves} ply={ply} onSelect={setPly} />
            <div className="navigation">
              <button aria-label="First move" onClick={() => setPly(0)}>
                <ChevronsLeft />
              </button>
              <button
                aria-label="Previous move"
                onClick={() => setPly(Math.max(0, ply - 1))}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Next move"
                onClick={() => setPly(Math.min(moves.length, ply + 1))}
              >
                <ChevronRight />
              </button>
              <button
                aria-label="Last move"
                onClick={() => setPly(moves.length)}
              >
                <ChevronsRight />
              </button>
            </div>
            {active ? (
              <div className="game-actions">
                <button
                  disabled={!moves.length || !settings.takebacks || !!careerRound.current}
                  title={careerRound.current ? "No takebacks in Career" : undefined}
                  onClick={undo}
                >
                  <RotateCcw size={16} />
                  Undo
                </button>
                {mode === "local" && (
                  <button onClick={() => setDrawOffer(true)}>
                    <Handshake size={16} />
                    Offer draw
                  </button>
                )}
                <button
                  onClick={() =>
                    finish({
                      result:
                        mode === "bot"
                          ? human === "w"
                            ? "0-1"
                            : "1-0"
                          : turn === "w"
                            ? "0-1"
                            : "1-0",
                      reason: "Resignation",
                    })
                  }
                >
                  <Flag size={16} />
                  Resign
                </button>
              </div>
            ) : (
              <div className="setup">
                <button
                  className="primary full"
                  onClick={() => reviewCurrent()}
                >
                  Review game
                  <ArrowRight size={18} />
                </button>
                <button
                  className="secondary full"
                  onClick={() => {
                    setEnd(null);
                    setMoves([]);
                    setPly(0);
                  }}
                >
                  New game
                </button>
              </div>
            )}
          </>
        )}
        {active && playSettings}
        {error && (
          <div role="alert" className="error">
            {error}
            <button
              onClick={() => {
                setActive(false);
                setEnd(null);
              }}
            >
              Return to setup
            </button>
          </div>
        )}
      </aside>
      {showEnd && end && (
        <div className="modal-backdrop">
          <div className="modal">
            <span className="modal-symbol">♔</span>
            <span className="eyebrow">GAME COMPLETE</span>
            <h2>
              {end.result === "1/2-1/2"
                ? "A well-fought draw."
                : `${end.result === "1-0" ? "White" : "Black"} wins.`}
            </h2>
            <p>
              {end.reason} · {end.result}
            </p>
            {careerOutcome && (
              <div className={`career-result ${careerOutcome.champion ? "champion" : careerOutcome.advanced ? "won" : ""}`}>
                <DogZone.Provider value={true}>
                  <DogAvatar mood={careerOutcome.advanced ? "proud" : "sad"} />
                </DogZone.Provider>
                <p>{careerOutcome.text}</p>
              </div>
            )}
            {careerOutcome && (
              <button
                className="primary full"
                onClick={() => {
                  setShowEnd(false);
                  start(true);
                }}
              >
                <Trophy size={17} />
                {careerOutcome.advanced ? `Next round: ${roundBot(careerOutcome.career).name}` : "Rematch"}
              </button>
            )}
            <button
              className={careerOutcome ? "secondary full" : "primary full"}
              onClick={() => {
                setShowEnd(false);
                reviewCurrent();
              }}
            >
              Review game
              <ArrowRight size={18} />
            </button>
            <button
              className="secondary full"
              onClick={() => setShowEnd(false)}
            >
              Back to board
            </button>
          </div>
        </div>
      )}
      {drawOffer && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Draw offered</h2>
            <p>
              {turn === "w" ? "White" : "Black"} offers a draw. Pass the board
              to your opponent.
            </p>
            <button
              className="primary full"
              onClick={() => {
                setDrawOffer(false);
                finish({ result: "1/2-1/2", reason: "Draw by agreement" });
              }}
            >
              Accept draw
            </button>
            <button
              className="secondary full"
              onClick={() => setDrawOffer(false)}
            >
              Decline
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
function Captured({ moves, color }: { moves: string[]; color: "w" | "b" }) {
  const icons: Record<string, string> = {
    p: "♟",
    n: "♞",
    b: "♝",
    r: "♜",
    q: "♛",
  };
  return (
    <span className="captured">
      {position(START, moves)
        .history({ verbose: true })
        .filter((m) => m.color === color && m.captured)
        .map((m) => icons[m.captured!])
        .join("")}
    </span>
  );
}
