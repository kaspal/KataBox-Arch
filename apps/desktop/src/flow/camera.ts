// One camera for both views. Design positions are px; on the floor they become units, with each
// axis spread on its own in Iso (designs are drawn wide and flat, so a plain scale would crowd
// the rows). Turning the camera blends the two spreads, the angle and the framing, so Iso and
// 2D are one picture seen from two places. Saved positions are only ever read here.
import { clamp, lerp, type Pt, type Rect } from "./math";
import { sizeOf } from "./kinds";
import type { FlowPart } from "./types";

/** Design px per floor unit in 2D: a server is 62 px wide, inside its 208 × 64 card. */
export const UNIT = 40;
/** Floor units between neighbours in Iso. */
export const GAP = 4.5;
/** Two parts never stand closer than this in Iso. */
const CLOSE = 3.1;
const PITCH = (35.264 * Math.PI) / 180;

export type Spread = { ux: number; uy: number; yaw: 1 | -1 };
/** px on screen per unit, and where the design's origin lands. */
export type Frame2 = { k: number; ox: number; oy: number };

const median = (v: number[]) => (v.length ? v.sort((a, b) => a - b)[v.length >> 1]! : null);

/** How the design stands on the Iso floor. Which way is long decides which way the camera
 * looks: the longest direction runs left to right across the screen. */
export function spreadOf(parts: readonly Pick<FlowPart, "x" | "y">[]): Spread {
  const near = (axis: "x" | "y", other: "x" | "y", band: number) => {
    const out: number[] = [];
    for (const a of parts) {
      let best = Infinity;
      for (const b of parts) {
        const d = Math.abs(a[axis] - b[axis]);
        if (a !== b && d > 24 && Math.abs(a[other] - b[other]) < band) best = Math.min(best, d);
      }
      if (Number.isFinite(best)) out.push(best);
    }
    return median(out);
  };
  const gx = near("x", "y", 60) ?? near("x", "y", Infinity);
  const gy = near("y", "x", 130) ?? near("y", "x", Infinity);
  let ux = gx ? clamp(gx, 90, 420) / GAP : 0;
  let uy = gy ? clamp(gy, 70, 320) / GAP : 0;
  if (!ux && !uy) [ux, uy] = [62, 38];
  else if (!ux) ux = uy * 1.6;
  else if (!uy) uy = ux / 1.6;
  let push = 1;
  for (let i = 0; i < parts.length; i++)
    for (let j = i + 1; j < parts.length; j++) {
      const d = Math.max(Math.abs(parts[i]!.x - parts[j]!.x) / ux, Math.abs(parts[i]!.y - parts[j]!.y) / uy);
      if (d < CLOSE && d > 0.5) push = Math.max(push, CLOSE / d);
    }
  push = Math.min(push, 1.7);
  ux /= push;
  uy /= push;
  const ext = (axis: "x" | "y") => (parts.length ? Math.max(...parts.map((p) => p[axis])) - Math.min(...parts.map((p) => p[axis])) : 0);
  return { ux, uy, yaw: ext("y") / uy > (ext("x") / ux) * 1.02 ? -1 : 1 };
}

/** Two cards saved on the same spot would hide each other. A picture shows the later one beside
 * the first, on the nearest free side; the saved positions are not touched. */
export function apart<T extends Pick<FlowPart, "id" | "x" | "y">>(parts: readonly T[]): readonly T[] {
  const on = (x: number, y: number, p: T) => Math.abs(p.x - x) < 84 && Math.abs(p.y - y) < 66;
  let out: T[] | null = null;
  for (let j = 1; j < parts.length; j++) {
    const list: readonly T[] = out ?? parts, b = list[j]!;
    if (!list.some((a, i) => i < j && on(b.x, b.y, a))) continue;
    const free = (x: number, y: number) => Math.min(...list.map((a, i) => (i === j ? Infinity : Math.max(Math.abs(a.x - x) / 200, Math.abs(a.y - y) / 104))));
    const spot = [[0, 104], [0, -104], [208, 0], [-208, 0], [130, 104], [-130, 104], [0, 208], [0, -208]]
      .map(([dx, dy], i) => ({ x: b.x + dx!, y: b.y + dy!, score: Math.min(1, free(b.x + dx!, b.y + dy!)) - i * 0.01 }))
      .sort((p, q) => q.score - p.score)[0];
    if (!spot) continue;
    out = [...list];
    out[j] = { ...b, x: spot.x, y: spot.y };
  }
  return out ?? parts;
}

export class Camera {
  /** 0 in Iso, 1 in 2D. */
  v = 0;
  ax = 1 / UNIT;
  ay = 1 / UNIT;
  c = 1;
  s = 0;
  sp = 1;
  cp = 0;
  k = UNIT;
  ox = 0;
  oy = 0;

