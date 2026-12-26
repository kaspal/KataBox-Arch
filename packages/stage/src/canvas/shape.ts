// Outlines of solids and where their text lands, shared by drawing, layout and checks.
import type { Camera } from "./camera";
import { hull, type Vec2 } from "./math";
import type { Solid } from "./motion";

/** A rounded rectangle's edge: [dx, dy, normal x, normal y] from the centre. */
export type RingPoint = readonly [number, number, number, number];
const rings = new Map<string, RingPoint[]>();
const CORNERS = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const;

export function ring(w: number, d: number, r: number): RingPoint[] {
  r = Math.max(0.001, Math.min(r, w / 2, d / 2));
  const key = `${w.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)}`;
  let out = rings.get(key);
  if (out) return out;
  if (rings.size > 600) rings.clear();
  out = [];
  const n = r > 0.3 ? 9 : 5;
  for (const [sx, sy, q] of CORNERS)
    for (let k = 0; k <= n; k++) {
      const a = ((q + k / n) * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
      out.push([sx * (w / 2 - r) + c * r, sy * (d / 2 - r) + s * r, c, s]);
    }
  rings.set(key, out);
  return out;
}

/** Can any of this solid (with its shadow and glow) be on a canvas of this size? Quick and
 * generous: large grids are mostly out of view when the camera is close. */
export function inView(p: Solid, cam: Camera, w: number, h: number, margin = 0): boolean {
  const [x, y] = cam.project(p.x, p.y, p.z + p.h / 2), base = cam.project(p.x, p.y, p.fl ?? 0)[1];
  const m = margin + 24 + (Math.abs(p.z) * 0.5 + 0.6) * cam.k, rx = (p.w + p.d) * 0.5 * cam.k + m, ry = (p.w + p.d + p.h) * 0.5 * cam.k + m;
  return x + rx >= 0 && x - rx <= w && Math.max(y, base) + ry >= 0 && Math.min(y, base) - ry <= h;
}

/** The solid's outline on screen. */
export function silhouette(p: Solid, cam: Camera): Vec2[] {
  const pts: Vec2[] = [];
  for (const [x, y] of ring(p.w, p.d, p.r)) pts.push(cam.project(p.x + x, p.y + y, p.z), cam.project(p.x + x, p.y + y, p.z + p.h));
  return hull(pts);
}

/** Width of one monospace character, in ems. */
export const MONO = 0.6;
export const lines = (t: string) => t.split("\n");
export const chars = (t: string) => Math.max(...lines(t).map((l) => [...l].length));

/** 1 while text is on the front face, 0 once it is on the top. */
export function frontness(p: Pick<Solid, "lt">, cam: Camera, flat: "top" | "front"): number {
  if (p.lt === "top") return 0;
  if (flat === "front") return 1;
  return Math.max(0, Math.min(1, (cam.cp - 0.3) * 2.6));
}

/** Where a solid's text is on screen, as a four-sided shape, and its real height in px. */
export function textQuad(p: Solid, cam: Camera, flat: "top" | "front"): { quad: Vec2[]; px: number; centre: Vec2 } {
  const n = lines(p.t ?? "").length;
  const hw = (chars(p.t ?? "") * MONO * p.fs) / 2, hh = (0.38 + (n - 1) * 0.56) * p.fs;
  const shift = p.left ? -p.w / 2 + 0.14 * p.fs + hw : 0;
  if (frontness(p, cam, flat) > 0.5) {
    const cx = p.x + shift, y = p.y + p.d / 2, cz = p.z + (p.lh === undefined ? p.h / 2 : p.h - p.lh);
    const at = (a: number, b: number) => cam.project(cx + a, y, cz + b);
    return { quad: [at(-hw, hh), at(hw, hh), at(hw, -hh), at(-hw, -hh)], px: p.fs * cam.k * Math.max(cam.cp, 0.001), centre: at(0, 0) };
  }
  const [x, y] = cam.project(p.x + shift, p.y, p.z + p.h), k = cam.k;
  return { quad: [[x - hw * k, y - hh * k], [x + hw * k, y - hh * k], [x + hw * k, y + hh * k], [x - hw * k, y + hh * k]], px: p.fs * k, centre: [x, y] };
}

/** Where a callout's stem touches a solid: its top, or the far edge when the value is there. */
export function callTip(p: Solid, cam: Camera, flat: "top" | "front"): Vec2 {
  const tip = cam.project(p.x, p.y, p.z + p.h);
  if (frontness(p, cam, flat) > 0.5) return tip;
  let y = Infinity;
  for (const [dx, dy] of ring(p.w, p.d, p.r)) y = Math.min(y, cam.project(p.x + dx, p.y + dy, p.z + p.h)[1]);
  return [tip[0], y + 1];
}
