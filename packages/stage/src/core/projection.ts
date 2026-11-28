// Projections. The stage has one ground plane; a layout position (u, v) is shown either
// flat (2D) or isometric, and keeps its screen position when the view flips:
//   2D:  S2(u, v)                = [u·26, v·30]
//   Iso: P(...UV(u, v))          = [u·SQ·U, v·U]  (SQ·U ≈ 25.98)
// so a card does not jump when the user switches Edit · 2D / Watch · Iso.

import type { Pt } from "./vnode";

/** cos 30°: the isometric x scale. */
export const SQ = Math.cos(Math.PI / 6);
/** sin 30°: the isometric y scale. */
export const HF = 0.5;
/** Pixels per ground unit. */
export const U = 30;

/** Isometric screen position of ground point (x, y) at height z (ground units). */
export function P(x: number, y: number, z = 0): [number, number] {
  return [(x - y) * SQ * U, (x + y) * HF * U - z * U];
}

/** Layout (u, v) → ground (x, y): u runs left to right on screen, v top to bottom. */
export function UV(u: number, v: number): [number, number] {
  return [u / 2 + v, -u / 2 + v];
}

/** Layout (u, v) → 2D screen. */
export function S2(u: number, v: number): [number, number] {
  return [u * 26, v * 30];
}

/** Iso screen position of a layout point at height z. */
export function isoOfLayout(u: number, v: number, z = 0): [number, number] {
  const [x, y] = UV(u, v);
  return P(x, y, z);
}

/** The affine matrix that maps a top face's local (u, v) (ground units, rotated 45°) to the
 * screen, for drawing text and icons in perspective on a prism's top. */
export function faceMatrix(x: number, y: number, z: number): string {
  const [ox, oy] = P(x, y, z);
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return `matrix(${r(SQ * U)},${r(HF * U)},${r(-SQ * U)},${r(HF * U)},${r(ox)},${r(oy)})`;
}

/** Bounding box of screen points. */
export function bounds(p: readonly Pt[]): { x: number; y: number; w: number; h: number } {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const [x, y] of p) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return p.length ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : { x: 0, y: 0, w: 0, h: 0 };
}
