// Packets: streams of dots riding screen paths. Positions are a pure function of time (the
// same t gives the same dots), written into a reusable buffer, then drawn by one pooled
// backend: SVG circles (scenes) or a canvas (the editor's dense runs). No per-frame
// allocation once the pool and buffer have grown.

import type { Pt } from "../core/vnode";
import { SVG_NS } from "../core/vnode";

export interface Stream {
  path: readonly Pt[];
  /** Packets on the path at once. */
  n: number;
  col: string;
  /** Laps per second. */
  rate: number;
  /** Phase offset 0–1. */
  off?: number;
  /** Packets past this share of the path are not drawn (dropped). */
  die?: number;
  r?: number;
}

/** A path with its cumulative lengths, so sampling is O(log n). */
export interface Track {
  pts: readonly Pt[];
  cum: Float64Array;
  total: number;
}

export function track(path: readonly Pt[]): Track {
  const cum = new Float64Array(Math.max(1, path.length));
  let tot = 0;
  for (let i = 1; i < path.length; i++) {
    tot += Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]);
    cum[i] = tot;
  }
  return { pts: path, cum, total: tot };
}

/** The point at share `life` (0–1) of a track's length. */
export function sample(tr: Track, life: number, out: [number, number] = [0, 0]): [number, number] {
  const p = tr.pts;
  if (p.length === 0) return out;
  if (p.length === 1 || tr.total === 0) {
    out[0] = p[0]![0];
    out[1] = p[0]![1];
    return out;
  }
  const u = Math.max(0, Math.min(1, life)) * tr.total;
  let lo = 1,
    hi = p.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (tr.cum[m]! < u) lo = m + 1;
    else hi = m;
  }
  const a = p[lo - 1]!,
    b = p[lo]!,
    seg = tr.cum[lo]! - tr.cum[lo - 1]!;
  const f = seg > 0 ? (u - tr.cum[lo - 1]!) / seg : 0;
  out[0] = a[0] + (b[0] - a[0]) * f;
  out[1] = a[1] + (b[1] - a[1]) * f;
  return out;
}

/** One packet to draw. */
export interface Dot {
  x: number;
  y: number;
  r: number;
  col: string;
}

/** Positions of every stream's packets at time t (seconds), written into `out` (reused). */
export class PacketField {
  private tracks: Track[] = [];
  private streams: readonly Stream[] = [];
  readonly out: Dot[] = [];
  count = 0;
  private tmp: [number, number] = [0, 0];

  set(streams: readonly Stream[]): void {
    this.streams = streams;
    this.tracks = streams.map((s) => track(s.path));
  }

  /** Fill `out` for time t; returns the number of dots. */
  at(tSec: number): number {
    let k = 0;
    for (let si = 0; si < this.streams.length; si++) {
      const st = this.streams[si]!,
        tr = this.tracks[si]!;
      for (let j = 0; j < st.n; j++) {
        const life = (((tSec * st.rate + j / st.n + (st.off ?? 0)) % 1) + 1) % 1;
        if (st.die != null && life > st.die) continue;
        sample(tr, life, this.tmp);
        let d = this.out[k];
        if (!d) {
          d = { x: 0, y: 0, r: 5, col: "" };
          this.out[k] = d;
        }
        d.x = this.tmp[0];
        d.y = this.tmp[1];
        d.r = st.r ?? 5;
        d.col = st.col;
        k++;
      }
    }
    this.count = k;
    return k;
  }
}

/** A drawing backend for packets: one pool, same API for SVG and canvas. */
export interface PacketBackend {
  draw(dots: readonly Dot[], count: number, stroke: string): void;
  clear(): void;
  /** Elements (SVG) or 0 (canvas): for the pool-reuse test and the benchmark. */
  readonly poolSize: number;
}

export class SvgPackets implements PacketBackend {
  private pool: SVGCircleElement[] = [];
  private shown = 0;
  /** Adopts circles already in the layer (a previous pool's), so a layer never grows twice. */
  constructor(private readonly layer: SVGGElement) {
    for (const c of Array.from(layer.children)) if (c.tagName.toLowerCase() === "circle") this.pool.push(c as SVGCircleElement);
    this.shown = this.pool.length;
  }

  get poolSize() {
    return this.pool.length;
  }

  draw(dots: readonly Dot[], count: number, stroke: string): void {
    const doc = this.layer.ownerDocument;
    for (let i = 0; i < count; i++) {
      const d = dots[i]!;
      let c = this.pool[i];
      if (!c) {
        c = doc.createElementNS(SVG_NS, "circle") as SVGCircleElement;
        c.setAttribute("stroke-width", "1.8");
        this.layer.appendChild(c);
        this.pool.push(c);
      }
      c.setAttribute("cx", d.x.toFixed(1));
      c.setAttribute("cy", d.y.toFixed(1));
      c.setAttribute("r", String(d.r));
      if (c.getAttribute("fill") !== d.col) c.setAttribute("fill", d.col);
      if (c.getAttribute("stroke") !== stroke) c.setAttribute("stroke", stroke);
      if (i >= this.shown) c.style.display = "";
    }
    for (let i = count; i < this.shown; i++) this.pool[i]!.style.display = "none";
    this.shown = count;
  }

  clear(): void {
    this.draw([], 0, "");
  }
}

export interface Canvas2D {
  canvas: { width: number; height: number };
  clearRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void;
  fill(): void;
  stroke(): void;
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
}

/** Canvas backend: `toScreen` maps scene coordinates to canvas pixels (the SVG's viewBox). */
export class CanvasPackets implements PacketBackend {
  readonly poolSize = 0;
  constructor(
    private readonly ctx: Canvas2D,
    private readonly transform: () => [number, number, number] = () => [1, 0, 0],
  ) {}

  draw(dots: readonly Dot[], count: number, stroke: string): void {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    const [s, ox, oy] = this.transform();
    c.setTransform(s, 0, 0, s, ox, oy);
    c.lineWidth = 1.8;
    c.strokeStyle = stroke;
    // Batch by colour: few fill-style changes per frame.
    let last = "";
    for (let i = 0; i < count; i++) {
      const d = dots[i]!;
      if (d.col !== last) {
        c.fillStyle = d.col;
        last = d.col;
      }
      c.beginPath();
      c.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  }

  clear(): void {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  }
}
