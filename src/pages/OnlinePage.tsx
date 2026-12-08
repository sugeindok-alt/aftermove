import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import {
  ArrowRight,
  Check,
  Clock3,
  Flag,
  Globe,
  Handshake,
  Loader2,
  Repeat2,
  Swords,
  UserPlus,
  Users,
  X,
  Zap,
} from "lucide-react";
import { Board, type BoardTheme } from "../components/Board";
import { fxForMove } from "../components/boardFx";
import { OpeningName } from "../components/OpeningName";
import { MoveList } from "../components/MoveList";
import { DogAvatar } from "../components/DogCoach";
import { sound } from "../game/sound";
import { loadHistory } from "../game/history";
import type { GameData } from "../game/chess";
import {
  askRematch,
  cancelJoin,
  clearNotice,
  connect,
  createAccount,
  inviteUrl,
  logIn,
  joinInvite,
  leaveGame,
  send,
  sendEmote,
  stopWatching,
  useOnline,
  watchFriend,
  type OnlineState,
} from "../online/client";
import { Eye, EyeOff, Flame, Timer } from "lucide-react";
import type { ReactNode } from "react";
import { Leaderboard } from "../components/Leaderboard";
import { DeviceLink } from "../components/AccountSync";
import { Copy, Link2, Share2 } from "lucide-react";
import { celebrate } from "../components/confetti";
import { PlayerAvatar, RANKS, RankPiece, rankFor } from "../online/rank";
import { gameOutcome, record } from "../game/history";
import { navigate, openTab } from "../router";
import {
  EMOTES,
  EMOTE_TEXT,
  NAME_RULE,
  type Color,
  type GameState,
  type PublicUser,
  type TimeControl,
} from "../online/protocol";

const EMOTE_SHOW_MS = 3200;
const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return ms < 10000 && ms > 0
    ? `0:${(ms / 1000).toFixed(1).padStart(4, "0")}`
    : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function OnlinePage({
  theme,
  muted,
  visible,
  onReview,
  joinCode,
  onJoinHandled,
}: {
  theme: BoardTheme;
  muted: boolean;
  visible: boolean;
  onReview: (data: GameData, id?: string) => void;
  /** An invite code from the address bar (#/online/join/CODE). */
  joinCode?: string;
  onJoinHandled?: () => void;
}) {
  const online = useOnline();
  useEffect(() => {
    if (visible) connect();
  }, [visible]);
  useEffect(() => {
    if (!joinCode) return;
    joinInvite(joinCode);
    onJoinHandled?.();
  }, [joinCode]);
  useEffect(() => {
    if (!online.notice) return;
    const t = setTimeout(clearNotice, 4000);
    return () => clearTimeout(t);
  }, [online.notice]);
  const notice = online.notice && (
    <div className={`online-notice ${online.notice.error ? "error" : ""}`} role="status">
      {online.notice.text}
    </div>
  );
  if (online.status === "idle" || (online.status === "connecting" && !online.me && !online.needName))
    return (
      <div className="online-page">
        <div className="online-empty">
          <Loader2 className="spin" size={22} /> Connecting to the game server…
        </div>
      </div>
    );
  if (online.status === "offline" && !online.me)
    return (
      <div className="online-page">
        <div className="online-empty">
          <DogAvatar mood="sad" />
          <div>
            <h2>Can't reach the game server</h2>
            <p>
              Online play needs the Aftermove server running. Locally that's <code>npm run dev</code> (it starts
              both). Retrying automatically…
            </p>
            <button className="secondary" onClick={() => connect()}>
              Try again now
            </button>
          </div>
        </div>
      </div>
    );
  if (online.needName)
    return (
      <>
        {notice}
        <PickName error={online.nameError} state={online} />
      </>
    );
  if (online.game)
    return (
      <>
        {notice}
        <OnlineGame state={online} game={online.game} theme={theme} muted={muted} onReview={onReview} />
      </>
    );
  return (
    <>
      {notice}
      <Lobby state={online} />
    </>
  );
}

