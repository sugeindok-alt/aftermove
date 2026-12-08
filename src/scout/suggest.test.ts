import { describe, expect, it } from "vitest";
import { rankNames } from "./suggest";

describe("player suggestions", () => {
  const titled = { bobby: "GM", bartek: "IM", beth: "FM", magnus: "GM" };
  it("suggests recent searches first, then titled players, then opponents seen", () => {
    const s = rankNames("b", ["Bjorn"], titled, ["bananaman", "alice"]);
    // Titled players: grandmasters first.
    expect(s.map((x) => x.username)).toEqual(["Bjorn", "bobby", "bartek", "beth", "bananaman"]);
    expect(s[1].title).toBe("GM");
    expect(s[0].recent).toBe(true);
  });
  it("shows recent searches for an empty box and caps the list", () => {
    expect(rankNames("", ["a1", "b2"], titled, []).map((x) => x.username)).toEqual(["a1", "b2"]);
    expect(rankNames("b", [], titled, ["b1", "b2", "b3", "b4", "b5", "b6"], 4)).toHaveLength(4);
  });
  it("matches case-insensitively and ignores a leading @", () => {
    expect(rankNames("@MAG", [], titled, [])[0]).toMatchObject({ username: "magnus", title: "GM" });
  });
});
