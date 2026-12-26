// The living diagram's rules, on every shipped design where that matters. What it looks like is
// checked in the real app; here: nothing runs through a part, both views agree on where things
// are, balls go the right way, and every kind has its own look.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fakeFlow } from "@/test/fakeCanvas";
import fixture from "@/test/fixtures/registry.json";
import { GLYPHS } from "@/solve/glyphs";
import { apart, Camera, fitFrame, spreadOf, UNIT } from "./camera";
import { wireFaults } from "./check";
import { waitingShown } from "./deco";
import { travelsIn } from "./Legend";
import { blocksOf, KINDS, lookOf, sizeOf } from "./kinds";
import { placeLabels, wrap, type LabelItem } from "./labels";
import { meet } from "./math";
import { along, routeWires, track } from "./route";
import { ANSWER, CalmTraffic, FAILED, HIT, LiveTraffic, MESSAGE, REQUEST } from "./traffic";
import type { Diagram, FlowPart, FlowWire } from "./types";

const root = path.resolve(import.meta.dirname, "../../../../content");
type Saved = { nodes: { id: string; kind: string; label: string; position: { x: number; y: number } }[]; edges: { id: string; from: string; to: string }[] };
const shipped = fs
  .readdirSync(root, { recursive: true, encoding: "utf8" })
  .filter((f) => f.endsWith(".kbarch"))
  .map((f) => {
    const raw = JSON.parse(fs.readFileSync(path.join(root, f), "utf8")) as Saved & { design?: Saved }, d = raw.design ?? raw;
    return {
      name: f.replaceAll("\\", "/"),
      diagram: {
        parts: d.nodes.map((n): FlowPart => ({ id: n.id, kind: n.kind, x: n.position.x + 104, y: n.position.y + 32, name: n.label || n.kind })),
        wires: d.edges.map((e): FlowWire => ({ id: e.id, from: e.from, to: e.to, kind: "request" })),
      } satisfies Diagram,
    };
  });
const part = (id: string, x: number, y: number, kind = "app"): FlowPart => ({ id, kind, x, y, name: id });
const wire = (id: string, from: string, to: string, kind: FlowWire["kind"] = "request"): FlowWire => ({ id, from, to, kind });

describe("kinds", () => {
  it("gives every kind of the registry a body, a family and a glyph", () => {
    const kinds = (fixture as unknown as { registry: { kinds: { kind: string; icon: string }[] } }).registry.kinds;
    expect(kinds).toHaveLength(42);
    for (const k of kinds) {
      expect(KINDS[k.kind], k.kind).toBeDefined();
      expect(GLYPHS[k.kind], k.kind).toBeTruthy();
      expect(blocksOf(lookOf(k.kind)[1], false).length).toBeGreaterThan(0);
    }
    expect(Object.keys(KINDS)).toHaveLength(42);
  });
  it("lets a dead part sink", () => {
    for (const k of Object.keys(KINDS)) expect(sizeOf(k, true).h, k).toBeLessThanOrEqual(sizeOf(k).h);
  });
});

