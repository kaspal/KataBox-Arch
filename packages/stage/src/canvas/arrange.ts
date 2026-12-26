// Finds room for every label (pointers, callouts, notes, weights) so that none covers a
// value or another label. Works on the pose that is being headed for, so labels glide to
// their place instead of hunting for it during a move.
import type { Camera, Viewport } from "./camera";
import { edgePath } from "./edges";
import { boundsOf, clamp, convexMeet, lerp, overlapArea, rectPoly, rectsMeet, type Rect, type Vec2 } from "./math";
import type { Solid } from "./motion";
import { callTip, inView, silhouette, textQuad } from "./shape";
import type { Edge, Pose, Shot, Tag } from "./types";

export type Placed = {
  key: string;
  kind: "pin" | "call" | "tag" | "edge";
  text: string;
  /** The point it belongs to, and the label's centre relative to it. */
  anchor: Vec2;
  off: Vec2;
  w: number;
  h: number;
  /** Where the stem starts, relative to the anchor (callouts). */
  tip?: Vec2;
  /** Dropped: there was no room for it (weak tags only). */
  hidden?: boolean;
};
export type Arranged = { labels: Map<string, Placed>; /** How far along its edge each weight sits. */ along: Map<string, number> };

export const PIN_PX = 13;
export const TAG_PX = 11.5;
export const EDGE_PX = 12;
const MONO = 0.6;
/** Tags use Inter; its average character is a little narrower than this. */
const SANS = 0.58;
const len = (t: string) => [...t].length;
export const pinWidth = (t: string) => Math.max(26, len(t) * PIN_PX * MONO + 18);
export const PIN_H = 25;
export const tagWidth = (g: Pick<Tag, "t" | "size" | "bold" | "chip">) => Math.max(...g.t.split("\n").map(len)) * (g.size ?? TAG_PX) * (g.bold ? SANS + 0.03 : SANS) + (g.chip ? 10 : 0);
export const edgeWidth = (t: string) => len(t) * EDGE_PX * MONO + 9;
export const EDGE_H = 17;

const rectAt = (c: Vec2, w: number, h: number): Rect => ({ x: c[0] - w / 2, y: c[1] - h / 2, w, h });
export const rectOf = (p: Placed): Rect => rectAt([p.anchor[0] + p.off[0], p.anchor[1] + p.off[1]], p.w, p.h);

type Block = { rect: Rect; /** Works out `rect` (until then a generous one) and `poly` the first time something comes near. */ shape?: () => Vec2[]; poly?: Vec2[]; weight: number; /** A solid's body: names keep off it, other labels only prefer to. */ body?: boolean; /** The label it stands for. */ key?: string };
/** Solids farther than this from the canvas cannot be in the way of a label that shows. */
const BEYOND = 300;
/** From here on a place is a bad one: a value, a label or a control is in the way. */
const BAD = 100;

/** The middle stretch of a stem as a thin box, enough to notice what it runs over. */
const stemRect = (a: Vec2, b: Vec2): Rect => {
  const x = lerp(a[0], b[0], 0.5), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
  return { x: x - 1.5, y: y0 + 2, w: 3, h: Math.max(1, y1 - y0 - 4) };
};

