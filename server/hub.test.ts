import { describe, it, expect } from "vitest";
import { Hub, ABORT_MS, ABANDON_MS, type Session } from "./hub";
import { JsonStore } from "./store";
import type { GameState, ServerMessage } from "../src/online/protocol";

function setup() {
  let time = 1_000_000;
  const store = new JsonStore();
  const hub = new Hub(store, () => time);
  const player = (name: string) => {
    const inbox: ServerMessage[] = [];
    const s: Session = hub.connect((m) => inbox.push(m));
    hub.handle(s, { t: "register", name });
    const last = <T extends ServerMessage["t"]>(t: T) =>
      [...inbox].reverse().find((m) => m.t === t) as Extract<ServerMessage, { t: T }> | undefined;
    return {
      s,
      inbox,
      last,
      id: () => last("welcome")!.me.id,
      game: () => last("game")?.game as GameState,
      send: (m: object) => hub.handle(s, m),
    };
  };
  return { hub, store, player, advance: (ms: number) => (time += ms) };
}
const makeFriends = (a: ReturnType<ReturnType<typeof setup>["player"]>, b: typeof a, name: string) => {
  a.send({ t: "friend.add", name });
  b.send({ t: "friend.accept", id: a.id() });
};

describe("accounts", () => {
  it("registers unique names and reconnects by token", () => {
    const { hub, player } = setup();
    const a = player("Magnus");
    expect(a.last("welcome")?.me.rating).toBe(1200);
    const b = player("magnus");
    expect(b.last("need-name")?.reason).toMatch(/taken/);
    const bad = player("x");
    expect(bad.last("need-name")?.reason).toMatch(/3–16/);
    const token = a.last("welcome")!.token;
    const inbox: ServerMessage[] = [];
    const again = hub.connect((m) => inbox.push(m));
    hub.handle(again, { t: "hello", token });
    expect(inbox.find((m) => m.t === "welcome")).toMatchObject({ me: { name: "Magnus" } });
    hub.handle(hub.connect(() => {}), { t: "hello", token: "nope" });
  });
});

describe("passwords", () => {
  const connect = (hub: Hub, ip = "9.9.9.9") => {
    const inbox: ServerMessage[] = [];
    const s = hub.connect((m) => inbox.push(m), ip);
    return { s, inbox, last: () => inbox.at(-1) };
  };
  it("signs up with a password and logs in from another device", () => {
    const { hub, store } = setup();
    const a = connect(hub);
    hub.handle(a.s, { t: "register", name: "Anna", password: "123" });
    expect(a.last()).toMatchObject({ t: "need-name", reason: expect.stringMatching(/at least 6/) });
    hub.handle(a.s, { t: "register", name: "Anna", password: "secret99" });
    expect(a.inbox.find((m) => m.t === "welcome")).toMatchObject({ hasPassword: true });
    expect(store.byName("anna")?.passwordHash).toMatch(/^scrypt\$/);
    expect(store.byName("anna")?.passwordHash).not.toContain("secret99");

    const b = connect(hub, "8.8.8.8");
    hub.handle(b.s, { t: "login", name: "anna", password: "wrong!!" });
    expect(b.last()).toMatchObject({ t: "login.failed", message: "Wrong username or password." });
    hub.handle(b.s, { t: "login", name: "anna", password: "secret99" });
    const welcome = b.inbox.find((m) => m.t === "welcome") as Extract<ServerMessage, { t: "welcome" }>;
    expect(welcome.me.name).toBe("Anna");
    // The new device token works on its own.
    const c = connect(hub, "7.7.7.7");
    hub.handle(c.s, { t: "hello", token: welcome.token });
    expect(c.inbox.find((m) => m.t === "welcome")).toMatchObject({ me: { name: "Anna" } });
  });

  it("limits wrong guesses and lets old accounts set a password", () => {
    const { hub, player } = setup();
    const old = player("OldTimer");
    const x = connect(hub, "6.6.6.6");
    hub.handle(x.s, { t: "login", name: "OldTimer", password: "anything" });
    expect(x.last()).toMatchObject({ t: "login.failed", message: expect.stringMatching(/no password yet/) });
    old.send({ t: "password.set", password: "newpass1" });
    expect(old.last("account")).toEqual({ t: "account", hasPassword: true });
    old.send({ t: "password.set", password: "other123", current: "bad" });
    expect(old.last("error")?.message).toMatch(/current password/);
    for (let i = 0; i < 8; i++) hub.handle(x.s, { t: "login", name: "OldTimer", password: "nope" + i });
    hub.handle(x.s, { t: "login", name: "OldTimer", password: "newpass1" });
    expect(x.last()).toMatchObject({ t: "login.failed", message: expect.stringMatching(/Too many/) });
  });

  it("logs out", () => {
    const { player } = setup();
    const a = player("Leaver");
    a.send({ t: "logout" });
    expect(a.inbox.at(-1)).toEqual({ t: "need-name" });
    a.send({ t: "seek", time: "5+0" });
    expect(a.inbox.at(-1)).toEqual({ t: "need-name" });
  });
});

