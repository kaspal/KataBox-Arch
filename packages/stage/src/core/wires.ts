// Wires. Iso: grid-routed on the floor (x first, then y, or the other way), a dark casing
// with a coloured core, a chevron near the end. 2D: straight lines or cubic curves with an
// arrowhead. Every wire returns its screen path, so packets can ride it.

import { h, num, pathOf, type Pt, type VNode } from "./vnode";
import { P } from "./projection";
import type { Theme } from "./theme";

export interface WireOpts {
  /** Trim at the start / end (ground units, so the wire meets the shape's edge). */
  ra?: number;
  rb?: number;
  yFirst?: boolean;
  /** Core colour (default: the floor, so an idle wire reads as a gap in the casing). */
  col?: string | null;
  /** Animated flow dashes (CSS class `stg-flow`; reduced motion turns them off). */
  flow?: boolean;
  dim?: boolean;
}

export interface Wire {
  nodes: VNode[];
  /** Screen polyline, for packets. */
  path: Pt[];
}

const trim = (p: Pt, q: Pt, r: number): Pt => {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const k = Math.min(r, L * 0.45);
  return [p[0] + ((q[0] - p[0]) / L) * k, p[1] + ((q[1] - p[1]) / L) * k];
};

/** Ground points of a grid route from a to b (before projection). */
export function gridRoute(a: Pt, b: Pt, o: WireOpts = {}): Pt[] {
  const ra = o.ra ?? 1.1,
    rb = o.rb ?? 1.1;
  const mid: Pt = o.yFirst ? [a[0], b[1]] : [b[0], a[1]];
  const sameA = Math.hypot(mid[0] - a[0], mid[1] - a[1]) < 0.01;
  const sameB = Math.hypot(mid[0] - b[0], mid[1] - b[1]) < 0.01;
  const A = trim(a, sameA ? b : mid, ra);
  const B = trim(b, sameB ? a : mid, rb);
  return sameA || sameB ? [A, B] : [A, mid, B];
}

export function chevron(t: Theme, at: Pt, angleRad: number, size = 1): VNode {
  return h("path", {
    d: `M${num(-5 * size)},${num(-4 * size)} L${num(size)},0 L${num(-5 * size)},${num(4 * size)}`,
    transform: `translate(${num(at[0])},${num(at[1])}) rotate(${num((angleRad * 180) / Math.PI)})`,
    fill: "none",
    stroke: t.ink,
    "stroke-width": 2,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  });
}

export function isoWire(t: Theme, a: Pt, b: Pt, o: WireOpts = {}): Wire {
  const S = gridRoute(a, b, o).map(([x, y]) => P(x, y, 0.06) as Pt);
  const d = pathOf(S);
  const nodes: VNode[] = [
    h("path", { d, fill: "none", stroke: t.ink, "stroke-width": 3.2, "stroke-linejoin": "round", "stroke-linecap": "round", opacity: 0.9 }),
    h("path", {
      d,
      fill: "none",
      stroke: o.col || t.floor,
      "stroke-width": 1.4,
      "stroke-linejoin": "round",
      ...(o.flow ? { class: "stg-flow" } : {}),
      opacity: o.dim ? 0.5 : 1,
    }),
  ];
  const last = S[S.length - 1]!,
    prev = S[S.length - 2]!;
  const at: Pt = [(last[0] * 2 + prev[0]) / 3, (last[1] * 2 + prev[1]) / 3];
  nodes.push(chevron(t, at, Math.atan2(last[1] - prev[1], last[0] - prev[0])));
  return { nodes, path: S };
}

export interface Line2Opts {
  ra?: number;
  rb?: number;
  col?: string | null;
  w?: number;
  arrow?: boolean;
  flow?: boolean;
  dim?: boolean;
}

/** A straight 2D edge with an optional arrowhead. */
export function line2(t: Theme, a: Pt, b: Pt, o: Line2Opts = {}): Wire {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    L = Math.hypot(dx, dy) || 1;
  const ra = o.ra ?? 0,
    rb = o.rb ?? 0,
    w = o.w ?? 2;
  const A: Pt = [a[0] + (dx / L) * ra, a[1] + (dy / L) * ra];
  const B: Pt = [b[0] - (dx / L) * rb, b[1] - (dy / L) * rb];
  const d = pathOf([A, B]);
  const nodes: VNode[] = [
    h("path", { d, stroke: t.ink, "stroke-width": w + 2.4, "stroke-linecap": "round", fill: "none", opacity: o.dim ? 0.3 : 0.9 }),
    h("path", { d, stroke: o.col || t.card, "stroke-width": w, "stroke-linecap": "round", fill: "none", ...(o.flow ? { class: "stg-flow" } : {}), opacity: o.dim ? 0.4 : 1 }),
  ];
  if (o.arrow) nodes.push(chevron(t, B, Math.atan2(dy, dx), 1.4));
  return { nodes, path: [A, B] };
}

/** Sample a cubic Bézier into n + 1 points. */
export function bezier(a: Pt, b: Pt, c: Pt, d: Pt, n = 24): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      m = 1 - t;
    out.push([
      m * m * m * a[0] + 3 * m * m * t * b[0] + 3 * m * t * t * c[0] + t * t * t * d[0],
      m * m * m * a[1] + 3 * m * m * t * b[1] + 3 * m * t * t * c[1] + t * t * t * d[1],
    ]);
  }
  return out;
}

/** A curved 2D edge between two card centres (cards w × h): horizontal tangents, or vertical
 * when the cards are stacked. */
export function curve2(t: Theme, a: Pt, b: Pt, cardW: number, cardH: number, o: { flow?: boolean; col?: string | null } = {}): Wire {
  let p: Pt[];
  if (Math.abs(b[0] - a[0]) < 60) {
    const dn = b[1] > a[1] ? 1 : -1;
    p = bezier([a[0], a[1] + (dn * cardH) / 2], [a[0], a[1] + dn * (cardH / 2 + 40)], [b[0], b[1] - dn * (cardH / 2 + 40)], [b[0], b[1] - (dn * cardH) / 2]);
  } else {
    p = bezier([a[0] + cardW / 2, a[1]], [a[0] + cardW / 2 + 50, a[1]], [b[0] - cardW / 2 - 50, b[1]], [b[0] - cardW / 2 - 6, b[1]]);
  }
  const d = pathOf(p);
  const nodes: VNode[] = [h("path", { d, fill: "none", stroke: t.ink, "stroke-width": 2.4, opacity: 0.85 })];
  if (o.flow) nodes.push(h("path", { d, fill: "none", stroke: o.col || t.pkt.req, "stroke-width": 2.4, class: "stg-flow" }));
  const e = p[p.length - 1]!,
    q = p[p.length - 3]!;
  nodes.push(chevron(t, e, Math.atan2(e[1] - q[1], e[0] - q[0]), 1.3));
  return { nodes, path: p };
}