function PickName({ error, state }: { error?: string; state: OnlineState }) {
  const host = state.joining?.from;
  const [tab, setTab] = useState<"signup" | "login">("signup");
  const [name, setName] = useState(""),
    [password, setPassword] = useState(""),
    [show, setShow] = useState(false);
  const validName = NAME_RULE.test(name.trim());
  const validPassword = password.length >= 6;
  const busy = !!state.login?.busy && !state.login?.error;
  const signup = tab === "signup";
  return (
    <div className="online-page">
      <form
        className="online-card pick-name"
        onSubmit={(e) => {
          e.preventDefault();
          if (!validName || !validPassword) return;
          if (signup) createAccount(name, password);
          else logIn(name, password);
        }}
      >
        {host && state.joining?.time && (
          <div className="invite-banner">
            <Swords size={18} />
            <span>
              <b>{host.name}</b> ({host.rating}) invited you to a {state.joining.time.replace("+", " + ")} game
            </span>
          </div>
        )}
        <DogAvatar mood="happy" />
        <div className="segmented auth-tabs" role="tablist" aria-label="Account">
          <button
            type="button"
            role="tab"
            aria-selected={signup}
            className={signup ? "active" : ""}
            onClick={() => setTab("signup")}
          >
            Create account
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!signup}
            className={!signup ? "active" : ""}
            onClick={() => setTab("login")}
          >
            Log in
          </button>
        </div>
        <h2>{signup ? (host ? "Create an account to start playing" : "Create your account") : "Welcome back"}</h2>
        <p>
          {signup
            ? "Pick a username friends can find you by, and a password to log in on any device. No email needed."
            : "Log in with your username and password."}
        </p>
        {signup && !host && (
          <div className="rank-ladder" aria-label="Ranks from Pawn to King">
            {RANKS.map((r) => (
              <span key={r.name} title={`${r.name} · ${r.from}+`}>
                <RankPiece rating={r.from} size={30} />
                <small>{r.name}</small>
              </span>
            ))}
          </div>
        )}
        <input
          autoFocus
          aria-label="Username"
          placeholder={signup ? "e.g. KnightRider" : "Username"}
          maxLength={16}
          autoComplete="username"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="password-field">
          <input
            aria-label="Password"
            type={show ? "text" : "password"}
            placeholder={signup ? "Password (at least 6 characters)" : "Password"}
            autoComplete={signup ? "new-password" : "current-password"}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            className="icon-button"
            aria-label={show ? "Hide password" : "Show password"}
            onClick={() => setShow(!show)}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        {signup ? (
          <small className={error ? "error-text" : "subtle"}>
            {error || "Username: 3–16 letters, numbers, - or _"}
          </small>
        ) : (
          state.login?.error && <small className="error-text">{state.login.error}</small>
        )}
        <button className="primary full" disabled={!validName || !validPassword || busy}>
          {busy ? <Loader2 className="spin" size={17} /> : null}
          {signup ? "Create account" : "Log in"} <ArrowRight size={17} />
        </button>
        <small className="subtle">
          Your games, puzzles and progress are backed up to your account.
        </small>
      </form>
      {!host && (
        <section className="online-card pick-name-code">
          <DeviceLink mode="claim" state={state} />
        </section>
      )}
    </div>
  );
}
const TIME_GROUPS: { label: string; icon: ReactNode; blurb: string; times: TimeControl[] }[] = [
  { label: "Bullet", icon: <Zap size={18} />, blurb: "No time to think", times: ["1+0"] },
  { label: "Blitz", icon: <Flame size={18} />, blurb: "Fast and furious", times: ["3+2", "5+0"] },
  { label: "Rapid", icon: <Timer size={18} />, blurb: "Room to calculate", times: ["10+0", "15+10"] },
];
const SEARCH_TIPS = [
  "Tip: control the centre early.",
  "Tip: castle before your king gets nervous.",
  "Tip: before every move, check checks, captures and threats.",
  "Tip: in bullet, a fast okay move beats a slow great one.",
  "Any second now.",
];