describe("sign-up limits", () => {
  it("limits new accounts per network", () => {
    const { hub } = setup();
    const last: ServerMessage[] = [];
    for (let i = 0; i < 6; i++) hub.handle(hub.connect((m) => last.push(m), "1.2.3.4"), { t: "register", name: `spam${i}` });
    expect(last.filter((m) => m.t === "welcome")).toHaveLength(5);
    expect(last.at(-1)).toMatchObject({ t: "need-name", reason: expect.stringMatching(/Too many/) });
  });
});

describe("friends", () => {
  it("sends, accepts and removes friend requests", () => {
    const { player } = setup();
    const a = player("alice"),
      b = player("bob");
    a.send({ t: "friend.add", name: "BOB" });
    expect(b.last("friends")?.incoming.map((u) => u.name)).toEqual(["alice"]);
    expect(a.last("friends")?.outgoing.map((u) => u.name)).toEqual(["bob"]);
    b.send({ t: "friend.accept", id: a.id() });
    expect(a.last("friends")?.friends).toMatchObject([{ name: "bob", online: true }]);
    expect(b.last("friends")?.incoming).toEqual([]);
    a.send({ t: "friend.remove", id: b.id() });
    expect(b.last("friends")?.friends).toEqual([]);
  });
  it("crossed requests become a friendship", () => {
    const { player } = setup();
    const a = player("alice"),
      b = player("bob");
    a.send({ t: "friend.add", name: "bob" });
    b.send({ t: "friend.add", name: "alice" });
    expect(a.last("friends")?.friends.map((u) => u.name)).toEqual(["bob"]);
  });
  it("rejects unknown names and yourself", () => {
    const { player } = setup();
    const a = player("alice");
    a.send({ t: "friend.add", name: "ghost" });
    expect(a.last("error")?.message).toMatch(/No player/);
    a.send({ t: "friend.add", name: "alice" });
    expect(a.last("error")?.message).toMatch(/yourself/);
  });
});

