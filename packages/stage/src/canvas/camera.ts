// One camera for both views. `v` goes from 0 (isometric) to 1 (2D): only the two angles
// change, so switching works in the middle of any move.
import { boundsOf, clamp, convexMeet, hull, lerp, rectPoly, type Rect, type Vec2 } from "./math";
import type { Box, Shot } from "./types";

/** The smallest text, in px, anywhere on the stage. */
export const MIN_PX = 11;
/** Isometric pitch, and how much a face's text shrinks in it. */
const PITCH = 35.264;
const ISO_SCALE = Math.cos((PITCH * Math.PI) / 180);

export type Viewport = {
  w: number;
  h: number;
  /** Space the screen's own controls take: top, right, bottom, left. */
  pad: [number, number, number, number];
};
export type UserView = { zoom: number; dx: number; dy: number };
export const STILL: UserView = { zoom: 1, dx: 0, dy: 0 };

export type Camera = {
  /** Pixels per world unit. */
  k: number;
  ox: number;
  oy: number;
  /** cos and sin of the turn; sin and cos of the pitch. */
  c: number;
  s: number;
  sp: number;
  cp: number;
  /** Pixels per unit before the reader zooms, and the scale at which everything fits. */
  base: number;
  fit: number;
  /** The whole scene fits on screen. */
  whole: boolean;
  /** Sides where the scene goes on past the edge: top, right, bottom, left. */
  spill: [boolean, boolean, boolean, boolean];
  project: (x: number, y: number, z?: number) => Vec2;
};

/** What the picture is fitted to. */
export const boxesOf = (shot: Shot): readonly Box[] => shot.parts ?? [shot.box];

export function fit(shot: Shot, boxes: readonly Box[], focus: Box | undefined, view: Viewport, v: number, user: UserView = STILL): Camera {
  const yaw = (lerp(shot.yaw, 0, v) * Math.PI) / 180;
  const pitch = (lerp(shot.pitch ?? PITCH, shot.flat === "front" ? 0 : 90, v) * Math.PI) / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const rx = (x: number, y: number) => x * c - y * s;
  const ry = (x: number, y: number, z: number) => (x * s + y * c) * sp - z * cp;
  const span = (b: Box) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let q = 0; q < 8; q++) {
      const px = b[q & 1]!, py = b[2 + ((q >> 1) & 1)]!, pz = b[4 + ((q >> 2) & 1)]!;
      const a = rx(px, py), e = ry(px, py, pz);
      x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, e); y1 = Math.max(y1, e);
    }
    return { x0, x1, y0, y1 };
  };
  const b = boxes.map(span).reduce((p, q) => ({ x0: Math.min(p.x0, q.x0), x1: Math.max(p.x1, q.x1), y0: Math.min(p.y0, q.y0), y1: Math.max(p.y1, q.y1) }));
  const [t, r, bo, l] = view.pad.map((p, q) => p + shot.room[q]!) as [number, number, number, number];
  const aw = Math.max(40, view.w - l - r), ah = Math.max(40, view.h - t - bo);
  const kFit = Math.min(aw / (b.x1 - b.x0 || 1), ah / (b.y1 - b.y0 || 1), shot.kmax ?? 60);
  const eff = shot.text ? shot.text.fs * (shot.text.at === "front" ? lerp(ISO_SCALE, 1, v) : 1) : 0;
  const kText = eff ? MIN_PX / eff : 0;
  const base = Math.max(kFit, kText);
  // Pinching out always reaches the whole scene; pinching in stops at a sensible size.
  const k = clamp(base * user.zoom, Math.min(kFit, base), Math.max(base * 4, 40));
  const f = focus ? span(focus) : b;
  const axis = (lo: number, hi: number, f0: number, f1: number, room: number) => {
    const half = room / 2 / k;
    if (hi - lo <= room / k + 1e-6) return (lo + hi) / 2;
    return clamp((f0 + f1) / 2, lo + half, hi - half);
  };
  const cx = axis(b.x0, b.x1, f.x0, f.x1, aw), cy = axis(b.y0, b.y1, f.y0, f.y1, ah);
  const ox = l + aw / 2 - cx * k + user.dx, oy = t + ah / 2 - cy * k + user.dy;
  return {
    k, ox, oy, c, s, sp, cp, base, fit: kFit,
    whole: k <= kFit * 1.001,
    spill: [oy + b.y0 * k < -1, ox + b.x1 * k > view.w + 1, oy + b.y1 * k > view.h + 1, ox + b.x0 * k < -1],
    project: (x, y, z = 0) => [ox + rx(x, y) * k, oy + ry(x, y, z) * k],
  };
}

/** Padding that keeps the scene clear of the controls lying over its corners. In the
 * isometric view the corners are often empty anyway, so the scene may use that height. */
