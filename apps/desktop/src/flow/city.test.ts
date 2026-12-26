// The city of Progress: every problem has its own plot, nothing overlaps, taller is harder, and
// a building can be found under the pointer in both views.
import { beforeEach, describe, expect, it } from "vitest";
import { fakeFlow } from "@/test/fakeCanvas";
import { City, HEIGHT, layoutCity, type District } from "./city";

const plots = (n: number, id: string) => Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, level: (i % 3) as 0 | 1 | 2, state: i % 4 === 0 ? ("built" as const) : i % 4 === 1 ? ("due" as const) : ("empty" as const) }));
const SETS: District[] = [
  { id: "core", family: "blue", plots: plots(90, "c") },
  { id: "ai", family: "violet", plots: plots(40, "a") },
  { id: "de", family: "green", plots: plots(40, "d") },
  { id: "pack", family: "yellow", plots: plots(3, "p") },
];

describe("the city", () => {
  beforeEach(() => void fakeFlow()); // Gives every canvas a context.

  it("gives each problem a plot inside its own district, and no two share a place", () => {
    const { slabs, spots } = layoutCity(SETS);
    expect(spots).toHaveLength(173);
    expect(new Set(spots.map((s) => `${s.x.toFixed(2)},${s.y.toFixed(2)}`)).size).toBe(173);
    SETS.forEach((d, i) => {
      const slab = slabs[i]!;
      for (const p of spots.filter((s) => d.plots.some((x) => x.id === s.id))) {
        expect(Math.abs(p.x - slab.x) + 0.4).toBeLessThanOrEqual(slab.w / 2 + 1e-6);
        expect(Math.abs(p.y - slab.y) + 0.4).toBeLessThanOrEqual(slab.d / 2 + 1e-6);
      }
    });
    for (const a of slabs) for (const b of slabs) if (a !== b) expect(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.d + b.d) / 2, `${a.id} ${b.id}`).toBe(true);
    expect([...HEIGHT]).toEqual([...HEIGHT].sort((a, b) => a - b));
  });

  it("leaves out a set with nothing in it", () => {
    expect(layoutCity([{ id: "x", family: "blue", plots: [] }])).toEqual({ slabs: [], spots: [] });
  });

  it.each(["iso", "2d"] as const)("fits the picture and finds buildings under the pointer (%s)", (view) => {
    let now = 0;
    const city = new City(document.createElement("canvas"), { pad: [40, 20, 60, 20], now: () => now });
    city.size(1200, 520, 1);
    city.show(SETS, true);
    city.setView(view, false);
    expect(city.moving).toBe(true);
    now = 5000;
    city.draw();
    expect(city.moving).toBe(false); // Everything is up: no more frames.
    let found = 0;
    for (const s of SETS.flatMap((d) => d.plots).filter((p) => p.state !== "empty")) {
      const [x, y] = city.roof(s.id)!;
      expect(x).toBeGreaterThan(20);
      expect(x).toBeLessThan(1180);
      expect(y).toBeGreaterThan(39);
      expect(y).toBeLessThan(461);
      if (city.at(x, y) === s.id) found++;
    }
    expect(found).toBeGreaterThan(80); // A tall one may stand before a low one's roof.
    expect(city.at(2, 2)).toBeNull();
    city.destroy();
  });
});