describe("invite links", () => {
  it("lets anyone with the link start a game and become friends", () => {
    const { hub, player } = setup();
    const a = player("alice");
    a.send({ t: "invite.create", time: "3+2", color: "w" });
    const invite = a.last("invite")!.invite!;
    expect(invite.code).toMatch(/^[a-z0-9]{8}$/);
    // A visitor without a name can peek at it.
    const inbox: ServerMessage[] = [];
    const guest = hub.connect((m) => inbox.push(m));
    hub.handle(guest, { t: "invite.peek", code: invite.code });
    expect(inbox.find((m) => m.t === "invite.info")).toMatchObject({
      info: { from: { name: "alice" }, time: "3+2" },
    });
    const b = player("bob");
    b.send({ t: "invite.join", code: invite.code });
    expect(b.game()).toMatchObject({ time: "3+2", you: "b", white: { name: "alice" } });
    expect(a.last("invite")?.invite).toBeNull();
    expect(a.last("friends")?.friends.map((u) => u.name)).toEqual(["bob"]);
    // Used up.
    const c = player("carol");
    c.send({ t: "invite.join", code: invite.code });
    expect(c.last("error")?.message).toMatch(/expired/);
  });
  it("refuses your own link, busy hosts and expired links", () => {
    const { player, hub, advance } = setup();
    const a = player("alice"),
      b = player("bob");
    a.send({ t: "invite.create", time: "5+0", color: "random" });
    const code = a.last("invite")!.invite!.code;
    a.send({ t: "invite.join", code });
    expect(a.last("notice")?.message).toMatch(/your own/);
    hub.disconnect(a.s);
    b.send({ t: "invite.join", code });
    expect(b.last("error")?.message).toMatch(/isn't available/);
    advance(61 * 60000);
    hub.tick();
    b.send({ t: "invite.peek", code });
    expect(b.last("invite.info")?.info.from).toBeUndefined();
  });
});

describe("matchmaking and challenges", () => {
  it("pairs two players seeking the same time control", () => {
    const { player } = setup();
    const a = player("alice"),
      b = player("bob");
    a.send({ t: "seek", time: "5+0" });
    expect(a.last("seeking")?.time).toBe("5+0");
    expect(a.last("lobby")?.seeking["5+0"]).toBe(1);
    b.send({ t: "seek", time: "3+2" });
    expect(b.game()).toBeUndefined();
    b.send({ t: "seek", time: "5+0" });
    const ga = a.game(),
      gb = b.game();
    expect(ga.id).toBe(gb.id);
    expect(ga.you).not.toBe(gb.you);
    expect(ga.clocks).toEqual({ w: 300000, b: 300000 });
    expect(a.last("seeking")?.time).toBeNull();
  });
  it("challenges only friends, and accepting starts the game", () => {
    const { player } = setup();
    const a = player("alice"),
      b = player("bob");
    a.send({ t: "challenge", to: b.id(), time: "10+0", color: "w" });
    expect(a.last("error")?.message).toMatch(/friends/);
    makeFriends(a, b, "bob");
    a.send({ t: "challenge", to: b.id(), time: "10+0", color: "w" });
    const c = b.last("challenges")!.incoming[0];
    expect(c).toMatchObject({ from: { name: "alice" }, time: "10+0" });
    b.send({ t: "challenge.accept", id: c.id });
    expect(a.game()).toMatchObject({ you: "w", time: "10+0" });
    expect(b.game().you).toBe("b");
    expect(b.last("challenges")?.incoming).toEqual([]);
  });
  it("declined challenges notify the challenger", () => {
    const { player } = setup();
    const a = player("alice"),
      b = player("bob");
    makeFriends(a, b, "bob");
    a.send({ t: "challenge", to: b.id(), time: "3+2", color: "random" });
    b.send({ t: "challenge.decline", id: b.last("challenges")!.incoming[0].id });
    expect(a.last("notice")?.message).toMatch(/declined/);
    expect(a.last("challenges")?.outgoing).toEqual([]);
  });
});

function startGame() {
  const env = setup();
  const a = env.player("alice"),
    b = env.player("bob");
  makeFriends(a, b, "bob");
  a.send({ t: "challenge", to: b.id(), time: "3+2", color: "w" });
  b.send({ t: "challenge.accept", id: b.last("challenges")!.incoming[0].id });
  const g = () => a.game();
  const play = (who: typeof a, uci: string) => who.send({ t: "move", game: g().id, uci, ply: g().moves.length });
  return { ...env, a, b, g, play };
}

describe("games", () => {
  it("validates moves, turns and plays to checkmate with rating changes", () => {
    const { a, b, g, play } = startGame();
    play(b, "e7e5");
    expect(g().moves).toEqual([]);
    play(a, "e2e5");
    expect(a.last("error")?.message).toMatch(/Illegal/);
    for (const [who, m] of [[a, "f2f3"], [b, "e7e5"], [a, "g2g4"], [b, "d8h4"]] as const) play(who, m);
    expect(g()).toMatchObject({ result: "0-1", reason: "Checkmate" });
    expect(g().ratingChange).toEqual({ w: -16, b: 16 });
    expect(b.game().black.rating).toBe(1216);
  });
  it("runs clocks after both first moves, adds increment and flags", () => {
    const { a, b, g, play, advance, hub } = startGame();
    advance(5000);
    play(a, "e2e4");
    advance(5000);
    play(b, "e7e5");
    expect(g().clocks).toEqual({ w: 180000, b: 180000 });
    advance(10000);
    play(a, "g1f3");
    expect(g().clocks.w).toBe(180000 - 10000 + 2000);
    advance(180001);
    hub.tick();
    expect(g()).toMatchObject({ result: "1-0", reason: "Timeout" });
  });
  it("aborts if nobody moves, without rating changes", () => {
    const { g, advance, hub } = startGame();
    advance(ABORT_MS + 1);
    hub.tick();
    expect(g()).toMatchObject({ result: "*", reason: "Aborted" });
    expect(g().ratingChange).toBeUndefined();
  });
  it("handles draw offers and resignation", () => {
    const { a, b, g, play } = startGame();
    play(a, "e2e4");
    play(b, "e7e5");
    a.send({ t: "draw.offer", game: g().id });
    expect(b.game().drawOffer).toBe("w");
    b.send({ t: "draw.decline", game: g().id });
    expect(g().drawOffer).toBeUndefined();
    a.send({ t: "draw.offer", game: g().id });
    b.send({ t: "draw.accept", game: g().id });
    expect(g()).toMatchObject({ result: "1/2-1/2", reason: "Draw by agreement" });
  });
  it("a player who leaves for a minute loses; coming back in time keeps the game", () => {
    const { a, b, g, play, advance, hub } = startGame();
    play(a, "e2e4");
    play(b, "e7e5");
    const token = b.last("welcome")!.token;
    hub.disconnect(b.s);
    expect(a.game().opponentConnected).toBe(false);
    advance(ABANDON_MS - 1000);
    const back = hub.connect(() => {});
    hub.handle(back, { t: "hello", token });
    advance(5000);
    hub.tick();
    expect(g().result).toBeUndefined();
    hub.disconnect(back);
    advance(ABANDON_MS + 1);
    hub.tick();
    expect(g()).toMatchObject({ result: "1-0", reason: "Abandoned" });
  });
  it("resigning before both moves aborts", () => {
    const { a, g } = startGame();
    a.send({ t: "resign", game: g().id });
    expect(g().reason).toBe("Aborted");
  });
  it("rate-limits message floods", () => {
    const { a } = startGame();
    for (let i = 0; i < 60; i++) a.send({ t: "ping" });
    expect(a.last("error")?.message).toMatch(/Slow down/);
  });
});

describe("new devices, leaderboard, watching, emotes, rematch", () => {
  it("signs a second device into the same account with a one-time code", () => {
    const { hub, player } = setup();
    const a = player("alice");
    a.send({ t: "link.create" });
    const code = a.last("link")!.code;
    expect(code).toMatch(/^[A-Z0-9]{6}$/);
    const inbox: ServerMessage[] = [];
    const phone = hub.connect((m) => inbox.push(m), "9.9.9.9");
    hub.handle(phone, { t: "link.claim", code: code.toLowerCase() });
    const welcome = inbox.find((m) => m.t === "welcome") as Extract<ServerMessage, { t: "welcome" }>;
    expect(welcome.me.name).toBe("alice");
    // The new device has its own token that keeps working.
    const again: ServerMessage[] = [];
    hub.handle(hub.connect((m) => again.push(m)), { t: "hello", token: welcome.token });
    expect(again.find((m) => m.t === "welcome")).toMatchObject({ me: { name: "alice" } });
    // One use only.
    const late: ServerMessage[] = [];
    hub.handle(hub.connect((m) => late.push(m), "8.8.8.8"), { t: "link.claim", code });
    expect(late[0]).toMatchObject({ t: "link.failed" });
  });
  it("limits guessing link codes", () => {
    const { hub } = setup();
    const inbox: ServerMessage[] = [];
    const s = hub.connect((m) => inbox.push(m), "6.6.6.6");
    for (let i = 0; i < 10; i++) hub.handle(s, { t: "link.claim", code: "AAAAAA" });
    expect((inbox.at(-1) as { message: string }).message).toMatch(/Too many/);
  });
  it("ranks rated players and tracks this week's gains", () => {
    const { a, b, play, g } = startGame();
    for (const [who, uci] of [[a, "f2f3"], [b, "e7e5"], [a, "g2g4"], [b, "d8h4"]] as const) play(who, uci);
    expect(g().result).toBe("0-1");
    b.send({ t: "leaderboard" });
    const board = b.last("leaderboard")!.board;
    expect(board.top.map((r) => r.name)).toEqual(["bob", "alice"]);
    expect(board.me).toMatchObject({ name: "bob", rank: 1 });
    expect(board.weekly[0]).toMatchObject({ name: "bob", weekGain: 16 });
    expect(board.friends.map((r) => r.name)).toEqual(["bob", "alice"]);
  });
  it("lets friends watch a live game and relays emotes with a cooldown", () => {
    const env = startGame();
    const c = env.player("carol");
    makeFriends(env.a, c, "carol");
    c.send({ t: "watch", user: env.a.id() });
    expect(c.game()).toMatchObject({ spectating: true, you: "w" });
    expect(env.a.game().watchers).toBe(1);
    env.a.send({ t: "emote", game: env.g().id, e: "hi" });
    env.a.send({ t: "emote", game: env.g().id, e: "gg" });
    expect(env.b.inbox.filter((m) => m.t === "emote")).toHaveLength(1);
    expect(c.last("emote")).toMatchObject({ color: "w", e: "hi" });
    env.advance(2000);
    env.a.send({ t: "emote", game: env.g().id, e: "gg" });
    expect(env.b.inbox.filter((m) => m.t === "emote")).toHaveLength(2);
    env.a.send({ t: "emote", game: env.g().id, e: "not-an-emote" });
    expect(env.b.inbox.filter((m) => m.t === "emote")).toHaveLength(2);
  });
  it("starts a rematch with colours swapped once both ask", () => {
    const { a, b, play, g } = startGame();
    play(a, "e2e4");
    play(b, "e7e5");
    a.send({ t: "resign", game: g().id });
    const first = g().id;
    a.send({ t: "rematch", game: first });
    expect(b.game().rematch).toBe("w");
    b.send({ t: "rematch", game: first });
    expect(a.game().id).not.toBe(first);
    expect(a.game().you).toBe("b");
    expect(b.game().you).toBe("w");
  });
});
