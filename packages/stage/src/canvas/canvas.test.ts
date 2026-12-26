// The renderer without a canvas: the camera, moves that change direction midway, depth
// order, label placement and the quality ladder.
import { describe, expect, it } from "vitest";
import { fit, MIN_PX, type Viewport } from "./camera";
import { Motion, MOVE_MS, solidOf } from "./motion";
import { depthOrder, infront } from "./order";
import { inView } from "./shape";
import { LEVELS, Quality } from "./quality";
import { problemsOf } from "./verify";
import { contrast, faceColour, labelColour } from "./draw";
import { FAMILIES, MARKS, THEME_NAMES, THEMES } from "./theme";
import type { Box, Pose, Shot } from "./types";

const box: Box = [-1, 9, -1, 1, 0, 1];
const shot: Shot = { box, flat: "top", yaw: 45, room: [0, 0, 0, 0], text: { fs: 0.5, at: "front" } };
const view: Viewport = { w: 384, h: 366, pad: [16, 16, 16, 16] };
const corners = (b: Box) => [0, 1].flatMap((x) => [2, 3].flatMap((y) => [4, 5].map((z) => [b[x]!, b[y]!, b[z]!] as const)));

describe("camera", () => {
  it("keeps the whole box inside its padding in both views and in between", () => {
    const s = { ...shot, text: null };
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      const cam = fit(s, [box], undefined, view, v);
      expect(cam.whole).toBe(true);
      for (const [x, y, z] of corners(box)) {
        const [px, py] = cam.project(x, y, z);
        expect(px).toBeGreaterThanOrEqual(15.9);
        expect(px).toBeLessThanOrEqual(368.1);
        expect(py).toBeGreaterThanOrEqual(15.9);
        expect(py).toBeLessThanOrEqual(350.1);
      }
    }
  });
  it("looks straight down in 2D, and from the front at bars", () => {
    const top = fit(shot, [box], undefined, view, 1);
    expect(top.project(2, 0, 0)).toEqual(top.project(2, 0, 5));
    const front = fit({ ...shot, flat: "front" }, [box], undefined, view, 1);
    expect(front.project(2, 0, 0)[1]).toBeCloseTo(front.project(2, 3, 0)[1]);
    expect(front.project(2, 0, 1)[1]).toBeLessThan(front.project(2, 0, 0)[1]);
  });
  it("zooms in on the action when the whole would be too small to read", () => {
    const wide: Box = [-1, 60, -1, 1, 0, 1], focus: Box = [40, 44, -1, 1, 0, 1];
    const cam = fit({ ...shot, box: wide }, [wide], focus, view, 1);
    expect(cam.whole).toBe(false);
    expect(cam.k * 0.5).toBeGreaterThanOrEqual(MIN_PX - 1e-6);
    const [x] = cam.project(42, 0, 0);
    expect(x).toBeGreaterThan(100);
    expect(x).toBeLessThan(284);
    expect(cam.spill).toEqual([false, true, false, true]);
    // Pinching out reaches the whole scene.
    expect(fit({ ...shot, box: wide }, [wide], focus, view, 1, { zoom: 0.01, dx: 0, dy: 0 }).whole).toBe(true);
  });
});

const theme = THEMES.paper;
const at = (x: number, extra = {}): Pose => ({ pieces: { a: { x, y: 0, ...extra } }, pins: [{ id: "i", x, y: 0.7, t: "i", c: "i" }] });