  /** Look from `v` (0 Iso, 1 2D), blending the two framings about the design's middle. */
  set(v: number, spread: Spread, iso: Frame2, flat: Frame2, mid: Pt) {
    this.v = v;
    const yaw = ((spread.yaw * Math.PI) / 4) * (1 - v), pitch = lerp(PITCH, Math.PI / 2, v);
    this.angle(yaw, pitch, lerp(1 / spread.ux, 1 / UNIT, v), lerp(1 / spread.uy, 1 / UNIT, v));
    if (v <= 0 || v >= 1) {
      const f = v <= 0 ? iso : flat;
      this.k = f.k;
      this.ox = f.ox;
      this.oy = f.oy;
      return;
    }
    const other = new Camera();
    other.set(0, spread, iso, flat, mid);
    const a = other.at(mid[0], mid[1]);
    other.set(1, spread, iso, flat, mid);
    const b = other.at(mid[0], mid[1]);
    this.k = Math.exp(lerp(Math.log(iso.k), Math.log(flat.k), v));
    this.ox = this.oy = 0;
    const m = this.at(mid[0], mid[1]);
    this.ox = lerp(a[0], b[0], v) - m[0];
    this.oy = lerp(a[1], b[1], v) - m[1];
  }
  private angle(yaw: number, pitch: number, ax: number, ay: number) {
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.sp = Math.sin(pitch);
    this.cp = Math.cos(pitch);
    if (this.cp < 1e-9) this.cp = 0;
    this.ax = ax;
    this.ay = ay;
  }

  /** Design px (plus an offset in units, and a height) → screen. */
  at(x: number, y: number, dx = 0, dy = 0, z = 0): Pt {
    const X = x * this.ax + dx, Y = y * this.ay + dy;
    return [this.ox + (X * this.c - Y * this.s) * this.k, this.oy + ((X * this.s + Y * this.c) * this.sp - z * this.cp) * this.k];
  }
  /** Screen → the design px of the floor point under it. */
  floor(px: number, py: number): Pt {
    const X = (px - this.ox) / this.k, Y = (py - this.oy) / this.k / this.sp;
    return [(X * this.c + Y * this.s) / this.ax, (-X * this.s + Y * this.c) / this.ay];
  }
  /** Bigger is nearer to the viewer. */
  depth(x: number, y: number) {
    return x * this.ax * this.s + y * this.ay * this.c;
  }
  /** Same angle and scale: pictures made for one fit the other. */
  key() {
    return `${this.k.toFixed(3)},${this.s.toFixed(4)},${this.sp.toFixed(4)}`;
  }
  /** The body of a part on screen, as a box. */
  bodyBox(x: number, y: number, kind: string, dead = false, copies = 1): Rect {
    const { w, d, h } = sizeOf(kind, dead), { k, c, sp, cp } = this, s = Math.abs(this.s);
    // Round bodies and rounded corners do not reach the corners of their box.
    const soft = lerp(0.86, 1, this.v);
    const hw = ((w * c + d * s) / 2) * k * soft, hd = ((w * s + d * c) / 2) * sp * k * soft;
    const [mx, my] = this.at(x, y), up = h * cp * k;
    const back = copyStep(this) * (copies - 1) * k;
    return { x: mx - hw - (this.v > 0.5 ? back : 0), y: my - hd - up - back * lerp(1.1, 1, this.v), w: 2 * hw + (this.v > 0.5 ? back : 0), h: 2 * hd + up + back * lerp(1.1, 1, this.v) };
  }
}

/** How far each copy stands behind the one before it, in units along each axis. */
export const copyStep = (cam: Camera) => lerp(0.24, 0.13, cam.v);

/** Something that must stay in the frame: `u` scales with the picture, `px` does not. */
export type Extent = { X: number; Y: number; u: [number, number, number, number]; px: [number, number, number, number] };

/** The largest scale at which every extent fits a view with these margins (top, right, bottom, left). */
export function fitFrame(items: readonly Extent[], w: number, h: number, pad: readonly [number, number, number, number], kmin: number, kmax: number): Frame2 {
  const W = Math.max(20, w - pad[1] - pad[3]), H = Math.max(20, h - pad[0] - pad[2]);
  const span = (k: number) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const e of items) {
      x0 = Math.min(x0, (e.X - e.u[3]) * k - e.px[3]);
      x1 = Math.max(x1, (e.X + e.u[1]) * k + e.px[1]);
      y0 = Math.min(y0, (e.Y - e.u[0]) * k - e.px[0]);
      y1 = Math.max(y1, (e.Y + e.u[2]) * k + e.px[2]);
    }
    return [x0, x1, y0, y1] as const;
  };
  if (!items.length) return { k: Math.min(kmax, UNIT), ox: w / 2, oy: h / 2 };
  let lo = kmin, hi = kmax;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2, [x0, x1, y0, y1] = span(mid);
    if (x1 - x0 <= W && y1 - y0 <= H) lo = mid;
    else hi = mid;
  }
  const [x0, x1, y0, y1] = span(lo);
  return { k: lo, ox: pad[3] + W / 2 - (x0 + x1) / 2, oy: pad[0] + H / 2 - (y0 + y1) / 2 };
}
