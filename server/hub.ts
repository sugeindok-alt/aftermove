/* The game server's brain: accounts, friends, matchmaking, challenges and
   live games. It knows nothing about sockets, so tests can drive it directly. */
import { Chess } from "chess.js";
import { randomInt, randomUUID } from "node:crypto";
import {
  EMOTES,
  INVITE_CODE,
  LINK_CODE,
  NAME_RULE,
  TIME_CONTROLS,
  eloChange,
  isTimeControl,
  parseTime,
  type Challenge,
  type Color,
  type Emote,
  type GameState,
  type Invite,
  type LeaderRow,
  type PublicUser,
  type ServerMessage,
  type TimeControl,
} from "../src/online/protocol";
import type { Store, User } from "./store";
import { hashPassword, passwordProblem, verifyPassword } from "./password";

type Send = (m: ServerMessage) => void;
export type Session = { id: string; send: Send; user?: User; hits: number[]; ip: string };
type Game = {
  id: string;
  players: { w: string; b: string };
  time: TimeControl;
  chess: Chess;
  clocks: { w: number; b: number };
  increment: number;
  /** When the side to move started thinking. */
  turnStart: number;
  drawOffer?: Color;
  /** When a player's last connection dropped. */
  away: { w?: number; b?: number };
  result?: string;
  reason?: string;
  ratingChange?: { w: number; b: number };
  ended?: number;
  /** Sessions watching (friends of a player). */
  spectators: Set<Session>;
  /** After the game: the side that asked for a rematch. */
  rematch?: Color;
  lastEmote: { w?: number; b?: number };
};
type StoredChallenge = Omit<Challenge, "from" | "to"> & { from: string; to: string };

