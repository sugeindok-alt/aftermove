import { describe, expect, it } from "vitest";
import { openingFamily, openingFromEcoUrl, scout, toScoutGames, type RawGame } from "./scout";

const PGN = '[White "me"]\n[Black "them"]\n\n1. e4 c5 2. c3 Nf6 3. e5 Nd5 *';
function game(over: Partial<RawGame> & { me: "w" | "b"; result: "win" | "loss" | "draw"; how?: string }, i: number): RawGame {
  const mine = over.result === "win" ? "win" : over.result === "draw" ? "agreed" : (over.how ?? "resigned");
  const theirs = over.result === "win" ? (over.how ?? "resigned") : over.result === "draw" ? "agreed" : "win";
  const me = { username: "Me", rating: 1500, result: mine };
  const them = { username: "Them", rating: over.white?.rating ?? 1500, result: theirs };
  return {
    uuid: String(i),
    pgn: PGN,
    end_time: 1_700_000_000 + i,
    time_class: over.time_class ?? "blitz",
    eco: over.eco ?? "https://www.chess.com/openings/Sicilian-Defense-Alapin-Variation-2...Nf6-3.e5-Nd5",
    accuracies: over.accuracies,
    white: over.me === "w" ? me : them,
    black: over.me === "w" ? them : me,
  };
}

describe("scouting a chess.com player", () => {
  it("names openings from chess.com's links", () => {
    const name = openingFromEcoUrl("https://www.chess.com/openings/Sicilian-Defense-Alapin-Variation-2...Nf6-3.e5-Nd5");
    expect(name).toBe("Sicilian Defense Alapin Variation");
    expect(openingFamily(name!)).toBe("Sicilian Defense");
    expect(openingFamily("Kings Pawn Opening")).toBe("Kings Pawn Opening");
  });

  it("counts results, openings, endings and finds strengths and weaknesses", () => {
    const raw: RawGame[] = [];
    let i = 0;
    for (let k = 0; k < 6; k++) raw.push(game({ me: "w", result: "win", how: "checkmated", accuracies: { white: 80 } }, i++));
    for (let k = 0; k < 5; k++) raw.push(game({ me: "b", result: "loss", how: "timeout" }, i++));
    raw.push(game({ me: "b", result: "draw" }, i++));
    const games = toScoutGames(raw, "me");
    expect(games).toHaveLength(12);
    const s = scout(games);
    expect(s.overall).toMatchObject({ win: 6, loss: 5, draw: 1 });
    expect(s.byColor.w.score).toBe(100);
    expect(s.endings.losses.timeout).toBe(5);
    expect(s.endings.wins.checkmated).toBe(6);
    expect(s.averageAccuracy).toBe(80);
    expect(s.openings[0]).toMatchObject({ name: "Sicilian Defense", color: "w" });
    const titles = s.insights.map((x) => x.title);
    expect(titles).toContain("Stronger with White");
    expect(titles).toContain("Loses on time");
    expect(titles).toContain("Finishes with mate");
  });

  it("skips variants and games the player was not in", () => {
    const g = game({ me: "w", result: "win" }, 1);
    expect(toScoutGames([{ ...g, rules: "chess960" }], "me")).toHaveLength(0);
    expect(toScoutGames([g], "someone-else")).toHaveLength(0);
  });
});