describe("moves", () => {
  it("a new target in the middle of a move starts from what is on screen", () => {
    const m = new Motion();
    m.to(at(0), [box], theme, 0);
    m.to(at(5, { f: "red" }), [box], theme);
    m.step(MOVE_MS / 2);
    const mid = m.solids.get("a")!, pin = m.pins.get("i")!;
    expect(mid.x).toBeGreaterThan(1);
    expect(mid.x).toBeLessThan(4);
    m.to(at(-3), [box], theme);
    const now = m.solids.get("a")!;
    expect(now.x).toBeCloseTo(mid.x, 6);
    expect(now.z).toBeCloseTo(mid.z, 6);
    expect(now.c[0][0]).toBeCloseTo(mid.c[0][0], 3);
    expect(m.pins.get("i")!.x).toBeCloseTo(pin.x, 6);
    // Nothing is queued: it goes straight to the new target and stops there.
    let last = now.x;
    while (m.busy) {
      m.step(16);
      expect(m.solids.get("a")!.x).toBeLessThanOrEqual(last + 1e-9);
      last = m.solids.get("a")!.x;
    }
    expect(last).toBe(-3);
  });
  it("retargets in the air: a hop never drops to the floor at once", () => {
    const m = new Motion();
    m.to(at(0), [box], theme, 0);
    m.to(at(4, { hop: 1.4 }), [box], theme);
    m.step(MOVE_MS / 2);
    const z = m.solids.get("a")!.z;
    expect(z).toBeGreaterThan(1);
    m.to(at(0), [box], theme);
    expect(m.solids.get("a")!.z).toBeCloseTo(z, 6);
    m.step(16);
    expect(Math.abs(m.solids.get("a")!.z - z)).toBeLessThan(0.35);
  });
  it("pieces that leave fade and are gone at the end; a time of 0 is a cut", () => {
    const m = new Motion();
    m.to(at(0), [box], theme, 0);
    expect(m.busy).toBe(false);
    m.to({ pieces: { b: { x: 1, y: 0 } } }, [box], theme);
    m.step(60);
    expect(m.solids.get("a")!.a).toBeLessThan(1);
    m.step(5000);
    expect([...m.solids.keys()]).toEqual(["b"]);
    expect(m.pins.size).toBe(0);
    m.to(at(3), [box], theme, 0);
    expect(m.solids.get("a")!.x).toBe(3);
  });
  it("a new theme repaints without moving anything", () => {
    const m = new Motion();
    m.to(at(2), [box], theme, 0);
    m.recolour(THEMES.ink);
    expect(m.solids.get("a")!).toMatchObject({ x: 2, c: THEMES.ink.fam.sand });
  });
});

describe("depth order", () => {
  const cam = fit({ ...shot, text: null }, [box], undefined, view, 0);
  const cube = (id: string, x: number, y: number, z = 0, o = {}) => ({ id, x, y, z, w: 0.9, d: 0.9, h: 0.8, ...o });
  const order = (list: ReturnType<typeof cube>[]) => depthOrder(list, true, cam.project).map((p) => p.id);

  it("draws far to near, whatever order they come in", () => {
    const row = [cube("c", 2, 0), cube("a", 0, 0), cube("b", 1, 0)];
    expect(order(row)).toEqual(["a", "b", "c"]);
    expect(order([cube("front", 0, 1), cube("back", 0, 0)])).toEqual(["back", "front"]);
    expect(order([cube("up", 0, 0, 0.8), cube("down", 0, 0)])).toEqual(["down", "up"]);
  });
  it("a tall bar behind a wide low tray stays behind it", () => {
    // By their centres alone the tray would be farther away.
    const tray = cube("tray", 0, 1, 0, { w: 9, h: 0.3 }), bar = cube("bar", 3, 0, 0, { h: 3 });
    expect(infront(tray, bar, true)).toBe(1);
    expect(order([tray, bar])).toEqual(["bar", "tray"]);
  });
  it("ten thousand solids are put in order without comparing each with every other", () => {
    const many = Array.from({ length: 10_000 }, (_, k) => cube(`${k}`, k % 100, Math.floor(k / 100)));
    const at = new Map(order(many.reverse()).map((id, k) => [id, k]));
    expect(at.size).toBe(10_000);
    for (let k = 0; k < 9_899; k++) if (k % 100 < 99) {
      expect(at.get(`${k}`)! < at.get(`${k + 1}`)!).toBe(true);
      expect(at.get(`${k}`)! < at.get(`${k + 100}`)!).toBe(true);
    }
  });
  it("what is far outside the canvas is left out, what touches it is not", () => {
    const theme = THEMES.paper, solid = (x: number, y: number) => solidOf("a", { x, y }, theme);
    const edge = cam.project(0, 0), out = 40;
    expect(inView(solid(0, 0), cam, edge[0] + 1, edge[1] + 1)).toBe(true);
    expect(inView(solid(0, 0), cam, edge[0] - 1, edge[1] - 1)).toBe(true);
    expect(inView(solid(out, out), cam, view.w, view.h)).toBe(false);
  });
  it("solids that pass through each other still all get drawn", () => {
    expect(order([cube("a", 0, 0), cube("b", 0.3, 0.2), cube("c", 0.1, 0.4)]).sort()).toEqual(["a", "b", "c"]);
  });
});