export function arrange(pose: Pose, solids: ReadonlyMap<string, Solid>, shot: Shot, cam: Camera, view: Viewport, keepOut: readonly Rect[]): Arranged {
  const labels = new Map<string, Placed>();
  const along = new Map<string, number>();
  if (!pose.pins?.length && !pose.tags?.length && !pose.call && !pose.edges?.some((e) => e.t)) return { labels, along };
  let blocks: Block[] = keepOut.map((rect) => ({ rect, weight: 6 }));
  for (const p of solids.values()) {
    if (!inView(p, cam, view.w, view.h, BEYOND)) continue;
    if (p.t) {
      const { quad } = textQuad(p, cam, shot.flat);
      blocks.push({ rect: boundsOf(quad), poly: quad, weight: 8 });
    }
    // Covering a solid's body is allowed but not liked.
    if (!p.flat && !p.ghost) {
      const [x, y] = cam.project(p.x, p.y, p.z + p.h / 2), rx = (p.w + p.d) * 0.5 * cam.k + 1, ry = (p.w + p.d + p.h) * 0.5 * cam.k + 1;
      blocks.push({ rect: { x: x - rx, y: y - ry, w: 2 * rx, h: 2 * ry }, shape: () => silhouette(p, cam), weight: 0.12, body: true });
    }
  }
  const past = ([x, y]: Vec2) => x < 0 || y < 0 || x > view.w || y > view.h;
  /** `most`: a place that costs this much already lost, so the rest need not be added. */
  const cost = (r: Rect, own?: string, cut = false, name = false, most = Infinity) => {
    let c = 0;
    const poly = rectPoly(r);
    for (const b of blocks) {
      if (own !== undefined && b.key === own) continue;
      if (!rectsMeet(r, b.rect)) continue;
      if (b.shape) {
        b.poly = b.shape();
        b.rect = boundsOf(b.poly);
        b.shape = undefined;
        if (!rectsMeet(r, b.rect)) continue;
      }
      if (b.poly && !convexMeet(poly, b.poly, 0.5)) continue;
      c += (b.body && name ? 0.5 : b.weight) * (60 + overlapArea(r, b.rect));
      if (c >= most) return c;
    }
    const out = Math.max(0, 4 - r.x) + Math.max(0, r.x + r.w - view.w + 4) + Math.max(0, 4 - r.y) + Math.max(0, r.y + r.h - view.h + 4);
    return cut ? c : c + out * 60;
  };
  /** Labels that may move again once everything else has its place. */
  const again: { key: string; run: () => void }[] = [];
  /** Pushes a label that belongs to something on screen back inside the canvas; one that
   * belongs to something past the edge stays with it. */
  const inside = (anchor: Vec2, w: number, h: number, offs: readonly Vec2[]): Vec2[] => {
    const [ax, ay] = anchor;
    if (past(anchor)) return offs.slice(0, 5);
    return offs.map(([x, y]) => [clamp(ax + x, w / 2 + 4, Math.max(w / 2 + 4, view.w - w / 2 - 4)) - ax, clamp(ay + y, h / 2 + 4, view.h - h / 2 - 4) - ay]);
  };
  /** The cheapest of the candidate centres; earlier ones win ties. */
  const place = (key: string, kind: Placed["kind"], text: string, anchor: Vec2, w: number, h: number, offs: readonly Vec2[], weight = 10, name = false, weigh = false): { placed: Placed; cost: number; pick: number } => {
    let best = Infinity, pick = 0;
    // With one possible place there is nothing to weigh up, unless a weak label may give way.
    if (offs.length === 1 && !weigh) best = 0;
    else offs.forEach((o, k) => {
      const c = cost(rectAt([anchor[0] + o[0], anchor[1] + o[1]], w, h), key, past(anchor), name, best - k * 3) + k * 3;
      if (c < best) { best = c; pick = k; }
    });
    const placed: Placed = { key, kind, text, anchor, off: offs[pick]!, w, h };
    if (labels.has(key)) blocks = blocks.filter((b) => b.key !== key);
    labels.set(key, placed);
    blocks.push({ rect: rectOf(placed), weight, key });
    return { placed, cost: best, pick };
  };

  const tagOffs = (g: Tag, w: number, h: number): Vec2[] => {
    const gap = g.gap ?? 4;
    const side: Record<NonNullable<Tag["side"]>, Vec2> = {
      below: [0, gap + h / 2], above: [0, -gap - h / 2], left: [-gap - w / 2, 0], right: [gap + w / 2, 0], center: [0, 0], start: [w / 2, 0],
      over: [w / 2, -gap - h / 2], under: [w / 2, gap + h / 2],
      edge: [0, cam.sp < 0.9 && 0.34 * cam.cp * cam.k > 11 ? 0 : gap + h / 2 + 0.17 * cam.cp * cam.k],
    };
    const first = side[g.side ?? "below"];
    if (!g.loose) {
      // A fixed name stays right above its table, but not past the side of the screen.
      if (g.side !== "over" || g.fixed) return [first];
      const ax = cam.project(g.x, g.y, g.z ?? 0)[0];
      return [[ax < 0 || ax > view.w ? first[0] : clamp(ax + first[0], w / 2 + 4, Math.max(w / 2 + 4, view.w - w / 2 - 4)) - ax, first[1]]];
    }
    if (g.side === "over" || g.side === "under") {
      const out: Vec2[] = [first];
      for (const y of [0, -9, -18, -24, -30].map((q) => (g.side === "under" ? -q / 2 : q))) for (const x of [0, -0.3, 0.3, -0.6, 0.6, -0.95, 1]) if (x || y) out.push([first[0] + x * w, first[1] + y]);
      return inside(cam.project(g.x, g.y, g.z ?? 0), w, h, out);
    }
    const more: Vec2[] = [side.below, side.right, side.left, side.above];
    return inside(cam.project(g.x, g.y, g.z ?? 0), w, h, [first, ...(g.beside ? [1, -1].flatMap((s): Vec2[] => [0.5, 0.15, 0.85].map((q) => [s * (g.beside! * cam.k + 3 + w / 2), -q * cam.sp * cam.k])) : []), ...more, ...more.map(([x, y]): Vec2 => [x * 1.35 + Math.sign(x) * 6, y + Math.sign(y) * 12]), [w * 0.6, first[1]], [-w * 0.6, first[1]], [w * 0.6, -first[1]], [-w * 0.6, -first[1]], ...[16, 30].flatMap((y) => [0, 0.5, -0.5].flatMap((x): Vec2[] => [[x * w, side.above[1] - y], [x * w, side.below[1] + y]]))]);
  };
  const putTag = (g: Tag) => {
    const w = tagWidth(g), h = (g.size ?? TAG_PX) * (1.3 + 1.25 * (g.t.split("\n").length - 1)) + (g.chip ? 3 : 0);
    const offs = tagOffs(g, w, h), run = () => place(`tag:${g.id}`, "tag", g.t, cam.project(g.x, g.y, g.z ?? 0), w, h, offs, 10, g.side === "over" || g.side === "under", g.weak), r = run();
    if (g.loose && !g.weak) again.push({ key: `tag:${g.id}`, run });
    if (g.weak && r.cost >= 60) {
      r.placed.hidden = true;
      blocks.pop();
    }
  };
  const tags = pose.tags ?? [];
  for (const g of tags) if (!g.weak && !g.loose) putTag(g);

  // Pointers that share a place fan out sideways, then go down in rows.
  const shared = new Map<string, number>();
  for (const p of pose.pins ?? []) {
    const anchor = cam.project(p.x, p.y, p.z ?? 0), w = pinWidth(p.t);
    const spot = `${p.x.toFixed(2)},${p.y.toFixed(2)},${p.above}`, nth = shared.get(spot) ?? 0;
    shared.set(spot, nth + 1);
    const dir = p.above ? -1 : 1, d0 = 27 + 6 * cam.sp;
    const offs: Vec2[] = [];
    // Close places first, over two rows; a long stem that crosses other solids comes last.
    const row = (n: number, xs: readonly number[]) => xs.forEach((x) => offs.push([x, dir * (d0 + n * 28)]));
    const near = [0, w * 0.62, -w * 0.62, w + 6, -w - 6], far = [2 * w + 10, -2 * w - 10, 3.3 * w, -3.3 * w];
    row(0, near);
    row(1, near);
    for (const n of [0, 1]) row(n, far);
    for (const n of [2, 3]) row(n, [...near, ...far]);
    const key = `pin:${p.id}`, spots = inside(anchor, w, PIN_H, offs);
    const run = () => {
      const at = place(key, "pin", p.t, anchor, w, PIN_H, spots).placed;
      blocks.push({ rect: stemRect(anchor, [anchor[0] + at.off[0], anchor[1] + at.off[1]]), weight: 4, key });
    };
    run();
    again.push({ key, run });
  }

  for (const e of pose.edges ?? []) {
    const a = solids.get(e.a), b = solids.get(e.b);
    if (!e.t || !a || !b) continue;
    const { path, t, w, h } = { path: edgePath(e, a, b, cam), t: e.t, w: edgeWidth(e.t), h: EDGE_H };
    const ts = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74].map((q) => path.t0 + (path.t1 - path.t0) * q);
    const mid = path.at(0.5), p0 = path.at(path.t0), p1 = path.at(path.t1);
    const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1, nx = (p0[1] - p1[1]) / l, ny = (p1[0] - p0[0]) / l;
    const offs: Vec2[] = [], tOf: number[] = [];
    for (const side of [0, 1, -1, 1.7, -1.7]) for (const q of ts) {
      const at = path.at(q);
      offs.push([at[0] - mid[0] + nx * side * 12, at[1] - mid[1] + ny * side * 12]);
      tOf.push(q);
    }
    const key = `edge:${e.id}`, run = () => along.set(e.id, tOf[place(key, "edge", t, mid, w, h, offs).pick]!);
    run();
    again.push({ key, run });
  }

  for (const g of tags) if (g.loose && !g.weak) putTag(g);

  const c = pose.call, target = c && solids.get(c.at);
  if (c && target) {
    // The stem starts at the side of the solid that faces the label, so it never runs
    // across the value.
    const w = pinWidth(c.t), body = boundsOf(silhouette(target, cam)), anchor = callTip(target, cam, shot.flat);
    const low = body.y + body.h - anchor[1], side = body.w / 2, midY = low * 0.45;
    const offs: Vec2[] = [], tips: Vec2[] = [];
    const add = (tip: Vec2, off: Vec2) => {
      tips.push(tip);
      const y = anchor[1] + off[1], seen = anchor[1] > 0 && anchor[1] < view.h;
      offs.push([clamp(anchor[0] + off[0], w / 2 + 6, view.w - w / 2 - 6) - anchor[0], (seen ? clamp(y, PIN_H / 2 + 4, view.h - PIN_H / 2 - 4) : y) - anchor[1]]);
    };
    for (const y of [-34, -50, -70]) for (const x of [0, w * 0.45, -w * 0.45]) add([0, 0], [x, y]);
    for (const y of [midY, midY - 24, midY + 24]) {
      add([side, midY], [side + w / 2 + 18, y]);
      add([-side, midY], [-side - w / 2 - 18, y]);
    }
    for (const y of [30, 50, 76, 104]) for (const x of [0, w * 0.5, -w * 0.5]) add([0, low], [x, low + y]);
    for (const y of [-34, -50, -70, -96, -124]) for (const x of [0, w * 0.25, -w * 0.25, w * 0.7, -w * 0.7, w, -w]) add([0, 0], [x, y]);
    for (const y of [30, 50, 76, 104]) for (const x of [w * 0.25, -w * 0.25, w * 0.75, -w * 0.75, w, -w]) add([0, low], [x, low + y]);
    for (const y of [midY - 44, midY + 44]) {
      add([side, midY], [side + w / 2 + 18, y]);
      add([-side, midY], [-side - w / 2 - 18, y]);
    }
    const key = "call", run = () => {
    let best = Infinity, pick = 0;
    offs.forEach((o, k) => {
      const at: Vec2 = [anchor[0] + o[0], anchor[1] + o[1]], from: Vec2 = [anchor[0] + tips[k]![0], anchor[1] + tips[k]![1]];
      const sum = cost(rectAt(at, w, PIN_H), key) + cost(stemRect(from, at), key) * 0.5 + k * 3;
      if (sum < best) { best = sum; pick = k; }
    });
    const placed: Placed = { key: "call", kind: "call", text: c.t, anchor, off: offs[pick]!, tip: tips[pick]!, w, h: PIN_H };
    labels.set(key, placed);
    blocks = blocks.filter((b) => b.key !== key);
    blocks.push({ rect: rectOf(placed), weight: 10, key });
    };
    run();
    again.push({ key, run });
  }
  // A label placed early may be in the way of a later one: those in trouble try once more.
  for (let round = 0; round < 3; round++) {
    const stuck = again.filter((q) => cost(rectOf(labels.get(q.key)!), q.key, past(labels.get(q.key)!.anchor)) >= BAD);
    if (stuck.length === 0) break;
    for (const q of stuck) q.run();
  }
  // A callout that only repeats what the colour and the lift say gives way to values.
  const said = labels.get("call");
  if (c?.weak && said && cost(rectOf(said), "call") >= BAD) {
    said.hidden = true;
    blocks = blocks.filter((b) => b.key !== "call");
  }
  for (const g of tags) if (g.weak) putTag(g);
  return { labels, along };
}

export const edgeKey = (e: Pick<Edge, "id">) => `edge:${e.id}`;
