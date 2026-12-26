// Progress as a city (D9): a district for each set, a plot for each problem. A solved problem is
// a building, taller when harder; due again it is orange with a ring on its roof; not solved it
// is an empty plot. Drawn with the same blocks and camera as the diagram. The picture stands
// still: it is only drawn while buildings go up, while the view turns, or when something changes.
import { css, THEMES, type Family, type ThemeName } from "@katabox/stage/canvas";
import { Camera, fitFrame, UNIT, type Extent, type Frame2, type Spread } from "./camera";
import type { ViewName } from "./flow";
import type { Block } from "./kinds";
import { clamp, easeInOut, easeOut, hull, inPolygon, type Pt } from "./math";
import { Painter, type G } from "./paint";

export type Plot = { id: string; level: 0 | 1 | 2; state: "built" | "due" | "empty" };
export type District = { id: string; family: Family; plots: readonly Plot[] };
type Spot = Plot & { x: number; y: number; family: Family; order: number };
export type Slab = { id: string; x: number; y: number; w: number; d: number };

const STEP = 1.05, SIZE = 0.8, EDGE = 0.5, STREET = 0.45;
export const HEIGHT = [0.7, 1.25, 2] as const;
const SPREAD: Spread = { ux: UNIT, uy: UNIT, yaw: 1 };
const ONE: Frame2 = { k: 1, ox: 0, oy: 0 };
const TURN_MS = 700, RISE_MS = 520, EACH_MS = 26, LAST_MS = 1300;

/** Where everything stands, in floor units: the first set on the left, the others beside it. */
export function layoutCity(districts: readonly District[]): { slabs: Slab[]; spots: Spot[] } {
  const slabs: Slab[] = [], spots: Spot[] = [];
  let left = 0, top = 0, wide = 0, tall = 0, order = 0;
  districts.forEach((ds, i) => {
    const n = ds.plots.length;
    if (!n) return;
    const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * (i ? 1.5 : 1))))), rows = Math.ceil(n / cols);
    const w = cols * STEP - (STEP - SIZE) + 2 * EDGE, d = rows * STEP - (STEP - SIZE) + 2 * EDGE;
    if (i === 1 || (top > 0 && top + d > tall * 1.35)) {
      left += wide + STREET;
      top = wide = 0;
    }
    slabs.push({ id: ds.id, x: left + w / 2, y: top + d / 2, w, d });
    ds.plots.forEach((p, j) =>
      spots.push({ ...p, family: ds.family, x: left + EDGE + SIZE / 2 + (j % cols) * STEP, y: top + EDGE + SIZE / 2 + Math.floor(j / cols) * STEP, order: p.state === "empty" ? -1 : order++ }),
    );
    top += d + STREET;
    wide = Math.max(wide, w);
    if (!i) tall = d;
  });
  return { slabs, spots };
}

export type CityOptions = { pad?: readonly [number, number, number, number]; now?: () => number };

export class City {
  private cam = new Camera();
  private g: G | null;
  private painter: Painter | null;
  private slabs: Slab[] = [];
  private spots: Spot[] = [];
  private theme: ThemeName = "ink";
  private w = 0;
  private h = 0;
  private q = 1;
  private iso = ONE;
  private flat = ONE;
  private v = 0;
  private turn: { from: number; to: number; t0: number } | null = null;
  private born: number | null = null;
  private raf = 0;
  private lit: string | null = null;
  /** The buildings as they stand on screen, front one last. */
  private shapes: { id: string; poly: Pt[] }[] = [];
  private readonly now: () => number;
  readonly pad: readonly [number, number, number, number];

  constructor(readonly cv: HTMLCanvasElement, o: CityOptions = {}) {
    this.g = cv.getContext("2d");
    this.painter = this.g && new Painter(this.g, () => null);
    this.pad = o.pad ?? [24, 24, 24, 24];
    this.now = o.now ?? (() => performance.now());
  }

