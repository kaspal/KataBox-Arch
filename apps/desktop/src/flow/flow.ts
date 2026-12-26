// The living diagram (ADR 0037): one scene, one camera, one loop. It holds what is on screen and
// moves from there to whatever it is asked to show, so nothing jumps. No React and no store:
// `FlowView` hands it a diagram, a theme and the run's measurements.
import { css, THEMES, type Family, type RGB, type StageTheme, type ThemeName } from "@katabox/stage/canvas";
import { apart, Camera, fitFrame, spreadOf, UNIT, type Extent, type Frame2, type Spread } from "./camera";
import { decorate, glyphMoves, waitingShown } from "./deco";
import { baseOf, drawnCopies, isCrowd, sizeOf } from "./kinds";
import { emptied, speaking, StoryTraffic, type StoryMark } from "./story";
import { alignOf, CALL_COST, placeLabels, rectAt, SIDES, wrap, type LabelItem, type Placed, type TextBlock } from "./labels";
import { clamp, distanceToSegment, easeBack, easeInOut, inPolygon, hull, lerp, meet, type Pt, type Rect } from "./math";
import { Painter, ring, MONO_FONT, SANS_FONT } from "./paint";
import { along, measure, resample, routeWires, track, type Track } from "./route";
import { ANSWER, CalmTraffic, COPY, FAILED, HIT, LiveTraffic, MESSAGE, REQUEST, type MarkKind, type PacketFrame } from "./traffic";
import { EMPTY, WORDS, type Diagram, type FlowNote, type FlowPart, type FlowTag, type FlowWire, type FlowZone, type PartLoad, type PartState, type SceneFrame, type TagTone, type Words } from "./types";

export type ViewName = "iso" | "2d";
export type Pad = readonly [number, number, number, number];
export type FlowOptions = {
  glyph: (kind: string) => Path2D | null;
  /** Room kept free at the edges: top, right, bottom, left; or what it is at a size. */
  pad?: Pad | ((w: number, h: number) => Pad);
  /** The largest scale a small design is shown at (px per unit); more on a very large picture. */
  kmax?: number;
  names?: boolean;
  loads?: boolean;
  tags?: boolean;
  grid?: boolean;
  /** No floor behind the picture (a card has its own). */
  bare?: boolean;
  /** Draw parts exactly where they are saved, even on top of each other (the editor). */
  exact?: boolean;
  /** Draw the design's notes (the 2D editor shows its own, to write in). */
  notes?: boolean;
  /** Frames per second at most (small pictures). */
  fps?: number;
  /** Nothing moves by itself: the caller moves it on with `advance` (a picture or a video to save). */
  manual?: boolean;
};
/** `story`: what the diagram itself says travels (a lesson). */
export type Source = "calm" | "live" | "story" | "none";
/** What a point is on. `grip`: on the name of a zone, which is where it is taken hold of. */
export type Target = { type: "part" | "wire" | "zone" | "note"; id: string; grip?: boolean };

type LivePart = { p: FlowPart; x: number; y: number; from: Pt; a: number; fromA: number; lift: number; gone: boolean; state: PartState; mix: number; old: PartState; /** How it was drawn before, while it changes. */ was: FlowPart | null; load: number; seed: number };
type LiveWire = { w: FlowWire; now: Track; path: Pt[]; from: Pt[] | null; a: number; fromA: number; gone: boolean };

const TURN_MS = 850;
const MOVE_MS = 650;
const MARK_LOOK: Record<MarkKind, readonly ["ball" | "ring" | "square" | "cross" | "drop", Family]> = {
  [REQUEST]: ["ball", "orange"],
  [ANSWER]: ["ring", "blue"],
  [MESSAGE]: ["drop", "green"],
  [COPY]: ["square", "violet"],
  [FAILED]: ["cross", "red"],
  [HIT]: ["ring", "yellow"],
};
/** At most this many device pixels: a 3440 × 1440 screen at 1:1, a laptop at 2:1. */
const MAX_PIXELS = 5_000_000;
/** Load colours change here; the words and the bar say the same. */
export const BUSY = 0.65;
export const HOT = 0.85;

const grown = (r: Rect, by: number): Rect => (by ? { x: r.x - by, y: r.y - by, w: r.w + 2 * by, h: r.h + 2 * by } : r);
const seedOf = (id: string) => {
  let h = 7;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973;
  return h / 9973;
};

const samePath = (a: FlowWire["path"], b: FlowWire["path"]) => a === b || (!!a && !!b && a.length === b.length && a.every((p, i) => p[0] === b[i]![0] && p[1] === b[i]![1]));
/** A scene is laid out on the floor itself: 40 px are one unit in both views. */
const sceneSpread = (s: SceneFrame): Spread => {
  const all = s.states.flatMap((d) => d.parts), span = (v: number[]) => Math.max(...v) - Math.min(...v);
  return { ux: UNIT, uy: UNIT, yaw: all.length && span(all.map((p) => p.y)) > span(all.map((p) => p.x)) * 1.02 ? -1 : 1 };
};

/** How often names look for a better place during a drag. */
const LOOK_MS = 120;
/** The app's light high contrast stands on pure white, so its diagrams do too. */
const WHITE: StageTheme = { ...THEMES["paper-hc"], bg: [255, 255, 255], bg2: [255, 255, 255] };
export class Flow {
  readonly cam = new Camera();
  readonly live = new LiveTraffic();
  readonly calm = new CalmTraffic();
  readonly story = new StoryTraffic();
  readonly paint: Painter;
  theme: StageTheme = THEMES.ink;
  words: Words = WORDS;
  W = 0;
  H = 0;
  /** ms of drawing per frame, newest last (the speed page reads it). */
  timing: number[] = [];
  onIdle: (() => void) | null = null;
  /** Called at the start of every frame, before anything moves (the 2D editor reads React Flow's
   * viewport here), and after every picture (whatever stands beside a part follows it). */
  onFrame: (() => void) | null = null;
  onDrawn: (() => void) | null = null;
  /** The wires have new ways (hit areas follow them). */
  onRoutes: (() => void) | null = null;

  private g: CanvasRenderingContext2D;
  private o: Required<Omit<FlowOptions, "glyph" | "fps">> & { fps: number };
  private d: Diagram = EMPTY;
  private parts = new Map<string, LivePart>();
  private wires = new Map<string, LiveWire>();
  private wireOrder: string[] = [];
  private loads: Record<string, PartLoad> | null = null;
  private source: Source = "calm";
  private playing = false;
  private spread: Spread = { ux: 62, uy: 38, yaw: 1 };
  private iso: Frame2 = { k: UNIT, ox: 0, oy: 0 };
  private flat: Frame2 = { k: UNIT, ox: 0, oy: 0 };
  private mid: Pt = [0, 0];
  private v = 1;
  private turn: { from: number; to: number; t: number } | null = null;
  private frameMove: { from: [Frame2, Frame2]; to: [Frame2, Frame2]; t: number; ms: number } | null = null;
  private move: { t: number; ms: number } | null = null;
  private frozen = false;
  private external = false;
  /** The user has panned or zoomed: a new size keeps their view. */
  private handled = false;
  /** The whole design was just framed and nobody moved the camera or a part since. */
  private framed: Diagram["parts"] | null = null;
  private placed = new Map<string, Placed>();
  private blocks = new Map<string, TextBlock[]>();
  private labelKey = "";
  private pinned: ReadonlySet<string> = new Set<string>();
  private layer: HTMLCanvasElement | null = null;
  private layerKey = "";
  private lastKey = "";
  private version = 0;
  private raf = 0;
  private last = 0;
  private lastDraw = 0;
  private now = 3;
  private reduced = false;
  private held = false;
  private dead = false;
  private q = 1;
  private late = 0;
  private easy = 0;
  private patience = 600;
  private frames = 0;
  private degrade = 1;
  private restless = 0;
  private quietTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(readonly cv: HTMLCanvasElement, o: FlowOptions) {
    const g = cv.getContext("2d");
    if (!g) throw new Error("no 2D canvas");
    this.g = g;
    this.o = { pad: [28, 28, 28, 28], kmax: 54, names: true, loads: true, tags: true, grid: true, bare: false, exact: false, notes: true, fps: 0, manual: false, ...o };
    this.paint = new Painter(g, o.glyph);
  }

