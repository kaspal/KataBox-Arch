// The path of an edge between two solids on screen: a straight or bent line that stops at
// the outline of the target, so an arrow head is never hidden.
import type { Camera } from "./camera";
import { type Vec2 } from "./math";
import type { Solid } from "./motion";
import { silhouette } from "./shape";
import type { Edge } from "./types";

export const EDGE_Z = 0.12;

export type EdgePath = { at: (t: number) => Vec2; /** Where it leaves a and reaches b. */ t0: number; t1: number };

function inside(poly: readonly Vec2[], [x, y]: Vec2): boolean {
  let sign = 0;
  for (let k = 0; k < poly.length; k++) {
    const [ax, ay] = poly[k]!, [bx, by] = poly[(k + 1) % poly.length]!;
    const c = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    if (Math.abs(c) < 1e-9) continue;
    if (sign === 0) sign = Math.sign(c);
    else if (Math.sign(c) !== sign) return false;
  }
  return true;
}

export function edgePath(e: Pick<Edge, "bend">, a: Solid, b: Solid, cam: Camera): EdgePath {
  const A = cam.project(a.x, a.y, a.z + EDGE_Z), B = cam.project(b.x, b.y, b.z + EDGE_Z);
  const bend = e.bend ?? 0;
  let at = (t: number): Vec2 => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
  if (Math.abs(bend) > 0.001) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const M = cam.project((a.x + b.x) / 2 - (dy / len) * bend * 2, (a.y + b.y) / 2 + (dx / len) * bend * 2, EDGE_Z);
    at = (t) => {
      const u = 1 - t;
      return [u * u * A[0] + 2 * u * t * M[0] + t * t * B[0], u * u * A[1] + 2 * u * t * M[1] + t * t * B[1]];
    };
  }
  const cross = (poly: Vec2[], from: number, to: number) => {
    // `from` is inside, `to` outside: halve the gap until it is a fraction of a pixel.
    for (let k = 0; k < 12; k++) {
      const m = (from + to) / 2;
      if (inside(poly, at(m))) from = m;
      else to = m;
    }
    return to;
  };
  return { at, t0: cross(silhouette(a, cam), 0, 0.5), t1: cross(silhouette(b, cam), 1, 0.5) };
}
