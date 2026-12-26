// The stage: one canvas, one camera, one frame loop that only runs while something moves.
import { arrange, edgeKey, rectOf, type Arranged, type Placed } from "./arrange";
import { boxesOf, fit, holdOn, padsFor, STILL, type Camera, type UserView, type Viewport } from "./camera";
import { Painter } from "./draw";
import { edgePath } from "./edges";
import { clamp, easeInOut, lerp, type Rect, type Vec2 } from "./math";
import { Motion, solidOf, type Solid } from "./motion";
import { depthOrder } from "./order";
import { LEVELS, Quality } from "./quality";
import { callTip, inView } from "./shape";
import { THEMES, type ThemeName } from "./theme";
import type { Pose, Shot } from "./types";

export type View = "iso" | "2d";
export type StageOptions = {
  theme: ThemeName;
  view: View;
  /** Show every pose finished, at once. */
  still?: boolean;
  pad?: Viewport["pad"];
  keepOut?: Rect[];
  /** Fixed resolution (pictures); otherwise it adapts. */
  scale?: number;
  /** No floor or background (thumbnails on cards). */
  bare?: boolean;
  onIdle?: () => void;
  /** What is in view may have changed (`reach`). */
  onReach?: () => void;
};
const SWING_MS = 900;
const GLIDE_MS = 320;

/** Label offsets of one pose for both views, so they can glide between them. */
type Plan = { iso: Arranged; flat: Arranged; pads: { iso: Viewport["pad"]; flat: Viewport["pad"] } };

export class Stage {
  readonly motion = new Motion();
  private g: CanvasRenderingContext2D;
  private paint: Painter;
  private quality = new Quality();
  private theme;
  private v: number;
  private vFrom = 0;
  private vTo: number;
  private vT = 1;
  private uFrom: UserView = STILL;
  private uTo: UserView = STILL;
  private uT = 1;
  private W = 0;
  private H = 0;
  private raf = 0;
  private last = 0;
  private dead = false;
  private shown = true;
  private shot: Shot | null = null;
  private pose: Pose | null = null;
  private plan: Plan | null = null;
  /** Where each label was drawn relative to its anchor, to glide on from there. */
  private offs = new Map<string, Vec2>();
  private from = new Map<string, Vec2>();
  private ro: ResizeObserver | null = null;
  user: UserView = STILL;
  speed = 1;
  /** Drawing time of recent frames in ms (for `pnpm shots --bench`). */
  costs: number[] = [];