const padCache = new WeakMap<Shot, Map<string, Viewport["pad"]>>();
export function padsFor(shot: Shot, view: Viewport, keepOut: readonly Rect[], v: number): Viewport["pad"] {
  if (keepOut.length === 0) return view.pad;
  const key = `${view.w},${view.h},${view.pad.join()},${v},${keepOut.map((k) => `${k.x},${k.y},${k.w},${k.h}`).join()}`;
  let of = padCache.get(shot);
  if (!of) padCache.set(shot, (of = new Map()));
  let pad = of.get(key);
  if (!pad) of.set(key, (pad = findPads(shot, view, keepOut, v)));
  return pad;
}
function findPads(real: Shot, view: Viewport, keepOut: readonly Rect[], v: number): Viewport["pad"] {
  // Judged at the scale where everything fits, even if the text then asks for more.
  const shot: Shot = { ...real, text: null };
  const [t0, r, b0, l] = view.pad;
  let t1 = t0, b1 = b0;
  for (const k of keepOut) {
    if (k.y + k.h / 2 < view.h / 2) t1 = Math.max(t1, k.y + k.h + 4);
    else b1 = Math.max(b1, view.h - k.y + 4);
  }
  const [up, down, wide] = shot.clear ?? [0, 0];
  const zones = keepOut.map((k) => rectPoly(k.y + k.h / 2 < view.h / 2 ? { x: wide ? 0 : k.x - 3, y: k.y - 3, w: wide ? view.w : k.w + 6, h: k.h + 6 + up } : { x: k.x - 3, y: k.y - 3 - down, w: k.w + 6, h: k.h + 6 + down }));
  let best: Viewport["pad"] = [t1, r, b1, l], most = fit(shot, boxesOf(shot), undefined, { ...view, pad: best }, v);
  const N = 5;
  for (let sum = 2 * N - 1; sum >= 0; sum--)
    for (let a = Math.min(N, sum); a >= 0 && sum - a <= N; a--) {
      const pad: Viewport["pad"] = [lerp(t0, t1, a / N), r, lerp(b0, b1, (sum - a) / N), l];
      const cam = fit(shot, boxesOf(shot), undefined, { ...view, pad }, v);
      if (cam.k <= most.k * 1.01) continue;
      const shape = outline(boxesOf(shot), cam);
      if (zones.some((k) => convexMeet(shape, k))) continue;
      best = pad;
      most = cam;
    }
  return most.whole && fit(real, boxesOf(real), undefined, { ...view, pad: best }, v).whole ? best : (beside(real, view, zones, v) ?? beside(real, view, keepOut.map((k) => rectPoly(k)), v) ?? (real.text?.at === "front" ? (beside(real, view, keepOut.map((k) => rectPoly(k)), v, 0.6) ?? beside(real, view, keepOut.map((k) => rectPoly(k)), v, 0.25)) : null) ?? best);
}
/** Where a scene goes that is too large for the free middle, because its text may not shrink
 * any more: the place nearest to the middle that no control covers, if there is one.
 * Rows of bars keep only a part (`room`) of the space for their pointers if they must. */
function beside(shot: Shot, view: Viewport, zones: readonly Vec2[][], v: number, room = 1): Viewport["pad"] | null {
  // Any large stage gives the smallest scale the text allows.
  const cam = fit({ ...shot, kmax: 0.001 }, boxesOf(shot), undefined, view, v);
  const parts = boxesOf(shot).map((b) => outline([b], cam)), b = boundsOf(parts.flat()), [rt, rr, rb, rl] = shot.room.map((r) => r * room) as Viewport["pad"];
  const x0 = 4 + rl, x1 = view.w - 4 - rr - b.w, y0 = 4 + rt, y1 = view.h - 4 - rb - b.h;
  if (x1 < x0 || y1 < y0) return null;
  const N = 12;
  let at: Vec2 | null = null, least = Infinity;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
    const x = lerp(x0, x1, i / N), y = lerp(y0, y1, j / N), far = Math.hypot(x - (x0 + x1) / 2, y - (y0 + y1) / 2);
    if (far >= least || zones.some((k) => parts.some((p) => convexMeet(p.map(([px, py]): Vec2 => [px - b.x + x, py - b.y + y]), k)))) continue;
    at = [x, y];
    least = far;
  }
  return at && ([at[1], view.w - at[0] - b.w, view.h - at[1] - b.h, at[0]].map((p, k) => p - shot.room[k]!) as Viewport["pad"]);
}
const outline = (boxes: readonly Box[], cam: Camera): Vec2[] => {
  const pts: Vec2[] = [];
  for (const b of boxes) for (let q = 0; q < 8; q++) pts.push(cam.project(b[q & 1]!, b[2 + ((q >> 1) & 1)]!, b[4 + ((q >> 2) & 1)]!));
  return hull(pts);
};
/** Keeps part of the scene on screen however far it is dragged. */
export function holdOn(shot: Shot, cam: Camera, user: UserView, w: number, h: number): UserView {
  const b = boundsOf(outline(boxesOf(shot), cam));
  const shift = (lo: number, size: number, room: number) => clamp(0, room * 0.35 - (lo + size), room * 0.65 - lo);
  return { ...user, dx: user.dx + shift(b.x, b.w, w), dy: user.dy + shift(b.y, b.h, h) };
}
