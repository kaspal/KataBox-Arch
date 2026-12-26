// Moving from what is on screen to the next pose. No canvas here, so tests can step it.
import { clamp, easeBack, easeInOut, easeOut, lerp, mix } from "./math";
import type { StageTheme, Shades } from "./theme";
import type { Box, Edge, Line, Piece, Pin, Pose, Tag } from "./types";

export type Solid = Required<Pick<Piece, "x" | "y" | "z" | "w" | "d" | "h" | "r" | "dim" | "glow" | "fs">> &
  Omit<Piece, "x" | "y" | "z" | "w" | "d" | "h" | "r" | "dim" | "glow" | "fs"> & {
    id: string;
    a: number;
    c: Shades;
    /** The colour is changing, so a cached picture cannot be used. */
    blend: boolean;
    gone?: boolean;
  };
export type LivePin = Pin & { a: number; gone?: boolean };
export type LiveTag = Tag & { a: number; gone?: boolean };
export type LiveEdge = Edge & { a1: number; grow: number; gone?: boolean };
export type LiveLine = Line & { a1: number; gone?: boolean };

const NUM = ["x", "y", "w", "d", "h", "r", "dim", "glow", "fs"] as const;
export const MOVE_MS = 420;
/** A swap takes longer the farther it goes. */
export const swapMs = (cells: number) => 560 + 45 * Math.min(8, Math.abs(cells));

export function solidOf(id: string, p: Piece, theme: StageTheme): Solid {
  return { z: 0, w: 0.86, d: 0.86, h: 0.8, r: 0.13, dim: 0, glow: 0, fs: 0.5, ...p, id, a: 1, c: theme.fam[p.f ?? "sand"], blend: false };
}

/** Nothing to move, fade or colour between the two. */
const rests = (a: Solid, b: Solid) => a.a === 1 && a.c === b.c && !a.blend && !a.gone && !b.hop && !b.lane && a.z === b.z && NUM.every((k) => a[k] === b[k]);

type Tween<T> = [from: T, to: T];

export class Motion {
  solids = new Map<string, Solid>();
  pins = new Map<string, LivePin>();
  tags = new Map<string, LiveTag>();
  edges = new Map<string, LiveEdge>();
  lines = new Map<string, LiveLine>();
  focus: Box | undefined;
  /** What the camera fits: the boxes of the shot, on their way from the last one's. */
  boxes: readonly Box[] | undefined;
  /** How far the labels of the new pose have appeared, 0 to 1. */
  labels = 1;
  private t = 0;
  private dur = 0;
  private end = 0;
  private running = false;
  private trs: Tween<Solid>[] = [];
  private trp: Tween<LivePin>[] = [];
  private trt: Tween<LiveTag>[] = [];
  private tre: Tween<LiveEdge>[] = [];
  private trl: Tween<LiveLine>[] = [];
  private trf: Tween<Box | undefined> = [undefined, undefined];
  private trb: Tween<readonly Box[] | undefined> = [undefined, undefined];

  /** Eased progress of the current move, 0 to 1. */
  progress = 1;

  get busy() {
    return this.running;
  }

  /** Head for `pose` from wherever things are now. `ms` 0 shows it at once. */
  to(pose: Pose, boxes: readonly Box[], theme: StageTheme, ms = pose.mv ?? MOVE_MS) {
    const first = this.solids.size === 0;
    this.trs = [];
    let end = ms;
    for (const [id, p] of Object.entries(pose.pieces)) {
      const b = solidOf(id, p, theme);
      const a = this.solids.get(id) ?? { ...b, z: b.z + (p.in ?? 1.2), a: 0 };
      // Most of a large scene stays where it is: that costs nothing in the frames.
      this.trs.push(rests(a, b) ? [b, b] : [a, b]);
      end = Math.max(end, (p.dl ?? 0) + (p.du ?? ms));
    }
    for (const [id, a] of this.solids)
      if (!(id in pose.pieces)) this.trs.push([a, { ...a, a: 0, gone: true, dl: 0, du: Math.min(ms, 240), hop: 0, lane: 0 }]);

    const pins = new Map((pose.pins ?? []).map((p) => [p.id, p]));
    this.trp = [...pins.values()].map((p) => [this.pins.get(p.id) ?? { ...p, a: 0 }, { ...p, a: 1 }]);
    for (const [id, a] of this.pins) if (!pins.has(id)) this.trp.push([a, { ...a, a: 0, gone: true }]);

    const tags = new Map((pose.tags ?? []).map((g) => [g.id, g]));
    this.trt = [...tags.values()].map((g) => [this.tags.get(g.id) ?? { ...g, a: 0 }, { ...g, a: 1 }]);
    for (const [id, a] of this.tags) if (!tags.has(id)) this.trt.push([a, { ...a, a: 0, gone: true }]);

    const edges = new Map((pose.edges ?? []).map((e) => [e.id, e]));
    this.tre = [...edges.values()].map((e) => [this.edges.get(e.id) ?? { ...e, a1: first ? 0 : 1, grow: first ? 1 : 0 }, { ...e, a1: 1, grow: 1 }]);
    for (const [id, a] of this.edges) if (!edges.has(id)) this.tre.push([a, { ...a, a1: 0, gone: true }]);

    const lines = new Map((pose.lines ?? []).map((l) => [l.id, l]));
    this.trl = [...lines.values()].map((l) => {
      const from = this.lines.get(l.id);
      return [from && from.pts.length === l.pts.length ? from : { ...l, a1: 0 }, { ...l, a1: 1 }];
    });
    for (const [id, a] of this.lines) if (!lines.has(id)) this.trl.push([a, { ...a, a1: 0, gone: true }]);

    this.trf = [this.focus, pose.focus];
    this.trb = [this.boxes, boxes];
    this.t = 0;
    this.dur = ms;
    this.end = ms === 0 ? 0 : end;
    this.running = true;
    this.step(0);
  }

