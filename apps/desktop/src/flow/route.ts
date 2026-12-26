// Wires run along the floor's two directions with rounded corners. One route per wire, in design
// px, shared by both views, by the traffic on it, by hit-testing and by React Flow's hit areas.
// The router tries straight lines, one corner, two corners through every free channel, and (when
// a part is still in the way) three; it keeps the cheapest: never through a part if it can be
// helped, then short, with few corners and crossings, and never on top of an unrelated wire.
import { lengthInside, type Pt, type Rect } from "./math";
import { sizeOf } from "./kinds";
import { UNIT, type Spread } from "./camera";
import type { FlowPart, FlowWire } from "./types";

export type RoutePart = Pick<FlowPart, "id" | "kind" | "x" | "y">;
export type RouteWire = Pick<FlowWire, "id" | "from" | "to">;

const CORNER = 26;
const CROSS = 24;
const THROUGH = 1400;
/** Wires closer than this along the same line look like one. */
const APART = 11;
/** Half the distance between two wires that join the same two parts. */
const LANE = 11;
const BEND = 17;

type Seg = { a: Pt; b: Pt; from: string; to: string };

/** The floor a part covers, in design px, in whichever view needs more room. */
export function footprint(p: RoutePart, spread: Spread, margin = 9): Rect {
  const s = sizeOf(p.kind);
  const hx = (s.w / 2) * Math.max(UNIT, spread.ux * 0.9) + margin, hy = (s.d / 2) * Math.max(UNIT, spread.uy * 0.9) + margin;
  return { x: p.x - hx, y: p.y - hy, w: 2 * hx, h: 2 * hy };
}

const uniq = (v: number[], gap: number) => {
  const s = [...v].sort((a, b) => a - b), out: number[] = [];
  for (const x of s) if (!out.length || x - out[out.length - 1]! >= gap) out.push(x);
  return out;
};
/** The middles of the gaps between the parts along one axis, and one lane outside each end. */
function channels(spans: [number, number][]): number[] {
  const s = [...spans].sort((a, b) => a[0] - b[0]), out: number[] = [];
  let end = -Infinity;
  for (const [a, b] of s) {
    if (end > -Infinity && a > end) out.push((a + end) / 2);
    if (end === -Infinity) out.push(a - 22);
    end = Math.max(end, b);
  }
  if (end > -Infinity) out.push(end + 22);
  return out;
}