  /** `rise`: the buildings go up one after another. */
  show(districts: readonly District[], rise: boolean) {
    ({ slabs: this.slabs, spots: this.spots } = layoutCity(districts));
    this.born = rise ? this.now() : null;
    this.frame();
    this.kick();
  }
  size(w: number, h: number, q: number) {
    if (w === this.w && h === this.h && q === this.q) return;
    [this.w, this.h, this.q] = [w, h, q];
    this.cv.width = Math.max(1, Math.round(w * q));
    this.cv.height = Math.max(1, Math.round(h * q));
    this.frame();
    this.draw();
  }
  setTheme(theme: ThemeName) {
    this.theme = theme;
    this.kick();
  }
  setView(view: ViewName, slide: boolean) {
    const to = view === "2d" ? 1 : 0;
    if (slide && to !== this.v) this.turn = { from: this.v, to, t0: this.now() };
    else {
      this.turn = null;
      this.v = to;
    }
    this.kick();
  }
  /** The building pointed at. */
  light(id: string | null) {
    if (id === this.lit) return;
    this.lit = id;
    this.kick();
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  at(x: number, y: number): string | null {
    for (let i = this.shapes.length - 1; i >= 0; i--) if (inPolygon([x, y], this.shapes[i]!.poly)) return this.shapes[i]!.id;
    return null;
  }
  /** The middle of a building's roof on screen, for its name. */
  roof(id: string): Pt | null {
    const s = this.spots.find((x) => x.id === id);
    return s ? this.cam.at(s.x * UNIT, s.y * UNIT, 0, 0, this.height(s)) : null;
  }
  get moving() {
    return this.turn !== null || this.born !== null;
  }

  private kick() {
    if (!this.raf && typeof requestAnimationFrame === "function") this.raf = requestAnimationFrame(this.tick);
  }
  private tick = () => {
    this.raf = 0;
    this.draw();
    if (this.moving) this.kick();
  };
  private height(s: Spot) {
    if (s.state === "empty") return 0.06;
    if (this.born === null) return HEIGHT[s.level];
    const t = clamp((this.now() - this.born - Math.min(LAST_MS, s.order * EACH_MS)) / RISE_MS);
    return Math.max(0.06, HEIGHT[s.level] * easeOut(t));
  }
  private frame() {
    if (!this.w || !this.h) return;
    const cam = new Camera();
    const ends = (v: number): Extent[] => {
      cam.set(v, SPREAD, ONE, ONE, [0, 0]);
      const out: Extent[] = [], add = (x: number, y: number, z: number) => {
        const [X, Y] = cam.at(x * UNIT, y * UNIT, 0, 0, z);
        out.push({ X, Y, u: [0, 0, 0, 0], px: [0, 0, 0, 0] });
      };
      for (const s of this.slabs) for (const i of [-1, 1]) for (const j of [-1, 1]) add(s.x + (i * s.w) / 2, s.y + (j * s.d) / 2, -0.2);
      for (const s of this.spots) if (s.state !== "empty") add(s.x - SIZE / 2, s.y - SIZE / 2, HEIGHT[s.level]);
      return out;
    };
    this.iso = fitFrame(ends(0), this.w, this.h, this.pad, 4, 64);
    this.flat = fitFrame(ends(1), this.w, this.h, this.pad, 4, 64);
  }

  draw() {
    const { g, painter: p, cam } = this, now = this.now();
    if (this.turn) {
      const t = clamp((now - this.turn.t0) / TURN_MS);
      this.v = this.turn.from + (this.turn.to - this.turn.from) * easeInOut(t);
      if (t >= 1) this.turn = null;
    }
    if (this.born !== null && now - this.born > LAST_MS + RISE_MS) this.born = null;
    const all = this.slabs[0] ? this.slabs : [{ x: 0, y: 0 }];
    cam.set(this.v, SPREAD, this.iso, this.flat, [all[0]!.x * UNIT, all[0]!.y * UNIT]);
    const theme = THEMES[this.theme], fam = theme.fam;
    if (!g || !p || !this.w) return;
    g.setTransform(this.q, 0, 0, this.q, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    p.begin(cam, theme, this.q, !this.turn);
    const on = (x: number, y: number) => (dx: number, dy: number, z: number) => cam.at(x * UNIT, y * UNIT, dx, dy, z);
    const block = (w: number, d: number, h: number, r: number, z = 0): Block => ({ dx: 0, dy: 0, z, w, d, h, r, shadow: false });
    for (const s of this.slabs) p.solid(g, on(s.x, s.y), block(s.w, s.d, 0.2, 0.4, -0.2), fam.slab, cam.k);
    this.shapes = [];
    for (const s of [...this.spots].sort((a, b) => cam.depth(a.x, a.y) - cam.depth(b.x, b.y))) {
      const at = on(s.x, s.y), h = this.height(s), empty = s.state === "empty", b = block(SIZE, SIZE, h, 0.16);
      p.solid(g, at, b, fam[empty ? "slab" : s.state === "due" ? "orange" : s.family], cam.k);
      const c = SIZE / 2, corners = [-c, c].flatMap((x) => [-c, c].flatMap((y) => [at(x, y, 0), at(x, y, h)])), poly = hull(corners);
      this.shapes.push({ id: s.id, poly });
      if (!empty && cam.k > 9) this.roofMark(g, at, h, s);
      if (this.lit === s.id) {
        p.poly(g, poly);
        g.strokeStyle = css(theme.ink);
        g.lineWidth = 2.5;
        g.lineJoin = "round";
        g.stroke();
      }
    }
  }

  /** From above every building is as tall: dots say how hard it was. A ring: due again. */
  private roofMark(g: G, at: (dx: number, dy: number, z: number) => Pt, h: number, s: Spot) {
    const theme = THEMES[this.theme], face = theme.fam[s.state === "due" ? "orange" : s.family][0], ink = css(this.painter!.inkOn(face));
    const round = (dx: number, dy: number, r: number) => {
      g.beginPath();
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * Math.PI * 2, [x, y] = at(dx + r * Math.cos(a), dy + r * Math.sin(a), h);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
    };
    if (s.state === "due") {
      round(0, 0, 0.23);
      g.strokeStyle = ink;
      g.lineWidth = Math.max(1.4, this.cam.k * 0.06);
      g.stroke();
    }
    if (this.v < 0.5 || s.state === "due") return;
    g.fillStyle = ink;
    for (let i = 0; i <= s.level; i++) {
      round((i - s.level / 2) * 0.2, 0, 0.065);
      g.fill();
    }
  }
}
