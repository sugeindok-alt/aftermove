/* Messages between the browser and the Aftermove game server (server/).
   Shared by both sides so they can't drift apart. */

export const TIME_CONTROLS = ["1+0", "3+2", "5+0", "10+0", "15+10"] as const;
export type TimeControl = (typeof TIME_CONTROLS)[number];
export const isTimeControl = (v: unknown): v is TimeControl =>
  typeof v === "string" && (TIME_CONTROLS as readonly string[]).includes(v);
export const parseTime = (t: TimeControl) => {
  const [m, s] = t.split("+").map(Number);
  return { initial: m * 60000, increment: s * 1000 };
};

export const NAME_RULE = /^[A-Za-z0-9_-]{3,16}$/;
export type Color = "w" | "b";

export type PublicUser = {
  id: string;
  name: string;
  rating: number;
  online: boolean;
  playing: boolean;
};
export type FriendLists = {
  friends: PublicUser[];
  incoming: PublicUser[];
  outgoing: PublicUser[];
};
export type Challenge = {
  id: string;
  from: PublicUser;
  to: PublicUser;
  time: TimeControl;
  color: Color | "random";
  expires: number;
};
/** A shareable link anyone can open to play you. */
export type Invite = {
  code: string;
  time: TimeControl;
  color: Color | "random";
  expires: number;
};
export type InviteInfo = {
  code: string;
  /** Missing when the link is unknown or expired. */
  from?: PublicUser;
  time?: TimeControl;
  color?: Color | "random";
};
export const INVITE_CODE = /^[a-z0-9]{8}$/;

export type GameState = {
  id: string;
  white: PublicUser;
  black: PublicUser;
  time: TimeControl;
  /** SAN moves from the start position. */
  moves: string[];
  /** Remaining time when this message was sent (ms). */
  clocks: { w: number; b: number };
  /** Clocks start after each side's first move. */
  clockRunning: boolean;
  you: Color;
  drawOffer?: Color;
  opponentConnected: boolean;
  result?: string;
  reason?: string;
  ratingChange?: { w: number; b: number };
  /** Ms left to make the first move before the game is aborted. */
  firstMoveDeadline?: number;
  /** You are watching, not playing (`you` is then the side shown at the bottom). */
  spectating?: boolean;
  /** People watching this game. */
  watchers?: number;
  /** After the game: who asked for a rematch. */
  rematch?: Color;
};

/** Quick reactions; free-text chat is deliberately not offered. */
export const EMOTES = ["hi", "nice", "oops", "wow", "gg", "thanks", "haha", "good-luck"] as const;
export type Emote = (typeof EMOTES)[number];
export const EMOTE_TEXT: Record<Emote, string> = {
  hi: "Hi!",
  nice: "Nice move",
  oops: "Oops",
  wow: "Wow",
  gg: "Good game",
  thanks: "Thanks",
  haha: "Haha",
  "good-luck": "Good luck",
};

export type LeaderRow = PublicUser & { games: number; rank: number; weekGain?: number };
export type Leaderboard = {
  top: LeaderRow[];
  weekly: LeaderRow[];
  friends: LeaderRow[];
  /** Your place on the all-time board (also when outside the top). */
  me?: LeaderRow;
  players: number;
};
/** Codes for signing in on another device: 6 characters, 10 minutes, one use. */
export const LINK_CODE = /^[A-Z0-9]{6}$/;

export type ClientMessage =
  | { t: "hello"; token?: string }
  | { t: "register"; name: string; password?: string }
  | { t: "login"; name: string; password: string }
  | { t: "password.set"; password: string; current?: string }
  | { t: "logout" }
  | { t: "friend.add"; name: string }
  | { t: "friend.accept"; id: string }
  | { t: "friend.decline"; id: string }
  | { t: "friend.remove"; id: string }
  | { t: "seek"; time: TimeControl }
  | { t: "seek.cancel" }
  | { t: "challenge"; to: string; time: TimeControl; color: Color | "random" }
  | { t: "challenge.accept"; id: string }
  | { t: "challenge.decline"; id: string }
  | { t: "challenge.cancel"; id: string }
  | { t: "invite.create"; time: TimeControl; color: Color | "random" }
  | { t: "invite.cancel" }
  | { t: "invite.peek"; code: string }
  | { t: "invite.join"; code: string }
  | { t: "move"; game: string; uci: string; ply: number }
  | { t: "resign"; game: string }
  | { t: "draw.offer"; game: string }
  | { t: "draw.accept"; game: string }
  | { t: "draw.decline"; game: string }
  | { t: "rematch"; game: string }
  | { t: "emote"; game: string; e: Emote }
  | { t: "watch"; user: string }
  | { t: "unwatch" }
  | { t: "leaderboard" }
  | { t: "link.create" }
  | { t: "link.claim"; code: string }
  | { t: "ping" };

export type ServerMessage =
  | { t: "need-name"; reason?: string }
  | { t: "welcome"; token: string; me: PublicUser; hasPassword?: boolean }
  | { t: "login.failed"; message: string }
  | { t: "account"; hasPassword: boolean }
  | ({ t: "friends" } & FriendLists)
  | { t: "challenges"; incoming: Challenge[]; outgoing: Challenge[] }
  | { t: "seeking"; time: TimeControl | null }
  | { t: "invite"; invite: Invite | null }
  | { t: "invite.info"; info: InviteInfo }
  | { t: "game"; game: GameState }
  | { t: "lobby"; online: number; seeking: Partial<Record<TimeControl, number>> }
  | { t: "emote"; game: string; color: Color; e: Emote }
  | { t: "leaderboard"; board: Leaderboard }
  | { t: "link"; code: string; expires: number }
  | { t: "link.failed"; message: string }
  | { t: "notice"; message: string }
  | { t: "error"; message: string }
  | { t: "pong" };

/** Standard Elo with K=32. Returns the change for the first player. */
export function eloChange(rating: number, opponent: number, score: number, k = 32) {
  const expected = 1 / (1 + 10 ** ((opponent - rating) / 400));
  return Math.round(k * (score - expected));
}