describe("camera", () => {
  const spread = { ux: 60, uy: 36, yaw: 1 as const }, iso = { k: 30, ox: 400, oy: 200 }, flat = { k: UNIT * 0.8, ox: 12, oy: 34 };
  it("is React Flow's viewport in 2D", () => {
    const cam = new Camera();
    cam.set(1, spread, iso, flat, [0, 0]);
    const [x, y] = cam.at(260, 112);
    expect(x).toBeCloseTo(260 * 0.8 + 12);
    expect(y).toBeCloseTo(112 * 0.8 + 34);
  });
  it("finds the floor point under the pointer, in both views and between them", () => {
    for (const v of [0, 0.4, 1])
      for (const yaw of [1, -1] as const) {
        const cam = new Camera();
        cam.set(v, { ...spread, yaw }, iso, flat, [300, 200]);
        const [x, y] = cam.at(310, -95), [px, py] = cam.floor(x, y);
        expect(px).toBeCloseTo(310);
        expect(py).toBeCloseTo(-95);
      }
  });
  it("runs the longest direction from left to right", () => {
    const wide = [part("a", 0, 0), part("b", 260, 0), part("c", 520, 0)], tall = [part("a", 0, 0), part("b", 0, 112), part("c", 0, 224)];
    for (const list of [wide, tall]) {
      const cam = new Camera();
      cam.set(0, spreadOf(list), iso, flat, [0, 0]);
      const xs = list.map((p) => cam.at(p.x, p.y)[0]);
      expect(xs[1]!).toBeGreaterThan(xs[0]!);
      expect(xs[2]!).toBeGreaterThan(xs[1]!);
    }
  });
  it("keeps everything inside the frame", () => {
    const f = fitFrame([{ X: 0, Y: 0, u: [1, 1, 1, 1], px: [0, 50, 0, 50] }, { X: 10, Y: 4, u: [1, 1, 1, 1], px: [0, 90, 30, 0] }], 800, 400, [20, 20, 20, 20], 4, 200);
    expect(f.ox - f.k - 50).toBeGreaterThanOrEqual(19.9);
    expect(f.ox + 11 * f.k + 90).toBeLessThanOrEqual(780.1);
    expect(f.oy + 5 * f.k + 30).toBeLessThanOrEqual(380.1);
  });
  it("shows cards saved on the same spot side by side, and leaves the others alone", () => {
    const list = [part("a", 0, 0), part("b", 0, 0), part("c", 400, 0)], out = apart(list);
    expect(out[0]).toBe(list[0]);
    expect(out[2]).toBe(list[2]);
    expect(Math.hypot(out[1]!.x, out[1]!.y)).toBeGreaterThan(80);
    expect(list[1]!.x).toBe(0);
    expect(apart([list[0]!, list[2]!])).toHaveLength(2);
  });
});

describe("wires", () => {
  it("runs no wire through a part, in any shipped design", () => {
    expect(shipped.length).toBeGreaterThan(1000);
    const faults: string[] = [];
    for (const { name, diagram } of shipped) {
      const parts = apart(diagram.parts), routes = routeWires(parts, diagram.wires, spreadOf(parts));
      const list = diagram.wires.flatMap((w) => (routes.has(w.id) ? [{ ...w, path: routes.get(w.id)! }] : []));
      expect(list.length, name).toBe(diagram.wires.length);
      for (const w of wireFaults(diagram, list)) faults.push(`${name}: ${w}`);
    }
    expect(faults).toEqual([]);
  });
  it("ends each wire at its own two parts, in the right order", () => {
    const parts = [part("a", 0, 0), part("b", 520, 224)], p = routeWires(parts, [wire("w", "a", "b")], spreadOf(parts)).get("w")!;
    expect(p[0]).toEqual([0, 0]);
    expect(p[p.length - 1]).toEqual([520, 224]);
  });
  it("keeps two wires between the same parts apart", () => {
    const parts = [part("a", 0, 0), part("b", 300, 0)], r = routeWires(parts, [wire("w", "a", "b"), wire("v", "b", "a")], spreadOf(parts));
    expect(Math.abs(r.get("w")![0]![1] - r.get("v")![0]![1])).toBeGreaterThan(12);
  });
  it("measures a track so a ball moves evenly along it", () => {
    const t = track([[0, 0], [100, 0], [100, 100]]), o: [number, number, number, number] = [0, 0, 0, 0];
    along(t, 0, o);
    expect([o[0], o[1]]).toEqual([0, 0]);
    along(t, 1, o);
    expect([o[0], o[1]]).toEqual([100, 100]);
    expect(t.len).toBeLessThan(200);
  });
});

describe("names", () => {
  const item = (id: string, x: number, y: number, over: Partial<LabelItem> = {}): LabelItem => ({ id, body: { x, y, w: 60, h: 60 }, blocks: [{ lines: [id], w: 80, h: 30, sub: false, wrapped: false, bar: true }], ...over });
  it("goes under its part, or beside it when a wire leaves there", () => {
    expect(placeLabels([item("a", 0, 0)], [], [], 1).get("a")!.side).toBe("below");
    expect(placeLabels([item("a", 0, 0)], [[[30, 30], [30, 300]]], [], 1).get("a")!.side).toBe("right");
  });
  it("never puts one name on another, or on a part", () => {
    const items = [0, 1, 2, 3].flatMap((c) => [0, 1, 2].map((r) => item(`n${c}${r}`, c * 170, r * 112))), out = [...placeLabels(items, [], [], 1).values()].filter((p) => p.shown);
    expect(out).toHaveLength(12);
    for (const p of out) {
      for (const q of out) if (p !== q) expect(meet(p.rect, q.rect)).toBe(false);
      for (const b of items) if (b.id !== p.id) expect(meet(p.rect, b.body)).toBe(false);
    }
  });
  it("leaves a name out when there is no room, unless it must show", () => {
    const wall = [-1, 0, 1].flatMap((c) => [-1, 0, 1].map((r) => item(`w${c}${r}`, c * 62, r * 62, { blocks: [] }))).filter((i) => i.id !== "w00");
    expect(placeLabels([...wall, item("a", 0, 0)], [], [], 1).get("a")!.shown).toBe(false);
    expect(placeLabels([...wall, item("a", 0, 0, { pinned: true })], [], [], 1).get("a")!.shown).toBe(true);
  });
  it("breaks a long name in two at a space", () => {
    expect(wrap("Connection pooler", (s) => s.length)).toEqual(["Connection", "pooler"]);
    expect(wrap("PostgreSQL", (s) => s.length)).toBeNull();
  });
});

