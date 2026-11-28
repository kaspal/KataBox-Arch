// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Timeline } from "./timeline";
import { PacketField, SvgPackets, CanvasPackets, sample, track, type Stream } from "./packets";
import { SyncBus, waterfall } from "./sync";
import { fitWhenVisible, validSize, viewBoxFor, type FitDeps } from "./fit";
import { svgMarkup } from "./export";
import { SVG_NS, h } from "../core/vnode";

describe("timeline", () => {
  it("seeks exactly: the same (step, t) gives the same frame, t from the step's start", () => {
    const tl = new Timeline({ steps: 4, stepMs: 1000 });
    tl.tick(5000);
    tl.seek(2, 250);
    expect(tl.tick(5100)).toEqual({ step: 2, t: 350, progress: 0.35, still: false });
    expect(tl.frameAt(2, 350)).toEqual(tl.tick(5100));
    tl.seek(9);
    expect(tl.step).toBe(3);
  });

  it("autoplays across steps without drift and stops at the end", () => {
    const tl = new Timeline({ steps: 3, stepMs: [1000, 500, 2000] });
    tl.autoplay = true;
    const seen: number[] = [];
    tl.onStep((f) => seen.push(f.step));
    tl.tick(0);
    expect(tl.tick(1499)).toMatchObject({ step: 1, t: 499 });
    expect(tl.tick(1500)).toMatchObject({ step: 2, t: 0 });
    expect(tl.tick(99999).step).toBe(2);
    expect(seen).toEqual([1, 2]);
  });

  it("shows still frames and never autoplays in reduced motion", () => {
    const tl = new Timeline({ steps: 3, stepMs: 100, stillMs: 40 });
    tl.reduced = true;
    tl.autoplay = true;
    tl.tick(0);
    expect(tl.tick(10_000)).toEqual({ step: 0, t: 40, progress: 0, still: true });
  });

  it("pauses and resumes from the same t", () => {
    const tl = new Timeline({ steps: 2, stepMs: 1000 });
    tl.tick(0);
    tl.tick(300);
    tl.pause();
    expect(tl.tick(900).t).toBe(300);
    tl.resume();
    expect(tl.tick(1000).t).toBe(400);
  });
});

describe("packets", () => {
  const streams: Stream[] = [
    { path: [[0, 0], [100, 0]], n: 4, col: "#f00", rate: 0.5 },
    { path: [[0, 0], [0, 50], [50, 50]], n: 2, col: "#0f0", rate: 1, off: 0.25, die: 0.6 },
  ];

  it("samples a path by length", () => {
    const tr = track([[0, 0], [10, 0], [10, 10]]);
    expect(sample(tr, 0.5)).toEqual([10, 0]);
    expect(sample(tr, 0.75)).toEqual([10, 5]);
    expect(sample(tr, 2)).toEqual([10, 10]);
  });

  it("is a pure function of time (deterministic seek)", () => {
    const a = new PacketField(),
      b = new PacketField();
    a.set(streams);
    b.set(streams);
    a.at(1.234);
    b.at(9);
    b.at(1.234);
    expect(b.out.slice(0, b.count)).toEqual(a.out.slice(0, a.count));
  });

  it("drops packets past `die`", () => {
    const f = new PacketField();
    f.set([{ path: [[0, 0], [10, 0]], n: 10, col: "#000", rate: 0, die: 0.45 }]);
    expect(f.at(0)).toBe(5);
  });

  it("reuses one SVG pool: no new elements once it has grown", () => {
    const layer = document.createElementNS(SVG_NS, "g") as SVGGElement;
    const svg = new SvgPackets(layer);
    const f = new PacketField();
    f.set(streams);
    for (let i = 0; i < 100; i++) svg.draw(f.out, f.at(i / 60), "#000");
    const size = svg.poolSize;
    for (let i = 0; i < 1000; i++) svg.draw(f.out, f.at(i / 60), "#000");
    expect(svg.poolSize).toBe(size);
    expect(layer.childNodes.length).toBe(size);
    svg.draw(f.out, 0, "#000");
    expect([...layer.children].every((c) => (c as SVGElement).style.display === "none")).toBe(true);
  });

  it("draws the same dots on a canvas, batching fills by colour", () => {
    const calls: string[] = [];
    const ctx = {
      canvas: { width: 10, height: 10 },
      clearRect: () => calls.push("clear"),
      beginPath: () => {},
      arc: () => calls.push("arc"),
      fill: () => {},
      stroke: () => {},
      lineWidth: 0,
      setTransform: () => {},
      set fillStyle(v: unknown) {
        calls.push(`fill ${String(v)}`);
      },
      get fillStyle() {
        return "";
      },
      strokeStyle: "",
    };
    const f = new PacketField();
    f.set(streams);
    new CanvasPackets(ctx).draw(f.out, f.at(0), "#000");
    expect(calls.filter((c) => c === "arc")).toHaveLength(f.count);
    expect(calls.filter((c) => c.startsWith("fill"))).toEqual(["fill #f00", "fill #0f0"]);
  });
});