export function routeWires(parts: readonly RoutePart[], wires: readonly RouteWire[], spread: Spread, keep?: ReadonlyMap<string, Pt[]>): Map<string, Pt[]> {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const box = new Map(parts.map((p) => [p.id, footprint(p, spread)]));
  const boxes = parts.map((p) => ({ id: p.id, r: box.get(p.id)! }));
  const xsAll = channels(boxes.map((b) => [b.r.x, b.r.x + b.r.w])), ysAll = channels(boxes.map((b) => [b.r.y, b.r.y + b.r.h]));
  // Lines beside each part are channels too: a row of staggered columns has no common gap.
  const beside = (v: "x" | "y") => boxes.flatMap((b) => (v === "x" ? [b.r.x - 12, b.r.x + b.r.w + 12] : [b.r.y - 12, b.r.y + b.r.h + 12]));
  const xs0 = uniq([...xsAll, ...beside("x")], 9), ys0 = uniq([...ysAll, ...beside("y")], 9);

  // Two parts joined more than once: each wire gets its own lane.
  const pairs = new Map<string, string[]>();
  for (const w of wires) {
    const key = w.from < w.to ? `${w.from}\n${w.to}` : `${w.to}\n${w.from}`;
    pairs.set(key, [...(pairs.get(key) ?? []), w.id]);
  }
  const lane = new Map<string, number>();
  for (const ids of pairs.values()) ids.forEach((id, i) => lane.set(id, (i - (ids.length - 1) / 2) * 2 * LANE));

  const done: Seg[] = [];
  const out = new Map<string, Pt[]>();
  const cost = (p: Pt[], w: RouteWire, limit: number) => {
    let c = (p.length - 2) * CORNER;
    for (let k = 1; k < p.length; k++) {
      const a = p[k - 1]!, b = p[k]!, len = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
      c += len;
      const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
      for (const { id, r } of boxes) {
        if (x1 <= r.x || x0 >= r.x + r.w || y1 <= r.y || y0 >= r.y + r.h) continue;
        if (id === w.from || id === w.to) {
          // Only the first or last stretch may touch its own part.
          if ((id === w.from && k === 1) || (id === w.to && k === p.length - 1)) continue;
          c += THROUGH / 2;
        } else c += THROUGH + lengthInside(a, b, r);
      }
      const flat = Math.abs(a[1] - b[1]) < Math.abs(a[0] - b[0]);
      let shared = 0;
      for (const s of done) {
        const sf = Math.abs(s.a[1] - s.b[1]) < Math.abs(s.a[0] - s.b[0]);
        if (sf === flat) {
          const away = flat ? Math.abs(s.a[1] - a[1]) : Math.abs(s.a[0] - a[0]);
          if (away >= APART) continue;
          const i = flat ? 0 : 1, both = Math.min(Math.max(a[i]!, b[i]!), Math.max(s.a[i]!, s.b[i]!)) - Math.max(Math.min(a[i]!, b[i]!), Math.min(s.a[i]!, s.b[i]!));
          if (both <= 2) continue;
          // Wires that leave one part, or reach one part, share a trunk: a fan-out reads as one
          // line that branches, not as many lines side by side.
          if (s.from === w.from || s.to === w.to) {
            if (away < 0.5) shared = Math.max(shared, both);
            else c += both * 2;
          } else c += 60 + both * (s.from === w.to || s.to === w.from ? 3 : 8);
        } else {
          const [h, v] = flat ? [[a, b], [s.a, s.b]] as const : [[s.a, s.b], [a, b]] as const;
          const x = v[0][0], y = h[0][1];
          if (x > Math.min(h[0][0], h[1][0]) + 1 && x < Math.max(h[0][0], h[1][0]) - 1 && y > Math.min(v[0][1], v[1][1]) + 1 && y < Math.max(v[0][1], v[1][1]) - 1) c += CROSS;
        }
      }
      c -= shared * 0.45;
      if (c >= limit) return c;
    }
    return c;
  };

  const order = wires
    .filter((w) => byId.has(w.from) && byId.has(w.to) && w.from !== w.to)
    .map((w) => {
      const a = byId.get(w.from)!, b = byId.get(w.to)!;
      const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
      return { w, key: dx + dy + (Math.min(dx, dy) > 12 ? 5000 : 0) };
    })
    .sort((a, b) => a.key - b.key || (a.w.id < b.w.id ? -1 : 1));

  const lay = (w: RouteWire, path: Pt[]) => {
    out.set(w.id, path);
    for (let k = 1; k < path.length; k++) done.push({ a: path[k - 1]!, b: path[k]!, from: w.from, to: w.to });
  };
  // Wires that stay where they are (a drag moves only the wires of what is dragged).
  if (keep) for (const { w } of order) if (keep.has(w.id)) lay(w, keep.get(w.id)!);
  for (const { w } of order) {
    if (keep?.has(w.id)) continue;
    const A = byId.get(w.from)!, B = byId.get(w.to)!;
    // The lane is measured from the pair, not from the wire's direction, so opposite wires part.
    const o = lane.get(w.id) ?? 0;
    const a: Pt = [A.x, A.y], b: Pt = [B.x, B.y];
    const dx = Math.abs(a[0] - b[0]), dy = Math.abs(a[1] - b[1]);
    let best: Pt[] | null = null, bc = Infinity;
    const tryPath = (p: Pt[], extra = 0) => {
      const c = cost(p, w, bc - extra) + extra;
      if (c < bc - 1e-6) {
        bc = c;
        best = p;
      }
    };
    // Nearly in line: one straight stretch between the two bodies.
    if (dx <= 22 && dy > dx) {
      const x = (a[0] + b[0]) / 2 + o;
      tryPath([[x, a[1]], [x, b[1]]]);
    }
    if (dy <= 18 && dx > dy) {
      const y = (a[1] + b[1]) / 2 + o;
      tryPath([[a[0], y], [b[0], y]]);
    }
    if (dx > 22 && dy > 18) {
      tryPath([[a[0], a[1] + o], [b[0] + o, a[1] + o], [b[0] + o, b[1]]]);
      tryPath([[a[0] + o, a[1]], [a[0] + o, b[1] + o], [b[0], b[1] + o]]);
    }
    const near = (v: number[], p: number, q: number) => {
      const lo = Math.min(p, q) - 260, hi = Math.max(p, q) + 260;
      return uniq([...v.filter((m) => m > lo && m < hi), (p + q) / 2], 5);
    };
    const xs = near(xs0, a[0], b[0]), ys = near(ys0, a[1], b[1]);
    for (const m of xs) tryPath([[a[0], a[1] + o], [m + o, a[1] + o], [m + o, b[1] + o], [b[0], b[1] + o]]);
    for (const m of ys) tryPath([[a[0] + o, a[1]], [a[0] + o, m + o], [b[0] + o, m + o], [b[0] + o, b[1]]]);
    if (bc >= THROUGH) {
      for (const m of ys)
        for (const n of xs) {
          tryPath([[a[0] + o, a[1]], [a[0] + o, m], [n, m], [n, b[1] + o], [b[0], b[1] + o]]);
          tryPath([[a[0], a[1] + o], [n, a[1] + o], [n, m], [b[0] + o, m], [b[0] + o, b[1]]]);
        }
    }
    lay(w, tidy(best ?? [a, b]));
  }
  return out;
}

