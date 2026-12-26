// Draws solids, balls and text. A part is drawn once per look (kind, state, copies, theme, angle,
// scale) into a small picture and stamped from then on; only wires, traffic and moving details
// are drawn in every frame. Pictures are canvases, never blobs or URLs (the CSP allows neither).
import { contrast, css, MARKS, type Family, type RGB, type Shades, type StageTheme } from "@katabox/stage/canvas";
import { copyStep, type Camera } from "./camera";
import { baseOf, blocksOf, isCrowd, lookOf, sizeOf, variantOf, type Block } from "./kinds";
import { clamp, lerp, mix, type Pt } from "./math";
import type { PartState } from "./types";

const WHITE: RGB = [255, 255, 255];
export const MONO_FONT = '"JetBrains Mono Variable", "JetBrains Mono", monospace';
export const SANS_FONT = '"Inter Variable", Inter, sans-serif';
export type G = CanvasRenderingContext2D;

/** A rounded rectangle's edge: [dx, dy, normal x, normal y] from its centre. */
type Ring = readonly (readonly [number, number, number, number])[];
const rings = new Map<string, Ring>();
const CORNERS = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const;
export function ring(w: number, d: number, r: number): Ring {
  r = Math.max(0.001, Math.min(r, w / 2, d / 2));
  const key = `${w.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)}`;
  let out = rings.get(key) as [number, number, number, number][] | undefined;
  if (out) return out;
  if (rings.size > 500) rings.clear();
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

/** A small picture and where its origin is, in CSS px. */
type Sprite = { cv: HTMLCanvasElement; x: number; y: number; w: number; h: number };
/** Project an offset in units from the part's centre. */
type Project = (dx: number, dy: number, z: number) => Pt;

export type PartLook = { kind: string; state: PartState; copies: number; dim: boolean; empty: boolean; glyph: boolean };
export const familyOfPart = (l: Pick<PartLook, "kind" | "state" | "empty">): Family => (l.state === "dead" || l.empty ? "slab" : l.state === "hot" ? "red" : lookOf(l.kind)[0]);

export class Painter {
  /** Device pixels per CSS px. */
  q = 1;
  shadows = 7;
  cam!: Camera;
  theme!: StageTheme;
  /** Made for another scale: stamped a little larger or smaller until the camera rests. */
  private scaleOf = 1;
  private sprites = new Map<string, Sprite>();
  private texts = new Map<string, Sprite>();
  private widths = new Map<string, number>();
  private base = "";
  private angle = "";
  private madeK = 0;
  /** Sprites drawn since the last `begin` (for the speed page). */
  made = 0;

  constructor(readonly g: G, private readonly glyph: (kind: string) => Path2D | null) {}

  /** Start a frame. While the camera zooms, pictures made for a near scale are reused. */
  begin(cam: Camera, theme: StageTheme, q: number, steady: boolean) {
    const base = `${theme.name},${q}`, angle = `${cam.s.toFixed(4)},${cam.sp.toFixed(4)}`;
    this.cam = cam;
    this.theme = theme;
    this.q = q;
    this.made = 0;
    const far = Math.abs(cam.k / (this.madeK || 1e-6) - 1);
    if (base !== this.base || angle !== this.angle || far > 0.35 || (steady && far > 1e-4)) {
      this.sprites.clear();
      this.madeK = cam.k;
    }
    if (base !== this.base) this.texts.clear();
    this.base = base;
    this.angle = angle;
    this.scaleOf = cam.k / this.madeK;
  }
  forget() {
    this.base = "";
    this.widths.clear();
  }

  // Shapes --------------------------------------------------------------------------------

  poly(g: G, p: readonly Pt[], close = true) {
    g.beginPath();
    for (let k = 0; k < p.length; k++) k ? g.lineTo(p[k]![0], p[k]![1]) : g.moveTo(p[k]![0], p[k]![1]);
    if (close) g.closePath();
  }
  private shade(f: Shades, dim: number): Shades {
    return dim ? (f.map((c) => mix(c, this.theme.bg, dim)) as Shades) : f;
  }
  private shadow(g: G, at: Project, b: Block, lift: number, alpha: number) {
    const t = this.theme;
    if (t.shadowAlpha <= 0) return;
    const n = this.shadows, soft = 0.16 + lift * 0.34, off = 0.07 + lift * 0.1, al = (t.shadowAlpha * alpha) / (1 + lift) / n;
    g.fillStyle = css(t.shadow, al);
    for (let q = 0; q < n; q++) {
      const e = lerp(-soft * 0.55, soft, n > 1 ? q / (n - 1) : 0.6);
      if (b.w + 2 * e <= 0) continue;
      this.poly(g, ring(b.w + 2 * e, b.d + 2 * e, b.r + Math.max(0, e) + 0.05).map((u) => at(b.dx + u[0] + off, b.dy + u[1] + off, 0)));
      g.fill();
    }
  }
  /** One rounded solid, lit from the upper left whichever way the camera looks. */
  solid(g: G, at: Project, b: Block, f: Shades, k: number) {
    const { c, s, sp, cp } = this.cam, t = this.theme, R = ring(b.w, b.d, b.r), n = R.length;
    const lw = t.hc ? 1.6 : Math.min(1.1, Math.max(0.6, k / 34));
    const top = R.map((u) => at(b.dx + u[0], b.dy + u[1], b.z + b.h));
    g.lineJoin = "round";
    if (cp > 0.02 && b.h * k * cp > 0.4) {
      const bot = R.map((u) => at(b.dx + u[0], b.dy + u[1], b.z)), vis = (u: Ring[number]) => u[2] * s + u[3] * c > 1e-4;
      let first = 0;
      for (let i = 0; i < n; i++) if (vis(R[i]!) && !vis(R[(i + n - 1) % n]!)) first = i;
      const run: number[] = [];
      for (let i = 0; i < n && vis(R[(first + i) % n]!); i++) run.push((first + i) % n);
      if (run.length > 1) {
        const xs = run.map((i) => bot[i]![0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
        const gr = g.createLinearGradient(x0, 0, x1, 0);
        run
          .map((i) => {
            // How far this bit of wall faces the right of the screen: left is lit, right is not.
            const right = (R[i]![2] * c - R[i]![3] * s) / 0.7072, m = clamp((right + 1) / 2);
            const col = right < -1 ? f[1] : mix(f[1], f[2], m * m * (3 - 2 * m));
            return [clamp((bot[i]![0] - x0) / (x1 - x0 || 1)), css(col)] as const;
          })
          .sort((p, q) => p[0] - q[0])
          .forEach(([o, col]) => gr.addColorStop(o, col));
        const side = run.map((i) => top[i]!).concat(run.slice().reverse().map((i) => bot[i]!));
        this.poly(g, side);
        g.fillStyle = gr;
        g.fill();
        if (!t.hc)
          for (let q = 1; q <= 3; q++) {
            const z = b.z + Math.min(b.h, 0.34) * (q / 3.4);
            this.poly(g, run.map((i) => at(b.dx + R[i]![0], b.dy + R[i]![1], z)).concat(run.slice().reverse().map((i) => bot[i]!)));
            g.fillStyle = css(f[3], 0.06);
            g.fill();
          }
        this.poly(g, side);
        g.strokeStyle = css(f[3], t.hc ? 1 : 0.85);
        g.lineWidth = lw;
        g.stroke();
      }
    }
    if (sp > 0.02) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y] of top) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      this.poly(g, top);
      if (t.hc) g.fillStyle = css(f[0]);
      else {
        const gr = g.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, css(mix(f[0], WHITE, t.dark ? 0.12 : 0.5)));
        gr.addColorStop(1, css(mix(f[0], f[1], 0.22 + 0.3 * this.cam.v)));
        g.fillStyle = gr;
      }
      g.fill();
      g.strokeStyle = css(f[3], t.hc ? 1 : 0.85);
      g.lineWidth = lw;
      g.stroke();
      if (t.rim > 0 && b.w * k > 9) {
        const e = Math.min(0.045, b.w * 0.06);
        this.poly(g, ring(b.w - 2 * e, b.d - 2 * e, Math.max(0.01, b.r - e)).map((u) => at(b.dx + u[0], b.dy + u[1], b.z + b.h)));
        g.strokeStyle = css(WHITE, t.rim);
        g.lineWidth = lw * 1.2;
        g.stroke();
      }
    }
  }
  /** The ink that reads best on a face. */
  inkOn(face: RGB): RGB {
    const { label, light } = this.theme;
    return contrast(label, face) >= contrast(light, face) ? label : light;
  }
  private drawGlyph(g: G, at: Project, kind: string, z: number, size: number, col: string, rot: number) {
    const p = this.glyph(kind);
    if (!p) return;
    const o = at(0, 0, z), X = at(1, 0, z), Y = at(0, 1, z), s = size / 24;
    g.save();
    g.transform((X[0] - o[0]) * s, (X[1] - o[1]) * s, (Y[0] - o[0]) * s, (Y[1] - o[1]) * s, o[0], o[1]);
    if (rot) g.rotate(rot);
    g.translate(-12, -12);
    g.lineWidth = this.theme.hc ? 2 : 1.75;
    g.lineCap = g.lineJoin = "round";
    g.strokeStyle = col;
    g.stroke(p);
    g.restore();
  }

  // Pictures made once --------------------------------------------------------------------

  /** Draw into a new small canvas with the origin at (x, y). */
  private make(x: number, y: number, w: number, h: number, draw: (g: G) => void): Sprite {
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.ceil(w * this.q));
    cv.height = Math.max(1, Math.ceil(h * this.q));
    const g = cv.getContext("2d");
    if (g) {
      g.setTransform(this.q, 0, 0, this.q, x * this.q, y * this.q);
      draw(g);
    }
    this.made++;
    return { cv, x, y, w: cv.width / this.q, h: cv.height / this.q };
  }
  private stamp(s: Sprite, x: number, y: number, alpha: number, scale = 1) {
    if (alpha <= 0.01) return;
    const g = this.g;
    g.globalAlpha = alpha;
    if (scale === 1) {
      // On whole device pixels, so a still picture is as sharp as it was drawn.
      const q = this.q;
      g.drawImage(s.cv, Math.round((x - s.x) * q) / q, Math.round((y - s.y) * q) / q, s.w, s.h);
    } else g.drawImage(s.cv, x - s.x * scale, y - s.y * scale, s.w * scale, s.h * scale);
    g.globalAlpha = 1;
  }
  private local(k: number): Project {
    const { c, s, sp, cp } = this.cam;
    return (dx, dy, z) => [(dx * c - dy * s) * k, ((dx * s + dy * c) * sp - z * cp) * k];
  }

  /** A whole part: shadow, copies behind it, body and glyph. */
  part(x: number, y: number, l: PartLook, alpha: number, lift = 0) {
    const key = `${l.kind},${l.state},${l.copies},${l.dim ? 1 : 0}${l.empty ? 1 : 0}${l.glyph ? 1 : 0}`;
    let s = this.sprites.get(key);
    if (!s) {
      const k = this.madeK, size = sizeOf(l.kind, l.state === "dead"), step = copyStep(this.cam), back = step * (l.copies - 1);
      const m = (Math.max(size.w, size.d) * 0.75 + back + 0.5) * k + 6, up = (size.h * this.cam.cp + Math.max(size.w, size.d) * 0.72 + back * 1.5 + 0.4) * k + 6;
      s = this.make(m, up, 2 * m, up + (Math.max(size.w, size.d) * 0.75 + 0.5) * k + 6, (g) => this.drawPart(g, l, k));
      this.sprites.set(key, s);
    }
    this.stamp(s, x, y - lift * this.cam.cp * this.cam.k, alpha, this.scaleOf);
  }
  private drawPart(g: G, l: PartLook, k: number) {
    const t = this.theme, dead = l.state === "dead", body = lookOf(l.kind)[1], blocks = blocksOf(l.kind, dead), at0 = this.local(k);
    const fam = familyOfPart(l), f = this.shade(t.fam[fam], dead && !t.hc ? 0.22 : l.dim ? 0.55 : 0), step = copyStep(this.cam), side = this.cam.s < -0.01 ? 1 : -1;
    if (body === "slot") {
      this.slot(g, at0, blocks[0]!, l.kind, k);
      return;
    }
    for (let c = l.copies - 1; c >= 0; c--) {
      const at: Project = (dx, dy, z) => at0(dx + side * c * step, dy - c * step, z);
      this.shadow(g, at, blocks[0]!, 0, l.dim ? 0.5 : 1);
      for (const b of blocks) this.solid(g, at, b, f, k);
    }
    const last = blocks[blocks.length - 1]!, z = last.z + last.h;
    // High contrast: the state also has its own line pattern.
    const mark = t.hc ? MARKS[fam] : undefined;
    if (mark && fam !== "slab") {
      const line = (e: number) => {
        this.poly(g, ring(last.w - 2 * e, last.d - 2 * e, Math.max(0.05, last.r - e)).map((u) => at0(u[0], u[1], z)));
        g.stroke();
      };
      g.save();
      g.strokeStyle = css(t.ink);
      g.lineWidth = 1.6;
      g.setLineDash([...mark.dash]);
      line(0.13);
      if (mark.twice) line(0.24);
      g.restore();
    }
    if (l.glyph && !isCrowd(l.kind)) {
      const ink = this.inkOn(f[0]), soft = dead || l.dim ? mix(ink, f[0], 0.35) : ink;
      // On a tray the glyph stands at the end where work comes in; the rest is for what waits.
      const tray = body === "tray" || body === "track", own = variantOf(l.kind)?.glyph ? "" : baseOf(l.kind), up = own === "metrics" || own === "autoscale" ? -0.16 : 0, s = variantOf(l.kind)?.size ?? 1, end = tray ? last.w / 2 - 0.45 * s : 0;
      this.drawGlyph(g, (x, y, h) => at0(x - end, y + up, h), l.kind, z, tray ? 0.66 * s : Math.min(last.w, last.d) * (own === "cache" ? 0.72 : up ? 0.56 : 0.66), css(t.hc ? ink : soft), 0);
    }
  }
  /** A place on the floor that waits for a part. */
  private slot(g: G, at: Project, b: Block, kind: string, k: number) {
    const t = this.theme, edge = ring(b.w, b.d, b.r).map((u) => at(u[0], u[1], 0.02));
    this.poly(g, edge);
    g.fillStyle = css(t.hc ? t.bg : t.tone.n, t.hc ? 1 : 0.13);
    g.fill();
    g.setLineDash([k * 0.2, k * 0.14]);
    g.strokeStyle = css(t.tone.n);
    g.lineWidth = Math.max(1.6, k * 0.055);
    g.stroke();
    g.setLineDash([]);
    this.drawGlyph(g, at, kind, 0.02, b.w * 0.62, css(t.tone.n), 0);
  }
  /** A glyph that turns (a busy worker), drawn as it moves. */
  turning(x: number, y: number, kind: string, z: number, size: number, face: RGB, rot: number, alpha: number) {
    const g = this.g, k = this.cam.k, L = this.local(k);
    g.save();
    g.globalAlpha = alpha;
    g.translate(x, y);
    this.drawGlyph(g, L, kind, z, size, css(this.inkOn(face)), rot);
    g.restore();
  }
  /** A small solid of the scene: a waiting message, a token, a person. */
  mini(x: number, y: number, dx: number, dy: number, z: number, b: { w: number; d: number; h: number; r: number }, fam: Family, alpha: number, dim = false) {
    const key = `m${b.w},${b.d},${b.h.toFixed(2)},${b.r},${fam}${dim ? 1 : 0}`;
    let s = this.sprites.get(key);
    if (!s) {
      const k = this.madeK, m = Math.max(b.w, b.d) * 0.75 * k + 3, up = (b.h * this.cam.cp + Math.max(b.w, b.d) * 0.72) * k + 3;
      s = this.make(m, up, 2 * m, up + m, (g) => this.solid(g, this.local(k), { dx: 0, dy: 0, z: 0, ...b, shadow: false }, this.shade(this.theme.fam[fam], dim ? 0.5 : 0), k));
      this.sprites.set(key, s);
    }
    const { c, s: sn, sp, cp, k } = this.cam;
    this.stamp(s, x + (dx * c - dy * sn) * k, y + ((dx * sn + dy * c) * sp - z * cp) * k, alpha, this.scaleOf);
  }

  // Traffic -------------------------------------------------------------------------------

  /** A ball, ring, square or cross. The shape says the same as the colour. */
  ball(x: number, y: number, r: number, look: "ball" | "ring" | "square" | "cross" | "drop", fam: Family, alpha: number) {
    const R = Math.round(r * 4) / 4, key = `b${look},${fam},${R}`;
    let s = this.texts.get(key);
    if (!s) {
      s = this.make(R * 1.6 + 1, R * 1.6 + 1, R * 3.2 + 2, R * 3.4 + 2, (g) => this.drawBall(g, R, look, this.theme.fam[fam]));
      this.texts.set(key, s);
    }
    if (alpha <= 0.02) return;
    const g = this.g;
    g.globalAlpha = alpha;
    g.drawImage(s.cv, x - s.x, y - s.y, s.w, s.h);
  }
  private drawBall(g: G, R: number, look: string, c: Shades) {
    const t = this.theme;
    if (t.shadowAlpha > 0) {
      g.fillStyle = css(t.shadow, 0.3);
      g.beginPath();
      g.ellipse(0, R * 0.85, R * 0.95, R * 0.5, 0, 0, 7);
      g.fill();
    }
    const out = css(t.hc ? t.ink : c[3]);
    if (look === "ring") {
      g.beginPath();
      g.arc(0, 0, R * 0.74, 0, 7);
      g.strokeStyle = out;
      g.lineWidth = R * 0.98;
      g.stroke();
      g.strokeStyle = css(t.name === "blueprint" ? c[3] : c[1]);
      g.lineWidth = R * 0.56;
      g.stroke();
      return;
    }
    const fill = t.name === "blueprint" ? c[3] : c[1];
    if (look === "square") {
      g.fillStyle = out;
      g.fillRect(-R * 0.98, -R * 0.98, R * 1.96, R * 1.96);
      g.fillStyle = css(fill);
      g.fillRect(-R * 0.68, -R * 0.68, R * 1.36, R * 1.36);
      return;
    }
    if (look === "drop") {
      // A message: a ball with a flat envelope line, so it is not a green request.
      g.fillStyle = out;
      g.beginPath();
      g.roundRect(-R * 1.18, -R * 0.82, R * 2.36, R * 1.64, R * 0.5);
      g.fill();
      g.fillStyle = css(fill);
      g.beginPath();
      g.roundRect(-R * 0.92, -R * 0.56, R * 1.84, R * 1.12, R * 0.34);
      g.fill();
      return;
    }
    if (t.hc || t.name === "blueprint") {
      g.fillStyle = out;
      g.beginPath();
      g.arc(0, 0, R, 0, 7);
      g.fill();
      g.fillStyle = css(fill);
      g.beginPath();
      g.arc(0, 0, R * 0.74, 0, 7);
      g.fill();
    } else {
      const gr = g.createRadialGradient(-R * 0.35, -R * 0.45, R * 0.1, 0, 0, R);
      gr.addColorStop(0, css(c[0]));
      gr.addColorStop(0.55, css(c[2]));
      gr.addColorStop(1, css(c[3]));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(0, 0, R, 0, 7);
      g.fill();
    }
    if (look === "cross") {
      const a = R * 0.44;
      g.lineCap = "round";
      g.lineWidth = Math.max(1.3, R * 0.36);
      g.strokeStyle = t.hc || t.name === "blueprint" ? css(this.inkOn(fill)) : "#fff";
      g.beginPath();
      g.moveTo(-a, -a);
      g.lineTo(a, a);
      g.moveTo(a, -a);
      g.lineTo(-a, a);
      g.stroke();
    }
  }

  // Text ----------------------------------------------------------------------------------

  width(text: string, font: string): number {
    const key = font + text;
    let w = this.widths.get(key);
    if (w === undefined) {
      if (this.widths.size > 4000) this.widths.clear();
      this.g.font = font;
      w = this.g.measureText(text).width;
      this.widths.set(key, w);
    }
    return w;
  }
  /** Text with a halo of the floor's colour, so it reads over a wire. Drawn once per wording. */
  text(text: string, x: number, y: number, size: number, weight: number, face: "sans" | "mono", col: RGB, align: "center" | "left" | "right", alpha: number, halo = true) {
    if (alpha <= 0.02 || size < 4 || !text) return;
    const S = Math.round(size * 4) / 4, font = `${weight} ${S}px ${face === "mono" ? MONO_FONT : SANS_FONT}`, key = `t${font}|${text}|${col.join()}|${halo ? 1 : 0}`;
    let s = this.texts.get(key);
    if (!s) {
      if (this.texts.size > 900) this.texts.clear();
      const w = this.width(text, font), m = halo ? S * 0.3 : 1;
      s = this.make(m, S * 0.75 + m, w + 2 * m + 1, S * 1.4 + 2 * m, (g) => {
        g.font = font;
        g.textBaseline = "middle";
        g.lineJoin = "round";
        if (halo) {
          g.lineWidth = S * 0.42;
          g.strokeStyle = css(this.theme.bg);
          g.strokeText(text, 0, 0);
        }
        g.fillStyle = css(col);
        g.fillText(text, 0, 0);
      });
      this.texts.set(key, s);
    }
    const w = s.w - 2 * s.x - 1, left = align === "center" ? x - w / 2 : align === "right" ? x - w : x, q = this.q;
    this.g.globalAlpha = alpha;
    this.g.drawImage(s.cv, Math.round((left - s.x) * q) / q, Math.round((y - s.y) * q) / q, s.w, s.h);
    this.g.globalAlpha = 1;
  }
  /** A label on a coloured pill, centred at (x, y). Returns its width. */
  pill(x: number, y: number, text: string, size: number, fill: RGB, ink: RGB, alpha: number, line?: RGB): number {
    const g = this.g, font = `700 ${size}px ${MONO_FONT}`, w = Math.max(size * 2, this.width(text, font) + size * 1.4), h = size * 1.9, t = this.theme;
    g.save();
    g.globalAlpha = alpha;
    if (t.shadowAlpha > 0) {
      g.fillStyle = css(t.shadow, t.shadowAlpha * 0.35);
      g.beginPath();
      g.roundRect(x - w / 2 - 1, y - h / 2 + 2, w + 2, h + 1, h * 0.36);
      g.fill();
    }
    g.fillStyle = css(fill);
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h, h * 0.34);
    g.fill();
    if (line || t.hc) {
      g.strokeStyle = css(line ?? t.ink);
      g.lineWidth = t.hc ? 1.6 : 1;
      g.stroke();
    }
    g.restore();
    this.text(text, x, y + size * 0.04, size, 700, "mono", ink, "center", alpha, false);
    return w;
  }
  pillSize(text: string, size: number) {
    return { w: Math.max(size * 2, this.width(text, `700 ${size}px ${MONO_FONT}`) + size * 1.4), h: size * 1.9 };
  }
}
