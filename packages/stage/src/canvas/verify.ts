// Checks one finished picture without drawing it: what a reader could not see or read.
// The layout tests run it on every step of every topic.
import { rectOf } from "./arrange";
import { MIN_PX, type Viewport } from "./camera";
import { boundsOf, convexMeet, rectPoly, rectsMeet, type Rect, type Vec2 } from "./math";
import { depthOrder } from "./order";
import { chars, frontness, ring, silhouette, textQuad } from "./shape";
import type { Solid } from "./motion";
import { planOf } from "./stage";
import type { Pose, Shot } from "./types";

const inRect = (r: Rect, w: number, h: number, slack: number) => r.x >= -slack && r.y >= -slack && r.x + r.w <= w + slack && r.y + r.h <= h + slack;
const shrink = (q: readonly Vec2[], f: number): Vec2[] => {
  const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cy = q.reduce((s, p) => s + p[1], 0) / q.length;
  return q.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f]);
};

/** How far a point lies outside a convex outline, in px (0 or less: inside). */
const outside = ([x, y]: Vec2, poly: readonly Vec2[]): number => {
  const c = shrink(poly, 0)[0]!;
  let far = -Infinity;
  for (let k = 0; k < poly.length; k++) {
    const [x0, y0] = poly[k]!, [x1, y1] = poly[(k + 1) % poly.length]!, l = Math.hypot(x1 - x0, y1 - y0);
    if (l < 1e-6) continue;
    const nx = (y1 - y0) / l, ny = (x0 - x1) / l, side = Math.sign((x0 - c[0]) * nx + (y0 - c[1]) * ny) || 1;
    far = Math.max(far, side * ((x - x0) * nx + (y - y0) * ny));
  }
  return far;
};

/** Both views come from one plan: asked for the other view of the same picture, it is kept. */
let last: { pose: Pose; shot: Shot; view: Viewport; keepOut: readonly Rect[]; plan: ReturnType<typeof planOf> } | undefined;
const planFor = (pose: Pose, shot: Shot, view: Viewport, keepOut: readonly Rect[]) => {
  if (!last || last.pose !== pose || last.shot !== shot || last.view !== view || last.keepOut !== keepOut) last = { pose, shot, view, keepOut, plan: planOf(pose, shot, view, keepOut) };
  return last.plan;
};

/** Not a fault: the scene is larger than the stage and can be dragged. Listed all the same. */
export const ZOOMED = " (larger than the stage)";