/** Drop points that change nothing. */
function tidy(p: Pt[]): Pt[] {
  const q = p.filter((x, i) => i === 0 || Math.hypot(x[0] - p[i - 1]![0], x[1] - p[i - 1]![1]) > 0.5);
  const out = q.filter((x, i) => {
    if (i === 0 || i === q.length - 1) return true;
    const a = q[i - 1]!, b = q[i + 1]!;
    return Math.abs((x[0] - a[0]) * (b[1] - a[1]) - (x[1] - a[1]) * (b[0] - a[0])) > 1e-3;
  });
  return out.length > 1 ? out : [p[0]!, p[p.length - 1]!];
}

/** A route ready to draw: corners rounded, and measured so a ball can be placed on it. */
export type Track = { pts: Pt[]; at: number[]; len: number };

export function track(path: readonly Pt[]): Track {
  const pts: Pt[] = [path[0]!];
  for (let k = 1; k < path.length - 1; k++) {
    const p = path[k - 1]!, q = path[k]!, n = path[k + 1]!;
    const la = Math.hypot(q[0] - p[0], q[1] - p[1]), lb = Math.hypot(n[0] - q[0], n[1] - q[1]);
    const r = Math.min(BEND, la / 2, lb / 2);
    const a: Pt = [q[0] + ((p[0] - q[0]) / la) * r, q[1] + ((p[1] - q[1]) / la) * r], b: Pt = [q[0] + ((n[0] - q[0]) / lb) * r, q[1] + ((n[1] - q[1]) / lb) * r];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, u = 1 - t;
      pts.push([u * u * a[0] + 2 * u * t * q[0] + t * t * b[0], u * u * a[1] + 2 * u * t * q[1] + t * t * b[1]]);
    }
  }
  pts.push(path[path.length - 1]!);
  return measure(pts);
}
export function measure(pts: Pt[]): Track {
  const at = [0];
  for (let k = 1; k < pts.length; k++) at.push(at[k - 1]! + Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1]));
  return { pts, at, len: at[at.length - 1]! };
}

/** The point at `u` (0–1) of a track, and the direction there. Written into `out`. */
export function along(t: Track, u: number, out: [number, number, number, number]): void {
  const d = Math.max(0, Math.min(1, u)) * t.len;
  let k = 1;
  while (k < t.at.length - 1 && t.at[k]! < d) k++;
  const a = t.pts[k - 1]!, b = t.pts[k]!, l = t.at[k]! - t.at[k - 1]! || 1, q = (d - t.at[k - 1]!) / l;
  out[0] = a[0] + (b[0] - a[0]) * q;
  out[1] = a[1] + (b[1] - a[1]) * q;
  out[2] = (b[0] - a[0]) / l;
  out[3] = (b[1] - a[1]) / l;
}

/** The same track as `n` evenly spaced points, to blend one route into another. */
export function resample(t: Track, n = 24): Pt[] {
  const o: [number, number, number, number] = [0, 0, 0, 0];
  return Array.from({ length: n }, (_, i) => {
    along(t, i / (n - 1), o);
    return [o[0], o[1]] as Pt;
  });
}
export const toSvg = (t: Track) => t.pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
