import { describe, it, expect } from "vitest";
import { COURSES, validateCourse, recordPractice, courseStatus, loadCourses, markLearned, INTERVALS } from "./courses";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
  clear: () => store.clear(),
  key: () => null,
  length: 0,
} as Storage;
globalThis.window ??= { dispatchEvent: () => true } as never;

describe("opening courses", () => {
  it("every main line and trap is legal chess with a note on each main-line move", () => {
    for (const c of COURSES) {
      expect(() => validateCourse(c), c.name).not.toThrow();
      expect(c.line.every((s) => s.note.length > 0), c.name).toBe(true);
      expect(c.ideas.length).toBeGreaterThanOrEqual(3);
    }
    expect(COURSES.filter((c) => c.side === "w").length).toBeGreaterThanOrEqual(4);
    expect(COURSES.filter((c) => c.side === "b").length).toBeGreaterThanOrEqual(4);
  });
  it("climbs to mastered with clean runs on the spaced schedule, and slips back on mistakes", () => {
    store.clear();
    const t0 = 1_000_000;
    markLearned("italian", t0);
    expect(courseStatus(loadCourses().italian, t0)).toBe("due");
    let p = recordPractice("italian", 0, t0);
    expect(p.level).toBe(1);
    expect(courseStatus(p, t0 + 1000)).toBe("learning");
    // Practising again before it's due doesn't count toward the level.
    p = recordPractice("italian", 0, t0 + 1000);
    expect(p.level).toBe(1);
    p = recordPractice("italian", 0, t0 + INTERVALS[1] + 1000);
    expect(p.level).toBe(2);
    p = recordPractice("italian", 2, t0 + INTERVALS[1] + 2000);
    expect(p.level).toBe(1);
    p = recordPractice("italian", 0, p.due!);
    p = recordPractice("italian", 0, p.due!);
    expect(p.level).toBe(3);
    expect(courseStatus(p, p.due! - 1)).toBe("mastered");
  });
});
