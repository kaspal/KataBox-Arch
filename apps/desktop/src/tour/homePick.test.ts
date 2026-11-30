// U4: Home's lesson row: at most five, the tour first until watched, unwatched before watched,
// shuffled once per local day.
import { describe, expect, it } from "vitest";
import { dailyShuffle, pickHomeSamples } from "@/tour/homePick";

const lessons = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, tour: i === 3 }));
const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

describe("pickHomeSamples (U4)", () => {
  it("shows at most five, the tour first while it's unwatched", () => {
    const picked = pickHomeSamples(lessons, new Set(), "2026-11-29");
    expect(picked).toHaveLength(5);
    expect(picked[0]!.id).toBe("l3");
    expect(new Set(ids(picked)).size).toBe(5);
  });

  it("puts unwatched lessons before watched ones; a watched tour loses its place", () => {
    const watched = new Set(["l3", ...lessons.slice(5).map((l) => l.id)]);
    const picked = pickHomeSamples(lessons, watched, "2026-11-29");
    // l0, l1, l2, l4 are the only unwatched ones: they come first, then one watched.
    expect(new Set(ids(picked).slice(0, 4))).toEqual(new Set(["l0", "l1", "l2", "l4"]));
    expect(watched.has(picked[4]!.id)).toBe(true);
  });

  it("is the same all day and changes with the day", () => {
    const a = ids(pickHomeSamples(lessons, new Set(), "2026-11-29"));
    expect(ids(pickHomeSamples(lessons, new Set(), "2026-11-29"))).toEqual(a);
    const days = ["2026-11-30", "2026-12-01", "2026-12-02"].map((d) => ids(pickHomeSamples(lessons, new Set(), d)).join());
    expect(days.some((d) => d !== a.join())).toBe(true);
  });

  it("the daily shuffle is a permutation", () => {
    const xs = [1, 2, 3, 4, 5, 6, 7, 8];
    const s = dailyShuffle(xs, "2026-11-29");
    expect([...s].sort()).toEqual(xs);
    expect(xs).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("fewer than five lessons: all of them", () => {
    expect(pickHomeSamples(lessons.slice(0, 2), new Set(), "2026-11-29")).toHaveLength(2);
  });
});
