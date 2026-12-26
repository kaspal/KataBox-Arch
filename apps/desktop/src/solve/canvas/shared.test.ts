import { describe, expect, it } from "vitest";
import { FIT_MIN_ZOOM, frameFlat } from "@/solve/canvas/shared";
import { CARD_H, CARD_W } from "@/solve/store";

const parts = (...at: [number, number][]) => ({ nodes: at.map(([x, y], i) => ({ id: `n${i}`, position: { x, y } })), groups: [], notes: [] }) as unknown as Parameters<typeof frameFlat>[0];

describe("frameFlat", () => {
  it("has nothing to frame without parts or without a size", () => {
    expect(frameFlat(parts(), 800, 600)).toBeNull();
    expect(frameFlat(parts([0, 0]), 0, 0)).toBeNull();
  });
  it("puts a small design in the middle at its real size, clear of the hint above", () => {
    const vp = frameFlat(parts([100, 100], [100, 300]), 800, 700)!;
    expect(vp.zoom).toBe(1);
    expect(vp.x + 100 + CARD_W / 2).toBe(400);
    expect(vp.y + 100).toBeGreaterThanOrEqual(84);
    expect(vp.y + 300 + CARD_H).toBeLessThanOrEqual(700 - 132);
  });
  it("lets a small design grow on a large screen", () => {
    expect(frameFlat(parts([0, 0], [0, 300]), 2600, 1240)!.zoom).toBeCloseTo(1.55);
    expect(frameFlat(parts([0, 0], [0, 300]), 2600, 700)!.zoom).toBe(1);
  });
  it("stops at the readable zoom and then starts at the top", () => {
    const vp = frameFlat(parts([0, 0], [0, 3000]), 800, 600)!;
    expect(vp.zoom).toBe(FIT_MIN_ZOOM);
    expect(vp.y).toBe(84);
  });
});