  constructor(readonly cv: HTMLCanvasElement, private o: StageOptions) {
    this.g = cv.getContext("2d")!;
    this.paint = new Painter(this.g);
    this.theme = THEMES[o.theme];
    this.v = this.vTo = o.view === "2d" ? 1 : 0;
    this.ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => this.resize());
    this.ro?.observe(cv);
    this.resize();
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (fonts) void Promise.all([fonts.load('700 40px "JetBrains Mono Variable"'), fonts.load('600 12px "Inter Variable"')]).then(() => { this.paint.forget(); this.draw(); }).catch(() => {});
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.paint.forget();
    // Android keeps canvas memory until it is asked not to.
    this.cv.width = this.cv.height = 0;
  }

  get busy() {
    return this.motion.busy || this.vT < 1 || this.uT < 1;
  }
  get view(): View {
    return this.vTo === 1 ? "2d" : "iso";
  }

  resize() {
    const w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (!w || !h || this.dead) return;
    const lv = LEVELS[this.quality.level]!, q = this.o.scale ?? lv.scale;
    this.paint.shadowLayers = lv.shadows;
    this.W = w;
    this.H = h;
    const pw = Math.round(w * q), ph = Math.round(h * q);
    if (this.cv.width !== pw || this.cv.height !== ph) {
      this.cv.width = pw;
      this.cv.height = ph;
    }
    this.paint.q = q;
    this.replan();
    this.draw();
  }

  configure(o: Partial<Pick<StageOptions, "pad" | "keepOut" | "still" | "onIdle" | "scale">>) {
    const scale = this.o.scale;
    this.o = { ...this.o, ...o };
    if (this.o.scale !== scale) this.resize();
    if (o.pad || o.keepOut) {
      this.replan();
      this.draw();
    }
  }
  setTheme(name: ThemeName) {
    if (this.theme.name === name) return;
    this.theme = THEMES[name];
    this.motion.recolour(this.theme);
    this.draw();
  }
  setView(view: View) {
    const to = view === "2d" ? 1 : 0;
    if (to === this.vTo) return;
    this.vTo = to;
    this.o.onReach?.();
    if (this.o.still) {
      this.v = to;
      this.draw();
      return;
    }
    this.vFrom = this.v;
    this.vT = 0;
    this.kick();
  }
  setUser(u: UserView) {
    this.uT = 1;
    this.user = u;
    if (this.shot && this.W && (u.dx || u.dy)) this.user = holdOn(this.shot, this.camera()!, u, this.W, this.H);
    this.replan();
    this.draw();
  }
  /** Moves smoothly to another zoom (double-tap). */
  glideTo(u: UserView) {
    if (this.o.still || !this.shown) return this.setUser(u);
    this.uFrom = this.user;
    this.uTo = u;
    this.uT = 0;
    this.replan();
    this.kick();
  }
  /** Zoom by `factor` keeping the scene point under `from` at `to` (a pinch). */
  pinch(factor: number, from: Vec2, to: Vec2) {
    const u = this.aim(factor, from, to);
    if (u) this.setUser(u);
  }
  /** The view a pinch would give, without going there. */
  aim(factor: number, from: Vec2, to: Vec2): UserView | null {
    const cam = this.camera(), was = this.user;
    if (!cam || !this.shot) return null;
    const zoom = clamp((cam.k / cam.base) * factor, Math.min(1, cam.fit / cam.base), 4);
    this.user = { zoom, dx: 0, dy: 0 };
    const next = this.camera()!, r = next.k / cam.k;
    this.user = was;
    return { zoom, dx: to[0] - next.ox - (from[0] - cam.ox) * r, dy: to[1] - next.oy - (from[1] - cam.oy) * r };
  }
  /** The view that shows everything, also a scene whose text then gets small. */
  get overview(): UserView {
    const cam = this.camera();
    return { zoom: cam ? Math.min(1, cam.fit / cam.base) : 1, dx: 0, dy: 0 };
  }
  /** Is everything in view, and has the reader changed the view? */
  get reach() {
    const u = this.uT < 1 ? this.uTo : this.user;
    // Where a glide or a turn of the camera ends, not where it is now.
    const cam = this.plan && this.shot ? fit(this.shot, boxesOf(this.shot), this.pose?.focus, { ...this.viewport(), pad: this.plan.pads[this.vTo ? "flat" : "iso"] }, this.shot.only2d ? 1 : this.vTo, u) : null;
    return { whole: !cam || cam.whole, moved: u.zoom !== 1 || u.dx !== 0 || u.dy !== 0, fits: !cam || cam.fit >= cam.base * 0.999 };
  }
  /** Off screen or in the background: no frames at all; the move finishes when it is back. */
  setShown(on: boolean) {
    this.shown = on;
    if (on) this.kick();
    else {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  /** A new run is filmed: forget what was on screen (unless it is the same shot). */
  setShot(shot: Shot) {
    if (this.shot === shot) return;
    const keep = this.shot && this.shot.flat === shot.flat && this.shot.yaw === shot.yaw;
    this.shot = shot;
    if (!keep) {
      this.motion.solids.clear();
      this.motion.pins.clear();
      this.motion.edges.clear();
      this.motion.lines.clear();
      this.motion.tags.clear();
      this.offs.clear();
      this.motion.boxes = this.motion.focus = undefined;
    }
  }

  /** Go to a pose. `ms` overrides how long the move takes; 0 is a cut. */
  show(pose: Pose, ms?: number) {
    if (!this.shot) return;
    this.pose = pose;
    this.from = this.offs;
    this.motion.to(pose, boxesOf(this.shot), this.theme, this.o.still ? 0 : ms);
    this.replan();
    this.kick();
  }

  private viewport(): Viewport {
    return { w: this.W, h: this.H, pad: this.o.pad ?? [18, 18, 18, 18] };
  }
  private replan() {
    if (!this.pose || !this.shot || !this.W) return;
    this.plan = planOf(this.pose, this.shot, this.viewport(), this.o.keepOut ?? [], this.user, this.theme.name);
    this.o.onReach?.();
  }

  private kick() {
    if (this.dead || !this.shown) return;
    if (!this.busy) {
      this.draw();
      return;
    }
    if (!this.raf) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.dead || !this.shown) return;
    const gap = this.last ? now - this.last : 0;
    const real = gap ? Math.min(50, gap) : 16;
    this.last = now;
    this.advance(real);
    this.draw();
    if (gap && this.o.scale === undefined && this.quality.frame(gap)) this.resize();
    if (this.busy) this.raf = requestAnimationFrame(this.tick);
    else {
      this.last = 0;
      this.draw();
      this.o.onIdle?.();
    }
  };

  /** Move time on by `ms` (the loop does this; pictures call it by hand). */
  advance(ms: number) {
    if (this.vT < 1) {
      this.vT = clamp(this.vT + ms / SWING_MS);
      this.v = this.vT >= 1 ? this.vTo : lerp(this.vFrom, this.vTo, easeInOut(this.vT));
    }
    if (this.uT < 1) {
      this.uT = clamp(this.uT + ms / GLIDE_MS);
      const e = easeInOut(this.uT), a = this.uFrom, b = this.uTo;
      this.user = { zoom: lerp(a.zoom, b.zoom, e), dx: lerp(a.dx, b.dx, e), dy: lerp(a.dy, b.dy, e) };
      this.replan();
    }
    this.motion.step(ms * this.speed);
  }

  /** Room left to pan while zoomed in, so the scene cannot be lost. */
  camera(): Camera | null {
    if (!this.shot || !this.W) return null;
    const v = this.shot.only2d ? 1 : this.v;
    const pad = this.plan ? (this.plan.pads.iso.map((p, k) => lerp(p, this.plan!.pads.flat[k]!, v)) as Viewport["pad"]) : this.viewport().pad;
    return fit(this.shot, this.motion.boxes ?? boxesOf(this.shot), this.motion.focus, { ...this.viewport(), pad }, v, this.user);
  }

  private offset(key: string): Placed | null {
    const iso = this.plan?.iso.labels.get(key), flat = this.plan?.flat.labels.get(key);
    if (!iso || !flat) return null;
    const v = this.shot!.only2d ? 1 : this.v;
    let off: Vec2 = [lerp(iso.off[0], flat.off[0], v), lerp(iso.off[1], flat.off[1], v)];
    const was = this.from.get(key);
    if (was && this.motion.busy) off = [lerp(was[0], off[0], this.motion.progress), lerp(was[1], off[1], this.motion.progress)];
    this.offs.set(key, off);
    return { ...(v > 0.5 ? flat : iso), off };
  }

  draw() {
    const { g, shot, motion } = this;
    if (!shot || !this.W || this.dead) return;
    const t0 = performance.now();
    const cam = this.camera()!, p = this.paint, steady = !this.busy;
    p.begin(cam, this.theme, shot);
    g.setTransform(p.q, 0, 0, p.q, 0, 0);
    if (this.o.bare) g.clearRect(0, 0, this.W, this.H);
    else p.floor(shot.box, this.W, this.H, steady);
    this.offs = new Map();

    const all = [...motion.solids.values()].filter((s) => inView(s, cam, this.W, this.H));
    const turned = cam.s > 0.02;
    const flats = all.filter((s) => s.flat).sort((a, b) => a.z - b.z || (turned ? a.x + a.y - b.x - b.y : a.y - b.y));
    const solids = depthOrder(all.filter((s) => !s.flat), turned, cam.project);
    for (const s of flats) p.shadow(s, steady);
    for (const s of flats) p.solid(s, steady);
    for (const l of motion.lines.values()) if (l.under) p.line(l);

    const paths = new Map<string, ReturnType<typeof edgePath>>();
    for (const e of motion.edges.values()) {
      const a = motion.solids.get(e.a), b = motion.solids.get(e.b);
      if (!a || !b) continue;
      const path = edgePath(e, a, b, cam);
      paths.set(e.id, path);
      p.edge(e, path);
    }
    for (const s of solids) p.shadow(s, steady);

    const pins: [Vec2, Placed, (typeof motion.pins extends Map<string, infer P> ? P : never)][] = [];
    for (const pin of motion.pins.values()) {
      if (pin.a < 0.02) continue;
      const placed = this.offset(`pin:${pin.id}`) ?? this.ghostLabel(`pin:${pin.id}`, pin.t);
      if (!placed) continue;
      const A = cam.project(pin.x, pin.y, pin.z ?? 0), at: Vec2 = [A[0] + placed.off[0], A[1] + placed.off[1]];
      if (!pin.above) p.stem(A, at, pin.c, pin.a);
      pins.push([at, placed, pin]);
    }
    for (const s of solids) p.solid(s, steady);
    for (const l of motion.lines.values()) if (!l.under) p.line(l);

    for (const tag of motion.tags.values()) {
      const placed = this.offset(`tag:${tag.id}`) ?? this.ghostLabel(`tag:${tag.id}`, tag.t);
      if (!placed || placed.hidden) continue;
      const A = cam.project(tag.x, tag.y, tag.z ?? 0);
      p.tag(tag, placed, [A[0] + placed.off[0], A[1] + placed.off[1]], tag.a);
    }
    for (const e of motion.edges.values()) {
      const path = paths.get(e.id), placed = e.t ? this.offset(edgeKey(e)) : null;
      if (!path || !placed) continue;
      const m = path.at(0.5);
      p.weight(e, [m[0] + placed.off[0], m[1] + placed.off[1]], e.grow);
    }
    for (const [at, placed, pin] of pins) {
      if (pin.above) p.stem(cam.project(pin.x, pin.y, pin.z ?? 0), at, pin.c, pin.a);
      p.pill(at, placed.w, placed.h, pin.t, pin.c, pin.a);
    }

    const call = this.pose?.call, target: Solid | undefined = call ? motion.solids.get(call.at) : undefined;
    const spot = call && target ? this.offset("call") : null, placed = spot?.hidden ? null : spot;
    if (call && target && placed) {
      const base = callTip(target, cam, shot.flat), iso = this.plan?.iso.labels.get("call")?.tip ?? [0, 0], flat = this.plan?.flat.labels.get("call")?.tip ?? [0, 0];
      const v = shot.only2d ? 1 : this.v, tip: Vec2 = [base[0] + lerp(iso[0], flat[0], v), base[1] + lerp(iso[1], flat[1], v)];
      const x = clamp(base[0] + placed.off[0], placed.w / 2 + 4, Math.max(placed.w / 2 + 4, this.W - placed.w / 2 - 4));
      const at: Vec2 = [x, base[1] + placed.off[1] + (1 - motion.labels) * 8 * Math.sign(-placed.off[1] || 1)];
      p.stem(tip, at, call.c ?? "j", motion.labels);
      p.pill(at, placed.w, placed.h, call.t, call.c ?? "j", motion.labels);
    }
    if (!this.o.bare) p.fade(cam.spill, this.W, this.H);
    this.costs.push(performance.now() - t0);
    if (this.costs.length > 600) this.costs.shift();
  }

  /** A label that is leaving keeps its last place while it fades. */
  private ghostLabel(key: string, text: string): Placed | null {
    const off = this.from.get(key);
    if (!off) return null;
    this.offs.set(key, off);
    return { key, kind: "tag", text, anchor: [0, 0], off, w: 26 + text.length * 5, h: 20 };
  }

  /** The labels as they are placed now, for the layout checks. */
  labels(): Placed[] {
    const plan = this.plan && (this.vTo === 1 || this.shot?.only2d ? this.plan.flat : this.plan.iso);
    return plan ? [...plan.labels.values()] : [];
  }
}

/** The finished picture of a pose: solids, cameras and labels for both views. Pure. */
export function planOf(pose: Pose, shot: Shot, view: Viewport, keepOut: readonly Rect[], user: UserView = STILL, theme: ThemeName = "paper"): Plan & { solids: Map<string, Solid>; cams: { iso: Camera; flat: Camera } } {
  const solids = new Map(Object.entries(pose.pieces).map(([id, p]) => [id, solidOf(id, p, THEMES[theme])]));
  const pads = { iso: padsFor(shot, view, keepOut, shot.only2d ? 1 : 0), flat: padsFor(shot, view, keepOut, 1) };
  const cams = { iso: fit(shot, boxesOf(shot), pose.focus, { ...view, pad: pads.iso }, shot.only2d ? 1 : 0, user), flat: fit(shot, boxesOf(shot), pose.focus, { ...view, pad: pads.flat }, 1, user) };
  const flat = arrange(pose, solids, shot, cams.flat, view, keepOut);
  const iso = shot.only2d ? flat : arrange(pose, solids, shot, cams.iso, view, keepOut);
  return { iso, flat, pads, solids, cams };
}
export { rectOf };