describe("quality", () => {
  it("drops shadows first, then resolution, and comes back when there is room", () => {
    const q = new Quality();
    const run = (gap: number, n: number) => { for (let k = 0; k < n; k++) q.frame(gap); };
    run(8.3, 48);
    expect(q.level).toBe(0);
    run(34, 24);
    expect(LEVELS[q.level]).toMatchObject({ scale: 2, shadows: 3 });
    run(34, 24);
    expect(LEVELS[q.level]!.scale).toBeLessThan(2);
    run(8.3, 24 * 400);
    expect(q.level).toBe(0);
  });
});

describe("the layout check", () => {
  const seen = (pose: Pose, keepOut = [] as { x: number; y: number; w: number; h: number }[]) => problemsOf(pose, shot, view, "2d", keepOut);
  const block = (x: number, t: string) => ({ x, y: 0, t, lt: "top" as const });
  it("passes a clean row and names what is wrong with a bad one", () => {
    expect(seen({ pieces: { a: block(0, "1"), b: block(2, "2") } })).toEqual([]);
    expect(seen({ pieces: { a: block(0, "123456") } }).join()).toContain('"123456" is wider than a');
    expect(seen({ pieces: { a: { ...block(0, "1"), fs: 0.1 } } }).join()).toContain("px");
    expect(seen({ pieces: { a: block(0, "1"), lid: { x: 0, y: 0, z: 2 } } }).join()).toContain("lid covers the value of a");
    expect(seen({ pieces: { a: block(0, "1") } }, [{ x: 0, y: 0, w: 384, h: 366 }]).join()).toContain("the controls cover the value of a");
  });
});

describe("themes", () => {
  it.each(THEME_NAMES)("%s: text reads on every solid, label and floor", (name) => {
    const t = THEMES[name], least = t.hc ? 7 : 4.5;
    expect(t.name).toBe(name);
    for (const f of FAMILIES)
      for (const dim of [0, 1]) for (const face of [0, 1] as const) {
        const s = solidOf("a", { x: 0, y: 0, f, dim }, t);
        expect(contrast(labelColour(s, t, face), faceColour(s, t, face)), `${f} dim ${dim} face ${face}`).toBeGreaterThanOrEqual(dim ? 4.5 : least);
      }
    for (const [tone, c] of Object.entries(t.tone)) {
      expect(contrast(t.onTone, c), `pointer ${tone}`).toBeGreaterThanOrEqual(least);
      expect(contrast(c, t.bg), `line ${tone}`).toBeGreaterThanOrEqual(3);
    }
    for (const c of [t.ink, t.muted]) for (const under of [t.bg, t.bg2, t.pill]) expect(contrast(c, under)).toBeGreaterThanOrEqual(least);
    expect(contrast(t.onSlab, t.fam.slab[1])).toBeGreaterThanOrEqual(least);
  });
  it("high contrast: every outline stands out, nothing is lit or shaded, and each state has its own line", () => {
    for (const name of ["paper-hc", "ink-hc"] as const) {
      const t = THEMES[name];
      expect([t.shadowAlpha, t.gridAlpha]).toEqual([0, 0]);
      for (const f of FAMILIES) expect(contrast(t.fam[f][3], t.bg)).toBeGreaterThanOrEqual(7);
    }
    const lines = Object.values(MARKS).map((m) => JSON.stringify(m));
    expect(new Set(lines).size).toBe(FAMILIES.length - 3);
  });
  it("a new theme in the middle of a move recolours it and lets it go on", () => {
    const m = new Motion();
    m.to(at(0), [box], theme, 0);
    m.to(at(5, { f: "red" }), [box], theme);
    m.step(MOVE_MS / 2);
    const x = m.solids.get("a")!.x;
    m.recolour(THEMES.ink);
    expect(m.busy).toBe(true);
    expect(m.solids.get("a")!.x).toBe(x);
    m.step(5000);
    expect(m.solids.get("a")!.x).toBe(5);
    expect(m.solids.get("a")!.c).toEqual(THEMES.ink.fam.red);
    m.recolour(THEMES.blueprint);
    expect(m.solids.get("a")!.c).toEqual(THEMES.blueprint.fam.red);
  });
});