export function problemsOf(pose: Pose, shot: Shot, view: Viewport, which: "iso" | "2d", keepOut: readonly Rect[] = []): string[] {
  const plan = planFor(pose, shot, view, keepOut), cam = which === "iso" ? plan.cams.iso : plan.cams.flat;
  const out: string[] = [];
  const bad = (n: number) => !Number.isFinite(n);
  const solids = [...plan.solids.values()];
  for (const s of solids) if ([s.x, s.y, s.z, s.w, s.d, s.h, s.r].some(bad)) out.push(`${s.id} has no place`);
  if (out.length) return out;
  const shapes = new Map(solids.map((s) => [s.id, silhouette(s, cam)]));
  const bounds = new Map(solids.map((s) => [s.id, boundsOf(shapes.get(s.id)!)]));
  const texts = solids.filter((s) => s.t).map((s) => { const q = textQuad(s, cam, shot.flat); return { s, ...q, box: boundsOf(q.quad) }; });
  if (cam.whole) for (const s of solids) if (!inRect(bounds.get(s.id)!, view.w, view.h, 1)) out.push(`${s.id} is outside the canvas`);
  if (shot.text) for (const t of texts) if (t.px < MIN_PX - 0.05) out.push(`${t.s.id} "${t.s.t}" is ${t.px.toFixed(1)} px`);
  // Values wider than their solid run into their neighbours.
  for (const t of texts) {
    const a = t.box, b = bounds.get(t.s.id)!;
    if (!t.s.left && a.w > b.w + 1) out.push(`"${t.s.t}" is wider than ${t.s.id}`);
  }
  // Seen at an angle a square top is a diamond: a value must lie on it, not only be as wide.
  for (const t of texts) {
    if (t.s.left || frontness(t.s, cam, shot.flat) > 0.5) continue;
    const top = ring(t.s.w, t.s.d, t.s.r).map(([x, y]) => cam.project(t.s.x + x, t.s.y + y, t.s.z + t.s.h));
    const n = chars(t.s.t!) * 0.3, [cx, cy] = t.centre;
    // The ink itself: a character's cell has a little air at its sides and above it.
    if (t.quad.some(([x, y]) => outside([cx + ((x - cx) * (n - 0.04)) / n, cy + (y - cy) * 0.96], top) > 1)) out.push(`"${t.s.t}" runs over the edge of ${t.s.id}`);
  }
  const turned = cam.s > 0.02;
  const order = depthOrder(solids.filter((s) => !s.flat), turned, cam.project);
  const rank = new Map(order.map((s, k) => [s.id, k]));
  // By bands of the screen's height, so that a large scene is not compared pair by pair.
  const BAND = 48, bands = new Map<number, Solid[]>();
  for (const s of order) {
    const b = bounds.get(s.id)!;
    for (let q = Math.floor(b.y / BAND); q <= Math.floor((b.y + b.h) / BAND); q++) bands.get(q)?.push(s) ?? bands.set(q, [s]);
  }
  for (const t of texts) {
    const at = rank.get(t.s.id) ?? -1, core = shrink(t.quad, 0.72), near = boundsOf(core), close = new Set<Solid>();
    for (let q = Math.floor(near.y / BAND); q <= Math.floor((near.y + near.h) / BAND); q++) for (const s of bands.get(q) ?? []) if (rectsMeet(near, bounds.get(s.id)!)) close.add(s);
    for (const s of close) {
      if (rank.get(s.id)! <= at || s.ghost) continue;
      if (convexMeet(core, shapes.get(s.id)!, 1.5)) out.push(`${s.id} covers the value of ${t.s.id}`);
    }
  }
  // Values under the buttons and counters that lie on the scene. A reader can drag a scene
  // that is larger than the stage, but nobody should have to do that to read a small one.
  for (const t of texts) for (const k of keepOut) if (convexMeet(shrink(t.quad, 0.7), rectPoly(k), 1.5)) out.push(`the controls cover the value of ${t.s.id}${cam.whole ? "" : ZOOMED}`);
  const placed = (which === "iso" ? plan.iso : plan.flat).labels, shown = [...placed.values()].filter((p) => !p.hidden);
  for (const p of shown) {
    const r = rectOf(p), poly = rectPoly({ x: r.x + 1, y: r.y + 1, w: Math.max(1, r.w - 2), h: Math.max(1, r.h - 2) });
    // Labels of things past the edge (zoomed in on the action) are cut with them.
    const [ax, ay] = p.anchor, near = ax >= 0 && ax <= view.w && ay >= 0 && ay <= view.h;
    if (!inRect(r, view.w, view.h, 1) && (cam.whole || (near && p.kind !== "tag" && p.kind !== "edge"))) out.push(`${p.key} "${p.text}" is outside the canvas`);
    if (keepOut.some((k) => Math.min(r.x + r.w, k.x + k.w) - Math.max(r.x, k.x) > 3 && Math.min(r.y + r.h, k.y + k.h) - Math.max(r.y, k.y) > 3)) out.push(`the controls cover ${p.key} "${p.text}"${cam.whole ? "" : ZOOMED}`);
    for (const t of texts) if (rectsMeet(r, t.box) && convexMeet(poly, shrink(t.quad, 0.9), 1.5)) out.push(`${p.key} "${p.text}" covers the value of ${t.s.id}`);
  }
  // The name of a row or table stands clear of the blocks of its neighbours.
  const names = new Map((pose.tags ?? []).filter((g) => g.side === "over" || g.side === "under").map((g) => [`tag:${g.id}`, g]));
  for (const p of shown) {
    if (!names.has(p.key)) continue;
    const r = rectOf(p), poly = rectPoly(r);
    for (const s of solids) if (!s.flat && !s.ghost && rectsMeet(r, bounds.get(s.id)!) && convexMeet(poly, shapes.get(s.id)!, 3)) { out.push(`${p.key} "${p.text}" lies over ${s.id}`); break; }
  }
  for (let a = 0; a < shown.length; a++)
    for (let b = a + 1; b < shown.length; b++) {
      const p = rectOf(shown[a]!), q = rectOf(shown[b]!);
      const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
      if (w > 2 && h > 3) out.push(`${shown[a]!.key} covers ${shown[b]!.key}`);
    }
  // The part that matters is on screen, also when the camera follows it.
  if (pose.focus && !cam.whole) {
    const call = pose.call && plan.solids.get(pose.call.at);
    if (call) {
      const [x, y] = cam.project(call.x, call.y, call.z);
      if (x < 0 || y < 0 || x > view.w || y > view.h) out.push(`${call.id}, the active one, is out of view`);
    }
  }
  return out;
}