describe("sync channels", () => {
  it("computes channels per step and notifies only on change", () => {
    const bus = new SyncBus({ codeLine: (s: number) => (s < 2 ? 1 : 3), counters: (s: number) => [{ label: "looks", value: s }] });
    const lines: (number | null)[] = [];
    bus.on("codeLine", (v) => lines.push(v));
    bus.set(0);
    bus.set(1);
    bus.set(2);
    expect(lines).toEqual([1, 3]);
    expect(bus.get("counters")).toEqual([{ label: "looks", value: 2 }]);
  });

  it("lays out a waterfall to scale", () => {
    const w = waterfall(
      [
        { name: "gateway", startMs: 0, endMs: 2400 },
        { name: "fraud", startMs: 230, endMs: 2330 },
      ],
      200,
    );
    expect(w[0]).toEqual({ name: "gateway", x: 0, y: 0, w: 200 });
    expect(w[1]!.x).toBeCloseTo(19.17, 1);
  });
});

describe("fit (D8)", () => {
  function fakeDeps() {
    let cb: ((v: boolean) => void) | null = null;
    const frames: (() => void)[] = [];
    const deps: FitDeps = {
      observe: (_el, fn) => {
        cb = fn;
        return () => (cb = null);
      },
      frame: (fn) => frames.push(fn),
      cancelFrame: () => {},
    };
    return { deps, show: (v: boolean) => cb?.(v), runFrame: () => frames.shift()?.(), pending: () => frames.length };
  }

  it("does not measure while hidden", () => {
    const f = fakeDeps();
    let measured = 0;
    fitWhenVisible(document.body, () => (measured++, { width: 10, height: 10 }), () => {}, f.deps);
    expect(measured).toBe(0);
    f.show(false);
    expect(measured).toBe(0);
  });

  it("measures once visible and retries each frame until the size is valid", () => {
    const f = fakeDeps();
    const sizes = [null, { width: 0, height: 0 }, { width: 300, height: 200 }];
    const applied: unknown[] = [];
    fitWhenVisible(document.body, () => sizes.shift() ?? null, (s) => applied.push(s), f.deps);
    f.show(true);
    expect(applied).toEqual([]);
    f.runFrame();
    f.runFrame();
    expect(applied).toEqual([{ width: 300, height: 200 }]);
    expect(f.pending()).toBe(0);
  });

  it("measures again when it becomes visible again", () => {
    const f = fakeDeps();
    let n = 0;
    fitWhenVisible(document.body, () => ({ width: 1, height: 1 }), () => n++, f.deps);
    f.show(true);
    f.show(false);
    f.show(true);
    expect(n).toBe(2);
    expect(validSize({ width: NaN, height: 1 })).toBe(false);
    expect(viewBoxFor({ x: 0, y: 0, width: 100, height: 50 })).toBe("-16 -16 132 82");
  });
});

describe("export", () => {
  it("writes standalone SVG with a title", () => {
    const s = svgMarkup([h("circle", { r: 3 })], { viewBox: "0 0 10 10", width: 100, height: 100, title: "a <b>" });
    expect(s).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="100" height="100"><title>a &lt;b&gt;</title><circle r="3"/></svg>');
  });
});

describe("packet pools across scenes", () => {
  it("a new pool on the same layer adopts the old circles instead of adding more", () => {
    const layer = document.createElementNS(SVG_NS, "g") as SVGGElement;
    const f = new PacketField();
    f.set([{ path: [[0, 0], [10, 0]], n: 20, col: "#f00", rate: 1 }]);
    for (let k = 0; k < 50; k++) new SvgPackets(layer).draw(f.out, f.at(k / 30), "#000");
    expect(layer.childNodes.length).toBe(20);
  });
});