function Lobby({ state }: { state: OnlineState }) {
  const [time, setTime] = useState<TimeControl>("5+0"),
    [friendName, setFriendName] = useState(""),
    [challengeColor, setChallengeColor] = useState<Color | "random">("random");
  const { lists, challenges, seeking, lobby, me } = state;
  const [, rerender] = useState(0);
  useEffect(() => {
    const bump = () => rerender((n) => n + 1);
    window.addEventListener("aftermove-history", bump);
    return () => window.removeEventListener("aftermove-history", bump);
  }, []);
  const history = loadHistory().filter((g) => g.online);
  const rec = record((g) => !!g.online, history);
  const rank = rankFor(me?.rating ?? 1200);
  const waitingTotal = Object.values(lobby.seeking).reduce((a, b) => a + (b ?? 0), 0);
  const onlineFriends = lists.friends.filter((f) => f.online);
  return (
    <div className="online-page lobby lobby2">
      {state.joining && (
        <section className="online-card joining-card">
          <Loader2 className="spin" size={20} />
          <div>
            <strong>
              {state.joining.from ? `Joining ${state.joining.from.name}'s game…` : "Opening invite link…"}
            </strong>
            {state.joining.from && (
              <small>
                {state.joining.time?.replace("+", " + ")} · if it doesn't start, they may be busy. Try again in a
                moment.
              </small>
            )}
          </div>
          {state.joining.from && (
            <button className="secondary" onClick={() => send({ t: "invite.join", code: state.joining!.code })}>
              Try again
            </button>
          )}
          <button className="icon-button" aria-label="Close" onClick={cancelJoin}>
            <X size={16} />
          </button>
        </section>
      )}

      {me && (
        <section className="ol-hero">
          <div className="ol-me">
            <PlayerAvatar name={me.name} size={72} />
            <div className="ol-me-text">
              <span className="ol-rank">
                <RankPiece rating={me.rating} size={22} /> {rank.name}
              </span>
              <h2>{me.name}</h2>
              <div className="ol-record">
                <span className="win">
                  <b>{rec.win}</b> W
                </span>
                <span>
                  <b>{rec.draw}</b> D
                </span>
                <span className="loss">
                  <b>{rec.loss}</b> L
                </span>
                {state.status !== "online" && <span className="error-text">Reconnecting…</span>}
              </div>
            </div>
          </div>
          <div className="ol-rating">
            <small>Rating</small>
            <strong>{me.rating}</strong>
            <div className="ol-progress" aria-label={`Progress to ${rank.next?.name ?? "the top"}`}>
              <i style={{ width: `${Math.round(rank.progress * 100)}%` }} />
            </div>
            <small>
              {rank.next ? `${rank.toNext} to ${rank.next.name}` : "Top rank. Respect."}
            </small>
          </div>
          <div className="ol-live">
            <span className="ol-live-row">
              <i className="ol-pulse" /> <b>{lobby.online}</b> online now
            </span>
            <span className="ol-live-row">
              <Swords size={15} /> <b>{waitingTotal}</b> looking for a game
            </span>
            <span className="ol-live-row">
              <Users size={15} /> <b>{onlineFriends.length}</b> friends online
            </span>
          </div>
        </section>
      )}

      <section className="online-card quick-play ol-quick">
        <div className="online-card-head">
          <h2>
            <Zap size={20} /> Quick play
          </h2>
          <span className="online-count">Rated · matched by rating</span>
        </div>
        <div className="ol-groups">
          {TIME_GROUPS.map((g) => (
            <div key={g.label} className="ol-group">
              <div className="ol-group-head">
                <span className="ol-group-icon">{g.icon}</span>
                <strong>{g.label}</strong>
                <small>{g.blurb}</small>
              </div>
              <div className="ol-group-times">
                {g.times.map((t) => (
                  <button
                    key={t}
                    className={`ol-time ${time === t ? "active" : ""}`}
                    aria-pressed={time === t}
                    disabled={!!seeking}
                    onClick={() => setTime(t)}
                  >
                    <strong>{t.replace("+", " + ")}</strong>
                    <small>
                      {lobby.seeking[t] ? (
                        <>
                          <i className="ol-pulse small" /> {lobby.seeking[t]} waiting
                        </>
                      ) : (
                        `${parseInt(t)} min${t.endsWith("+0") ? "" : ` + ${t.split("+")[1]}s`}`
                      )}
                    </small>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {seeking ? (
          <Searching time={seeking} />
        ) : (
          <button className="primary full big-play ol-play" onClick={() => send({ t: "seek", time })}>
            <Swords size={20} /> Find a {time.replace("+", " + ")} game
          </button>
        )}
      </section>

      <section className="online-card friends-card">
        <div className="online-card-head">
          <h2>
            <Users size={19} /> Friends
          </h2>
          <span className="online-count">
            <i className="status-dot" /> {onlineFriends.length} online
          </span>
        </div>
        <InviteLink state={state} time={time} color={challengeColor} />
        <form
          className="add-friend"
          onSubmit={(e) => {
            e.preventDefault();
            if (!friendName.trim()) return;
            send({ t: "friend.add", name: friendName.trim() });
            setFriendName("");
          }}
        >
          <input
            aria-label="Friend's username"
            placeholder="Add friend by username"
            maxLength={16}
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
          />
          <button className="secondary" disabled={!friendName.trim()}>
            <UserPlus size={16} /> Add
          </button>
        </form>

        {challenges.incoming.map((c) => (
          <div key={c.id} className="challenge-card incoming">
            <PlayerAvatar name={c.from.name} size={38} />
            <div>
              <strong>{c.from.name} challenges you!</strong>
              <small>
                {c.time.replace("+", " + ")} ·{" "}
                {c.color === "random" ? "random colours" : `you play ${c.color === "w" ? "Black" : "White"}`}
              </small>
            </div>
            <button className="primary" onClick={() => send({ t: "challenge.accept", id: c.id })}>
              <Check size={16} /> Accept
            </button>
            <button
              className="icon-button"
              aria-label="Decline challenge"
              onClick={() => send({ t: "challenge.decline", id: c.id })}
            >
              <X size={16} />
            </button>
          </div>
        ))}
        {challenges.outgoing.map((c) => (
          <div key={c.id} className="challenge-card">
            <Loader2 className="spin" size={16} />
            <div>
              <strong>Waiting for {c.to.name}…</strong>
              <small>{c.time.replace("+", " + ")} challenge</small>
            </div>
            <button className="secondary" onClick={() => send({ t: "challenge.cancel", id: c.id })}>
              Cancel
            </button>
          </div>
        ))}
        {lists.incoming.length > 0 && (
          <div className="friend-group">
            <small className="friend-group-title">Friend requests</small>
            {lists.incoming.map((u) => (
              <div key={u.id} className="friend-row">
                <FriendIdentity u={u} />
                <button className="primary" onClick={() => send({ t: "friend.accept", id: u.id })}>
                  Accept
                </button>
                <button
                  className="icon-button"
                  aria-label={`Decline ${u.name}`}
                  onClick={() => send({ t: "friend.decline", id: u.id })}
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="friend-group">
          {lists.friends.length > 0 && (
            <div className="challenge-options">
              <small>Challenge as</small>
              {(["w", "random", "b"] as const).map((c) => (
                <button
                  key={c}
                  className={challengeColor === c ? "active" : ""}
                  aria-pressed={challengeColor === c}
                  onClick={() => setChallengeColor(c)}
                  title={c === "w" ? "White" : c === "b" ? "Black" : "Random"}
                >
                  {c === "w" ? "♔" : c === "b" ? "♚" : "◐"}
                </button>
              ))}
              <small>· {time.replace("+", " + ")}</small>
            </div>
          )}
          {lists.friends.map((u) => {
            const pending = challenges.outgoing.some((c) => c.to.id === u.id);
            return (
              <div key={u.id} className={`friend-row ${u.online ? "is-online" : ""}`}>
                <FriendIdentity u={u} />
                {u.playing ? (
                  <button className="secondary ol-watch" onClick={() => watchFriend(u.id)}>
                    <Eye size={15} /> Watch
                  </button>
                ) : (
                  <button
                    className={u.online && !pending ? "primary" : "secondary"}
                    disabled={!u.online || pending}
                    title={!u.online ? "Offline" : undefined}
                    onClick={() => send({ t: "challenge", to: u.id, time, color: challengeColor })}
                  >
                    <Swords size={15} /> {pending ? "Sent" : "Challenge"}
                  </button>
                )}
                <details className="friend-more">
                  <summary className="icon-button" aria-label={`More for ${u.name}`}>
                    ⋯
                  </summary>
                  <button className="text-button" onClick={() => send({ t: "friend.remove", id: u.id })}>
                    Remove friend
                  </button>
                </details>
              </div>
            );
          })}
          {lists.outgoing.map((u) => (
            <div key={u.id} className="friend-row pending">
              <FriendIdentity u={u} />
              <small>Request sent</small>
              <button
                className="icon-button"
                aria-label={`Cancel request to ${u.name}`}
                onClick={() => send({ t: "friend.remove", id: u.id })}
              >
                <X size={16} />
              </button>
            </div>
          ))}
          {!lists.friends.length && !lists.outgoing.length && !lists.incoming.length && (
            <div className="friend-empty">
              <DogAvatar mood="happy" />
              <p>
                No friends yet. Send an invite link, or tell them your username: <b>{me?.name}</b>
              </p>
            </div>
          )}
        </div>
      </section>

      <Leaderboard state={state} />

      <section className="online-card ol-recent">
        <div className="online-card-head">
          <h2>
            <Clock3 size={19} /> Recent games
          </h2>
          {history.length > 0 && <span className="online-count">{history.length} played</span>}
        </div>
        {history.length ? (
          <div className="ol-games">
            {history.slice(0, 6).map((g) => {
              const o = gameOutcome(g);
              return (
                <div key={g.id} className={`ol-game ${o ?? ""}`}>
                  <PlayerAvatar name={g.online!.opponent} size={34} />
                  <div>
                    <strong>
                      {g.online!.opponent}
                      {g.online!.rating ? <small> {g.online!.rating}</small> : null}
                    </strong>
                    <small>
                      {g.reason} · {g.headers?.Event?.replace("Aftermove online ", "") ?? ""}
                    </small>
                  </div>
                  <span className="ol-game-result">{o === "win" ? "Win" : o === "loss" ? "Loss" : "Draw"}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="subtle">Your online games show up here. Every one gets a full review afterwards.</p>
        )}
      </section>
    </div>
  );
}

/** The matchmaking radar: elapsed time, a rotating tip, and a way out. */
function Searching({ time }: { time: TimeControl }) {
  const [since] = useState(() => Date.now());
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const secs = Math.floor((now - since) / 1000);
  return (
    <div className="ol-search">
      <div className="ol-radar" aria-hidden="true">
        <i />
        <i />
        <i />
        <span>{TIME_GROUPS.find((g) => g.times.includes(time))?.icon}</span>
      </div>
      <div className="ol-search-text">
        <strong>Looking for an opponent · {time.replace("+", " + ")}</strong>
        <small>
          {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")} ·{" "}
          {SEARCH_TIPS[Math.floor(secs / 6) % SEARCH_TIPS.length]}
        </small>
        <div className="ol-search-actions">
          <button className="secondary" onClick={() => send({ t: "seek.cancel" })}>
            Cancel
          </button>
          {secs > 15 && (
            <button
              className="text-button"
              onClick={() => {
                send({ t: "seek.cancel" });
                navigate("play");
                openTab("computer");
              }}
            >
              Nobody around? Play a bot instead
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** A link anyone can open to play you right away — no usernames to swap. */
function InviteLink({ state, time, color }: { state: OnlineState; time: TimeControl; color: Color | "random" }) {
  const [copied, setCopied] = useState(false);
  const invite = state.invite;
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  if (!invite)
    return (
      <button
        className="primary full invite-create"
        onClick={() => send({ t: "invite.create", time, color })}
      >
        <Link2 size={17} /> Invite a friend with a link · {time.replace("+", " + ")}
      </button>
    );
  const url = inviteUrl(invite.code);
  const canShare = typeof navigator !== "undefined" && !!navigator.share;
  return (
    <div className="invite-box">
      <div className="invite-box-head">
        <Loader2 className="spin" size={16} />
        <span>
          <strong>Waiting for your friend</strong>
          <small>
            {invite.time.replace("+", " + ")} · the game starts when they open the link. Stay on this site.
          </small>
        </span>
      </div>
      <div className="invite-url">
        <input readOnly aria-label="Invite link" value={url} onFocus={(e) => e.currentTarget.select()} />
        <button
          className="secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            } catch {
              /* The field is selectable as a fallback. */
            }
          }}
        >
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}
        </button>
        {canShare && (
          <button
            className="secondary"
            aria-label="Share invite link"
            onClick={() =>
              navigator.share({ title: "Play me on Aftermove", text: `Play me at chess (${invite.time})!`, url }).catch(() => {})
            }
          >
            <Share2 size={16} />
          </button>
        )}
      </div>
      <button className="text-button" onClick={() => send({ t: "invite.cancel" })}>
        Cancel link
      </button>
    </div>
  );
}

function FriendIdentity({ u }: { u: PublicUser }) {
  return (
    <div className="friend-identity">
      <PlayerAvatar name={u.name} size={40} status={u.playing ? "playing" : u.online ? "online" : "offline"} />
      <div>
        <strong>{u.name}</strong>
        <small>
          <RankPiece rating={u.rating} size={14} /> {u.rating} ·{" "}
          {u.playing ? "in a game" : u.online ? "online" : "offline"}
        </small>
      </div>
    </div>
  );
}

function OnlineGame({
  state,
  game,
  theme,
  muted,
  onReview,
}: {
  state: OnlineState;
  game: GameState & { receivedAt: number };
  theme: BoardTheme;
  muted: boolean;
  onReview: (data: GameData, id?: string) => void;
}) {
  const you = game.you,
    over = !!game.result,
    watching = !!game.spectating;
  // Re-render while a reaction bubble is showing so it disappears on time.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!state.emotes.length) return;
    const t = setTimeout(() => setTick((n) => n + 1), EMOTE_SHOW_MS + 50);
    return () => clearTimeout(t);
  }, [state.emotes]);
  const emoteFor = (c: Color) => {
    const e = state.emotes.filter((x) => x.color === c).at(-1);
    return e && Date.now() - e.at < EMOTE_SHOW_MS ? e : undefined;
  };
  const chess = useMemo(() => {
    const c = new Chess();
    game.moves.forEach((m) => c.move(m));
    return c;
  }, [game.moves]);
  const [ply, setPly] = useState(game.moves.length),
    [flipped, setFlipped] = useState(you === "b"),
    [confirmResign, setConfirmResign] = useState(false),
    [, setNow] = useState(0);
  // Optimistic move so the piece doesn't snap back while the server confirms.
  const [optimistic, setOptimistic] = useState<{ fen: string; ply: number }>();
  /** A move queued while the opponent thinks; played as soon as it's your turn. */
  const [queued, setQueued] = useState<{ from: string; to: string; promotion: string }>();
  useEffect(() => {
    if (!queued) return;
    if (game.result || watching) return setQueued(undefined);
    if (chess.turn() !== you || ply !== game.moves.length) return;
    const q = queued;
    setQueued(undefined);
    // Still legal after their reply? Then play it; otherwise drop it quietly.
    const legal = chess
      .moves({ verbose: true })
      .find((m) => m.from === q.from && m.to === q.to);
    if (legal) onMove(q.from, q.to, legal.promotion ? q.promotion : "");
  }, [game.moves.length, queued]);
  const prevMoves = useRef(game.moves.length);
  useEffect(() => {
    const n = game.moves.length;
    if (n > prevMoves.current) {
      setPly(n);
      const last = chess.history({ verbose: true }).at(-1);
      if (last && (watching || last.color !== you))
        sound(chess.isCheck() ? "check" : last.captured ? "capture" : "move", !muted);
    }
    prevMoves.current = n;
    setOptimistic(undefined);
  }, [game]);
  useEffect(() => {
    if (!over) return;
    sound("end", !muted);
    const r = game.result;
    if (!watching && r && r !== "*" && r !== "1/2-1/2" && (r === "1-0") === (you === "w")) celebrate();
  }, [over]);
  useEffect(() => setFlipped(you === "b"), [game.id]);
  useEffect(() => {
    if (over) return;
    const t = setInterval(() => setNow(performance.now()), 100);
    return () => clearInterval(t);
  }, [over]);
  const elapsed = performance.now() - game.receivedAt;
  const turn = chess.turn();
  const clock = (c: Color) =>
    game.clockRunning && c === turn && !over ? Math.max(0, game.clocks[c] - elapsed) : game.clocks[c];
  const shown = useMemo(() => {
    const c = new Chess();
    game.moves.slice(0, ply).forEach((m) => c.move(m));
    return c;
  }, [game.moves, ply]);
  const live = ply === game.moves.length;
  const lastMove = shown.history({ verbose: true }).at(-1);
  function onMove(from: string, to: string, promotion: string) {
    if (over || !live || turn !== you) return false;
    const test = new Chess(chess.fen());
    let move;
    try {
      move = test.move({ from, to, promotion });
    } catch {
      return false;
    }
    send({ t: "move", game: game.id, uci: from + to + (move.promotion || ""), ply: game.moves.length });
    setOptimistic({ fen: test.fen(), ply: game.moves.length + 1 });
    sound(test.isCheck() ? "check" : move.captured ? "capture" : "move", !muted);
    return true;
  }
  const opponent = you === "w" ? game.black : game.white;
  const player = (c: Color) => {
    const u = c === "w" ? game.white : game.black,
      ms = clock(c),
      emote = emoteFor(c);
    return (
      <div className="player-row ol-player">
        {emote && (
          <span className="ol-emote-bubble" key={emote.id}>
            {EMOTE_TEXT[emote.e]}
          </span>
        )}
        <PlayerAvatar
          name={u.name}
          size={36}
          status={watching || c === you || game.opponentConnected || over ? undefined : "offline"}
        />
        <div className="player-identity">
          <strong>
            {c === you && !watching ? `${u.name} (you)` : u.name}
            {!over && c === turn && <i className="turn-dot" aria-label="To move" />}
          </strong>
          <small>
            <RankPiece rating={u.rating} size={13} /> {u.rating}
            {game.ratingChange && (
              <b className={game.ratingChange[c] >= 0 ? "gain" : "loss"}>
                {" "}
                {game.ratingChange[c] >= 0 ? "+" : ""}
                {game.ratingChange[c]}
              </b>
            )}
            {!watching && c !== you && !game.opponentConnected && !over && " · disconnected"}
          </small>
        </div>
        <span className={`clock ${!over && c === turn && game.clockRunning ? "running" : ""} ${ms < 20000 ? "low" : ""}`}>
          <Clock3 size={14} />
          {fmt(ms)}
        </span>
      </div>
    );
  };
  const won =
    !watching && game.result && game.result !== "1/2-1/2" && game.result !== "*" && (game.result === "1-0") === (you === "w");
  const theyAskRematch = !watching && game.rematch === (you === "w" ? "b" : "w"),
    iAskedRematch = !watching && game.rematch === you;
  return (
    <div className="workspace play-workspace online-game">
      <section className="board-column">
        {state.reconnecting && !over && (
          <div className="ol-reconnecting" role="status">
            <Loader2 className="spin" size={15} /> Connection lost. Reconnecting… your game is held for 60 seconds.
          </div>
        )}
        {player(flipped ? "w" : "b")}
        <Board
          fen={optimistic && live ? optimistic.fen : shown.fen()}
          flipped={flipped}
          theme={theme}
          disabled={watching || over || !live || !!optimistic}
          premoveColor={!watching && !over && live ? you : undefined}
          premove={queued}
          onPremove={(from, to, promotion) => {
            setQueued({ from, to, promotion });
            return false;
          }}
          onPremoveCancel={() => setQueued(undefined)}
          last={lastMove ? { from: lastMove.from, to: lastMove.to } : undefined}
          fx={live ? fxForMove(shown, lastMove, `${game.id}:${game.moves.length}`) : undefined}
          onMove={onMove}
        />
        {player(flipped ? "b" : "w")}
        <div className="board-toolbar">
          <span className="subtle">
            {over
              ? game.reason
              : watching
                ? `${(turn === "w" ? game.white : game.black).name} to move`
                : game.firstMoveDeadline !== undefined && turn === you
                  ? `Make your first move · ${Math.ceil(Math.max(0, game.firstMoveDeadline - elapsed) / 1000)}s`
                  : turn === you
                    ? "Your move"
                    : `${opponent.name} is thinking…`}
          </span>
          {!!game.watchers && (
            <span className="ol-watchers" title="People watching">
              <Eye size={14} /> {game.watchers}
            </span>
          )}
          <button className="icon-button" title="Flip board" onClick={() => setFlipped(!flipped)}>
            <Repeat2 size={18} />
          </button>
        </div>
      </section>
      <aside className="side-panel">
        <div className="panel-heading">
          <h2>
            {watching ? <Eye size={18} /> : <Globe size={18} />}{" "}
            {watching ? "Watching" : over ? "Game over" : "Online game"}
          </h2>
          <p>
            {watching
              ? `${game.white.name} vs ${game.black.name} · ${game.time.replace("+", " + ")}`
              : `${game.time.replace("+", " + ")} · rated · vs ${opponent.name}`}
          </p>
        </div>
        {!watching && (
          <div className="ol-emote-bar" role="group" aria-label="Send a reaction">
            {EMOTES.map((e) => (
              <button key={e} onClick={() => sendEmote(game.id, e)}>
                {EMOTE_TEXT[e]}
              </button>
            ))}
          </div>
        )}
        {over && !watching && (
          <div className={`online-result ${won ? "won" : game.result === "1/2-1/2" ? "draw" : ""}`}>
            <DogAvatar mood={won ? "proud" : game.result === "1/2-1/2" || game.result === "*" ? "meh" : "sad"} />
            <div>
              <strong>
                {game.result === "*"
                  ? "Game aborted"
                  : game.result === "1/2-1/2"
                    ? "Draw"
                    : won
                      ? "You won!"
                      : `${opponent.name} won`}
              </strong>
              <small>
                {game.reason}
                {game.ratingChange &&
                  ` · ${game.ratingChange[you] >= 0 ? "+" : ""}${game.ratingChange[you]} rating`}
              </small>
            </div>
          </div>
        )}
        {over && watching && (
          <div className="online-result draw">
            <DogAvatar mood="happy" />
            <div>
              <strong>
                {game.result === "*"
                  ? "Game aborted"
                  : game.result === "1/2-1/2"
                    ? "Draw"
                    : `${(game.result === "1-0" ? game.white : game.black).name} won`}
              </strong>
              <small>{game.reason}</small>
            </div>
          </div>
        )}
        {theyAskRematch && (
          <div className="draw-offer" role="alert">
            <Swords size={18} />
            <span>{opponent.name} wants a rematch</span>
            <button className="primary" onClick={() => askRematch(game.id)}>
              Play
            </button>
          </div>
        )}
        {!watching && !over && game.drawOffer && game.drawOffer !== you && (
          <div className="draw-offer" role="alert">
            <Handshake size={18} />
            <span>{opponent.name} offers a draw</span>
            <button className="primary" onClick={() => send({ t: "draw.accept", game: game.id })}>
              Accept
            </button>
            <button className="secondary" onClick={() => send({ t: "draw.decline", game: game.id })}>
              Decline
            </button>
          </div>
        )}
        <div className="section-title">
          <span>Moves</span>
          <span>{Math.ceil(game.moves.length / 2)} played</span>
        </div>
        <OpeningName moves={game.moves} ply={ply} />
        <MoveList moves={game.moves} ply={ply} onSelect={setPly} />
        {watching ? (
          <div className="setup">
            <button className="secondary full" onClick={stopWatching}>
              <EyeOff size={16} /> Stop watching
            </button>
          </div>
        ) : !over ? (
          <div className="game-actions">
            <button
              disabled={game.drawOffer === you || !game.clockRunning}
              onClick={() => send({ t: "draw.offer", game: game.id })}
            >
              <Handshake size={16} />
              {game.drawOffer === you ? "Draw offered" : "Offer draw"}
            </button>
            {confirmResign ? (
              <>
                <button
                  className="danger"
                  onClick={() => {
                    send({ t: "resign", game: game.id });
                    setConfirmResign(false);
                  }}
                >
                  <Flag size={16} /> {game.clockRunning ? "Yes, resign" : "Yes, abort"}
                </button>
                <button onClick={() => setConfirmResign(false)}>Keep playing</button>
              </>
            ) : (
              <button onClick={() => setConfirmResign(true)}>
                <Flag size={16} /> {game.clockRunning ? "Resign" : "Abort"}
              </button>
            )}
          </div>
        ) : (
          <div className="setup">
            {game.result !== "*" && (
              <button
                className="primary full"
                onClick={() => {
                  const saved = loadHistory().find((h) => h.id === "online:" + game.id);
                  if (saved) onReview(saved, saved.id);
                }}
              >
                Review game <ArrowRight size={18} />
              </button>
            )}
            {game.result !== "*" && (
              <button
                className={`${theyAskRematch ? "primary" : "secondary"} full`}
                disabled={iAskedRematch}
                onClick={() => askRematch(game.id)}
              >
                <Swords size={16} />{" "}
                {theyAskRematch ? "Accept rematch" : iAskedRematch ? `Waiting for ${opponent.name}…` : "Rematch"}
              </button>
            )}
            <div className="ol-next-row">
              <button
                className="secondary"
                onClick={() => {
                  leaveGame();
                  send({ t: "seek", time: game.time });
                }}
              >
                <Zap size={16} /> New opponent
              </button>
              <button className="secondary" onClick={leaveGame}>
                Lobby
              </button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