const RESERVED = new Set(["you", "admin", "aftermove", "dog", "system", "white", "black", "stockfish", "moderator"]);
export const ABORT_MS = 30000;
export const ABANDON_MS = 60000;
export const CHALLENGE_MS = 120000;
/** Invite links stay valid this long. */
export const INVITE_MS = 60 * 60000;
const CODE_CHARS = "abcdefghijkmnpqrstuvwxyz23456789";
const newCode = () => Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
const RATE = { max: 40, window: 5000 };
/** New accounts per IP address per hour, against sign-up spam. */
export const SIGNUPS_PER_HOUR = 5;
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
/** Sign-in codes for another device. */
export const LINK_MS = 10 * 60000;
const LINK_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newLinkCode = () => Array.from({ length: 6 }, () => LINK_CHARS[randomInt(LINK_CHARS.length)]).join("");
/** Wrong link-code guesses allowed per address per 10 minutes. */
export const LINK_CLAIMS = 8;
export const EMOTE_GAP_MS = 1500;
/** Wrong password guesses allowed per address per 10 minutes. */
export const LOGIN_TRIES = 8;
/** Monday (UTC) of the week `t` falls in, as YYYY-MM-DD. */
export function weekKey(t: number) {
  const d = new Date(t);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
const other = (c: Color): Color => (c === "w" ? "b" : "w");
const str = (v: unknown, max = 64) => (typeof v === "string" && v.length <= max ? v : undefined);

export class Hub {
  sessions = new Set<Session>();
  games = new Map<string, Game>();
  challenges = new Map<string, StoredChallenge>();
  /** Matchmaking queues: user ids in arrival order. */
  seeks = new Map<TimeControl, string[]>();
  /** Opponents met since the server started: allowed to rematch without being friends. */
  recent = new Map<string, Set<string>>();
  /** Invite links by code; at most one per user. */
  invites = new Map<string, Invite & { from: string }>();
  /** Device sign-in codes: code → user id. */
  links = new Map<string, { user: string; expires: number }>();
  private signups = new Map<string, number[]>();
  private claims = new Map<string, number[]>();
  private logins = new Map<string, number[]>();

  constructor(
    private store: Store,
    private now: () => number = Date.now,
  ) {}

  /* ——— connections ——— */
  connect(send: Send, ip = "local"): Session {
    const s: Session = { id: randomUUID(), send, hits: [], ip };
    this.sessions.add(s);
    return s;
  }
  disconnect(s: Session) {
    this.sessions.delete(s);
    this.stopWatching(s);
    const u = s.user;
    if (!u || this.isOnline(u.id)) return;
    this.unseek(u.id);
    const g = this.activeGame(u.id);
    if (g) {
      g.away[this.colorOf(g, u.id)!] = this.now();
      this.pushGame(g);
    }
    this.presenceChanged(u.id);
  }
  private sessionsOf(userId: string) {
    return [...this.sessions].filter((s) => s.user?.id === userId);
  }
  isOnline(userId: string) {
    return this.sessionsOf(userId).length > 0;
  }
  private sendTo(userId: string, m: ServerMessage) {
    for (const s of this.sessionsOf(userId)) s.send(m);
  }
  activeGame(userId: string) {
    return [...this.games.values()].find(
      (g) => !g.result && (g.players.w === userId || g.players.b === userId),
    );
  }
  private colorOf(g: Game, userId: string): Color | undefined {
    return g.players.w === userId ? "w" : g.players.b === userId ? "b" : undefined;
  }
  publicUser(u: User): PublicUser {
    return {
      id: u.id,
      name: u.name,
      rating: u.rating,
      online: this.isOnline(u.id),
      playing: !!this.activeGame(u.id),
    };
  }
  private users(ids: string[]) {
    return ids.flatMap((id) => {
      const u = this.store.get(id);
      return u ? [this.publicUser(u)] : [];
    });
  }

  /* ——— incoming messages ——— */
  handle(s: Session, raw: unknown) {
    const now = this.now();
    s.hits = s.hits.filter((t) => now - t < RATE.window);
    if (s.hits.length >= RATE.max) return s.send({ t: "error", message: "Slow down a little." });
    s.hits.push(now);
    if (!raw || typeof raw !== "object") return;
    const m = raw as Record<string, unknown>;
    const t = str(m.t, 32);
    if (t === "ping") return s.send({ t: "pong" });
    if (t === "hello") return this.hello(s, str(m.token, 128));
    if (t === "register") return this.register(s, str(m.name, 32) ?? "", str(m.password, 256));
    if (t === "login") return this.login(s, str(m.name, 32) ?? "", str(m.password, 256) ?? "");
    // Anyone may look at an invite before picking a name.
    if (t === "invite.peek") return this.peekInvite(s, str(m.code, 16) ?? "");
    // A new device signs in with a code from a device that already has the account.
    if (t === "link.claim") return this.claimLink(s, (str(m.code, 16) ?? "").toUpperCase());
    const u = s.user && this.store.get(s.user.id);
    if (!u) return s.send({ t: "need-name" });
    const id = str(m.id) ?? "",
      game = str(m.game) ?? "";
    switch (t) {
      case "friend.add":
        return this.addFriend(u, str(m.name, 32) ?? "", s);
      case "friend.accept":
        return this.acceptFriend(u, id);
      case "friend.decline":
        return this.declineFriend(u, id);
      case "friend.remove":
        return this.removeFriend(u, id);
      case "seek":
        return isTimeControl(m.time) ? this.seek(u, m.time, s) : undefined;
      case "seek.cancel":
        this.unseek(u.id);
        this.sendTo(u.id, { t: "seeking", time: null });
        return this.broadcastLobby();
      case "challenge":
        return isTimeControl(m.time) && ["w", "b", "random"].includes(m.color as string)
          ? this.challenge(u, str(m.to) ?? "", m.time, m.color as Color | "random", s)
          : undefined;
      case "challenge.accept":
        return this.acceptChallenge(u, id, s);
      case "challenge.decline":
      case "challenge.cancel":
        return this.dropChallenge(u, id);
      case "invite.create":
        return isTimeControl(m.time) && ["w", "b", "random"].includes(m.color as string)
          ? this.createInvite(u, m.time, m.color as Color | "random", s)
          : undefined;
      case "invite.cancel":
        this.dropInvites(u.id);
        return this.sendTo(u.id, { t: "invite", invite: null });
      case "invite.join":
        return this.joinInvite(u, str(m.code, 16) ?? "", s);
      case "move":
        return this.move(u, game, str(m.uci, 5) ?? "", typeof m.ply === "number" ? m.ply : -1, s);
      case "resign":
        return this.resign(u, game);
      case "draw.offer":
        return this.offerDraw(u, game);
      case "draw.accept":
        return this.answerDraw(u, game, true);
      case "draw.decline":
        return this.answerDraw(u, game, false);
      case "rematch":
        return this.askRematch(u, game, s);
      case "emote":
        return EMOTES.includes(m.e as Emote) ? this.emote(u, game, m.e as Emote) : undefined;
      case "watch":
        return this.watch(u, str(m.user) ?? "", s);
      case "unwatch":
        return this.stopWatching(s);
      case "leaderboard":
        return s.send({ t: "leaderboard", board: this.leaderboard(u) });
      case "password.set":
        return this.setPassword(u, s, str(m.password, 256) ?? "", str(m.current, 256));
      case "logout":
        return this.logout(s);
      case "link.create":
        return this.createLink(u, s);
    }
  }

  /* ——— signing in on another device ——— */
  private createLink(u: User, s: Session) {
    for (const [code, l] of this.links) if (l.user === u.id) this.links.delete(code);
    let code = newLinkCode();
    while (this.links.has(code)) code = newLinkCode();
    const expires = this.now() + LINK_MS;
    this.links.set(code, { user: u.id, expires });
    s.send({ t: "link", code, expires });
  }
  private claimLink(s: Session, code: string) {
    const now = this.now(),
      tries = (this.claims.get(s.ip) ?? []).filter((t) => now - t < LINK_MS);
    if (tries.length >= LINK_CLAIMS)
      return s.send({ t: "link.failed", message: "Too many attempts. Wait a few minutes and try again." });
    const link = LINK_CODE.test(code) ? this.links.get(code) : undefined,
      u = link && link.expires > now ? this.store.get(link.user) : undefined;
    if (!u) {
      this.claims.set(s.ip, [...tries, now]);
      return s.send({ t: "link.failed", message: "That code didn't work. Codes last 10 minutes and work once." });
    }
    this.links.delete(code);
    const previous = s.user;
    const token = this.store.addDevice(u);
    this.attach(s, u, token);
    if (previous && previous.id !== u.id && !this.isOnline(previous.id)) this.presenceChanged(previous.id);
  }

  /* ——— leaderboard ——— */
  private leaderboard(u: User) {
    const week = weekKey(this.now());
    const rated = this.store
      .all()
      .filter((x) => x.games > 0)
      .sort((a, b) => b.rating - a.rating || b.games - a.games || a.name.localeCompare(b.name));
    const row = (x: User, rank: number): LeaderRow => ({
      ...this.publicUser(x),
      games: x.games,
      rank,
      weekGain: x.week?.start === week ? x.rating - x.week.rating : undefined,
    });
    const ranks = new Map(rated.map((x, i) => [x.id, i + 1]));
    const weekly = rated
      .filter((x) => x.week?.start === week)
      .map((x) => row(x, 0))
      .sort((a, b) => b.weekGain! - a.weekGain! || b.rating - a.rating)
      .slice(0, 20)
      .map((r, i) => ({ ...r, rank: i + 1 }));
    const friends = [u, ...this.users(u.friends).flatMap((p) => this.store.get(p.id) ?? [])]
      .sort((a, b) => b.rating - a.rating)
      .map((x, i) => row(x, i + 1));
    return {
      top: rated.slice(0, 50).map((x, i) => row(x, i + 1)),
      weekly,
      friends,
      me: ranks.has(u.id) ? row(u, ranks.get(u.id)!) : undefined,
      players: rated.length,
    };
  }

  /* ——— watching friends ——— */
  private stopWatching(s: Session) {
    for (const g of this.games.values())
      if (g.spectators.delete(s)) this.pushGame(g);
  }
  private watch(u: User, targetId: string, s: Session) {
    const target = this.store.get(targetId);
    if (!target) return;
    if (!u.friends.includes(target.id)) return s.send({ t: "error", message: "You can only watch friends." });
    if (this.activeGame(u.id)) return s.send({ t: "error", message: "Finish your own game first." });
    const g = this.activeGame(target.id);
    if (!g) return s.send({ t: "notice", message: `${target.name} isn't playing right now.` });
    this.stopWatching(s);
    g.spectators.add(s);
    this.pushGame(g);
  }

  /* ——— reactions and rematches ——— */
  private emote(u: User, id: string, e: Emote) {
    const g = this.games.get(id),
      color = g && this.colorOf(g, u.id);
    if (!g || !color) return;
    const now = this.now();
    if (now - (g.lastEmote[color] ?? 0) < EMOTE_GAP_MS) return;
    g.lastEmote[color] = now;
    const m: ServerMessage = { t: "emote", game: g.id, color, e };
    this.sendTo(g.players.w, m);
    this.sendTo(g.players.b, m);
    for (const s of g.spectators) s.send(m);
  }
  private askRematch(u: User, id: string, s: Session) {
    const g = this.games.get(id),
      color = g && this.colorOf(g, u.id);
    if (!g || !color || !g.result) return;
    const them = g.players[other(color)];
    if (g.rematch === other(color)) {
      if (this.activeGame(u.id) || this.activeGame(them) || !this.isOnline(them)) {
        g.rematch = undefined;
        this.pushGame(g);
        return s.send({ t: "error", message: "Your opponent isn't available any more." });
      }
      g.rematch = undefined;
      // Colours swap for the rematch.
      this.startGame(g.players.b, g.players.w, g.time);
      return;
    }
    if (g.rematch === color) return;
    if (!this.isOnline(them)) return s.send({ t: "notice", message: "Your opponent has left." });
    g.rematch = color;
    this.pushGame(g);
  }

  private hello(s: Session, token?: string) {
    const u = token ? this.store.byToken(token) : undefined;
    if (!u) return s.send({ t: "need-name" });
    this.attach(s, u, token!);
  }
  private register(s: Session, name: string, password?: string) {
    if (s.user) return s.send({ t: "error", message: "You already have a name." });
    name = name.trim();
    const weak = password !== undefined ? passwordProblem(password) : undefined;
    if (weak) return s.send({ t: "need-name", reason: weak });
    if (!NAME_RULE.test(name))
      return s.send({ t: "need-name", reason: "Use 3–16 letters, numbers, - or _." });
    if (RESERVED.has(name.toLowerCase()) || this.store.byName(name))
      return s.send({ t: "need-name", reason: `"${name}" is taken. Try another.` });
    const now = this.now(),
      recent = (this.signups.get(s.ip) ?? []).filter((t) => now - t < 3600000);
    if (recent.length >= SIGNUPS_PER_HOUR)
      return s.send({ t: "need-name", reason: "Too many new accounts from this network. Try again later." });
    this.signups.set(s.ip, [...recent, now]);
    const { user, token } = this.store.create(name);
    if (password !== undefined) {
      user.passwordHash = hashPassword(password);
      this.store.save();
    }
    this.attach(s, user, token);
  }
  /** Username + password from any device: a fresh device token, like a link code. */
  private login(s: Session, name: string, password: string) {
    if (s.user) return s.send({ t: "login.failed", message: "Log out first." });
    const now = this.now(),
      tries = (this.logins.get(s.ip) ?? []).filter((t) => now - t < 600000);
    if (tries.length >= LOGIN_TRIES)
      return s.send({ t: "login.failed", message: "Too many tries. Wait 10 minutes and try again." });
    const u = this.store.byName(name.trim());
    if (u && !u.passwordHash)
      return s.send({
        t: "login.failed",
        message: "This account has no password yet. Sign in with a code from your other device, then set a password on your Profile.",
      });
    if (!u || !verifyPassword(password, u.passwordHash)) {
      this.logins.set(s.ip, [...tries, now]);
      return s.send({ t: "login.failed", message: "Wrong username or password." });
    }
    this.logins.delete(s.ip);
    this.attach(s, u, this.store.addDevice(u));
  }
  private setPassword(u: User, s: Session, password: string, current?: string) {
    if (u.passwordHash && !verifyPassword(current ?? "", u.passwordHash))
      return s.send({ t: "error", message: "Your current password is wrong." });
    const weak = passwordProblem(password);
    if (weak) return s.send({ t: "error", message: weak });
    u.passwordHash = hashPassword(password);
    this.store.save();
    s.send({ t: "account", hasPassword: true });
    s.send({ t: "notice", message: "Password saved. You can now log in anywhere with your username." });
  }
  private logout(s: Session) {
    const u = s.user;
    if (!u) return;
    this.unseek(u.id);
    s.user = undefined;
    if (!this.isOnline(u.id)) this.presenceChanged(u.id);
    s.send({ t: "need-name" });
  }
  private attach(s: Session, u: User, token: string) {
    const wasOnline = this.isOnline(u.id);
    s.user = u;
    s.send({ t: "welcome", token, me: this.publicUser(u), hasPassword: !!u.passwordHash });
    this.sendFriends(u.id);
    this.sendChallenges(u.id);
    const queued = TIME_CONTROLS.find((t) => this.seeks.get(t)?.includes(u.id));
    s.send({ t: "seeking", time: queued ?? null });
    s.send({ t: "invite", invite: this.inviteOf(u.id) ?? null });
    const g = this.activeGame(u.id);
    if (g) {
      delete g.away[this.colorOf(g, u.id)!];
      this.pushGame(g);
    }
    if (!wasOnline) this.presenceChanged(u.id);
    else this.broadcastLobby();
  }

  /* ——— friends ——— */
  private sendFriends(userId: string) {
    const u = this.store.get(userId);
    if (!u) return;
    this.sendTo(userId, {
      t: "friends",
      friends: this.users(u.friends).sort((a, b) => +b.online - +a.online || a.name.localeCompare(b.name)),
      incoming: this.users(u.incoming),
      outgoing: this.users(u.outgoing),
    });
  }
  private presenceChanged(userId: string) {
    const u = this.store.get(userId);
    if (u) for (const f of u.friends) this.sendFriends(f);
    this.broadcastLobby();
  }
  private addFriend(u: User, name: string, s: Session) {
    const target = this.store.byName(name.trim());
    if (!target) return s.send({ t: "error", message: `No player called "${name.trim()}".` });
    if (target.id === u.id) return s.send({ t: "error", message: "You can't add yourself. Nice try." });
    if (u.friends.includes(target.id))
      return s.send({ t: "notice", message: `${target.name} is already your friend.` });
    if (u.incoming.includes(target.id)) return this.acceptFriend(u, target.id);
    if (u.outgoing.includes(target.id))
      return s.send({ t: "notice", message: `Request to ${target.name} is still pending.` });
    if (u.friends.length >= 200 || target.incoming.length >= 100)
      return s.send({ t: "error", message: "Friend list is full." });
    u.outgoing.push(target.id);
    target.incoming.push(u.id);
    this.store.save();
    s.send({ t: "notice", message: `Friend request sent to ${target.name}.` });
    this.sendFriends(u.id);
    this.sendFriends(target.id);
  }
  private acceptFriend(u: User, id: string) {
    const other = this.store.get(id);
    if (!other || !u.incoming.includes(id)) return;
    u.incoming = u.incoming.filter((x) => x !== id);
    other.outgoing = other.outgoing.filter((x) => x !== u.id);
    // A crossed request (both asked) is cleaned up too.
    u.outgoing = u.outgoing.filter((x) => x !== id);
    other.incoming = other.incoming.filter((x) => x !== u.id);
    if (!u.friends.includes(id)) u.friends.push(id);
    if (!other.friends.includes(u.id)) other.friends.push(u.id);
    this.store.save();
    this.sendFriends(u.id);
    this.sendFriends(id);
    this.sendTo(id, { t: "notice", message: `${u.name} accepted your friend request.` });
  }
  private declineFriend(u: User, id: string) {
    const other = this.store.get(id);
    u.incoming = u.incoming.filter((x) => x !== id);
    if (other) other.outgoing = other.outgoing.filter((x) => x !== u.id);
    this.store.save();
    this.sendFriends(u.id);
    if (other) this.sendFriends(id);
  }
  private removeFriend(u: User, id: string) {
    const other = this.store.get(id);
    u.friends = u.friends.filter((x) => x !== id);
    u.outgoing = u.outgoing.filter((x) => x !== id);
    if (other) {
      other.friends = other.friends.filter((x) => x !== u.id);
      other.incoming = other.incoming.filter((x) => x !== u.id);
    }
    this.store.save();
    this.sendFriends(u.id);
    if (other) this.sendFriends(id);
  }

  /* ——— matchmaking ——— */
  private seek(u: User, time: TimeControl, s: Session) {
    if (this.activeGame(u.id)) return s.send({ t: "error", message: "Finish your current game first." });
    this.unseek(u.id);
    const queue = this.seeks.get(time) ?? [];
    // Closest rating among the people waiting.
    const waiting = queue
      .map((id) => this.store.get(id))
      .filter((o): o is User => !!o && o.id !== u.id && this.isOnline(o.id) && !this.activeGame(o.id))
      .sort((a, b) => Math.abs(a.rating - u.rating) - Math.abs(b.rating - u.rating))[0];
    if (waiting) {
      const white = Math.random() < 0.5;
      this.startGame(white ? u.id : waiting.id, white ? waiting.id : u.id, time);
      return;
    }
    queue.push(u.id);
    this.seeks.set(time, queue);
    this.sendTo(u.id, { t: "seeking", time });
    this.broadcastLobby();
  }
  private unseek(userId: string) {
    for (const [t, q] of this.seeks) this.seeks.set(t, q.filter((id) => id !== userId));
  }
  private broadcastLobby() {
    const online = new Set([...this.sessions].flatMap((s) => (s.user ? [s.user.id] : []))).size;
    const seeking: Partial<Record<TimeControl, number>> = {};
    for (const [t, q] of this.seeks) if (q.length) seeking[t] = q.length;
    for (const s of this.sessions) if (s.user) s.send({ t: "lobby", online, seeking });
  }

  /* ——— challenges ——— */
  private publicChallenge(c: StoredChallenge): Challenge | undefined {
    const from = this.store.get(c.from),
      to = this.store.get(c.to);
    return from && to ? { ...c, from: this.publicUser(from), to: this.publicUser(to) } : undefined;
  }
  private sendChallenges(userId: string) {
    const list = [...this.challenges.values()];
    const pick = (f: (c: StoredChallenge) => boolean) =>
      list.filter(f).flatMap((c) => {
        const p = this.publicChallenge(c);
        return p ? [p] : [];
      });
    this.sendTo(userId, {
      t: "challenges",
      incoming: pick((c) => c.to === userId),
      outgoing: pick((c) => c.from === userId),
    });
  }
  private challenge(u: User, to: string, time: TimeControl, color: Color | "random", s: Session) {
    const target = this.store.get(to);
    if (!target || target.id === u.id) return;
    if (!u.friends.includes(to) && !this.recent.get(u.id)?.has(to))
      return s.send({ t: "error", message: "You can only challenge friends." });
    if (this.activeGame(u.id)) return s.send({ t: "error", message: "Finish your current game first." });
    const mine = [...this.challenges.values()].filter((c) => c.from === u.id);
    for (const c of mine) if (c.to === to) this.challenges.delete(c.id);
    if (mine.length >= 5) return s.send({ t: "error", message: "Too many open challenges." });
    const c: StoredChallenge = { id: randomUUID(), from: u.id, to, time, color, expires: this.now() + CHALLENGE_MS };
    this.challenges.set(c.id, c);
    this.sendChallenges(u.id);
    this.sendChallenges(to);
    if (!this.isOnline(to))
      s.send({ t: "notice", message: `${target.name} is offline. The challenge waits 2 minutes.` });
  }
  private acceptChallenge(u: User, id: string, s: Session) {
    const c = this.challenges.get(id);
    if (!c || c.to !== u.id) return;
    this.challenges.delete(id);
    if (c.expires < this.now()) {
      this.sendChallenges(c.from);
      this.sendChallenges(u.id);
      return s.send({ t: "error", message: "That challenge expired." });
    }
    if (this.activeGame(u.id) || this.activeGame(c.from) || !this.isOnline(c.from)) {
      this.sendChallenges(c.from);
      this.sendChallenges(u.id);
      return s.send({ t: "error", message: "They're not available right now." });
    }
    const challengerWhite = c.color === "random" ? Math.random() < 0.5 : c.color === "w";
    this.startGame(challengerWhite ? c.from : u.id, challengerWhite ? u.id : c.from, c.time);
    this.sendChallenges(c.from);
    this.sendChallenges(u.id);
  }
  private dropChallenge(u: User, id: string) {
    const c = this.challenges.get(id);
    if (!c || (c.to !== u.id && c.from !== u.id)) return;
    this.challenges.delete(id);
    this.sendChallenges(c.from);
    this.sendChallenges(c.to);
    if (c.to === u.id) this.sendTo(c.from, { t: "notice", message: `${u.name} declined your challenge.` });
  }

  /* ——— invite links ——— */
  private inviteOf(userId: string): Invite | undefined {
    const i = [...this.invites.values()].find((x) => x.from === userId);
    return i && { code: i.code, time: i.time, color: i.color, expires: i.expires };
  }
  private dropInvites(userId: string) {
    for (const [code, i] of this.invites) if (i.from === userId) this.invites.delete(code);
  }
  private createInvite(u: User, time: TimeControl, color: Color | "random", s: Session) {
    if (this.activeGame(u.id)) return s.send({ t: "error", message: "Finish your current game first." });
    this.dropInvites(u.id);
    let code = newCode();
    while (this.invites.has(code)) code = newCode();
    this.invites.set(code, { code, from: u.id, time, color, expires: this.now() + INVITE_MS });
    this.sendTo(u.id, { t: "invite", invite: this.inviteOf(u.id)! });
  }
  private liveInvite(code: string) {
    const i = INVITE_CODE.test(code) ? this.invites.get(code) : undefined;
    return i && i.expires > this.now() ? i : undefined;
  }
  private peekInvite(s: Session, code: string) {
    const i = this.liveInvite(code),
      from = i && this.store.get(i.from);
    s.send({
      t: "invite.info",
      info: from ? { code, from: this.publicUser(from), time: i.time, color: i.color } : { code },
    });
  }
  private joinInvite(u: User, code: string, s: Session) {
    const i = this.liveInvite(code),
      host = i && this.store.get(i.from);
    if (!i || !host) return s.send({ t: "error", message: "That invite link has expired. Ask for a new one." });
    if (host.id === u.id) return s.send({ t: "notice", message: "That's your own invite link. Send it to a friend!" });
    if (this.activeGame(u.id)) return s.send({ t: "error", message: "Finish your current game first." });
    if (!this.isOnline(host.id) || this.activeGame(host.id))
      return s.send({ t: "error", message: `${host.name} isn't available right now. Try the link again soon.` });
    this.invites.delete(code);
    // Playing by link makes you friends, so rematches and challenges just work.
    if (!u.friends.includes(host.id)) {
      u.friends.push(host.id);
      host.friends.push(u.id);
      u.incoming = u.incoming.filter((x) => x !== host.id);
      u.outgoing = u.outgoing.filter((x) => x !== host.id);
      host.incoming = host.incoming.filter((x) => x !== u.id);
      host.outgoing = host.outgoing.filter((x) => x !== u.id);
      this.store.save();
      this.sendFriends(u.id);
      this.sendFriends(host.id);
    }
    this.sendTo(host.id, { t: "invite", invite: null });
    const hostWhite = i.color === "random" ? Math.random() < 0.5 : i.color === "w";
    this.startGame(hostWhite ? host.id : u.id, hostWhite ? u.id : host.id, i.time);
  }

  /* ——— games ——— */
  startGame(white: string, black: string, time: TimeControl) {
    this.unseek(white);
    this.unseek(black);
    const { initial, increment } = parseTime(time);
    const g: Game = {
      id: randomUUID(),
      players: { w: white, b: black },
      time,
      chess: new Chess(),
      clocks: { w: initial, b: initial },
      increment,
      turnStart: this.now(),
      away: {},
      spectators: new Set(),
      lastEmote: {},
    };
    this.games.set(g.id, g);
    for (const [a, b] of [[white, black], [black, white]]) {
      const set = this.recent.get(a) ?? new Set();
      set.add(b);
      this.recent.set(a, set);
    }
    // Their other open challenges are moot now.
    for (const c of [...this.challenges.values()])
      if ([c.from, c.to].some((p) => p === white || p === black)) {
        this.challenges.delete(c.id);
        this.sendChallenges(c.from);
        this.sendChallenges(c.to);
      }
    this.pushGame(g);
    this.sendTo(white, { t: "seeking", time: null });
    this.sendTo(black, { t: "seeking", time: null });
    this.presenceChanged(white);
    this.presenceChanged(black);
    return g;
  }
  private clockRunning(g: Game) {
    return g.chess.history().length >= 2;
  }
  stateFor(g: Game, color: Color): GameState {
    const now = this.now(),
      turn = g.chess.turn(),
      running = !g.result && this.clockRunning(g);
    const clocks = { ...g.clocks };
    if (running) clocks[turn] = Math.max(0, clocks[turn] - (now - g.turnStart));
    const w = this.store.get(g.players.w)!,
      b = this.store.get(g.players.b)!;
    return {
      id: g.id,
      white: this.publicUser(w),
      black: this.publicUser(b),
      time: g.time,
      moves: g.chess.history(),
      clocks,
      clockRunning: running,
      you: color,
      drawOffer: g.drawOffer,
      opponentConnected: this.isOnline(g.players[other(color)]),
      result: g.result,
      reason: g.reason,
      ratingChange: g.ratingChange,
      firstMoveDeadline:
        !g.result && !this.clockRunning(g) ? Math.max(0, ABORT_MS - (now - g.turnStart)) : undefined,
      watchers: g.spectators.size || undefined,
      rematch: g.rematch,
    };
  }
  private pushGame(g: Game) {
    this.sendTo(g.players.w, { t: "game", game: this.stateFor(g, "w") });
    this.sendTo(g.players.b, { t: "game", game: this.stateFor(g, "b") });
    for (const s of g.spectators) {
      // Watch from your friend's side of the board.
      const friend = s.user && this.store.get(s.user.id)?.friends.includes(g.players.b) && !this.store.get(s.user.id)?.friends.includes(g.players.w);
      s.send({ t: "game", game: { ...this.stateFor(g, friend ? "b" : "w"), spectating: true, rematch: undefined } });
    }
  }
  private playerGame(u: User, id: string) {
    const g = this.games.get(id);
    if (!g || g.result) return;
    const color = this.colorOf(g, u.id);
    return color ? { g, color } : undefined;
  }
  private move(u: User, id: string, uci: string, ply: number, s: Session) {
    const found = this.playerGame(u, id);
    if (!found) return;
    const { g, color } = found;
    const resync = () => s.send({ t: "game", game: this.stateFor(g, color) });
    if (g.chess.turn() !== color || ply !== g.chess.history().length || !UCI.test(uci)) return resync();
    const now = this.now();
    if (this.clockRunning(g)) {
      const left = g.clocks[color] - (now - g.turnStart);
      if (left <= 0) return this.flag(g, color);
      g.clocks[color] = left + g.increment;
    }
    try {
      g.chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    } catch {
      s.send({ t: "error", message: "Illegal move." });
      return resync();
    }
    g.turnStart = now;
    if (g.drawOffer && g.drawOffer !== color) g.drawOffer = undefined;
    const c = g.chess;
    if (c.isCheckmate()) return this.end(g, color === "w" ? "1-0" : "0-1", "Checkmate");
    if (c.isStalemate()) return this.end(g, "1/2-1/2", "Stalemate");
    if (c.isInsufficientMaterial()) return this.end(g, "1/2-1/2", "Insufficient material");
    if (c.isThreefoldRepetition()) return this.end(g, "1/2-1/2", "Threefold repetition");
    if (c.isDraw()) return this.end(g, "1/2-1/2", "50-move rule");
    this.pushGame(g);
  }
  private resign(u: User, id: string) {
    const found = this.playerGame(u, id);
    if (!found) return;
    if (!this.clockRunning(found.g)) return this.end(found.g, "*", "Aborted");
    this.end(found.g, found.color === "w" ? "0-1" : "1-0", "Resignation");
  }
  private offerDraw(u: User, id: string) {
    const found = this.playerGame(u, id);
    if (!found) return;
    const { g, color } = found;
    if (g.drawOffer === other(color)) return this.end(g, "1/2-1/2", "Draw by agreement");
    if (g.drawOffer === color) return;
    g.drawOffer = color;
    this.pushGame(g);
  }
  private answerDraw(u: User, id: string, accept: boolean) {
    const found = this.playerGame(u, id);
    if (!found || found.g.drawOffer !== other(found.color)) return;
    if (accept) return this.end(found.g, "1/2-1/2", "Draw by agreement");
    found.g.drawOffer = undefined;
    this.pushGame(found.g);
  }
  /** `color` ran out of time. */
  private flag(g: Game, color: Color) {
    g.clocks[color] = 0;
    // A win on time needs mating material.
    const winner = other(color);
    const pieces = g.chess.board().flat().filter((p) => p?.color === winner && p.type !== "k");
    const canMate = pieces.some((p) => p!.type !== "b" && p!.type !== "n") || pieces.length >= 2;
    if (!canMate) return this.end(g, "1/2-1/2", "Timeout vs insufficient material");
    this.end(g, winner === "w" ? "1-0" : "0-1", "Timeout");
  }
  end(g: Game, result: string, reason: string) {
    if (g.result) return;
    if (this.clockRunning(g) && result !== "*") {
      const turn = g.chess.turn();
      g.clocks[turn] = Math.max(0, g.clocks[turn] - (this.now() - g.turnStart));
    }
    g.result = result;
    g.reason = reason;
    g.ended = this.now();
    g.drawOffer = undefined;
    if (result !== "*") {
      const w = this.store.get(g.players.w)!,
        b = this.store.get(g.players.b)!;
      const score = result === "1-0" ? 1 : result === "0-1" ? 0 : 0.5;
      // The weekly board measures rating gained since this week's first game.
      const week = weekKey(this.now());
      for (const p of [w, b]) if (p.week?.start !== week) p.week = { start: week, rating: p.rating };
      const dw = eloChange(w.rating, b.rating, score),
        db = eloChange(b.rating, w.rating, 1 - score);
      w.rating = Math.max(100, w.rating + dw);
      b.rating = Math.max(100, b.rating + db);
      w.games++;
      b.games++;
      g.ratingChange = { w: dw, b: db };
      this.store.save();
    }
    this.pushGame(g);
    this.presenceChanged(g.players.w);
    this.presenceChanged(g.players.b);
  }

  /** Clocks, first-move aborts, abandoned games and expired challenges. */
  tick() {
    const now = this.now();
    for (const g of this.games.values()) {
      if (g.result) {
        if (g.ended && now - g.ended > 10 * 60000) this.games.delete(g.id);
        continue;
      }
      const turn = g.chess.turn();
      if (!this.clockRunning(g)) {
        if (now - g.turnStart > ABORT_MS) this.end(g, "*", "Aborted");
        continue;
      }
      if (g.clocks[turn] - (now - g.turnStart) <= 0) {
        this.flag(g, turn);
        continue;
      }
      for (const c of ["w", "b"] as const) {
        const since = g.away[c];
        if (since !== undefined && now - since > ABANDON_MS) {
          this.end(g, c === "w" ? "0-1" : "1-0", "Abandoned");
          break;
        }
      }
    }
    for (const [code, l] of this.links) if (l.expires < now) this.links.delete(code);
    for (const [code, i] of this.invites)
      if (i.expires < now) {
        this.invites.delete(code);
        this.sendTo(i.from, { t: "invite", invite: null });
      }
    for (const c of [...this.challenges.values()])
      if (c.expires < now) {
        this.challenges.delete(c.id);
        this.sendChallenges(c.from);
        this.sendChallenges(c.to);
      }
  }
}
