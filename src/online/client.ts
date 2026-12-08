/* Browser side of online play: one WebSocket to the game server, kept in a
   small store that React reads with useSyncExternalStore. */
import { useSyncExternalStore } from "react";
import type {
  Challenge,
  ClientMessage,
  Color,
  Emote,
  FriendLists,
  GameState,
  Invite,
  InviteInfo,
  Leaderboard,
  PublicUser,
  ServerMessage,
  TimeControl,
} from "./protocol";
import { syncNow } from "../sync/sync";
import { saveGame, loadHistory, type SavedGame } from "../game/history";
import { queueGameReview } from "../review/background";
import { START } from "../game/chess";
import { logActivity } from "../train/daily";
import { refreshPlan } from "../plan/plan";

export type OnlineState = {
  status: "idle" | "connecting" | "online" | "offline";
  needName: boolean;
  nameError?: string;
  me?: PublicUser;
  lists: FriendLists;
  challenges: { incoming: Challenge[]; outgoing: Challenge[] };
  seeking: TimeControl | null;
  /** My open invite link. */
  invite: Invite | null;
  /** An invite link this browser opened, while it's being joined. */
  joining?: InviteInfo;
  /** The current or last game, with the local time the state arrived. */
  game?: GameState & { receivedAt: number };
  lobby: { online: number; seeking: Partial<Record<TimeControl, number>> };
  notice?: { text: string; error: boolean; at: number };
  leaderboard?: Leaderboard & { at: number };
  /** A code this device made so another device can sign in. */
  link?: { code: string; expires: number };
  /** Signing in on this device with a code from another one. */
  linking?: { error?: string; busy: boolean };
  /** Recent reactions in the current game. */
  emotes: { id: number; color: Color; e: Emote; at: number }[];
  /** The connection dropped while a game was running. */
  reconnecting: boolean;
  /** This account can log in with a password from any device. */
  hasPassword?: boolean;
  /** Logging in with username + password. */
  login?: { busy: boolean; error?: string };
};
const KEY = "aftermove.online.v1";
const empty: OnlineState = {
  status: "idle",
  needName: false,
  lists: { friends: [], incoming: [], outgoing: [] },
  challenges: { incoming: [], outgoing: [] },
  seeking: null,
  invite: null,
  lobby: { online: 0, seeking: {} },
  emotes: [],
  reconnecting: false,
};
const inGame = () => !!state.game && !state.game.result && !state.game.spectating;
let state = empty;
const listeners = new Set<() => void>();
function set(patch: Partial<OnlineState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const useOnline = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
export const onlineState = () => state;

function token() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}").token as string | undefined;
  } catch {
    return undefined;
  }
}
export const hasAccount = () => !!token();

let socket: WebSocket | undefined,
  retry = 0,
  retryTimer: ReturnType<typeof setTimeout> | undefined,
  wanted = false;
const queue: ClientMessage[] = [];

