import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ProfilerPanel } from "./dev/Profiler";
import { PageBoundary } from "./components/PageBoundary";
import { THEME_UNLOCKS, isRewardTheme, unlockedThemes } from "./profile/themes";
import { navigate, openTab, useRoute } from "./router";
import {
  House,
  Loader2,
  Swords,
  ScanLine,
  ChartNoAxesCombined,
  History,
  Volume2,
  VolumeX,
  Upload,
  X,
  Palette,
  Lock,
  Ellipsis,
  Download,
  Copy,
  Info,
  Puzzle,
  BarChart3,
  GraduationCap,
  UserRound,
  Globe,
  Crown,
  Users,
  Search,
} from "lucide-react";
import { refreshPlan, usePlan } from "./plan/plan";
import { OnlineInvites } from "./components/OnlineInvites";
import { EngineStrength } from "./components/EngineStrength";
import { Toasts } from "./components/Toasts";
import { StreakChip } from "./components/DailyGoals";
import { HomePage } from "./pages/HomePage";
import type { PracticeRequest } from "./pages/PuzzlesPage";
// Everything but the home page loads on first visit, so the site opens fast.
const PlayPage = lazy(() => import("./pages/PlayPage").then((m) => ({ default: m.PlayPage })));
const OnlinePage = lazy(() => import("./pages/OnlinePage").then((m) => ({ default: m.OnlinePage })));
const PuzzlesPage = lazy(() => import("./pages/PuzzlesPage").then((m) => ({ default: m.PuzzlesPage })));
const StudioPage = lazy(() => import("./pages/StudioPage").then((m) => ({ default: m.StudioPage })));
const TrainPage = lazy(() => import("./pages/TrainPage").then((m) => ({ default: m.TrainPage })));
const ProfilePage = lazy(() => import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage })));
const StatsPage = lazy(() => import("./pages/StatsPage").then((m) => ({ default: m.StatsPage })));
const PlansPage = lazy(() => import("./pages/PlansPage").then((m) => ({ default: m.PlansPage })));
const PlayerGames = lazy(() => import("./components/PlayerGames").then((m) => ({ default: m.PlayerGames })));
const ScoutPage = lazy(() => import("./pages/ScoutPage").then((m) => ({ default: m.ScoutPage })));
const HistoryPage = lazy(() => import("./pages/HistoryPage").then((m) => ({ default: m.HistoryPage })));
const pageLoading = (
  <div className="page-loading" role="status">
    <Loader2 className="spin" size={22} /> Loading…
  </div>
);
import { importGame, START } from "./game/chess";
import type { GameData } from "./game/chess";
import {
  BOARD_THEMES,
  currentPieceSet,
  savePieceSet,
  type BoardTheme,
} from "./components/Board";
import {
  PIECE_SETS,
  PIECE_SET_NAMES,
  PiecePreview,
  type PieceSet,
} from "./components/pieces";
import { openingAt } from "./review/openings";
import { OnlineImport } from "./components/OnlineImport";
import type { OnlineGame, Site } from "./game/online";
const THEME_KEY = "aftermove.board-theme.v1";
function savedTheme(): BoardTheme {
  try {
    const t = localStorage.getItem(THEME_KEY) as BoardTheme | null;
    return t && BOARD_THEMES.includes(t) ? t : "sage";
  } catch {
    return "sage";
  }
}
export const SAMPLE =
  '[Event "The Opera Game"]\n[White "Paul Morphy"]\n[Black "Duke & Count"]\n[Date "1858.??.??"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0';