describe("traffic", () => {
  const frame = (types: number[]) => ({ windowMs: 33, packetCount: types.length, packetEdge: types.map(() => 0), packetType: types, packetStart: types.map(() => 0), packetTravel: types.map(() => 10) });
  const see = (t: LiveTraffic, from: number, to: number) => {
    const out: { kind: number; u: number; clock: number }[] = [];
    for (t.clock = from; t.clock < to; t.clock += 20) t.each((_, u, kind) => out.push({ kind, u, clock: t.clock }));
    return out;
  };
  const live = (kind: FlowWire["kind"] = "request") => {
    const t = new LiveTraffic();
    t.setWires([260], [kind]);
    return t;
  };
  it("sends a request out and its answer back", () => {
    const t = live();
    t.push(frame([0]));
    const all = see(t, 0, 3000), out = all.filter((m) => m.kind === REQUEST), back = all.filter((m) => m.kind === ANSWER);
    expect(out[0]!.u).toBeLessThan(out[out.length - 1]!.u);
    expect(back[0]!.u).toBeGreaterThan(back[back.length - 1]!.u);
    expect(back[0]!.clock).toBeGreaterThanOrEqual(out[out.length - 1]!.clock);
  });
  it("never answers a request that was dropped", () => {
    const t = live();
    t.push(frame([32, 0]));
    const all = see(t, 0, 3000);
    expect(all.some((m) => m.kind === FAILED)).toBe(true);
    expect(all.some((m) => m.kind === ANSWER)).toBe(false);
  });
  it("brings errors back, not answers, past a part that depends on a failing one", () => {
    // users -> app -> database, and app -> cache; every request dies at the database.
    const kinds = (errorRate: number) => {
      const t = new LiveTraffic(), seen = [new Set<number>(), new Set<number>(), new Set<number>()];
      t.setWires([260, 260, 260], ["request", "request", "request"], [["users", "app"], ["app", "db"], ["app", "cache"]]);
      for (let i = 0; i < 90; i++) {
        t.push({ ...frame([32, 0, 0]), packetEdge: [1, 0, 2], errorRate });
        t.clock += 33;
        t.each((w, _, kind) => seen[w]!.add(kind));
      }
      return seen;
    };
    const all = kinds(1);
    expect([...all[0]!].sort()).toEqual([REQUEST, FAILED]);
    expect([...all[1]!]).toEqual([FAILED]);
    expect(all[2]!.has(ANSWER)).toBe(true);
    // When only some fail, some answers still arrive.
    expect(kinds(0.3)[0]!.has(ANSWER)).toBe(true);
  });
  it("lets a hop against its wire travel backwards, and a message get no answer", () => {
    const t = live("message");
    t.push(frame([64 | 8]));
    const all = see(t, 0, 3000);
    expect(new Set(all.map((m) => m.kind))).toEqual(new Set([MESSAGE]));
    expect(all[0]!.u).toBeGreaterThan(all[all.length - 1]!.u);
  });
  it("keeps the balls of a busy wire apart", () => {
    const t = live();
    for (let i = 0; i < 60; i++) {
      t.push(frame([0, 0, 0, 0]));
      t.clock += 33;
    }
    const at: number[] = [];
    t.each((_, u, kind) => kind === REQUEST && at.push(u * 260));
    at.sort((a, b) => a - b);
    expect(at.length).toBeGreaterThan(3);
    // Between a third and two thirds of the way they run at full speed.
    const mid = at.filter((x) => x > 85 && x < 175);
    for (let i = 1; i < mid.length; i++) expect(mid[i]! - mid[i - 1]!).toBeGreaterThan(20);
  });
  it("keeps only a few hit and drop marks per frame, and says nothing for a paused one", () => {
    const t = live();
    t.push(frame([...Array(40).fill(16), ...Array(40).fill(32)]));
    t.clock = 1;
    const marks: number[] = [];
    t.each((_, __, kind) => marks.push(kind));
    expect(marks.filter((k) => k === HIT)).toHaveLength(2);
    expect(marks.filter((k) => k === FAILED)).toHaveLength(5);
    const paused = live();
    paused.push({ ...frame([0, 0]), windowMs: 0 });
    expect(paused.busy).toBe(false);
  });
  it("leaves wider gaps for Few and narrower ones for Many (Settings → Canvas)", () => {
    const count = (spacing: number) => {
      const t = live();
      t.spacing = spacing;
      for (let i = 0; i < 60; i++) {
        t.push(frame([0, 0, 0, 0]));
        t.clock += 33;
      }
      return t.count();
    };
    expect(count(2.5)).toBeLessThan(count(1));
    expect(count(0.5)).toBeGreaterThan(count(1));
  });
  it("shows a dead part answering nobody, even in a calm picture", () => {
    const c = new CalmTraffic(), kinds = new Set<number>();
    c.wires = [{ len: 260, kind: "request", rate: 1, fan: 1 }];
    c.fails = [true];
    for (let i = 0; i < 200; i++) {
      c.clock += 0.05;
      c.each((_, __, kind) => kinds.add(kind));
    }
    expect(kinds.has(ANSWER)).toBe(false);
    expect(kinds.has(FAILED)).toBe(true);
  });
  it("turns a share of a calm wire's requests away, and answers the rest", () => {
    const c = new CalmTraffic(), seen: number[] = [];
    c.wires = [{ len: 260, kind: "request", rate: 2, fan: 1, refused: 0.5 }];
    c.fails = [false];
    for (let i = 0; i < 2000; i++) {
      c.clock += 0.05;
      c.each((_, u, kind) => (kind === FAILED || (kind === REQUEST && u > 0.8)) && seen.push(kind));
    }
    const share = seen.filter((k) => k === FAILED).length / seen.length;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
  });
  it("shows a longer line for more waiting, and none for nobody", () => {
    expect(waitingShown(0)).toBe(0);
    expect(waitingShown(1)).toBeGreaterThan(0);
    expect(waitingShown(500)).toBeGreaterThan(waitingShown(3));
  });
});