/** Connect (idempotent). Reconnects with backoff until `disconnect()`. */
export function connect() {
  wanted = true;
  if (socket && socket.readyState <= WebSocket.OPEN) return;
  clearTimeout(retryTimer);
  set({ status: state.status === "online" ? "online" : "connecting" });
  const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${import.meta.env.BASE_URL}ws`;
  const ws = new WebSocket(url);
  socket = ws;
  ws.onopen = () => {
    retry = 0;
    if (pendingClaim) {
      ws.send(JSON.stringify({ t: "link.claim", code: pendingClaim } satisfies ClientMessage));
      return;
    }
    ws.send(JSON.stringify({ t: "hello", token: token() } satisfies ClientMessage));
    if (state.joining) ws.send(JSON.stringify({ t: "invite.peek", code: state.joining.code } satisfies ClientMessage));
  };
  ws.onmessage = (e) => {
    try {
      receive(JSON.parse(String(e.data)) as ServerMessage);
    } catch {
      /* Ignore malformed data. */
    }
  };
  ws.onclose = () => {
    if (socket !== ws) return;
    socket = undefined;
    set({ status: "offline", reconnecting: inGame() });
    if (!wanted) return;
    retry++;
    // Mid-game every second counts (the server waits 60 s): retry fast.
    retryTimer = setTimeout(connect, inGame() ? Math.min(2000, 300 * retry) : Math.min(10000, 500 * 2 ** retry));
  };
}
/** Back online or back in the tab: reconnect right away instead of waiting out the backoff. */
function reconnectNow() {
  if (!wanted || (socket && socket.readyState <= WebSocket.OPEN)) return;
  clearTimeout(retryTimer);
  retry = 0;
  connect();
}
if (typeof window !== "undefined") {
  window.addEventListener("online", reconnectNow);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") reconnectNow();
  });
}
let pendingClaim: string | undefined;
export function disconnect() {
  wanted = false;
  clearTimeout(retryTimer);
  socket?.close();
}
export function send(m: ClientMessage) {
  if (socket?.readyState === WebSocket.OPEN && state.status === "online") socket.send(JSON.stringify(m));
  else if ((m.t === "register" || m.t === "login") && socket?.readyState === WebSocket.OPEN)
    socket.send(JSON.stringify(m));
  else {
    queue.push(m);
    connect();
  }
}
setInterval(() => {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ t: "ping" }));
}, 25000);

function receive(m: ServerMessage) {
  switch (m.t) {
    case "need-name":
      return set({ status: "online", needName: true, nameError: m.reason, me: undefined });
    case "welcome":
      try {
        localStorage.setItem(KEY, JSON.stringify({ token: m.token }));
      } catch {
        /* The account still works for this visit. */
      }
      set({
        status: "online",
        needName: false,
        nameError: undefined,
        me: m.me,
        reconnecting: false,
        hasPassword: !!m.hasPassword,
        login: undefined,
      });
      void refreshPlan();
      if (pendingClaim) {
        // Signed in on this device with a code: pull the account's progress,
        // then reload so every page shows it.
        pendingClaim = undefined;
        set({ linking: { busy: true } });
        void syncNow().finally(() => location.reload());
        return;
      }
      queue.splice(0).forEach((q) => socket?.send(JSON.stringify(q)));
      if (state.joining?.from) socket?.send(JSON.stringify({ t: "invite.join", code: state.joining.code }));
      return;
    case "friends":
      return set({ lists: { friends: m.friends, incoming: m.incoming, outgoing: m.outgoing } });
    case "challenges":
      return set({ challenges: { incoming: m.incoming, outgoing: m.outgoing } });
    case "seeking":
      return set({ seeking: m.time });
    case "invite":
      return set({ invite: m.invite });
    case "invite.info":
      if (state.joining?.code !== m.info.code) return;
      if (!m.info.from)
        return set({
          joining: undefined,
          notice: { text: "That invite link has expired. Ask your friend for a new one.", error: true, at: Date.now() },
        });
      set({ joining: m.info });
      if (state.me) send({ t: "invite.join", code: m.info.code });
      return;
    case "lobby":
      return set({ lobby: { online: m.online, seeking: m.seeking } });
    case "game": {
      const fresh = state.game?.id !== m.game.id;
      if (m.game.spectating) {
        set({ game: { ...m.game, receivedAt: performance.now() }, emotes: fresh ? [] : state.emotes });
        return;
      }
      const me = m.game.you === "w" ? m.game.white : m.game.black;
      set({
        game: { ...m.game, receivedAt: performance.now() },
        me: { ...me, online: true },
        joining: undefined,
        emotes: fresh ? [] : state.emotes,
      });
      if (m.game.result) saveFinished(m.game);
      return;
    }
    case "emote":
      if (m.game !== state.game?.id) return;
      return set({ emotes: [...state.emotes.slice(-5), { id: Math.random(), color: m.color, e: m.e, at: Date.now() }] });
    case "leaderboard":
      return set({ leaderboard: { ...m.board, at: Date.now() } });
    case "link":
      return set({ link: { code: m.code, expires: m.expires } });
    case "login.failed":
      return set({ login: { busy: false, error: m.message } });
    case "account":
      return set({ hasPassword: m.hasPassword });
    case "link.failed":
      pendingClaim = undefined;
      // Back to the account this device had (if any).
      socket?.send(JSON.stringify({ t: "hello", token: token() } satisfies ClientMessage));
      return set({ linking: { busy: false, error: m.message } });
    case "notice":
    case "error":
      return set({ notice: { text: m.message, error: m.t === "error", at: Date.now() } });
  }
}

/** Finished games go into History and get the usual background review. */
function saveFinished(g: GameState) {
  if (g.result === "*" || !g.moves.length) return;
  const id = "online:" + g.id;
  if (loadHistory().some((h) => h.id === id)) return;
  const opp = g.you === "w" ? g.black : g.white;
  const record: SavedGame = {
    id,
    initialFen: START,
    moves: g.moves,
    headers: {
      White: g.you === "w" ? "You" : g.white.name,
      Black: g.you === "b" ? "You" : g.black.name,
      Result: g.result!,
      Event: `Aftermove online ${g.time}`,
    },
    date: new Date().toISOString(),
    opponent: `${opp.name} · ${opp.rating}`,
    result: g.result!,
    reason: g.reason || "",
    humanColor: g.you,
    online: { opponent: opp.name, rating: opp.rating },
  };
  try {
    saveGame(record);
    logActivity("game");
    queueGameReview(record);
  } catch {
    /* Storage full: the server still has the result. */
  }
}
export const leaveGame = () => set({ game: undefined });

/** Open someone's invite link: look it up, then join once we have a name. */
export function joinInvite(code: string) {
  if (state.joining?.code === code) return;
  set({ joining: { code } });
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ t: "invite.peek", code }));
  else connect();
}
export const cancelJoin = () => set({ joining: undefined });
/** The link a friend opens to play you. */
export const inviteUrl = (code: string) =>
  `${location.origin}${location.pathname}#/online/join/${code}`;
export const clearNotice = () => set({ notice: undefined });

/* ——— leaderboard, devices, watching, reactions ——— */
export const requestLeaderboard = () => send({ t: "leaderboard" });
export const createLinkCode = () => send({ t: "link.create" });
export const clearLinkCode = () => set({ link: undefined });
/** Sign this device into the account a code came from. */
export function claimLinkCode(code: string) {
  const clean = code.replace(/[^a-z0-9]/gi, "").toUpperCase();
  if (clean.length !== 6) return set({ linking: { busy: false, error: "Codes are 6 letters and numbers." } });
  pendingClaim = clean;
  set({ linking: { busy: true } });
  wanted = true;
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ t: "link.claim", code: clean }));
  else connect();
}
/* ——— username + password ——— */
export function logIn(name: string, password: string) {
  set({ login: { busy: true } });
  wanted = true;
  send({ t: "login", name: name.trim(), password });
}
export function createAccount(name: string, password: string) {
  send({ t: "register", name: name.trim(), password });
}
export const setPassword = (password: string, current?: string) =>
  send({ t: "password.set", password, current });
/** Sign this device out. Games and progress saved on the device stay. */
export function logOut() {
  send({ t: "logout" });
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* Nothing stored. */
  }
  set({ me: undefined, needName: true, hasPassword: undefined, link: undefined, seeking: null, invite: null, game: undefined });
  void refreshPlan();
}
export const watchFriend = (userId: string) => send({ t: "watch", user: userId });
export function stopWatching() {
  send({ t: "unwatch" });
  set({ game: undefined, emotes: [] });
}
export const sendEmote = (game: string, e: Emote) => send({ t: "emote", game, e });
export const askRematch = (game: string) => send({ t: "rematch", game });
// Signed-in players connect at startup so friends see them and challenges arrive.
if (typeof window !== "undefined" && hasAccount()) connect();
