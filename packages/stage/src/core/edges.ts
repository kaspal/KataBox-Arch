// Straight floor edges (node-link scenes): a line on the ground plane between two ground
// points at any angle, with an optional arrowhead short of the target and a label at the
// middle. Grid-routed wires (`isoWire`) suit architecture diagrams; trees, graphs and lists
// need straight edges or they tangle. Drawn under the bodies (the scene puts them first in
// its wires layer).

import { g, h, pts, type Pt, type VNode } from "./vnode";
import { P } from "./projection";
import type { Family, Theme } from "./theme";
import { FONT_MONO } from "./faces";

export interface EdgeOpts {
  /** A family colours the edge (its side shade) and thickens it; none = the ink line. */
  fam?: Family | null;
  /** Stroke width; 4 with a family, else 2. */
  width?: number;
  /** 0.8 unless given (e.g. 0.35 for a ruled-out edge). */
  opacity?: number;
  /** An arrowhead pointing at `b`, `inset` px short of it (default 22: outside a node). */
  arrow?: boolean;
  inset?: number;
  /** Text at the middle (a weight). */
  label?: string;
  /** Height above the floor (ground units). */
  z?: number;
}

/** One edge's display nodes (line, then arrowhead and label when asked). */
export function floorEdge(t: Theme, a: Pt, b: Pt, o: EdgeOpts = {}): VNode[] {
  const z = o.z ?? 0.02;
  const [x1, y1] = P(a[0], a[1], z);
  const [x2, y2] = P(b[0], b[1], z);
  const stroke = o.fam ? t.fam[o.fam][2] : t.ink;
  const out: VNode[] = [
    h("line", { x1, y1, x2, y2, stroke, "stroke-width": o.width ?? (o.fam ? 4 : 2), "stroke-linecap": "round", opacity: o.opacity ?? 0.8 }),
  ];
  if (o.arrow) {
    const L = Math.hypot(x2 - x1, y2 - y1) || 1;
    const ux = (x2 - x1) / L,
      uy = (y2 - y1) / L;
    const inset = o.inset ?? 22;
    const tip: Pt = [x2 - ux * inset, y2 - uy * inset];
    const back: Pt = [tip[0] - ux * 10, tip[1] - uy * 10];
    out.push(
      h("polygon", {
        points: pts([tip, [back[0] - uy * 6, back[1] + ux * 6], [back[0] + uy * 6, back[1] - ux * 6]]),
        fill: stroke,
      }),
    );
  }
  if (o.label) {
    const [mx, my] = P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
    out.push(
      h("text", { x: mx, y: my - 4, "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: t.ink, "font-family": FONT_MONO }, [], o.label),
    );
  }
  return out;
}

export type EdgeSpec = EdgeOpts & { a: Pt; b: Pt };

/** Several edges as one group (`stg-edges`). */
export function floorEdges(t: Theme, edges: readonly EdgeSpec[]): VNode {
  return g(
    { class: "stg-edges" },
    edges.flatMap((e) => floorEdge(t, e.a, e.b, e)),
  );
}