  // What to show ---------------------------------------------------------------------------

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.quietTimer);
  }
  setTheme(name: ThemeName) {
    if (this.theme.name === name && this.version) return;
    this.theme = name === "paper-hc" ? WHITE : THEMES[name];
    this.dirty();
  }
  setWords(w: Words) {
    this.words = w;
    this.blocks.clear();
    this.dirty();
  }
  setOptions(o: Partial<Omit<FlowOptions, "glyph">>) {
    Object.assign(this.o, o);
    this.blocks.clear();
    if (!this.handled && !this.external && !this.frozen) this.fit(true);
    this.dirty();
  }
  setReduced(on: boolean) {
    this.reduced = on;
    if (on) this.finish();
    this.kick();
  }
  /** Stand still (off screen, behind a dialog, not this picture's turn). */
  hold(on: boolean) {
    if (this.held === on) return;
    this.held = on;
    if (!on) this.kick();
  }
  get isHeld() {
    return this.held;
  }
  fontsReady() {
    this.paint.forget();
    this.blocks.clear();
    this.fonts++;
    if (this.d.scene && !this.handled && !this.external) this.fit(false);
    this.dirty();
  }
  size(w: number, h: number, dpr: number) {
    if (w <= 0 || h <= 0) return;
    const was = [this.W, this.H];
    this.W = w;
    this.H = h;
    this.q = Math.min(dpr, Math.sqrt((this.o.manual ? 3 : 1) * MAX_PIXELS / (w * h))) * this.degrade;
    if (!this.o.manual && w * h < 260_000 && dpr < 2) this.q = Math.max(this.q, 2 * this.degrade);
    const cw = Math.round(w * this.q), ch = Math.round(h * this.q);
    if (this.cv.width !== cw || this.cv.height !== ch) {
      this.cv.width = cw;
      this.cv.height = ch;
    }
    if (was[0] !== w || was[1] !== h) {
      if (!this.handled || this.framed === this.d.parts) this.fit(false);
      else if (was[0]) {
        // Keep what was in the middle in the middle.
        for (const f of [this.iso, this.flat]) {
          f.ox += (w - was[0]!) / 2;
          f.oy += (h - was[1]!) / 2;
        }
      }
    }
    this.dirty();
    this.draw();
  }

  /** Show a design. With `ms`, parts slide from where they are; without, it is simply there. */
  show(d: Diagram, ms = 0) {
    const prev = this.d, first = this.parts.size === 0;
    if (this.reduced) ms = 0;
    if (!this.o.exact) {
      const parts = d.scene ? d.parts : apart(d.parts);
      if (parts !== d.parts) d = { ...d, parts };
    }
    this.d = d;
    this.speaks = speaking(d);
    this.emptied = emptied(d);
    this.version++;
    this.shown++;
    const same = prev.parts.length === d.parts.length && prev.wires.length === d.wires.length && prev.parts.every((p, i) => p.id === d.parts[i]!.id && p.x === d.parts[i]!.x && p.y === d.parts[i]!.y && p.kind === d.parts[i]!.kind) && prev.wires.every((w, i) => w.id === d.wires[i]!.id && w.from === d.wires[i]!.from && w.to === d.wires[i]!.to && samePath(w.path, d.wires[i]!.path));
    const scene = d.scene, known = !!scene && scene.id === prev.scene?.id && this.framed !== null;
    if (known) this.framed = d.parts;
    this.soft = ms > 0;
    if (same && this.framed === prev.parts) this.framed = d.parts;
    // Only a colour or a word changed: whatever is on its way keeps going.
    const going = same && !first ? this.move : null;
    if (going) ms = 0;
    if (!this.frozen || first) {
      const s = scene ? sceneSpread(scene) : spreadOf(d.parts);
      // While someone edits, the floor keeps its scale; it is chosen again on "fit".
      if (first || (!this.external && !known)) this.spread = s;
    }
    const seen = new Set<string>();
    for (const p of d.parts) {
      seen.add(p.id);
      const old = this.parts.get(p.id), state = this.stateOf(p);
      if (!old || old.gone) {
        this.parts.set(p.id, { p, x: p.x, y: p.y, from: [p.x, p.y], a: ms ? 0 : 1, fromA: ms ? 0 : 1, lift: ms ? 1.6 : 0, gone: false, state, old: state, was: null, mix: 1, load: (this.loadOf(p.id)?.util ?? 0) / 100, seed: seedOf(p.id) });
      } else {
        if (!going) {
          old.from = [old.x, old.y];
          old.fromA = old.a;
        }
        this.change(old, p);
        if (going) {
          this.setState(old, state);
          continue;
        }
        if (!ms) {
          old.x = p.x;
          old.y = p.y;
          old.a = 1;
          old.lift = 0;
        }
        this.setState(old, state);
      }
    }
    for (const [id, l] of this.parts)
      if (!seen.has(id) && !(going && l.gone)) {
        if (!ms) this.parts.delete(id);
        else {
          l.gone = true;
          l.from = [l.x, l.y];
          l.fromA = l.a;
        }
      }
    if (same && !first) {
      for (const w of d.wires) this.wires.get(w.id)!.w = w;
      this.feed();
    } else {
      // While something is dragged only its own wires find a new way; the rest wait for the drop.
      const moved = this.frozen && prev.wires.length === d.wires.length ? new Set(d.parts.filter((p, i) => prev.parts[i]?.id !== p.id || prev.parts[i]!.x !== p.x || prev.parts[i]!.y !== p.y).map((p) => p.id)) : null;
      this.stale ||= !!moved;
      this.reroute(ms, moved);
    }
    this.move = going ?? (ms ? { t: 0, ms } : null);
    if (!this.external && !this.frozen && !this.handled && !known) this.fit(!!ms);
    this.dirty();
  }
  /** Some wires still lie as they did before the drag. */
  private stale = false;
  private reroute(ms: number, moved: ReadonlySet<string> | null = null) {
    const keep = moved ? new Map(this.d.wires.flatMap((w) => (moved.has(w.from) || moved.has(w.to) || !this.wires.has(w.id) ? [] : [[w.id, this.wires.get(w.id)!.path] as const]))) : undefined;
    if (!moved) this.stale = false;
    const paths = this.layWires(this.d, keep), seen = new Set<string>();
    for (const w of this.d.wires) {
      const path = paths.get(w.id);
      if (!path) continue;
      seen.add(w.id);
      const old = this.wires.get(w.id);
      if (old && !old.gone && keep?.has(w.id)) {
        old.w = w;
        continue;
      }
      const now = track(path);
      if (!old || old.gone) this.wires.set(w.id, { w, now, path, from: null, a: ms ? 0 : 1, fromA: ms ? 0 : 1, gone: false });
      else {
        old.from = ms ? resample(old.now) : null;
        old.fromA = old.a;
        old.path = path;
        old.w = w;
        if (!ms) {
          old.now = now;
          old.a = 1;
        }
      }
    }
    for (const [id, l] of this.wires)
      if (!seen.has(id)) {
        if (!ms) this.wires.delete(id);
        else {
          l.gone = true;
          l.from = null;
          l.fromA = l.a;
        }
      }
    this.feed();
    this.onRoutes?.();
  }
  /** The way of every wire: the router's, or the scene's own corners. */
  private layWires(d: Diagram, keep?: ReadonlyMap<string, Pt[]>): Map<string, Pt[]> {
    const free = d.wires.filter((w) => !w.path), out = free.length ? routeWires(d.parts, free, this.spread, keep) : new Map<string, Pt[]>();
    for (const w of d.wires) if (w.path) out.set(w.id, w.path.map((p) => [p[0], p[1]]));
    return out;
  }
  /** Tell the traffic about the wires. */
  private feed() {
    this.story.set(this.d.streams ?? [], this.d.trips ?? [], this.soft);
    const len = (id: string) => this.wires.get(id)?.now.len ?? 0;
    this.live.setWires(this.wireOrder.map(len), this.wireOrder.map((id) => this.wires.get(id)?.w.kind ?? "request"), this.wireOrder.map((id) => [this.wires.get(id)?.w.from ?? "", this.wires.get(id)?.w.to ?? ""]));
    const fan = new Map<string, number>();
    for (const w of this.d.wires) fan.set(w.from, (fan.get(w.from) ?? 0) + 1);
    this.calm.wires = this.d.wires.map((w) => ({ len: len(w.id), kind: w.kind, rate: w.dim ? 0 : w.rate ?? 1, fan: fan.get(w.from)!, refused: w.refused }));
    const dead = new Set(this.d.parts.filter((p) => this.stateOf(p) === "dead").map((p) => p.id));
    this.calm.wires.forEach((c, i) => {
      if (dead.has(this.d.wires[i]!.from)) c.rate = 0;
    });
    this.calm.fails = this.d.wires.map((w) => dead.has(w.to));
  }
  private stateOf(p: FlowPart): PartState {
    const l = this.loadOf(p.id);
    if (l) return l.down ? "dead" : l.overloaded ? "hot" : "ok";
    return p.state ?? "ok";
  }
  private loadOf(id: string): PartLoad | null {
    return this.loads?.[id] ?? null;
  }
  /** A part becomes another one in the same place: the old drawing fades into the new. */
  private change(l: LivePart, p: FlowPart) {
    const q = l.p;
    if (q.kind !== p.kind || q.people !== p.people || !!q.dim !== !!p.dim || !!q.empty !== !!p.empty || (this.d.scene && q.waiting !== p.waiting)) {
      l.was = q;
      l.old = l.state;
      l.mix = this.reduced ? 1 : 0;
    }
    l.p = p;
  }
  private setState(l: LivePart, state: PartState) {
    if (l.state === state) return;
    l.old = l.state;
    l.was ??= l.p;
    l.state = state;
    l.mix = this.reduced ? 1 : 0;
  }
  private soft = false;

  /** What a run measured, by part (null: nothing was measured, so nothing is claimed). */
  setLoads(loads: Record<string, PartLoad> | null) {
    const had = this.loads !== null;
    this.loads = loads;
    let changed = had !== (loads !== null);
    for (const l of this.parts.values()) {
      const s = this.stateOf(l.p);
      if (s !== l.state) {
        this.setState(l, s);
        changed = true;
      }
    }
    if (changed) {
      this.feed();
      this.labelKey = "";
    }
    if (had !== (loads !== null)) {
      // Names grow by a line for the load: frame the picture again, unless someone moved it or
      // changed the design since.
      this.blocks.clear();
      if ((!this.handled || (loads && this.framed === this.d.parts)) && !this.external && !this.frozen) this.fit(true);
    }
    this.kick();
  }
  /** Where the balls come from. `edges` is the frame's own order of the wires. */
  setSource(s: Source, edges: readonly string[] = []) {
    if (s === "live" && (this.source !== "live" || edges.length !== this.wireOrder.length || edges.some((e, i) => e !== this.wireOrder[i]))) {
      this.wireOrder = [...edges];
      this.live.clear();
    }
    this.source = s;
    this.feed();
    this.dirty();
  }
  /** Settings: how close together the balls of a run may ride (1 is normal, 2.5 is few). */
  setSpacing(s: number) {
    this.live.spacing = s;
  }
  setPlaying(on: boolean) {
    this.playing = on;
    this.kick();
  }
  push(f: PacketFrame, frameMs?: number) {
    if (this.source !== "live" || this.reduced) return;
    this.live.push(f, frameMs);
    this.kick();
  }

  // The camera ------------------------------------------------------------------------------

  get view(): ViewName {
    return (this.turn ? this.turn.to : this.v) > 0.5 ? "2d" : "iso";
  }
  get turning() {
    return this.turn !== null;
  }
  setView(view: ViewName, animate = true) {
    const to = view === "2d" ? 1 : 0;
    if (this.reduced || !animate || !this.W) {
      this.turn = null;
      this.v = to;
      this.labelKey = "";
    } else if (to !== (this.turn ? this.turn.to : this.v)) this.turn = { from: this.v, to, t: 0 };
    this.dirty();
  }
  /** React Flow owns the 2D camera: draw exactly where it is looking. */
  setFlat(x: number, y: number, zoom: number) {
    this.external = true;
    const f = this.flat;
    if (f.ox === x && f.oy === y && f.k === zoom * UNIT) return;
    this.flat = { k: zoom * UNIT, ox: x, oy: y };
    this.dirty();
  }
  /** While something is dragged the floor and the framing stay put. */
  freeze(on: boolean) {
    if (this.frozen === on) return;
    this.frozen = on;
    if (!on) this.dirty();
    if (on || !this.stale) return;
    this.reroute(this.reduced ? 0 : 260);
    this.settle(260);
  }
  /** Let the wires slide to where they now belong. */
  private settle(ms: number) {
    for (const l of this.parts.values()) {
      l.from = [l.x, l.y];
      l.fromA = l.a;
    }
    this.move = this.reduced ? null : { t: 0, ms };
    this.dirty();
  }
  /** Point at something without choosing it. */
  setHover(to: Target | null) {
    if (this.over?.id === to?.id && this.over?.type === to?.type) return;
    this.over = to;
    this.dirty();
  }
  private over: Target | null = null;
  private ringOf(p: FlowPart) {
    return p.ring ?? (this.over?.id === p.id ? "hover" : undefined);
  }
  /** Where a 2D camera move ends, while one is on its way. */
  get frameTo(): Readonly<Frame2> | null {
    return this.frameMove?.to[1] ?? null;
  }
  /** Is the whole design framed (and not only some of its parts, or a view of the user's)? */
  get wholeInView() {
    return this.framed !== null;
  }
  get flatFrame() {
    return { ...this.flat };
  }
  get isoFrame() {
    return { ...this.iso };
  }
  /** Choose the floor's scale again and frame the whole design (or `ids`) in both views. */
  fit(animate = true, ids?: readonly string[]) {
    if (!this.W) return;
    // In the editor only the user (or a new design) moves the camera: a change never does.
    this.handled = this.o.exact && this.W > 0;
    this.framed = ids?.length ? null : this.d.parts;
    const all = this.d.parts, some = ids?.length ? all.filter((p) => ids.includes(p.id)) : all, use = some.length ? some : all;
    const was: [Frame2, Frame2] = [{ ...this.iso }, { ...this.flat }], before = this.spread;
    const scene = ids?.length ? undefined : this.d.scene;
    this.spread = this.d.scene ? sceneSpread(this.d.scene) : spreadOf(all);
    if (scene) {
      this.fitScene(scene, animate);
      return;
    }
    const xs = use.map((p) => p.x), ys = use.map((p) => p.y);
    if (use.length) this.mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
    const iso = this.frameFor(use, 0);
    if (before.ux !== this.spread.ux || before.uy !== this.spread.uy) this.reroute(0);
    const flat = this.external ? this.flat : this.frameFor(use, 1);
    if (animate && !this.reduced && was[0].ox) this.frameMove = { from: was, to: [iso, flat], t: 0, ms: MOVE_MS };
    else {
      this.frameMove = null;
      this.iso = iso;
      this.flat = flat;
    }
    this.dirty();
  }
  private framesOf = new Map<string, { iso: Frame2; flat: Frame2; spread: Spread; mid: Pt }>();
  /** One frame for every state of a scene, so the camera stands still from step to step. */
  private fitScene(scene: SceneFrame, animate: boolean) {
    const was: [Frame2, Frame2] = [{ ...this.iso }, { ...this.flat }], before = this.spread, pad = typeof this.o.pad === "function" ? this.o.pad(this.W, this.H) : this.o.pad;
    const key = `${scene.id},${this.W}x${this.H},${pad.join()},${this.o.kmax},${this.o.names ? 1 : 0}${this.o.tags ? 1 : 0},${this.fonts}`;
    let f = this.framesOf.get(key);
    if (!f) {
      const all = scene.states.flatMap((s) => s.parts), xs = all.map((p) => p.x), ys = all.map((p) => p.y), mid: Pt = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      const iso = this.sceneFrame(scene, 0), spread = this.spread;
      f = { iso, flat: this.sceneFrame(scene, 1), spread, mid };
      if (this.framesOf.size > 24) this.framesOf.clear();
      this.framesOf.set(key, f);
    }
    this.spread = f.spread;
    this.mid = f.mid;
    if (before.ux !== f.spread.ux || before.uy !== f.spread.uy || before.yaw !== f.spread.yaw) this.reroute(0);
    if (animate && !this.reduced && was[0].ox) this.frameMove = { from: was, to: [f.iso, f.flat], t: 0, ms: MOVE_MS };
    else {
      this.frameMove = null;
      this.iso = { ...f.iso };
      this.flat = { ...f.flat };
    }
    this.dirty();
  }
  private fonts = 0;
  private sceneFrame(scene: SceneFrame, v: 0 | 1, loosen = 0): Frame2 {
    const cam = new Camera(), pad = typeof this.o.pad === "function" ? this.o.pad(this.W, this.H) : this.o.pad, kmax = this.o.kmax * clamp(Math.min(this.W / 1250, this.H / 720), 1, 1.7);
    cam.set(v, this.spread, { k: 1, ox: 0, oy: 0 }, { k: 1, ox: 0, oy: 0 }, [0, 0]);
    const states = scene.states.map((d) => {
      const parts = d.parts.map((p): LivePart => ({ p, x: p.x, y: p.y, from: [p.x, p.y], a: 1, fromA: 1, lift: 0, gone: false, state: p.state ?? "ok", mix: 1, old: "ok", was: null, load: 0, seed: 0 })), wires = [...this.layWires(d).values()];
      const items = parts.map(({ p, state }): Extent => {
        const s = sizeOf(p.kind, state === "dead"), [X, Y] = cam.at(p.x, p.y), sn = Math.abs(cam.s), hw = (s.w * cam.c + s.d * sn) / 2, hd = ((s.w * sn + s.d * cam.c) / 2) * cam.sp;
        return { X, Y, u: [hd + s.h * cam.cp + (isCrowd(p.kind) ? 0.55 * cam.cp : 0), hw, hd, hw], px: [0, 0, 0, 0] };
      });
      const ways = wires.flatMap((w) => w.map((q): Extent => {
        const [X, Y] = cam.at(q[0], q[1]);
        return { X, Y, u: [0.15, 0.15, 0.15, 0.15], px: [0, 0, 0, 0] };
      }));
      return { d, parts, wires, items, ways };
    });
    let frame = fitFrame(states.flatMap((s) => [...s.items, ...s.ways]), this.W, this.H, pad, 4, kmax);
    if (!this.o.names && !this.o.tags) return frame;
    const was = this.v;
    this.v = v;
    // What a name once needed stays reserved, or two places could take turns for ever.
    const kept = new Map<string, Extent["px"]>();
    for (let round = 0; round < 7; round++) {
      cam.set(v, this.spread, frame, frame, [0, 0]);
      const S = this.textScaleAt(frame.k), k = frame.k, more: Extent[] = [];
      let hidden = false;
      for (const [n0, s] of states.entries()) {
        const tags = this.placeTags(s.d, s.parts, s.wires, cam), pinned = new Set(s.parts.filter((l) => l.state !== "ok").map((l) => l.p.id));
        const names = this.o.names ? this.place(cam, S, pinned, s.parts, s.wires, tags.map((t) => t.rect)) : new Map<string, Placed>();
        s.items.forEach((e, i) => {
          const id = s.parts[i]!.p.id, x = frame.ox + e.X * k, y = frame.oy + e.Y * k, px: Extent["px"] = kept.get(`${n0}${id}`) ?? [0, 0, 0, 0];
          kept.set(`${n0}${id}`, px);
          const hold = (r: Rect) => {
            px[0] = Math.max(px[0], y - r.y - e.u[0] * k + 2);
            px[1] = Math.max(px[1], r.x + r.w - x - e.u[1] * k + 2);
            px[2] = Math.max(px[2], r.y + r.h - y - e.u[2] * k + 2);
            px[3] = Math.max(px[3], x - r.x - e.u[3] * k + 2);
          };
          const n = names.get(id);
          if (n?.shown) hold(n.rect);
          else if (n) hidden = true;
          for (const t of tags) if (t.at === id) hold(t.rect);
          more.push({ ...e, px: [...px] });
        });
        more.push(...s.ways);
      }
      if (hidden && v === 0 && loosen < 3) {
        this.spread = { ...this.spread, ux: this.spread.ux / 1.14, uy: this.spread.uy / 1.14 };
        this.v = was;
        return this.sceneFrame(scene, v, loosen + 1);
      }
      const next = fitFrame(more, this.W, this.H, pad, 4, kmax), still = Math.abs(next.k - frame.k) + Math.abs(next.ox - frame.ox) + Math.abs(next.oy - frame.oy) < 0.5;
      frame = next;
      if (still) break;
    }
    this.v = was;
    return frame;
  }
  private frameFor(parts: readonly FlowPart[], v: 0 | 1, loosen = 0): Frame2 {
    const cam = new Camera();
    cam.set(v, this.spread, { k: 1, ox: 0, oy: 0 }, { k: 1, ox: 0, oy: 0 }, [0, 0]);
    const o = this.o, pad = typeof o.pad === "function" ? o.pad(this.W, this.H) : o.pad, kmax = o.kmax * clamp(Math.min(this.W / 1250, this.H / 720), 1, 1.7);
    const names = o.names, items: Extent[] = parts.map((p) => {
      const s = sizeOf(p.kind), [X, Y] = cam.at(p.x, p.y), sn = Math.abs(cam.s), copies = drawnCopies(p.copies) - 1;
      const hw = (s.w * cam.c + s.d * sn) / 2, hd = ((s.w * sn + s.d * cam.c) / 2) * cam.sp, up = hd + s.h * cam.cp + copies * 0.45 + (isCrowd(p.kind) ? 0.55 * cam.cp : 0);
      const b = names ? this.blocksOf(p)[0] : undefined, half = b ? Math.min(b.w / 2, 72) : 0;
      return { X, Y, u: [up, hw, hd, hw], px: [this.o.tags ? 16 : 0, Math.max(0, half - hw * 30), b ? Math.min(b.h, 44) + 4 : 0, Math.max(0, half - hw * 30)] };
    });
    const ids = new Set(parts.map((p) => p.id));
    for (const l of this.wires.values())
      if (ids.has(l.w.from) && ids.has(l.w.to))
        for (const q of l.path) {
          const [X, Y] = cam.at(q[0], q[1]);
          items.push({ X, Y, u: [0.1, 0.1, 0.1, 0.1], px: [0, 0, 0, 0] });
        }
    if (parts.length === this.d.parts.length)
      for (const z of this.d.zones ?? [])
        for (const [x, y] of [[z.x, z.y], [z.x + z.w, z.y], [z.x, z.y + z.h], [z.x + z.w, z.y + z.h]] as const) {
          const [X, Y] = cam.at(x, y);
          items.push({ X, Y, u: [0, 0, 0, 0], px: [12, 0, 0, 0] });
        }
    let frame = fitFrame(items, this.W, this.H, pad, 4, kmax);
    if (!names || !this.parts.size) return frame;
    // The names are laid out at that scale, and the frame is chosen again with room for each.
    const was = this.v;
    this.v = v;
    for (let round = 0; round < 3; round++) {
      cam.set(v, this.spread, frame, frame, [0, 0]);
      const placed = this.place(cam, this.textScaleAt(frame.k), this.pinnedNow()), more = items.map((e, i) => {
        const p = i < parts.length ? placed.get(parts[i]!.id) : undefined;
        if (!p?.shown) return e;
        const x = frame.ox + e.X * frame.k, y = frame.oy + e.Y * frame.k, r = p.rect, over = (d: number, u: number) => Math.max(0, d - u * frame.k) + 3;
        return { ...e, px: [Math.max(e.px[0], over(y - r.y, e.u[0])), over(r.x + r.w - x, e.u[1]), over(r.y + r.h - y, e.u[2]), over(x - r.x, e.u[3])] as Extent["px"] };
      });
      // No room for a name: in Iso the parts can stand further apart (and look smaller).
      if (v === 0 && round < 2 && loosen < 3 && [...placed.values()].some((p) => !p.shown)) {
        this.spread = { ...this.spread, ux: this.spread.ux / 1.14, uy: this.spread.uy / 1.14 };
        this.v = was;
        return this.frameFor(parts, v, loosen + 1);
      }
      const next = fitFrame(more, this.W, this.H, pad, 4, kmax), still = Math.abs(next.k / frame.k - 1) < 0.004;
      frame = next;
      if (still) break;
    }
    this.v = was;
    return frame;
  }
  /** What floats over the picture changed its height: frame the design again if it was shown whole. */
  refit() {
    if (this.framed === this.d.parts && !this.frozen) this.fit(true);
  }
  /** Move the picture under the hand (screen px). */
  panBy(dx: number, dy: number) {
    const f = this.v > 0.5 ? this.flat : this.iso;
    this.frameMove = null;
    f.ox += dx;
    f.oy += dy;
    this.handled = true;
    this.framed = null;
    this.dirty();
  }
  zoomBy(factor: number, x = this.W / 2, y = this.H / 2) {
    const f = this.v > 0.5 ? this.flat : this.iso, k = clamp(f.k * factor, 6, 120), r = k / f.k;
    this.frameMove = null;
    f.k = k;
    f.ox = x - (x - f.ox) * r;
    f.oy = y - (y - f.oy) * r;
    this.handled = true;
    this.framed = null;
    this.dirty();
  }

  // What is under a point ---------------------------------------------------------------------

  floorAt(x: number, y: number): Pt {
    this.aim();
    return this.cam.floor(x, y);
  }
  screenOf(x: number, y: number): Pt {
    this.aim();
    return this.cam.at(x, y);
  }
  /** A part's body on screen (for a menu or a handle beside it). */
  boxOf(id: string): Rect | null {
    const l = this.parts.get(id);
    if (!l) return null;
    this.aim();
    return this.cam.bodyBox(l.x, l.y, l.p.kind, l.state === "dead", drawnCopies(l.p.copies));
  }
  hit(x: number, y: number, slack = 3): Target | null {
    this.aim();
    const cam = this.cam;
    let best: string | null = null, bd = -Infinity;
    for (const [id, l] of this.parts) {
      if (l.gone) continue;
      const box = cam.bodyBox(l.x, l.y, l.p.kind, l.state === "dead", drawnCopies(l.p.copies));
      if (x < box.x - slack || x > box.x + box.w + slack || y < box.y - slack || y > box.y + box.h + slack) continue;
      const s = sizeOf(l.p.kind, l.state === "dead"), pts: Pt[] = [];
      for (const [dx, dy] of ring(s.w, s.d, s.r)) pts.push(cam.at(l.x, l.y, dx, dy, 0), cam.at(l.x, l.y, dx, dy, s.h));
      const depth = cam.depth(l.x, l.y);
      if (depth > bd && (inPolygon([x, y], hull(pts)) || drawnCopies(l.p.copies) > 1)) {
        bd = depth;
        best = id;
      }
    }
    if (best) return { type: "part", id: best };
    for (const [id, p] of this.placed) if (p.shown && x >= p.rect.x && x <= p.rect.x + p.rect.w && y >= p.rect.y && y <= p.rect.y + p.rect.h) return { type: "part", id };
    let wire: string | null = null, wd = 8;
    for (const [id, l] of this.wires) {
      if (l.gone) continue;
      let a: Pt | null = null;
      for (const q of l.now.pts) {
        const b = cam.at(q[0], q[1]);
        if (a) {
          const d = distanceToSegment([x, y], a, b);
          if (d < wd) {
            wd = d;
            wire = id;
          }
        }
        a = b;
      }
    }
    if (this.o.tags)
      for (const z of [...(this.d.zones ?? [])].reverse()) {
        const r = this.zoneTag(z, cam).rect;
        if (x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 2 && y <= r.y + r.h + 2) return { type: "zone", id: z.id, grip: true };
      }
    if (wire) return { type: "wire", id: wire };
    const [fx, fy] = cam.floor(x, y);
    if (this.o.notes) for (const n of [...(this.d.notes ?? [])].reverse()) if (fx >= n.x && fx <= n.x + n.w && fy >= n.y && fy <= n.y + n.h) return { type: "note", id: n.id };
    for (const z of [...(this.d.zones ?? [])].reverse()) if (fx >= z.x && fx <= z.x + z.w && fy >= z.y && fy <= z.y + z.h) return { type: "zone", id: z.id };
    return null;
  }
  /** Where a wire ends up lying, whatever is still moving. */
  /** The points a wire goes through: the same list for as long as it lies the same way. */
  pathOf(id: string): readonly Pt[] | null {
    const l = this.wires.get(id);
    return l && !l.gone ? l.path : null;
  }
  trackOf(id: string): Track | null {
    return this.wires.get(id)?.now ?? null;
  }
  // The loop ----------------------------------------------------------------------------------

  private dirty() {
    this.version++;
    this.kick();
  }
  kick() {
    if (!this.raf && !this.dead && !this.o.manual && typeof requestAnimationFrame !== "undefined") {
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }
  /** Jump to the end of every change. */
  private finish() {
    this.step(1e6);
  }
  /** Is a ball or a detail moving by itself? */
  private get alive() {
    if (this.reduced || this.held || !this.parts.size) return false;
    if (this.source === "live" || this.source === "story") return this.playing;
    return this.source === "calm";
  }
  /** Advance every change by `ms`. True while something is still changing. */
  step(ms: number): boolean {
    let busy = false;
    if (this.turn) {
      const t = this.turn;
      t.t += ms;
      const p = clamp(t.t / TURN_MS);
      this.v = p >= 1 ? t.to : lerp(t.from, t.to, easeInOut(p));
      if (p >= 1) this.turn = null;
      this.version++;
      busy = true;
    }
    if (this.frameMove) {
      const m = this.frameMove;
      m.t += ms;
      const p = clamp(m.t / m.ms), e = easeInOut(p), mix = (a: Frame2, b: Frame2): Frame2 => ({ k: lerp(a.k, b.k, e), ox: lerp(a.ox, b.ox, e), oy: lerp(a.oy, b.oy, e) });
      this.iso = mix(m.from[0], m.to[0]);
      if (!this.external) this.flat = mix(m.from[1], m.to[1]);
      if (p >= 1) this.frameMove = null;
      this.version++;
      busy = true;
    }
    if (this.move) {
      const m = this.move;
      m.t += ms;
      const p = clamp(m.t / m.ms), e = easeInOut(p);
      for (const [id, l] of this.parts) {
        if (l.gone) {
          l.a = l.fromA * (1 - clamp(p * 2));
          if (p >= 0.5) this.parts.delete(id);
          continue;
        }
        l.x = lerp(l.from[0], l.p.x, e);
        l.y = lerp(l.from[1], l.p.y, e);
        l.a = lerp(l.fromA, 1, clamp(p * 2.2));
        l.lift = l.fromA < 0.5 ? 1.6 * (1 - easeBack(p)) : 0;
      }
      for (const [id, l] of this.wires) {
        if (l.gone) {
          l.a = l.fromA * (1 - clamp(p * 2));
          if (p >= 0.5) this.wires.delete(id);
          continue;
        }
        l.a = lerp(l.fromA, 1, clamp(p * 1.6 - 0.4));
        if (p >= 1) {
          l.now = track(l.path);
          l.from = null;
        } else if (l.from) {
          const to = resample(track(l.path), l.from.length);
          l.now = measure(l.from.map((q, i) => [lerp(q[0], to[i]![0], e), lerp(q[1], to[i]![1], e)] as Pt));
        }
      }
      if (p >= 1) {
        this.move = null;
        this.feed();
      }
      this.version++;
      busy = true;
    }
    if (this.story.step(ms)) busy = true;
    const follow = 1 - Math.pow(0.004, ms / 1000);
    for (const [id, l] of this.parts) {
      if (l.mix < 1) {
        l.mix = Math.min(1, l.mix + ms / 260);
        if (l.mix === 1) l.was = null;
        busy = true;
      }
      const to = (this.loadOf(id)?.util ?? 0) / 100;
      if (Math.abs(to - l.load) > 0.002) {
        l.load = this.reduced || ms > 1e5 ? to : l.load + (to - l.load) * follow;
        busy = true;
      } else l.load = to;
    }
    return busy;
  }
  /** Move on by `ms` and draw it: how a video is made, one frame at a time. */
  advance(ms: number) {
    this.clocks(ms);
    this.step(ms);
    this.draw();
  }
  private clocks(ms: number) {
    if (!this.alive) return;
    this.now += ms / 1000;
    if (this.source === "live") this.live.clock += ms;
    else if (this.source === "story") this.story.clock += ms / 1000;
    else this.calm.clock += ms / 1000;
  }
  private tick = (t: number) => {
    this.raf = 0;
    if (this.dead) return;
    const gap = this.last ? t - this.last : 16, dt = Math.min(60, gap);
    const small = this.o.fps > 0 && !this.turn && !this.move && t - this.lastDraw < 1000 / this.o.fps - 4;
    if (small && this.last) {
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    this.last = t;
    this.lastDraw = t;
    this.clocks(dt);
    this.onFrame?.();
    const busy = this.step(dt);
    const t0 = performance.now();
    this.draw();
    const cost = performance.now() - t0;
    this.timing.push(cost);
    if (this.timing.length > 1200) this.timing.splice(0, 600);
    this.watchPace(cost);
    // Something in this frame may have asked for the next one already: never two loops.
    if (this.raf) return;
    if (busy || this.alive || this.unsettled) this.raf = requestAnimationFrame(this.tick);
    else this.onIdle?.();
  };
  /** Lower the resolution before dropping frames; go back up when there is room again. */
  private watchPace(cost: number) {
    // The first frames also make every picture: they say nothing about the pace.
    if (++this.frames < 40) return;
    this.late = this.late * 0.97 + (cost > 11 ? 0.03 : 0);
    this.easy = cost < 5 ? this.easy + 1 : 0;
    let to = this.degrade;
    if (this.late > 0.5 && to > 0.55) to *= 0.8;
    else if (to < 1 && this.easy > this.patience) {
      to = Math.min(1, to / 0.8);
      // Went up and had to come down again: wait longer before the next try.
      this.patience = Math.min(9000, this.patience * 2);
    }
    if (to === this.degrade) return;
    this.degrade = to;
    this.late = this.easy = this.frames = 0;
    this.size(this.W, this.H, typeof devicePixelRatio === "number" ? devicePixelRatio : 1);
  }
  /** Pictures were scaled while the camera moved: one more frame makes them sharp. */
  private get unsettled() {
    return this.restless > 0;
  }

  // Drawing -----------------------------------------------------------------------------------

  private aim() {
    this.cam.set(this.v, this.spread, this.iso, this.flat, this.mid);
  }
  /** Draw the present moment. Safe to call at any time (exports and tests do). */
  draw() {
    const { g, theme: t, cam } = this;
    if (!this.W || this.dead) return;
    this.aim();
    const camKey = `${cam.key()},${cam.ax.toFixed(5)}`, moved = camKey !== this.lastKey;
    this.lastKey = camKey;
    if (moved && !this.reduced) this.restless = 5;
    else if (this.restless > 0) this.restless--;
    const steady = this.restless === 0 && !this.turn;
    this.paint.shadows = steady ? 7 : 3;
    this.paint.begin(cam, t, this.q, steady || this.reduced);
    g.setTransform(this.q, 0, 0, this.q, 0, 0);
    this.ground(steady && !this.move);
    this.marks();
    if (this.o.notes) for (const n of this.d.notes ?? []) this.note(n);
    const order = [...this.parts.values()].sort((a, b) => cam.depth(a.x, a.y) - cam.depth(b.x, b.y));
    for (const l of order) {
      this.drawPart(l);
      for (const m of this.onTop) if (m.on === l.p.id) this.climber(l, m);
    }
    if (this.o.names) this.names(steady);
    this.wireNames();
    if (this.o.tags) this.tagsOn();
    g.globalAlpha = 1;
    this.onDrawn?.();
  }

  /** Floor, zones and wires: kept as one picture while nothing in them changes. */
  private ground(steady: boolean) {
    const { g, cam } = this, key = `${this.version},${this.lastKey},${cam.ox.toFixed(2)},${cam.oy.toFixed(2)},${this.q},${this.W}x${this.H},${this.theme.name}`;
    if (steady && key === this.layerKey && this.layer) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (this.o.bare) g.clearRect(0, 0, this.cv.width, this.cv.height);
      g.drawImage(this.layer, 0, 0);
      g.setTransform(this.q, 0, 0, this.q, 0, 0);
      return;
    }
    g.clearRect(0, 0, this.W, this.H);
    this.floor(g);
    for (const z of this.d.zones ?? []) this.zone(g, z);
    this.lines(g);
    // Seen twice in a row: worth keeping.
    if (steady && key === this.pendingKey) {
      this.layer ??= document.createElement("canvas");
      if (this.layer.width !== this.cv.width || this.layer.height !== this.cv.height) {
        this.layer.width = this.cv.width;
        this.layer.height = this.cv.height;
      }
      const lg = this.layer.getContext("2d");
      if (lg) {
        lg.clearRect(0, 0, this.layer.width, this.layer.height);
        lg.drawImage(this.cv, 0, 0);
        this.layerKey = key;
      }
    }
    this.pendingKey = key;
  }
  private pendingKey = "";

  private floor(g: CanvasRenderingContext2D) {
    const { theme: t, cam, W, H } = this;
    if (!this.o.bare) {
      const r = g.createRadialGradient(W * 0.5, H * 0.44, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      r.addColorStop(0, css(t.bg2));
      r.addColorStop(1, css(t.bg));
      g.fillStyle = r;
      g.fillRect(0, 0, W, H);
    }
    if (!this.o.grid || t.gridAlpha <= 0) return;
    // Lines on the floor, fading towards the edges of the view.
    const step = 1.6 * (cam.k < 12 ? 2 : 1), c = [cam.floor(0, 0), cam.floor(W, 0), cam.floor(0, H), cam.floor(W, H)], ux = step / cam.ax, uy = step / cam.ay;
    const x0 = Math.floor(Math.min(...c.map((p) => p[0])) / ux), x1 = Math.ceil(Math.max(...c.map((p) => p[0])) / ux), y0 = Math.floor(Math.min(...c.map((p) => p[1])) / uy), y1 = Math.ceil(Math.max(...c.map((p) => p[1])) / uy);
    if (x1 - x0 > 160 || y1 - y0 > 160) return;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = x0; i <= x1; i++) {
      const a = cam.at(i * ux, y0 * uy), b = cam.at(i * ux, y1 * uy);
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
    }
    for (let i = y0; i <= y1; i++) {
      const a = cam.at(x0 * ux, i * uy), b = cam.at(x1 * ux, i * uy);
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
    }
    const f = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    f.addColorStop(0, css(t.grid, t.gridAlpha * 0.5));
    f.addColorStop(1, css(t.grid, t.gridAlpha * 0.08));
    g.strokeStyle = f;
    g.stroke();
  }
  private zone(g: CanvasRenderingContext2D, z: FlowZone) {
    const { cam, theme: t } = this, fam: Family = z.kind === "region" ? "blue" : z.kind === "az" ? "green" : "orange", f = t.fam[fam];
    const cx = z.x + z.w / 2, cy = z.y + z.h / 2, w = z.w * cam.ax, d = z.h * cam.ay;
    const pts = ring(w, d, 0.4).map((u) => cam.at(cx, cy, u[0], u[1], 0));
    const alpha = z.dim ? 0.4 : 1;
    this.paint.poly(g, pts);
    g.fillStyle = css(f[t.dark ? 1 : 2], (t.hc ? 0 : t.dark ? 0.07 : 0.12) * alpha);
    g.fill();
    g.setLineDash(z.kind === "region" ? [] : z.kind === "az" ? [9, 6] : [3, 5]);
    g.strokeStyle = z.ring ? css(t.tone.n) : css(t.hc ? t.ink : f[t.dark ? 1 : 3], (t.hc ? 1 : 0.6) * alpha);
    g.lineWidth = z.ring ? 2.4 : 1.4;
    g.stroke();
    g.setLineDash([]);
  }
  private lines(g: CanvasRenderingContext2D) {
    const { cam, theme: t } = this, th = Math.max(2.2, cam.k * 0.105), slate = t.fam.slate, slab = t.fam.slab;
    g.lineCap = g.lineJoin = "round";
    const body = t.hc ? t.ink : t.name === "blueprint" ? slab[3] : t.dark ? slate[2] : slab[1], out = t.hc ? t.bg : t.name === "blueprint" ? t.bg : slab[3];
    for (const l of this.wires.values()) {
      const a = l.a * (l.w.dim ? 0.35 : 1);
      if (a < 0.03) continue;
      const pts = l.now.pts.map((p) => cam.at(p[0], p[1], 0, 0, 0.02)), dash = l.w.dash ?? (l.w.kind === "copy" ? "dotted" : l.w.kind === "message" ? "dashed" : "solid");
      const line = (dy: number, w: number, col: string) => {
        g.beginPath();
        for (let i = 0; i < pts.length; i++) i ? g.lineTo(pts[i]![0], pts[i]![1] + dy) : g.moveTo(pts[i]![0], pts[i]![1] + dy);
        g.strokeStyle = col;
        g.lineWidth = w;
        g.stroke();
      };
      g.globalAlpha = a;
      const ringed = l.w.ring ?? (this.over?.id === l.w.id ? "hover" : undefined);
      if (ringed) line(0, th + 7, css(ringed === "mark" ? t.tone.p : t.tone.n, ringed === "hover" ? 0.28 : 0.55));
      if (dash === "dashed") g.setLineDash([th * 2.6, th * 2]);
      else if (dash === "dotted") g.setLineDash([th * 0.3, th * 2]);
      if (t.shadowAlpha > 0) line(2.2, th + 2, css(t.shadow, t.shadowAlpha * 0.55));
      if (!t.hc) line(0, th + 1.6, css(l.w.ring === "select" ? t.tone.n : out));
      line(0, th, css(l.w.ring === "select" ? t.tone.n : body));
      g.setLineDash([]);
      this.arrow(g, l, th, css(t.hc ? t.ink : t.dark ? slate[0] : slab[3]));
    }
    g.globalAlpha = 1;
  }
  private spot: [number, number, number, number] = [0, 0, 0, 0];
  /** Which way a wire points: chevrons on it. */
  private arrow(g: CanvasRenderingContext2D, l: LiveWire, th: number, col: string) {
    const { cam, spot } = this, r = Math.max(3, th * 1.15), n = l.now.len > 420 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      along(l.now, n === 1 ? 0.5 : 0.34 + i * 0.34, spot);
      const [x, y, dx, dy] = spot, A = cam.at(x, y, 0, 0, 0.02), B = cam.at(x + dx * 6, y + dy * 6, 0, 0, 0.02), w = Math.atan2(B[1] - A[1], B[0] - A[0]) + (l.w.flip ? Math.PI : 0);
      g.beginPath();
      g.moveTo(A[0] - Math.cos(w - 0.7) * r, A[1] - Math.sin(w - 0.7) * r);
      g.lineTo(A[0], A[1]);
      g.lineTo(A[0] - Math.cos(w + 0.7) * r, A[1] - Math.sin(w + 0.7) * r);
      g.strokeStyle = col;
      g.lineWidth = Math.max(1.4, th * 0.5);
      g.stroke();
    }
  }

  private floorRing(x: number, y: number, w: number, d: number, r: number, col: RGB, alpha: number, lw: number, dash: readonly number[] = []) {
    const g = this.g;
    this.paint.poly(g, ring(w, d, r).map((u) => this.cam.at(x, y, u[0], u[1], 0.02)));
    g.strokeStyle = css(col, alpha);
    g.lineWidth = lw;
    g.setLineDash(dash as number[]);
    g.stroke();
    g.setLineDash([]);
  }
  /** Rings on the floor, waiting lines and the traffic. */
  private marks() {
    const { g, cam, theme: t, now } = this;
    for (const l of this.parts.values()) {
      const s = sizeOf(l.p.kind), quiet = this.reduced || l.gone || l.p.dim;
      const r = this.ringOf(l.p);
      if (r) {
        const tone = r === "blocked" ? t.fam.red[t.dark ? 1 : 3] : r === "mark" ? t.tone.p : t.tone.n;
        this.floorRing(l.x, l.y, s.w + 0.62, s.d + 0.62, 0.5, tone, l.a * (r === "hover" ? 0.5 : 1), r === "hover" ? 1.8 : 2.6, r === "ok" ? [7, 5] : r === "blocked" ? [3, 5] : r === "mark" ? [12, 4] : []);
      }
      if (l.p.fresh && l.state !== "dead") this.floorRing(l.x, l.y, s.w + 0.55, s.d + 0.55, s.r + 0.2, t.tone.n, l.a * (quiet ? 0.8 : 0.62 + 0.25 * Math.sin(now * 2.4)), 2.2, [5, 5]);
      if (quiet) continue;
      if (l.state === "hot") {
        const u = (now * 0.8 + l.seed) % 1;
        this.floorRing(l.x, l.y, s.w + 0.3 + u * 1.2, s.d + 0.3 + u * 1.2, s.r + 0.2 + u * 0.4, t.fam.red[1], 0.8 * (1 - u) * l.a, 2.2);
      } else if ((baseOf(l.p.kind) === "pubsub" || baseOf(l.p.kind) === "mqtt") && l.state !== "dead" && this.source !== "none")
        for (let k = 0; k < 2; k++) {
          const u = (now * 0.55 + k / 2 + l.seed) % 1, w = 1.65 + u * 1.7;
          this.floorRing(l.x, l.y, w, w, w / 2, t.fam.green[1], 0.65 * (1 - u) * l.a, 1.8);
        }
    }
    this.queues();
    this.inLine();
    this.onTop.length = 0;
    if (this.source === "story") {
      this.storyMarks();
      return;
    }
    if (this.reduced || this.source === "none") return;
    const R = Math.max(2.4, cam.k * 0.115), spot = this.spot, list = this.source === "live" ? this.wireOrder : null;
    const draw = (i: number, u: number, kind: MarkKind, alpha: number, fall: number) => {
      const id = list ? list[i]! : this.d.wires[i]?.id, l = id === undefined ? undefined : this.wires.get(id);
      if (!l || l.gone) return;
      along(l.now, u, spot);
      const a = alpha * l.a * (l.w.dim ? 0.3 : 1);
      if (kind === HIT) {
        this.floorRing(spot[0], spot[1], 1.7 + fall * 1.1, 1.7 + fall * 1.1, 0.5 + fall * 0.4, t.fam.yellow[1], 0.85 * a, 2.2);
        return;
      }
      // Out on one side of the wire, back on the other.
      const ux = spot[2] * cam.ax, uy = spot[3] * cam.ay, n = Math.hypot(ux, uy) || 1, side = kind === ANSWER ? -0.14 : kind === FAILED ? 0.14 + fall * 0.8 : kind === REQUEST ? 0.14 : 0;
      const p = cam.at(spot[0], spot[1], (-uy / n) * side, (ux / n) * side, 0.1 + (kind === FAILED ? 0.5 * fall - 1.1 * fall * fall : 0));
      if (p[0] < -20 || p[1] < -20 || p[0] > this.W + 20 || p[1] > this.H + 20) return;
      const [look, fam] = MARK_LOOK[kind];
      this.paint.ball(p[0], p[1], kind === FAILED ? R * 1.12 : kind === ANSWER ? R * 0.94 : R, look, fam, a);
    };
    if (this.source === "live") this.live.each(draw);
    else this.calm.each(draw);
    g.globalAlpha = 1;
  }
  private onTop: StoryMark[] = [];
  /** What the lesson says travels; without movement every mark lies evenly on its way. */
  private storyMarks() {
    const { cam } = this, R = Math.max(2.4, cam.k * 0.115);
    this.story.each((id) => this.wires.get(id)?.now ?? null, (m) => {
      if (m.on !== undefined) {
        this.onTop.push(m);
        return;
      }
      const l = this.wires.get(m.wire);
      if (!l) return;
      const ux = m.dx * cam.ax, uy = m.dy * cam.ay, n = Math.hypot(ux, uy) || 1, side = m.solo ? 0 : m.kind === FAILED ? 0.14 + m.fall * 0.8 : m.kind === MESSAGE ? 0 : 0.14;
      const p = cam.at(m.x, m.y, (-uy / n) * side, (ux / n) * side, 0.1 + (m.kind === FAILED ? 0.5 * m.fall - 1.1 * m.fall * m.fall : 0));
      if (p[0] < -20 || p[1] < -20 || p[0] > this.W + 20 || p[1] > this.H + 20) return;
      const [look, fam] = MARK_LOOK[m.kind], size = m.big ? 1.42 : 1;
      this.paint.ball(p[0], p[1], R * size * (m.kind === FAILED ? 1.12 : m.kind === ANSWER ? 0.94 : 1), look, m.tone ?? fam, m.alpha * l.a * (l.w.dim ? 0.3 : 1));
    }, this.reduced);
    this.g.globalAlpha = 1;
  }
  /** The traveller while it stays at a part: on the corner nearest to the reader. */
  private climber(l: LivePart, m: StoryMark) {
    const { cam } = this, s = sizeOf(l.p.kind, l.state === "dead"), up = m.up ?? 1, [look, fam] = MARK_LOOK[m.kind], R = Math.max(2.4, cam.k * 0.115) * 1.42;
    const hop = this.reduced ? 0 : Math.abs(Math.sin(this.now * 5)) * 0.05 * up, p = cam.at(l.x, l.y, s.w * 0.27 * up, s.d * 0.27 * up, (s.h + 0.12 + hop) * up);
    this.paint.ball(p[0], p[1], R * (m.kind === ANSWER ? 0.94 : 1), look, m.tone ?? fam, l.a * clamp(up * 3));
  }
  /** Requests in line, as a lesson counts them: beside the last stretch of their wire, in rows. */
  private inLine() {
    const R = Math.max(2.4, this.cam.k * 0.115), { cam } = this;
    for (const q of this.d.lines ?? []) {
      const w = this.wires.get(q.wire), to = w && this.parts.get(w.w.to), from = w && this.parts.get(w.w.from);
      if (!w || !to || !from || w.gone) continue;
      const a = w.path[w.path.length - 2]!, b = w.path[w.path.length - 1]!, ax = (b[0] - a[0]) * cam.ax, ay = (b[1] - a[1]) * cam.ay, len = Math.hypot(ax, ay) || 1, dx = ax / len, dy = ay / len, s = sizeOf(to.p.kind), o = sizeOf(from.p.kind);
      const door = (Math.abs(dx) > 0.5 ? s.w : s.d) / 2 + 0.26, room = len - door - (w.path.length === 2 ? (Math.abs(dx) > 0.5 ? o.w : o.d) / 2 : 0.4), per = Math.max(3, Math.min(6, Math.floor(room / 0.36))), side = dx > 0.5 || dy < -0.5 ? -1 : 1;
      for (let i = 0; i < q.n; i++) {
        const row = Math.floor(i / per), at = i - row * per, back = door + Math.min(0.36, room / per) * at, out = (0.4 + row * 0.34) * side, p = cam.at(b[0], b[1], -dx * back - dy * out, -dy * back + dx * out, 0.1);
        this.paint.ball(p[0], p[1], R * 1.05, "ball", "orange", w.a * to.a);
      }
    }
  }
  /** Requests that wait stand in a line in front of the part, along the wire they came by. */
  private queues() {
    if (!this.loads) return;
    const R = Math.max(2.4, this.cam.k * 0.115), spot = this.spot;
    for (const [id, l] of this.parts) {
      const q = this.loadOf(id)?.queue ?? 0;
      if (q < 1 || baseOf(l.p.kind) === "queue" || baseOf(l.p.kind) === "dlq" || l.state === "dead") continue;
      const w = [...this.wires.values()].find((x) => x.w.to === id && !x.gone);
      if (!w) continue;
      const size = sizeOf(l.p.kind), n = waitingShown(q), room = w.now.len, px = 0.29 / this.cam.ax;
      for (let i = 0; i < n; i++) {
        const back = (size.w / 2 + 0.24) / this.cam.ax + i * px;
        if (back > room * 0.75) break;
        along(w.now, 1 - back / room, spot);
        const p = this.cam.at(spot[0], spot[1], 0, 0, 0.1);
        this.paint.ball(p[0], p[1], R * 1.05, "ball", w.w.kind === "message" ? "green" : "orange", l.a);
      }
    }
  }

  private drawPart(l: LivePart) {
    const [x, y] = this.cam.at(l.x, l.y), m = this.cam.k * 2.6;
    if (x < -m || y < -m || x > this.W + m || y > this.H + m || l.a < 0.02) return;
    const load = this.loadOf(l.p.id), copies = drawnCopies(l.p.copies), scene = !!this.d.scene;
    const look = (state: PartState, p: FlowPart) => ({ kind: p.kind, state, copies, dim: !!p.dim, empty: !!p.empty, glyph: !glyphMoves(p.kind, state) || !!p.dim });
    if (l.mix < 1) {
      this.paint.part(x, y, look(l.old, l.was ?? l.p), l.a * (l.was && l.was.kind !== l.p.kind ? 1 - l.mix * l.mix : 1), l.lift);
      this.paint.part(x, y, look(l.state, l.p), l.a * l.mix, l.lift);
    } else this.paint.part(x, y, look(l.state, l.p), l.a, l.lift);
    const fading = l.mix < 1 && l.was && l.was !== l.p;
    for (const [p, state, a] of fading ? ([[l.was!, l.old, l.a * (1 - l.mix)], [l.p, l.state, l.a * l.mix]] as const) : ([[l.p, l.state, l.a]] as const)) decorate(
      this.paint,
      { kind: p.kind, x, y: y - l.lift * this.cam.cp * this.cam.k, state, alpha: a, dim: !!p.dim, load: load ? l.load : null, queue: load ? load.queue : p.waiting ?? null, empty: !!p.empty, seed: l.seed, people: p.people, exact: scene, ...(scene ? { speaks: state !== "dead" && this.speaks.has(p.id), still: !this.emptied.has(p.id) } : {}) },
      this.now,
      this.reduced || this.source === "none" || (this.source === "live" && !this.playing && !this.loads),
    );
    if (this.o.names && (l.p.copies ?? 1) > 4) {
      const b = this.cam.bodyBox(l.x, l.y, l.p.kind, l.state === "dead", copies), s = clamp(this.cam.k * 0.29, 8, 13);
      this.paint.pill(b.x + b.w - s * 0.3, b.y + s * 0.8, `×${l.p.copies}`, s, this.theme.pill, this.theme.ink, l.a, this.theme.muted);
    }
  }

  // Names, loads and tags -----------------------------------------------------------------------

  /** Text size on screen: grows with the picture, but never too small to read in Iso. */
  get textScale() {
    return this.textScaleAt(this.cam.k) * this.tight;
  }
  private tight = 1;
  private textScaleAt(k: number) {
    return lerp(clamp(k / 30, 0.8, 1.12), k < UNIT * 0.3 ? 0.2 : clamp(k / UNIT, 0.72, 1.6), this.v);
  }
  private blocksOf(p: FlowPart): TextBlock[] {
    const key = `${p.name}\n${p.sub ?? ""}`;
    let out = this.blocks.get(key);
    if (out) return out;
    out = [];
    const nf = `600 13px ${SANS_FONT}`, sf = `500 11.5px ${SANS_FONT}`, nw = (s: string) => this.paint.width(s, nf), sw = (s: string) => this.paint.width(s, sf);
    const sub = p.sub && p.sub !== p.name ? p.sub : "", two = p.name ? wrap(p.name, nw) : null, load = this.o.loads && this.loads ? 1 : 0;
    const make = (lines: string[], s: string, wrapped: boolean, bar = true) => {
      const w = Math.max(...lines.map(nw), s ? Math.max(sw(s), 0) : 0, load ? (bar ? 112 : 58) : 0) + 4;
      out!.push({ lines, sub: !!s, wrapped, bar, w, h: lines.length * 15.5 + (s || (load && !p.sub) ? 14.5 : 0) + load * 15 + 1 });
    };
    if (p.name) {
      make([p.name], sub, false);
      if (two) make(two, sub, true);
      if (sub) make([p.name], "", false);
      if (sub && two) make(two, "", true);
      if (load) make([p.name], "", false, false);
      if (load && two) make(two, "", true, false);
    }
    this.blocks.set(key, out);
    return out;
  }
  /** Names that show whatever is in the way: pointed at, selected, spoken about, in trouble. */
  private pinnedNow() {
    const s = new Set<string>();
    for (const l of this.parts.values()) if (this.ringOf(l.p) || (l.state !== "ok" && !l.gone)) s.add(l.p.id);
    return s;
  }
  private layoutNames(steady: boolean) {
    const { cam } = this, pinned = this.pinnedNow();
    let S = this.textScale;
    if (this.d.scene) {
      this.layoutScene(steady, pinned);
      return;
    }
    const key = `${this.version},${cam.key()},${this.loads ? 1 : 0},${[...pinned].join()}`;
    if (key === this.labelKey) return;
    // While the camera moves the places stay; only their anchor moves (see `names`).
    if (!steady && this.placed.size && (this.turn || this.v > 0.999)) return;
    // While someone drags a part, every name goes along with its part and looks for a better
    // place a few times a second; the last look comes when the drag ends.
    const now = performance.now();
    if (this.frozen && this.placed.size === this.parts.size && now - this.lookedAt < LOOK_MS) return;
    this.lookedAt = now;
    this.labelKey = key;
    this.pinned = pinned;
    this.placed = this.place(cam, S, pinned);
    // A name that finds no room tries again a little smaller, together with all the others.
    const hidden = (m: Map<string, Placed>) => [...m.values()].reduce((n, p) => n + (p.shown ? 0 : 1), 0), lost = hidden(this.placed), was = this.tight;
    if (lost || was < 1) {
      const other = was < 1 ? 1 : 0.86, retry = this.place(cam, (S / was) * other, pinned), n = hidden(retry);
      if (other === 1 ? n <= lost : n < lost) {
        this.tight = other;
        S = (S / was) * other;
        this.placed = retry;
      }
    }
    for (const [id, p] of this.placed) {
      const b = this.bodyForText(this.parts.get(id)!);
      this.offsets.set(id, [(p.rect.x - b.x - b.w / 2) / S, (p.rect.y - b.y - b.h / 2) / S, S]);
    }
    if (steady) this.makeRoom();
  }
  /** The names of a scene: placed once a state, for where its parts will stand, exactly as the
   * camera was framed for them; on the way there they follow their parts. */
  private layoutScene(steady: boolean, pinned: ReadonlySet<string>) {
    const { cam } = this, key = `${cam.key()},${this.labelledAs},${this.fonts},${[...pinned].join()}`;
    if (key === this.labelKey || (!steady && this.turn && this.placed.size)) return;
    this.labelKey = key;
    this.pinned = pinned;
    this.tight = 1;
    const live = [...this.parts.values()].filter((l) => !l.gone).map((l) => ({ ...l, x: l.p.x, y: l.p.y })), by = new Map(live.map((l) => [l.p.id, l])), ways = [...this.wires.values()].filter((w) => !w.gone).map((w) => w.path);
    const tags = this.placeTags(this.d, live, ways, cam).map((t) => t.rect), lost = (m: Map<string, Placed>) => [...m.values()].filter((p) => !p.shown).length;
    this.placed = this.place(cam, this.textScale, pinned, live, ways, tags);
    if (lost(this.placed)) {
      const smaller = this.place(cam, this.textScale * 0.86, pinned, live, ways, tags);
      if (lost(smaller) < lost(this.placed)) {
        this.placed = smaller;
        this.tight = 0.86;
      }
    }
    const S = this.textScale;
    for (const [id, p] of this.placed) {
      const b = this.bodyForText(by.get(id)!);
      this.offsets.set(id, [(p.rect.x - b.x - b.w / 2) / S, (p.rect.y - b.y - b.h / 2) / S, S]);
    }
  }
  private roomFor: { parts: Diagram["parts"]; states: string } | null = null;
  /** A part in trouble gets more words, and its name may move to another side. When a name then
   * leaves the picture's room, frame the picture again: once for each such change. */
  private makeRoom() {
    if (this.d.scene || this.handled || this.external || this.frozen || this.framed !== this.d.parts) return;
    const parts = this.d.parts, states = [...this.parts.values()].map((l) => l.state).join();
    if (this.roomFor?.parts === parts && this.roomFor.states === states) return;
    const pad = typeof this.o.pad === "function" ? this.o.pad(this.W, this.H) : this.o.pad, out = 6;
    const spills = [...this.placed.values()].some(({ shown, rect: r }) => shown && (r.y < pad[0] - out || r.x + r.w > this.W - pad[1] + out || r.y + r.h > this.H - pad[2] + out || r.x < pad[3] - out));
    if (!spills) return;
    this.roomFor = { parts, states };
    this.fit(true);
  }
  private lookedAt = 0;
  private place(cam: Camera, S: number, pinned: ReadonlySet<string>, list: Iterable<LivePart> = this.parts.values(), ways: readonly (readonly Pt[])[] | null = null, tags: readonly Rect[] | null = null) {
    const items: LabelItem[] = [];
    // In the 2D editor a name keeps clear of the line and the ports round a selected part.
    const clear = this.o.exact && this.v > 0.5 ? (11 * cam.k) / UNIT : 0;
    for (const l of list) {
      if (l.gone) continue;
      const prev = ways ? undefined : this.placed.get(l.p.id);
      items.push({
        id: l.p.id,
        body: grown(this.bodyForText(l, cam), clear),
        blocks: this.blocksOf(l.p).map((b) => ({ ...b, w: b.w * S, h: b.h * S })),
        pinned: pinned.has(l.p.id),
        prev: prev && { side: prev.side, block: prev.block },
      });
    }
    const wires = (ways ?? [...this.wires.values()].filter((w) => !w.gone).map((w) => w.now.pts)).map((w) => w.map((p) => cam.at(p[0], p[1])));
    return placeLabels(items, wires, tags ?? this.tagRects(cam), S);
  }
  private offsets = new Map<string, [number, number, number]>();
  private bodyForText(l: LivePart, cam = this.cam): Rect {
    const b = cam.bodyBox(l.x, l.y, l.p.kind, l.state === "dead", drawnCopies(l.p.copies)), people = isCrowd(l.p.kind) ? 0.5 * cam.cp * cam.k : 0;
    return { x: b.x, y: b.y - people, w: b.w, h: b.h + people };
  }
  private names(steady: boolean) {
    this.layoutNames(steady);
    const { theme: t, paint } = this, S = this.textScale;
    if (S < 0.42) return;
    for (const [id, p] of this.placed) {
      const l = this.parts.get(id);
      if (!l || (!p.shown && !this.pinned.has(id))) continue;
      const b = this.blocksOf(l.p)[p.block], o = this.offsets.get(id);
      if (!b || !o) continue;
      const box = this.bodyForText(l), r = S / o[2];
      p.rect = { x: box.x + box.w / 2 + o[0] * o[2] * r, y: box.y + box.h / 2 + o[1] * o[2] * r, w: b.w * S, h: b.h * S };
      const R = p.rect;
      if (R.x > this.W || R.y > this.H || R.x + R.w < 0 || R.y + R.h < 0) continue;
      const align = alignOf(p.side), x = align === "left" ? R.x + 2 * S : align === "right" ? R.x + R.w - 2 * S : R.x + R.w / 2, alpha = l.a * (l.p.dim ? 0.62 : 1);
      let y = R.y + 8 * S;
      for (const s of b.lines) {
        paint.text(s, x, y, 13 * S, 600, "sans", t.ink, align, alpha);
        y += 15.5 * S;
      }
      const load = this.loadOf(id), waiting = load && !load.down && load.queue > 0 ? this.words.waiting(load.queue) : "";
      if (b.sub || waiting) {
        paint.text(waiting || l.p.sub!, x, y - 0.5 * S, 11.5 * S, waiting ? 600 : 500, "sans", waiting ? t.tone.j : t.muted, align, alpha);
        y += 14.5 * S;
      }
      if (load && this.o.loads && l.state !== "dead") this.loadRow(l.load, load.util, x, y, S, align, alpha, b.bar);
    }
  }
  private loadRow(load: number, said: number, x: number, y: number, S: number, align: "center" | "left" | "right", alpha: number, bar: boolean) {
    const { g, theme: t } = this, w = bar ? 46 * S : -6 * S, h = 5 * S, percent = Math.round(said), words = this.words.load(percent, percent >= HOT * 100), whole = w + 6 * S + this.paint.width(words, `700 11px ${MONO_FONT}`) * S, left = align === "center" ? x - whole / 2 : align === "right" ? x - whole : x, f = t.fam[load >= HOT ? "red" : load >= BUSY ? "yellow" : "green"];
    g.globalAlpha = alpha * 0.8;
    g.fillStyle = css(t.bg);
    g.beginPath();
    g.roundRect(left - 4 * S, y - 7 * S, whole + 8 * S, 14 * S, 6 * S);
    g.fill();
    const ink = load >= HOT ? t.fam.red[t.name === "blueprint" ? 3 : t.dark ? 1 : 3] : t.ink;
    this.paint.text(words, left + w + 6 * S, y + 0.5 * S, 11 * S, 700, "mono", ink, "left", alpha, false);
    if (!bar) return;
    g.globalAlpha = alpha;
    g.fillStyle = css(t.hc ? t.bg : t.dark ? t.fam.slab[0] : t.fam.slab[2]);
    g.beginPath();
    g.roundRect(left, y - h / 2, w, h, h / 2);
    g.fill();
    if (t.hc) {
      g.strokeStyle = css(t.ink);
      g.lineWidth = 1;
      g.stroke();
    }
    g.fillStyle = css(t.name === "blueprint" ? f[3] : f[t.dark ? 1 : 2]);
    g.beginPath();
    g.roundRect(left, y - h / 2, Math.max(h * 0.8, w * Math.min(1, load)), h, h / 2);
    g.fill();
  }

  /** A sheet of paper lying on the floor (the 2D editor shows its own, to write in). */
  private note(n: FlowNote) {
    const { g, cam, theme: t } = this, ringed = n.ring ?? (this.over?.id === n.id ? "hover" : undefined), w = n.w * cam.ax, d = n.h * cam.ay, cx = n.x + n.w / 2, cy = n.y + n.h / 2, f = t.fam.yellow;
    this.paint.poly(g, ring(w, d, 0.12).map((u) => cam.at(cx, cy, u[0], u[1], 0.01)));
    g.fillStyle = css(t.hc ? t.bg : f[t.dark ? 3 : 0], t.dark && !t.hc ? 0.55 : 1);
    g.fill();
    g.strokeStyle = ringed ? css(t.tone.n, ringed === "hover" ? 0.6 : 1) : css(t.hc ? t.ink : f[t.dark ? 1 : 3], t.hc ? 1 : 0.7);
    g.lineWidth = ringed ? 2.4 : 1.2;
    g.stroke();
    const size = Math.min(0.34, d / 3), px = 40, o = cam.at(n.x, n.y, 0.18, 0.16, 0.01), X = cam.at(n.x, n.y, 1.18, 0.16, 0.01), Y = cam.at(n.x, n.y, 0.18, 1.16, 0.01);
    if (cam.k * size < 5) return;
    g.save();
    g.transform((X[0] - o[0]) / px, (X[1] - o[1]) / px, (Y[0] - o[0]) / px, (Y[1] - o[1]) / px, o[0], o[1]);
    const S = size * px, font = `500 ${S}px ${SANS_FONT}`, room = (w - 0.36) * px, rows = Math.max(1, Math.floor(((d - 0.2) * px) / (S * 1.3)));
    g.fillStyle = css(t.ink);
    g.textAlign = "left";
    g.textBaseline = "top";
    g.font = font;
    const lines: string[] = [];
    for (const para of n.text.split("\n")) {
      let line = "";
      for (const word of para.split(" ")) {
        const next = line ? `${line} ${word}` : word;
        if (line && this.paint.width(next, font) > room) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    g.font = font;
    lines.slice(0, rows).forEach((l, i) => g.fillText(i === rows - 1 && lines.length > rows ? `${l.slice(0, -1)}…` : l, 0, i * S * 1.3, room));
    g.restore();
  }
  /** Protocol names and measured rates stand on their wire, wherever they cover nothing. */
  private wireNames() {
    const { cam, theme: t, spot } = this, S = clamp(this.textScale, 0.7, 1.15), size = 10.5 * S;
    if (this.textScale < 0.42 || this.turn) return;
    let taken: Rect[] | null = null;
    // Many wires out of one part, all with the same name: say it here and there, not on each.
    const fans = new Map<string, number>(), said = new Map<string, Rect[]>(), fan = (l: { w: FlowWire }) => `${l.w.from} ${l.w.label}`;
    for (const l of this.wires.values()) if (l.w.label && !l.gone) fans.set(fan(l), (fans.get(fan(l)) ?? 0) + 1);
    for (const l of this.wires.values()) {
      const near = !!l.w.ring || this.over?.id === l.w.id, text = [l.w.labelShown || (near && l.w.labelShown !== false) ? l.w.label : "", l.w.rateText].filter(Boolean).join("  ");
      if (!text || l.gone) continue;
      taken ??= [...[...this.placed.values()].filter((p) => p.shown).map((p) => p.rect), ...[...this.parts.values()].map((p) => this.bodyForText(p)), ...this.tagRects()];
      const { w, h } = this.paint.pillSize(text, size);
      let best: Rect | null = null, least = Infinity;
      for (const u of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        along(l.now, u, spot);
        const [x, y] = cam.at(spot[0], spot[1]), r = { x: x - w / 2, y: y - h / 2, w, h }, over = taken.reduce((n, o) => n + (meet(r, o) ? 1 : 0), 0);
        if (over < least) {
          best = r;
          least = over;
        }
        if (!over) break;
      }
      // Pointed at or selected: say it even in a crowd.
      if (!best || (least && !near && !l.w.rateText)) continue;
      if (!l.w.rateText && (fans.get(fan(l)) ?? 0) > 4) {
        const others = said.get(fan(l)) ?? [], { x, y } = best;
        if (!near && others.some((o) => Math.hypot(o.x - x, o.y - y) < 420 * S)) continue;
        said.set(fan(l), [...others, best]);
      }
      taken.push(best);
      this.paint.pill(best.x + w / 2, best.y + h / 2, text, size, t.pill, t.ink, l.a * (l.w.dim ? 0.45 : 1), t.muted);
    }
  }

  /** A zone's name stands at the corner that is highest on screen (top left in 2D). */
  private zoneTag(z: FlowZone, cam: Camera): { x: number; y: number; size: number; rect: Rect; text: string } {
    const S = clamp(this.textScaleAt(cam.k), 0.62, 1.1), size = 11.5 * S, text = z.label || this.words.zone(z.kind), { w, h } = this.paint.pillSize(text, size);
    const corner = this.v > 0.5 ? cam.at(z.x, z.y) : cam.at(cam.s > 0 ? z.x : z.x + z.w, z.y), x = this.v > 0.5 ? corner[0] + w / 2 + 10 * S : corner[0], y = corner[1];
    return { x, y, size, text, rect: { x: x - w / 2, y: y - h / 2, w, h } };
  }
  /** The design's own tags, and the words for a part in trouble. */
  private allTags(): FlowTag[] {
    const out: FlowTag[] = [...(this.d.tags ?? [])], has = new Set(out.map((x) => x.at));
    for (const l of this.parts.values()) if (!l.gone && l.state !== "ok" && !l.p.closed && !has.has(l.p.id)) out.push({ at: l.p.id, text: l.state === "dead" ? this.words.down : this.words.overloaded, tone: "bad" });
    return out;
  }
  /** The callouts of a scene, each at the best free side of its part: never over a part. */
  private placeTags(d: Diagram, parts: readonly LivePart[], wires: readonly (readonly Pt[])[], cam: Camera): (Placed & { at: string; size: number })[] {
    if (!this.o.tags) return [];
    const S = clamp(this.textScaleAt(cam.k), 0.72, 1.1), size = 12 * S, by = new Map(parts.map((l) => [l.p.id, l])), has = new Set((d.tags ?? []).map((t) => t.at));
    const all: FlowTag[] = [...(d.tags ?? []), ...parts.flatMap((l): FlowTag[] => (l.state === "ok" || l.p.closed || has.has(l.p.id) ? [] : [{ at: l.p.id, text: l.state === "dead" ? this.words.down : this.words.overloaded, tone: "bad" }]))];
    const items: LabelItem[] = parts.map((l) => {
      const mine = all.filter((t) => t.at === l.p.id), sizes = mine.map((t) => this.paint.pillSize(t.text, size));
      const body = this.bodyForText(l, cam), name = l.p.name ? this.paint.pillSize(l.p.name, 13 * S) : null, home = name ? rectAt(body, { lines: [], w: name.w, h: name.h, sub: true, wrapped: false, bar: true }, "below", 8 * S) : undefined;
      return { id: l.p.id, body, home, blocks: mine.length ? [{ lines: [], w: Math.max(...sizes.map((s) => s.w)), h: sizes.length * (sizes[0]!.h + 3) - 3, sub: true, wrapped: false, bar: true }] : [], pinned: true };
    });
    const out = placeLabels(items, wires.map((w) => w.map((p) => cam.at(p[0], p[1]))), [], S, SIDES, CALL_COST, [1, 4, 7]);
    return [...out.values()].filter((p) => by.has(p.id)).map((p) => ({ ...p, at: p.id, size }));
  }
  private tagSpots: { key: string; spots: Map<string, [number, number, number, number]>; size: number } | null = null;
  /** Where the callouts of a scene stand now: chosen once a state, then they follow their part. */
  private sceneTags(cam: Camera) {
    const live = [...this.parts.values()].filter((l) => !l.gone), key = `${cam.key()},${this.labelledAs},${this.fonts}`;
    if (this.tagSpots?.key !== key) {
      const placed = this.placeTags(this.d, live.map((l) => ({ ...l, x: l.p.x, y: l.p.y })), [...this.wires.values()].filter((w) => !w.gone).map((w) => w.path), cam);
      const spots = new Map(placed.map((p) => {
        const l = this.parts.get(p.at)!, b = this.bodyForText({ ...l, x: l.p.x, y: l.p.y }, cam);
        return [p.at, [p.rect.x - b.x, p.rect.y - b.y, p.rect.w, p.rect.h] as [number, number, number, number]];
      }));
      this.tagSpots = { key, spots, size: placed[0]?.size ?? 12 };
    }
    return this.tagSpots;
  }
  /** Changes with everything a callout's place depends on, but not with every frame of a move. */
  private get labelledAs() {
    return `${this.shown},${[...this.parts.values()].map((l) => (l.gone ? "" : l.state[0])).join("")}`;
  }
  private shown = 0;
  /** The parts of a lesson that give something back now. */
  private speaks: ReadonlySet<string> = new Set();
  /** The trays of a lesson that somebody takes letters from now. */
  private emptied: ReadonlySet<string> = new Set();
  private tagPlace(tag: FlowTag, cam = this.cam): { x: number; y: number; size: number; rect: Rect } | null {
    const l = this.parts.get(tag.at);
    if (!l) return null;
    if (this.d.scene) {
      const t = this.sceneTags(cam), at = t.spots.get(tag.at), body = this.bodyForText(l, cam);
      if (!at) return null;
      const mine = this.allTags().filter((x) => x.at === tag.at), { w, h } = this.paint.pillSize(tag.text, t.size), x = body.x + at[0] + at[2] / 2, y = body.y + at[1] + h / 2 + Math.max(0, mine.findIndex((m) => m.text === tag.text)) * (h + 3);
      return { x, y, size: t.size, rect: { x: x - w / 2, y: y - h / 2, w, h } };
    }
    const S = clamp(this.textScaleAt(cam.k), 0.62, 1.1), size = 12.5 * S, b = this.bodyForText(l, cam), { w, h } = this.paint.pillSize(tag.text, size);
    const x = this.external ? b.x + b.w / 2 : clamp(b.x + b.w / 2, w / 2 + 4, Math.max(w / 2 + 4, this.W - w / 2 - 4)), y = b.y - h / 2 - 5 * S;
    return { x, y, size, rect: { x: x - w / 2, y: y - h / 2, w, h } };
  }
  /** A picture without names has no zone names either. */
  private zoneNames() {
    return this.o.names ? (this.d.zones ?? []) : [];
  }
  private tagRects(cam = this.cam): Rect[] {
    return this.o.tags ? [...this.allTags().flatMap((t) => this.tagPlace(t, cam)?.rect ?? []), ...this.zoneNames().map((z) => this.zoneTag(z, cam).rect)] : [];
  }
  /** The box of a part for the line of its callout. A long tray lies across its box, mostly beside
   * it: there it is the box of the piece of tray that is nearest. */
  private bodyNear(l: LivePart, r: Rect): Rect {
    const b = this.cam.bodyBox(l.x, l.y, l.p.kind, l.state === "dead", drawnCopies(l.p.copies)), { w, d } = sizeOf(l.p.kind), far = (w - d) / 2;
    if (far < 0.3) return b;
    const A = this.cam.at(l.x, l.y, -far, 0), B = this.cam.at(l.x, l.y, far, 0), dx = B[0] - A[0], dy = B[1] - A[1], u = clamp(((r.x + r.w / 2 - A[0]) * dx + (r.y + r.h / 2 - A[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const bw = b.w - Math.abs(dx), bh = b.h - Math.abs(dy);
    return { x: b.x + (dx < 0 ? 1 - u : u) * Math.abs(dx), y: b.y + (dy < 0 ? 1 - u : u) * Math.abs(dy), w: bw, h: bh };
  }
  /** A callout that had to stand further away keeps a line to its part. */
  private leader(b: Rect, r: Rect, col: RGB, alpha: number) {
    // The corners of a part's box are empty floor: what counts is the way to the part itself.
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, x = clamp(cx, r.x + 8, r.x + r.w - 8), y = clamp(cy, r.y, r.y + r.h), out = Math.hypot((x - cx) / (b.w * 0.42), (y - cy) / (b.h * 0.44)), g = this.g;
    if (out <= 1) return;
    const u = cx + (x - cx) / out, v = cy + (y - cy) / out;
    // Straight above its part it needs no line; beside it, even a short one says whose it is.
    if (Math.hypot(u - x, v - y) < (Math.abs(x - cx) < 3 ? 13 : 4)) return;
    g.globalAlpha = alpha;
    g.strokeStyle = css(col);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    g.stroke();
    g.globalAlpha = 1;
  }
  private tagsOn() {
    const { theme: t } = this, tone: Record<TagTone, readonly [RGB, RGB]> = { info: [t.tone.n, t.onTone], note: [t.tone.j, t.onTone], good: [t.dark ? t.fam.green[t.name === "blueprint" ? 3 : 1] : t.fam.green[3], t.onTone], bad: [t.dark ? t.fam.red[t.name === "blueprint" ? 3 : 1] : t.fam.red[3], t.onTone] };
    if (t.hc) for (const k of ["good", "bad"] as const) tone[k] = [t.fam[k === "good" ? "green" : "red"][1], t.label];
    if (this.textScale < 0.42) return;
    for (const z of this.zoneNames()) {
      const p = this.zoneTag(z, this.cam);
      this.paint.pill(p.x, p.y, p.text, p.size, t.pill, t.ink, z.dim ? 0.45 : 1, t.muted);
    }
    for (const tag of this.allTags()) {
      const p = this.tagPlace(tag), l = this.parts.get(tag.at);
      if (p && l && this.d.scene) this.leader(this.bodyNear(l, p.rect), p.rect, tone[tag.tone][0], l.a);
      if (p && l) this.paint.pill(p.x, p.y, tag.text, p.size, tone[tag.tone][0], tone[tag.tone][1], l.a);
    }
  }

  // For the layout check and the tests ------------------------------------------------------------

  /** The box round everything drawn, after a draw: parts, names, tags, wires, zones and notes. */
  extent(): Rect | null {
    const r = this.report(), box = [Infinity, Infinity, -Infinity, -Infinity];
    const add = (x: number, y: number) => {
      box[0] = Math.min(box[0]!, x);
      box[1] = Math.min(box[1]!, y);
      box[2] = Math.max(box[2]!, x);
      box[3] = Math.max(box[3]!, y);
    };
    for (const { x, y, w, h } of [...r.bodies.map((b) => b.rect), ...r.names.filter((n) => n.shown).map((n) => n.rect), ...r.tags]) {
      add(x, y);
      add(x + w, y + h);
    }
    const floor = (x: number, y: number) => add(...this.screenOf(x, y));
    for (const w of r.wires) for (const [x, y] of w.path) floor(x, y);
    for (const z of [...(this.d.zones ?? []), ...(this.o.notes ? (this.d.notes ?? []) : [])])
      for (const [x, y] of [[z.x, z.y], [z.x + z.w, z.y], [z.x, z.y + z.h], [z.x + z.w, z.y + z.h]] as const) floor(x, y);
    return box[0]! > box[2]! ? null : { x: box[0]!, y: box[1]!, w: box[2]! - box[0]!, h: box[3]! - box[1]! };
  }
  /** Everything with a place on screen, after a draw. */
  report() {
    this.aim();
    const bodies = [...this.parts.values()].map((l) => ({ id: l.p.id, rect: this.cam.bodyBox(l.x, l.y, l.p.kind, l.state === "dead", 1), kind: baseOf(l.p.kind) }));
    const names = [...this.placed.values()].map((p) => ({ ...p, ...{ sub: this.blocksOf(this.parts.get(p.id)!.p)[p.block]?.sub ?? false } }));
    return { bodies, names, tags: this.tagRects(), wires: [...this.wires].map(([id, l]) => ({ id, from: l.w.from, to: l.w.to, path: l.path })), k: this.cam.k, scale: this.textScale };
  }
}
