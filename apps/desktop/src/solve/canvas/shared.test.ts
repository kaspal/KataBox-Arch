import { describe, expect, it } from "vitest";
import { between, cameraAgain, FIT_MIN_ZOOM, frameFlat, roomFor } from "@/solve/canvas/shared";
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

describe("frameFlat in a low canvas", () => {
  it("shows a design smaller rather than cutting it", () => {
    const doc = parts([0, 0], [560, 600]), zoom = (h: number) => frameFlat(doc, 600, h)!.zoom;
    expect(zoom(460)).toBeLessThan(FIT_MIN_ZOOM);
    expect(zoom(300)).toBeGreaterThan(0.35);
  });
  it("stands a tall row of parts between the upper corners, clear of the panel under it", () => {
    const doc = parts([0, 0], [0, 170], [0, 340], [0, 510]), vp = between(doc, 468, 324)!;
    expect(frameFlat(doc, 468, 324)).toEqual(vp);
    expect(vp.y + (510 + CARD_H) * vp.zoom).toBeLessThanOrEqual(324 - 58);
    expect(vp.zoom).toBeGreaterThan(0.4);
    expect(vp.x + (CARD_W / 2) * vp.zoom).toBeGreaterThan(196);
  });
  it("leaves a wide design, and a high canvas, as they were", () => {
    expect(between(parts([0, 0], [400, 0]), 468, 324)).toBeNull();
    expect(between(parts([0, 0], [0, 500]), 468, 700)).toBeNull();
  });
});

describe("cameraAgain", () => {
  const doc = parts([0, 0], [0, 300]), viewport = { x: 10, y: 20, zoom: 0.7 }, left = { viewport, w: 800, h: 600, whole: true };
  it("frames a whole design again when the window changed while another page was open", () => {
    expect(cameraAgain(left, viewport, doc, 2600, 1240)).toEqual(frameFlat(doc, 2600, 1240));
  });
  it("keeps the middle of a view the user chose", () => {
    expect(cameraAgain({ ...left, whole: false }, viewport, doc, 1000, 700)).toEqual({ x: 110, y: 70, zoom: 0.7 });
  });
  it("leaves the camera alone at the same size, and for another design", () => {
    expect(cameraAgain(left, viewport, doc, 800, 600)).toBeNull();
    expect(cameraAgain(left, { ...viewport }, doc, 1000, 700)).toBeNull();
    expect(cameraAgain(null, viewport, doc, 1000, 700)).toBeNull();
  });
});

describe("roomFor", () => {
  it("leaves the rows above and below free, and the tip's place too until a run starts", () => {
    const rest = roomFor(700, 40, 44, 0, false), tip = roomFor(700, 40, 44, 90, false), run = roomFor(700, 40, 44, 0, true);
    expect(rest.top).toBeGreaterThan(40);
    expect(rest.bottom).toBeGreaterThan(44);
    expect(tip.bottom).toBeGreaterThan(rest.bottom);
    expect(run.bottom).toBeLessThan(rest.bottom);
  });
  it("lets the design use the height beside the zoom in a low canvas", () => {
    expect(roomFor(300, 40, 44, 0, true)).toEqual({ top: 64, bottom: 58 });
  });
});