  /** Advance by `dt` ms of scene time. */
  step(dt: number) {
    if (!this.running) return;
    this.t += dt;
    const done = this.t >= this.end;
    const p = done ? 1 : easeInOut(clamp(this.t / (this.dur || 1)));

    this.progress = p;
    this.solids = new Map();
    for (const [a, b] of this.trs) {
      if (a === b) {
        this.solids.set(b.id, b);
        continue;
      }
      const q = done ? 1 : clamp((this.t - (b.dl ?? 0)) / (b.du ?? (this.dur || 1)));
      if (b.gone && q >= 1) continue;
      const e = easeInOut(q);
      const n: Solid = { ...b };
      for (const key of NUM) n[key] = lerp(a[key], b[key], e);
      if (b.hop || b.lane) {
        const arc = Math.sin(Math.PI * e);
        n.z = lerp(a.z, b.z, e) + (b.hop ?? 0) * arc;
        n.y += (b.lane ?? 0) * arc;
      } else n.z = lerp(a.z, b.z, b.z > a.z ? easeBack(q) : easeOut(q));
      n.a = lerp(a.a, b.a, clamp(q * 2.2));
      if (q < 1 && a.c !== b.c) {
        n.c = b.c.map((c, k) => mix(a.c[k]!, c, e)) as Shades;
        n.blend = true;
      }
      this.solids.set(b.id, n);
    }
    this.pins = new Map();
    for (const [a, b] of this.trp) {
      if (b.gone && done) continue;
      this.pins.set(b.id, { ...b, x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), z: lerp(a.z ?? 0, b.z ?? 0, p), a: lerp(a.a, b.a, p) });
    }
    this.tags = new Map();
    for (const [a, b] of this.trt) {
      if (b.gone && done) continue;
      this.tags.set(b.id, { ...b, x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), z: lerp(a.z ?? 0, b.z ?? 0, p), a: lerp(a.a, b.a, p) });
    }
    this.edges = new Map();
    for (const [a, b] of this.tre) {
      if (b.gone && done) continue;
      this.edges.set(b.id, { ...b, a1: lerp(a.a1, b.a1, p), grow: lerp(a.grow, b.grow, p), bend: lerp(a.bend ?? 0, b.bend ?? 0, p) });
    }
    this.lines = new Map();
    for (const [a, b] of this.trl) {
      if (b.gone && done) continue;
      const pts = b.gone ? b.pts : b.pts.map((q, k) => q.map((v, j) => lerp(a.pts[k]![j]!, v, p)) as [number, number, number]);
      this.lines.set(b.id, { ...b, pts, a1: lerp(a.a1, b.a1, p) });
    }
    const boxAt = ([a, b]: Tween<Box | undefined>) => (a && b ? (b.map((v, k) => lerp(a[k]!, v, p)) as Box) : b);
    this.focus = boxAt(this.trf);
    const [ba, bb] = this.trb;
    this.boxes = done || !ba || !bb ? bb : Array.from({ length: Math.max(ba.length, bb.length) }, (_, k) => boxAt([ba[k] ?? ba.at(-1), bb[k] ?? bb.at(-1)])!);
    this.labels = done ? 1 : clamp((this.t / (this.dur || 1) - 0.25) * 2.5);
    if (done) this.running = false;
  }

  /** Repaint with another theme's colours. A move goes on where it is, in the new ones. */
  recolour(theme: StageTheme) {
    const of = (s: Solid): Solid => ({ ...s, c: theme.fam[s.f ?? "sand"], blend: false });
    if (this.running) {
      this.trs = this.trs.map(([a, b]) => { const to = of(b); return [a === b ? to : of(a), to]; });
      this.step(0);
      return;
    }
    for (const [id, s] of this.solids) this.solids.set(id, { ...s, c: theme.fam[s.f ?? "sand"], blend: false });
  }
}