const nav = [
  { id: "home", label: "Home", Icon: House },
  { id: "play", label: "Play", Icon: Swords },
  { id: "online", label: "Online", Icon: Globe },
  { id: "puzzles", label: "Puzzles", Icon: Puzzle },
  { id: "train", label: "Train", Icon: GraduationCap },
  { id: "analysis", label: "Analysis", Icon: ScanLine },
  { id: "review", label: "Game review", Icon: ChartNoAxesCombined },
  { id: "players", label: "Players", Icon: Users },
  { id: "stats", label: "Stats", Icon: BarChart3 },
  { id: "history", label: "History", Icon: History },
  { id: "profile", label: "Profile", Icon: UserRound },
  { id: "plans", label: "Plans", Icon: Crown },
];
const PAGES = new Set(nav.map((n) => n.id));
export default function App() {
  const route = useRoute();
  const page = PAGES.has(route.page) ? route.page : "home";
  const setPage = (p: string) => navigate(p);
  const joinCode = page === "online" && route.parts[0] === "join" ? route.parts[1] : undefined;
  // Pages stay mounted after their first visit, so games keep running in the background.
  const visited = useRef(new Set<string>());
  visited.current.add(page === "review" ? "analysis" : page);
  const seen = (p: string) => visited.current.has(p);
  useEffect(() => {
    const label = nav.find((n) => n.id === page)?.label;
    document.title = page === "home" ? "Aftermove · Play chess" : `${label} · Aftermove`;
    // Unknown address: show home without leaving a broken entry behind.
    if (route.page && !PAGES.has(route.page)) navigate("home", [], true);
  }, [page, route.page]);
  const plan = usePlan();
  useEffect(() => {
    void refreshPlan();
  }, []);
  const [openThemes, setOpenThemes] = useState<Set<BoardTheme>>(new Set());
  const [theme, setThemeState] = useState<BoardTheme>(savedTheme),
    [pieceSet, setPieceSetState] = useState<PieceSet>(currentPieceSet),
    [importTab, setImportTab] = useState<"pgn" | Site>("pgn"),
    [autoReview, setAutoReview] = useState(false),
    [startPly, setStartPly] = useState(0),
    [muted, setMuted] = useState(false),
    [data, setData] = useState<GameData>({
      initialFen: START,
      moves: [],
      headers: {},
    }),
    [gameId, setGameId] = useState<string>(),
    [practice, setPractice] = useState<PracticeRequest>(),
    [revision, setRevision] = useState(0),
    [modal, setModal] = useState(false),
    [playerPicker, setPlayerPicker] = useState(false),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [about, setAbout] = useState(false),
    [exportAction, setExportAction] = useState<{
      id: number;
      type: "pgn" | "fen";
    }>();
  function setTheme(t: BoardTheme) {
    setThemeState(t);
    try {
      localStorage.setItem(THEME_KEY, t);
    } catch {
      /* The theme still applies for this visit. */
    }
  }
  function open(data: GameData, id?: string, ply = 0) {
    setData(data);
    setGameId(id);
    setStartPly(ply);
    setAutoReview(false);
    setRevision((n) => n + 1);
    setPage("review");
  }
  /** Open a chess.com / Lichess game and start reviewing it right away. */
  function openOnline(game: Pick<OnlineGame, "pgn">) {
    try {
      const imported = importGame(game.pgn);
      if (!imported.moves.length) throw new Error("empty");
      setData(imported);
      setGameId(undefined);
      setAutoReview(true);
      setStartPly(0);
      setRevision((n) => n + 1);
      setModal(false);
      setError("");
      setPage("review");
    } catch {
      setError("That game could not be read. Try another one.");
    }
  }
  function load(value = text) {
    try {
      const imported = importGame(value);
      setData(imported);
      setGameId(undefined);
      setAutoReview(false);
      setStartPly(0);
      setRevision((n) => n + 1);
      setModal(false);
      setText("");
      setError("");
      if (page !== "review") setPage("analysis");
    } catch {
      setError(
        "That PGN or FEN could not be read. Check the notation and try again.",
      );
    }
  }
  const opening =
    page === "review" || page === "analysis"
      ? openingAt(data.initialFen, data.moves)
      : null;
  return (
    <div className="app-shell" data-page={page}>
      {import.meta.env.DEV && <ProfilerPanel />}
      <Toasts onNavigate={setPage} />
      <OnlineInvites page={page} muted={muted} onNavigate={setPage} />
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          aria-label="Aftermove home"
          title="Aftermove"
          onClick={(e) => {
            e.preventDefault();
            setPage("home");
          }}
        >
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          <span>aftermove.</span>
        </a>
        <nav aria-label="Main navigation">
          {nav.map(({ id, label, Icon }) => (
            <button
              key={id}
              className={page === id ? "active" : ""}
              aria-label={label}
              aria-current={page === id ? "page" : undefined}
              data-tooltip={label}
              onClick={() => setPage(id)}
            >
              <Icon size={20} />
              <span className="nav-label">{label}</span>
              {id === "review" && <span className="nav-short">Review</span>}
            </button>
          ))}
        </nav>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <div className="page-heading">
            <h1>{nav.find((n) => n.id === page)?.label}</h1>
            {opening && (
              <span
                className="topbar-opening"
                title={`${opening.eco} · ${opening.name}`}
              >
                <span>{opening.eco}</span> · {opening.name}
              </span>
            )}
          </div>
          <div className="topbar-actions">
            <StreakChip onNavigate={setPage} />
            <button
              className={`plan-chip ${plan.plan === "pro" ? "is-pro" : ""}`}
              onClick={() => setPage("plans")}
              title={plan.plan === "pro" ? "You have Aftermove Pro" : "See plans"}
            >
              <Crown size={15} />
              <span>{plan.plan === "pro" ? "Pro" : "Upgrade"}</span>
            </button>
            {page === "review" && (
              <button
                className="secondary import-top"
                aria-label="Search player"
                title="Find a chess.com player and review one of their games"
                onClick={() => setPlayerPicker(true)}
              >
                <Search size={16} />
                <span>Search player</span>
              </button>
            )}
            <button
              className="secondary import-top"
              aria-label="Import game"
              title="Import game"
              onClick={() => {
                setModal(true);
                setError("");
              }}
            >
              <Upload size={16} />
              <span>Import game</span>
            </button>
            <details className="more-menu theme-picker">
              <summary
                className="icon-button"
                aria-label="More options"
                title="More options"
              >
                <Ellipsis size={20} />
              </summary>
              <div className="theme-menu">
                <span>Engine strength</span>
                <EngineStrength />
                <button
                  disabled={page !== "review" && page !== "analysis"}
                  onClick={(e) => {
                    setExportAction({ id: Date.now(), type: "pgn" });
                    e.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  <Download size={16} />
                  Download PGN
                </button>
                <button
                  disabled={page !== "review" && page !== "analysis"}
                  onClick={(e) => {
                    setExportAction({ id: Date.now(), type: "fen" });
                    e.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  <Copy size={16} />
                  Copy FEN
                </button>
                <button
                  onClick={(e) => {
                    setAbout(true);
                    e.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  <Info size={16} />
                  About
                </button>
              </div>
            </details>
            <details
              className="theme-picker"
              onToggle={(e) => {
                if ((e.currentTarget as HTMLDetailsElement).open) setOpenThemes(unlockedThemes(theme));
              }}
            >
              <summary
                className="icon-button"
                aria-label="Board theme"
                title="Board theme"
              >
                <Palette size={20} />
              </summary>
              <div className="theme-menu board-themes">
                <span>Board theme</span>
                {BOARD_THEMES.map((t) => {
                  const locked = isRewardTheme(t) && !openThemes.has(t);
                  return (
                    <button
                      key={t}
                      aria-pressed={theme === t}
                      disabled={locked}
                      className={locked ? "theme-locked" : ""}
                      title={locked ? `Unlock: ${THEME_UNLOCKS[t]!.hint}` : undefined}
                      onClick={(e) => {
                        setTheme(t);
                        e.currentTarget
                          .closest("details")
                          ?.removeAttribute("open");
                      }}
                    >
                      <i className={`theme-swatch ${t}`} />
                      {t[0].toUpperCase() + t.slice(1)}
                      {locked && (
                        <small className="theme-lock" aria-label={`Locked: ${THEME_UNLOCKS[t]!.hint}`}>
                          <Lock size={11} />
                        </small>
                      )}
                    </button>
                  );
                })}
                {BOARD_THEMES.some((t) => isRewardTheme(t) && !openThemes.has(t)) && (
                  <small className="theme-unlock-note">
                    <Lock size={11} /> Earn badges to unlock more boards. Hover one to see how.
                  </small>
                )}
                <span>Pieces</span>
                {PIECE_SETS.map((set) => (
                  <button
                    key={set}
                    aria-pressed={pieceSet === set}
                    onClick={(e) => {
                      savePieceSet(set);
                      setPieceSetState(set);
                      e.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                    }}
                  >
                    <PiecePreview set={set} />
                    {PIECE_SET_NAMES[set]}
                  </button>
                ))}
              </div>
            </details>
            <button
              className="icon-button"
              title={muted ? "Enable sounds" : "Mute sounds"}
              aria-label={muted ? "Enable sounds" : "Mute sounds"}
              onClick={() => setMuted(!muted)}
            >
              {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
            </button>
          </div>
        </header>
        <Suspense fallback={pageLoading}>
        {page === "home" && (
          <div className="home-slot">
            <PageBoundary name="HomePage"><HomePage
              onNavigate={(p, tab) => {
                setPage(p);
                if (tab) openTab(tab);
              }}
              onOpenGame={(g) => open(g, g.id)}
              onImport={() => {
                setModal(true);
                setError("");
              }}
            /></PageBoundary>
          </div>
        )}
        {seen("play") && (
        <div className="page-slot" hidden={page !== "play"}>
          <PageBoundary name="PlayPage"><PlayPage theme={theme} muted={muted} onReview={open} /></PageBoundary>
        </div>
        )}
        {seen("online") && (
        <div className="page-slot" hidden={page !== "online"}>
          <PageBoundary name="OnlinePage"><OnlinePage
            theme={theme}
            muted={muted}
            visible={page === "online"}
            onReview={open}
            joinCode={joinCode}
            onJoinHandled={() => navigate("online", [], true)}
          /></PageBoundary>
        </div>
        )}
        {seen("puzzles") && (
        <div className="page-slot" hidden={page !== "puzzles"}>
          <PageBoundary name="PuzzlesPage"><PuzzlesPage
            practice={practice}
            theme={theme}
            muted={muted}
            visible={page === "puzzles"}
            onAnalyze={(g) => {
              setData(g);
              setGameId(undefined);
              setRevision((n) => n + 1);
              setPage("analysis");
            }}
          /></PageBoundary>
        </div>
        )}
        {seen("analysis") && (
        <div
          className="page-slot"
          hidden={page !== "analysis" && page !== "review"}
        >
          <PageBoundary name="StudioPage"><StudioPage
            key={revision}
            data={data}
            theme={theme}
            visible={page === "analysis" || page === "review"}
            reviewMode={page === "review"}
            exportAction={exportAction}
            gameId={gameId}
            muted={muted}
            autoReview={autoReview}
            startPly={startPly}
            onLearn={(id) => {
              setPractice({ theme: "all", id: Date.now(), gameId: id });
              setPage("puzzles");
            }}
            onPractice={(motif, id) => {
              setPractice({ theme: motif, id: Date.now(), gameId: id });
              setPage("puzzles");
            }}
            onSearchPlayer={() => setPlayerPicker(true)}
            onReviewMoves={(d) => {
              // Moves played on the analysis board: review them right away.
              setData(d);
              setGameId(undefined);
              setStartPly(0);
              setAutoReview(true);
              setRevision((n) => n + 1);
              setPage("review");
            }}
          /></PageBoundary>
        </div>
        )}
        {page === "profile" && (
          <div className="train-slot">
            <PageBoundary name="ProfilePage"><ProfilePage
              theme={theme}
              onOpenGame={(g, ply) => open(g, g.id, ply)}
              onPractice={(t) => {
                setPractice({ theme: t, id: Date.now() });
                setPage("puzzles");
              }}
            /></PageBoundary>
          </div>
        )}
        {page === "train" && (
          <div className="train-slot">
            <PageBoundary name="TrainPage"><TrainPage theme={theme} muted={muted} onNavigate={setPage} /></PageBoundary>
          </div>
        )}
        {page === "stats" && (
          <div className="stats-slot">
            <PageBoundary name="StatsPage"><StatsPage
              onPlay={() => setPage("play")}
              onPractice={(theme) => {
                setPractice({ theme, id: Date.now() });
                setPage("puzzles");
              }}
            /></PageBoundary>
          </div>
        )}
        {seen("players") && (
          <div className="page-slot" hidden={page !== "players"}>
            <PageBoundary name="ScoutPage"><ScoutPage
              user={page === "players" ? route.parts[0] : undefined}
              onReview={openOnline}
            /></PageBoundary>
          </div>
        )}
        {page === "plans" && (
          <div className="train-slot">
            <PageBoundary name="PlansPage"><PlansPage onNavigate={setPage} /></PageBoundary>
          </div>
        )}
        {page === "history" && (
          <div className="history-slot">
            <PageBoundary name="HistoryPage"><HistoryPage
              onOpen={(g) => open(g, g.id)}
              onPlay={() => setPage("play")}
            /></PageBoundary>
          </div>
        )}
        </Suspense>
      </main>
      {playerPicker && (
        <Suspense fallback={null}>
          <PlayerGames
            onClose={() => setPlayerPicker(false)}
            onOpen={(g) => {
              setPlayerPicker(false);
              openOnline(g);
            }}
          />
        </Suspense>
      )}
      {about && (
        <div className="modal-backdrop">
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close About"
              onClick={() => setAbout(false)}
            >
              <X size={20} />
            </button>
            <h2 id="about-title">About Aftermove</h2>
            <p>
              Chess analysis powered by Stockfish 19 (Lite, or the full network
              in Max mode). Stockfish.js by
              Nathan Rugg, Chess.com LLC and the Stockfish contributors.
            </p>
            <p>
              Aftermove pieces drawn for this app. Classic pieces by Cburnett,
              CC BY-SA 3.0, via react-chessboard.
              Interface icons by Lucide.
            </p>
            <p>
              Application and engine: GNU GPL v3 or later. Your games and
              analysis stay on this device. Online play sends only your
              username and moves to the Aftermove game server.
            </p>
            <p>
              3,600 training puzzles from the{" "}
              <a
                href="https://database.lichess.org/#puzzles"
                target="_blank"
                rel="noreferrer"
              >
                Lichess puzzle database
              </a>
              , released under CC0.
            </p>
            <a
              className="secondary full"
              href={import.meta.env.BASE_URL + "licenses/Aftermove-GPL-3.0.txt"}
              target="_blank"
              rel="noreferrer"
            >
              Read license
            </a>
            <a
              className="primary full"
              href={import.meta.env.BASE_URL + "source/aftermove-source.zip"}
              download
            >
              Download source code
            </a>
          </div>
        </div>
      )}
      {modal && (
        <div className="modal-backdrop">
          <div
            className="modal import-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-title"
          >
            <button
              className="modal-close icon-button"
              aria-label="Close import"
              onClick={() => setModal(false)}
            >
              <X size={20} />
            </button>
            <h2 id="import-title">Import game</h2>
            <div
              className="segmented import-tabs"
              role="tablist"
              aria-label="Import source"
            >
              {(
                [
                  ["pgn", "PGN / FEN"],
                  ["chess.com", "Chess.com"],
                  ["lichess", "Lichess"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={importTab === id}
                  className={importTab === id ? "active" : ""}
                  onClick={() => {
                    setImportTab(id);
                    setError("");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {importTab !== "pgn" ? (
              <>
                <OnlineImport site={importTab} onOpen={openOnline} />
                {error && (
                  <p role="alert" className="error">
                    {error}
                  </p>
                )}
              </>
            ) : (
            <>
            <p>Paste a PGN game or a FEN position.</p>
            <textarea
              autoFocus
              aria-label="PGN or FEN"
              placeholder={
                '[White "You"]\n[Black "Your opponent"]\n\n1. e4 e5 2. Nf3 Nc6'
              }
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <label className="file-input">
              Or choose a .pgn file
              <input
                type="file"
                accept=".pgn,.txt"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setText(await file.text());
                }}
              />
            </label>
            {error && (
              <p role="alert" className="error">
                {error}
              </p>
            )}
            <button
              className="primary full"
              disabled={!text.trim()}
              onClick={() => load()}
            >
              Open game
            </button>
            <button className="secondary full" onClick={() => load(SAMPLE)}>
              Try Morphy’s Opera Game
            </button>
            </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
