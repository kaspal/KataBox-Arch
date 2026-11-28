// The floor: a tinted ground rectangle with a one-unit grid.

import { h, pts, type VNode } from "./vnode";
import { P } from "./projection";
import type { Theme } from "./theme";

export interface FloorSpec {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export function floor(t: Theme, { x0, x1, y0, y1 }: FloorSpec): VNode {
  const kids: VNode[] = [h("polygon", { points: pts([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]), fill: t.floor, opacity: 0.75 })];
  for (let x = Math.ceil(x0); x <= x1; x++) {
    const a = P(x, y0),
      b = P(x, y1);
    kids.push(h("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: t.grid, "stroke-width": 1 }));
  }
  for (let y = Math.ceil(y0); y <= y1; y++) {
    const a = P(x0, y),
      b = P(x1, y);
    kids.push(h("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: t.grid, "stroke-width": 1 }));
  }
  return h("g", { class: "stg-floor" }, kids);
}
