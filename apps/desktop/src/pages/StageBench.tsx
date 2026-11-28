// /dev/perf → Stage (development builds only): the G1 benchmark for the shared stage package.
// 60 shapes on a floor with wires, ~2,000 pooled packets, and 1,000 step changes. The
// numbers go in the report:
//   step change (build the display list, mount it, force layout) p50/p95/max < 16 ms;
//   fps with 60 shapes and 2,000 packets ≥ 60 (the display's rate);
//   heap and DOM nodes flat across 1,000 step changes.
import { useEffect, useRef, useState } from "react";
import {
  INK,
  PAPER,
  PacketField,
  SHAPES,
  Scene,
  SvgPackets,
  layersOf,
  lookOf,
  mount,
  ringFor,
  type Stream,
  type Theme,
} from "@katabox/stage";

const KINDS = ["app", "sql", "cache", "lb", "queue", "worker", "cdn", "stream", "search", "gateway"];
const COLS = 10;
const ROWS = 6; // 60 shapes

export interface StageBenchResult {
  shapes: number;
  packets: number;
  steps: number;
  stepP50: number;
  stepP95: number;
  stepMax: number;
  coldMs: number;
  fps: number;
  heapBeforeMb: number | null;
  heapAfterMb: number | null;
  domBefore: number;
  domAfter: number;
}

/** The benchmark scene at a step: every step changes the load of 10 shapes (a run's frame). */
export function benchScene(t: Theme, step: number) {
  const sc = new Scene(t);
  sc.floor({ x0: -2, x1: COLS * 3, y0: -2, y1: ROWS * 3 });
  const streams: Stream[] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const look = lookOf(KINDS[i % KINDS.length]!);
      const x = c * 3,
        y = r * 3;
      if (c + 1 < COLS) {
        const path = sc.wire([x, y], [x + 3, y]);
        // ~2,000 packets: 54 horizontal wires × 37.
        streams.push({ path, n: 37, col: i % 3 ? t.pkt.req : t.pkt.res, rate: 0.4 + (i % 5) * 0.05 });
      }
      const changed = (i + step) % 6 === 0;
      const load = changed ? ((step * 37 + i * 11) % 100) / 100 : 0.4;
      sc.prism({
        x,
        y,
        ring: look.shape === "crowd" ? SHAPES.cube(1) : ringFor(look, 0.8),
        h: look.h,
        fam: look.family,
        icon: look.icon,
        label: KINDS[i % KINDS.length],
        fill: load,
        badge: `${Math.round(load * 100)}%`,
        badgeCol: load > 0.85 ? t.pkt.bad : null,
      });
    }
  return { layers: layersOf(sc.build()), streams };
}

const heapMb = (): number | null => {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m ? Math.round((m.usedJSHeapSize / 1048576) * 10) / 10 : null;
};

const pct = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

export function StageBench() {
  const svgRef = useRef<SVGSVGElement>(null);
  const [result, setResult] = useState<StageBenchResult | null>(null);
  const [phase, setPhase] = useState("starting");

  useEffect(() => {
    const svg = svgRef.current!;
    const body = svg.querySelector("g.bench-body") as SVGGElement;
    const layer = svg.querySelector("g.bench-packets") as SVGGElement;
    const t = document.documentElement.classList.contains("dark") ? INK : PAPER;
    let cancelled = false;

    // Cold build (empty geometry cache for this theme's specs is likely: first step).
    const c0 = performance.now();
    let built = benchScene(t, 0);
    mount(body, built.layers);
    svg.getBBox();
    const coldMs = performance.now() - c0;

    const field = new PacketField();
    const packets = new SvgPackets(layer);
    field.set(built.streams);

    // 1) 1,000 step changes, one per animation frame (as a user stepping or a run's frames).
    const STEPS = 1000;
    const times: number[] = [];
    const domBefore = svg.getElementsByTagName("*").length;
    const heapBefore = heapMb();
    let step = 0;
    const stepFrame = () => {
      if (cancelled) return;
      const s0 = performance.now();
      built = benchScene(t, ++step);
      mount(body, built.layers);
      svg.getBBox(); // force layout: what the user waits for
      times.push(performance.now() - s0);
      if (step < STEPS) {
        setPhase(`steps ${step}/${STEPS}`);
        requestAnimationFrame(stepFrame);
      } else {
        packetsPhase(heapBefore, domBefore);
      }
    };

    // 2) 10 s of 60 shapes + ~2,000 packets.
    const packetsPhase = (heapBefore: number | null, domBefore: number) => {
      const domAfter = svg.getElementsByTagName("*").length;
      const heapAfter = heapMb();
      field.set(built.streams);
      const frames: number[] = [];
      const start = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const n = field.at((now - start) / 1000);
        packets.draw(field.out, n, t.ink);
        frames.push(now);
        if (now - start < 10_000) {
          setPhase(`packets ${Math.round((now - start) / 1000)} s`);
          requestAnimationFrame(tick);
        } else {
          const sorted = times.slice().sort((a, b) => a - b);
          const fps = Math.round(((frames.length - 1) * 1000) / (frames[frames.length - 1]! - frames[0]!));
          const res: StageBenchResult = {
            shapes: COLS * ROWS,
            packets: field.count,
            steps: times.length,
            stepP50: round(pct(sorted, 0.5)),
            stepP95: round(pct(sorted, 0.95)),
            stepMax: round(sorted[sorted.length - 1] ?? 0),
            coldMs: round(coldMs),
            fps,
            heapBeforeMb: heapBefore,
            heapAfterMb: heapAfter,
            domBefore,
            domAfter: domAfter,
          };
          (window as unknown as { __benchResult?: StageBenchResult }).__benchResult = res;
          setResult(res);
          setPhase("done");
        }
      };
      requestAnimationFrame(tick);
    };
    // `#/dev/perf?stage&manual`: wait for the driver (it forces a GC and reads the heap first).
    const w = window as unknown as { __benchGo?: () => void; __benchResult?: StageBenchResult; __benchSteps?: (n: number) => Promise<number[]> };
    // Extra rounds of step changes for the driver's heap check (after the cache has filled).
    w.__benchSteps = (n: number) =>
      new Promise((resolve) => {
        const out: number[] = [];
        const one = () => {
          const s0 = performance.now();
          built = benchScene(t, ++step);
          mount(body, built.layers);
          svg.getBBox();
          out.push(performance.now() - s0);
          if (out.length < n) requestAnimationFrame(one);
          else resolve(out);
        };
        requestAnimationFrame(one);
      });
    if (window.location.hash.includes("manual")) w.__benchGo = () => requestAnimationFrame(stepFrame);
    else requestAnimationFrame(stepFrame);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative h-full">
      <svg ref={svgRef} className="h-full w-full bg-canvas" viewBox="-500 -120 1500 760" role="img" aria-label="Stage benchmark">
        <g className="bench-body" />
        <g className="bench-packets" />
      </svg>
      <div className="absolute left-4 top-4 z-10 rounded-md border bg-card px-3 py-2 font-mono text-sm" data-testid="stage-bench">
        {result ? (
          <pre data-testid="stage-bench-result">{JSON.stringify(result, null, 1)}</pre>
        ) : (
          `Stage benchmark: ${phase}`
        )}
      </div>
    </div>
  );
}

const round = (v: number) => Math.round(v * 100) / 100;
