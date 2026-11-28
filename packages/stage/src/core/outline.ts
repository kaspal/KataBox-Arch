// Outlines in the ground plane (ground units, centred on 0,0): the shape grammar (D3).
// hex prism = service, cylinder = storage, rounded slab = queue/stream, rounded cube =
// cache/ops. Any convex polygon can be rounded.

import type { Pt } from "./vnode";

export type Ring = readonly Pt[];

/** A regular n-gon of radius r, first vertex at `rot` radians. */
export function ngon(n: number, r: number, rot = Math.PI / 6): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = rot + (i * 2 * Math.PI) / n;
    return [r * Math.cos(a), r * Math.sin(a)] as const;
  });
}

/** A w × d rectangle. */
export function rect(w: number, d: number): Pt[] {
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
}

/** Round every corner of a convex polygon with radius r (clamped to half of each edge),
 * each corner a quadratic curve sampled in `seg` steps. */
export function rounded(v: readonly Pt[], r: number, seg = 5): Pt[] {
  const out: Pt[] = [];
  const n = v.length;
  for (let i = 0; i < n; i++) {
    const a = v[(i - 1 + n) % n]!,
      b = v[i]!,
      c = v[(i + 1) % n]!;
    const da = Math.hypot(a[0] - b[0], a[1] - b[1]),
      dc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const rr = Math.min(r, da / 2, dc / 2);
    const p1 = [b[0] + ((a[0] - b[0]) / da) * rr, b[1] + ((a[1] - b[1]) / da) * rr] as const;
    const p2 = [b[0] + ((c[0] - b[0]) / dc) * rr, b[1] + ((c[1] - b[1]) / dc) * rr] as const;
    for (let k = 0; k <= seg; k++) {
      const t = k / seg,
        m = 1 - t;
      out.push([m * m * p1[0] + 2 * m * t * b[0] + t * t * p2[0], m * m * p1[1] + 2 * m * t * b[1] + t * t * p2[1]]);
    }
  }
  return out;
}

/** True when the polygon is convex (consistent turn direction). */
export function isConvex(v: readonly Pt[]): boolean {
  const n = v.length;
  if (n < 3) return false;
  let sign = 0;
  for (let i = 0; i < n; i++) {
    const a = v[i]!,
      b = v[(i + 1) % n]!,
      c = v[(i + 2) % n]!;
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-12) continue;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return sign !== 0;
}

export const SHAPES = {
  /** Service: a rounded hexagon. */
  hex: (r: number): Ring => rounded(ngon(6, r), r * 0.28),
  /** Storage: a cylinder (a 28-gon reads as round). */
  cyl: (r: number): Ring => ngon(28, r, 0),
  /** Queue / stream: a rounded slab. */
  slab: (w: number, d: number, r = 0.35): Ring => rounded(rect(w, d), r),
  /** Cache / ops: a rounded cube footprint. */
  cube: (s: number): Ring => rounded(rect(s, s), s * 0.18, 3),
  /** Any convex polygon, corners rounded. */
  poly: (v: readonly Pt[], r = 0): Ring => {
    if (!isConvex(v)) throw new Error("SHAPES.poly needs a convex polygon");
    return r > 0 ? rounded(v, r) : v.slice();
  },
} as const;

export type ShapeName = keyof typeof SHAPES;

/** Round outlines get an inner highlight; polygons with few corners don't. */
export const isRound = (ring: Ring): boolean => ring.length > 8;