describe("the engine", () => {
  const make = (d: Diagram) => {
    const f = fakeFlow();
    f.setView("iso", false);
    f.show(d);
    f.size(1200, 800, 1);
    return f;
  };
  const d: Diagram = { parts: [part("a", 0, 0), part("b", 260, 0), part("c", 260, 170)], wires: [wire("w", "a", "b"), wire("x", "b", "c")] };

  it("finds the part, the wire or nothing under a point, in both views", () => {
    const f = make(d);
    for (const view of ["iso", "2d"] as const) {
      f.setView(view, false);
      for (const p of d.parts) {
        const [x, y] = f.screenOf(p.x, p.y);
        expect(f.hit(x, y)).toEqual({ type: "part", id: p.id });
      }
      const [x, y] = f.screenOf(130, 0);
      expect(f.hit(x, y)).toEqual({ type: "wire", id: "w" });
      expect(f.hit(3, 3)).toBeNull();
    }
    f.destroy();
  });
  it("turns the camera in under a second and ends exactly on the other view", () => {
    const f = make(d);
    f.setView("2d");
    expect(f.turning).toBe(true);
    f.step(400);
    expect(f.turning).toBe(true);
    f.step(590);
    expect(f.turning).toBe(false);
    expect(f.view).toBe("2d");
    f.destroy();
  });
  it("starts every change from what is on screen", () => {
    const f = make(d), before = f.boxOf("b")!;
    f.freeze(true);
    f.show({ ...d, parts: d.parts.map((p) => (p.id === "b" ? { ...p, x: 520 } : p)) }, 600);
    expect(f.boxOf("b")!.x).toBeCloseTo(before.x);
    f.step(700);
    expect(f.boxOf("b")!.x).toBeGreaterThan(before.x + 40);
    f.destroy();
  });
  it("keeps the floor's scale while something is dragged", () => {
    const f = make(d), other = f.screenOf(0, 0);
    f.freeze(true);
    f.show({ ...d, parts: d.parts.map((p) => (p.id === "c" ? { ...p, x: 900, y: 700 } : p)) });
    expect(f.screenOf(0, 0)).toEqual(other);
    f.destroy();
  });
  it("jumps straight to the end with reduced motion", () => {
    const f = make(d);
    f.setReduced(true);
    f.setView("2d");
    expect(f.turning).toBe(false);
    f.destroy();
  });
  it("says down and overloaded from what was measured", () => {
    const f = make(d);
    f.setLoads({ a: { util: 20, queue: 0, down: false, overloaded: false }, b: { util: 0, queue: 0, down: true, overloaded: false }, c: { util: 99, queue: 40, down: false, overloaded: true } });
    f.draw();
    expect(f.report().tags).toHaveLength(2);
    f.setLoads(null);
    expect(f.report().tags).toHaveLength(0);
    f.destroy();
  });
  it("shows a new part's measured load as it is, from the first frame", () => {
    const f = make({ parts: [], wires: [] }), said = vi.fn(() => "");
    f.setWords({ ...f.words, load: said });
    f.setLoads(Object.fromEntries(d.parts.map((p) => [p.id, { util: 72, queue: 0, down: false, overloaded: false }])));
    f.show(d);
    f.draw();
    expect(said).toHaveBeenCalledWith(72, false);
    f.destroy();
  });
  it("makes room for the loads in the editor, unless the user moved the camera or the design", () => {
    const loads = Object.fromEntries(d.parts.map((p) => [p.id, { util: 72, queue: 0, down: false, overloaded: false }]));
    const again = (touch: (f: ReturnType<typeof fakeFlow>) => void) => {
      const f = fakeFlow({ exact: true });
      f.show(d);
      f.size(1200, 800, 1);
      f.fit(false);
      touch(f);
      const fit = vi.spyOn(f, "fit");
      f.setLoads(loads);
      f.destroy();
      return fit.mock.calls.length;
    };
    expect(again(() => {})).toBe(1);
    expect(again((f) => f.panBy(30, 0))).toBe(0);
    expect(again((f) => f.show({ ...d, parts: d.parts.map((p) => ({ ...p, x: p.x + 40 })) }))).toBe(0);
  });
  it("frames the picture again, once, when a part in trouble pushes its name out of the room", () => {
    const load = (util: number) => Object.fromEntries(d.parts.map((p) => [p.id, { util, queue: 0, down: false, overloaded: util > 99 }]));
    // The room below shrinks after the first look: what a name does that finds another side.
    let below = 28;
    const f = fakeFlow({ pad: () => [28, 28, below, 28] });
    f.show(d);
    f.setReduced(true);
    f.size(1000, 700, 1);
    f.setLoads(load(20));
    f.draw();
    const fit = vi.spyOn(f, "fit");
    below = 300;
    f.setLoads(load(100));
    f.draw();
    expect(fit).toHaveBeenCalledTimes(1);
    f.draw();
    f.draw();
    expect(fit).toHaveBeenCalledTimes(1);
    for (const n of f.report().names.filter((x) => x.shown)) expect(n.rect.y + n.rect.h).toBeLessThanOrEqual(700 - below + 12);
    f.destroy();
  });
  it("runs one loop, also when a frame asks for the next one itself", () => {
    const asked: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => asked.push(cb));
    const f = make(d), draw = f.draw.bind(f);
    f.draw = () => (draw(), f.kick());
    f.kick();
    for (let i = 1; i < 5; i++) asked.splice(0).forEach((cb) => cb(i * 16));
    expect(asked).toHaveLength(1);
    f.destroy();
    vi.unstubAllGlobals();
  });
  it("writes protocol names on the wires when asked, and keeps them off the parts", () => {
    const text = vi.fn(), f = make({ ...d, wires: d.wires.map((w) => ({ ...w, label: "HTTP", labelShown: true })) });
    f.paint.pill = text;
    f.draw();
    expect(text.mock.calls.filter((c) => c[2] === "HTTP")).toHaveLength(d.wires.length);
    f.destroy();
  });
});
describe("the legend", () => {
  it("names only what the design can show", () => {
    const wire = (kind: "request" | "message" | "copy") => ({ id: kind, from: "a", to: "b", kind });
    expect(travelsIn({ parts: [], wires: [wire("request")] })).toEqual(["request", "answer"]);
    expect(travelsIn({ parts: [], wires: [wire("copy"), wire("message")] }, true)).toEqual(["failed", "message", "copy"]);
  });
});
