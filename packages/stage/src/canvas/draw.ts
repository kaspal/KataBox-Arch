// Drawing on Canvas 2D. Solids and shadows are drawn once into small pictures and stamped
// from then on; the cache empties when the camera's angle or scale changes.
import type { Camera } from "./camera";
import { EDGE_H, EDGE_PX, edgeWidth, PIN_PX, TAG_PX, type Placed } from "./arrange";
import type { EdgePath } from "./edges";
import { boundsOf, clamp, css, lerp, mix, type RGB, type Vec2 } from "./math";
import type { LiveEdge, LiveLine, LiveTag, Solid } from "./motion";
import { frontness, lines, ring } from "./shape";
import { MARK_W, MARKS, type StageTheme, type Tone } from "./theme";
import type { Box, Shot } from "./types";

const WHITE: RGB = [255, 255, 255];
const MONO_FONT = '"JetBrains Mono Variable", "JetBrains Mono", monospace';
const SANS_FONT = '"Inter Variable", Inter, sans-serif';

const lum = ([r, g, b]: RGB) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export const contrast = (a: RGB, b: RGB) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** Dim fades a solid towards the background; its text switches ink when it must. */
export const DIM = 0.62;
export function faceColour(p: Pick<Solid, "c" | "dim">, theme: StageTheme, face: 0 | 1): RGB {
  const c = p.c[face];
  return p.dim > 0 ? mix(c, theme.bg, p.dim * DIM) : c;
}
export function labelColour(p: Pick<Solid, "c" | "dim" | "f" | "quiet" | "ghost">, theme: StageTheme, face: 0 | 1): RGB {
  if (p.ghost) return theme.muted;
  const under = faceColour(p, theme, face);
  const { label: dark, light } = theme;
  const best = contrast(dark, under) >= contrast(light, under) ? dark : light;
  if ((p.quiet || p.dim > 0.5) && !theme.hc) {
    const soft = mix(best, under, 0.22);
    return contrast(soft, under) >= 4.6 ? soft : best;
  }
  return best;
}

type Sprite = { cv: HTMLCanvasElement; dx: number; dy: number; w: number; h: number };

export class Painter {
  /** Device pixels per CSS pixel. */
  q = 2;
  shadowLayers = 8;
  private sprites = new Map<string, Sprite>();
  /** Looks drawn once so far. A tray that grows looks new in every frame: not worth keeping. */
  private once = new Set<string>();
  private camKey = "";
  private floorWas = "";
  private floorPic: { key: string; cv: HTMLCanvasElement } | null = null;
  cam!: Camera;
  theme!: StageTheme;
  shot!: Shot;

  constructor(readonly g: CanvasRenderingContext2D) {}

  begin(cam: Camera, theme: StageTheme, shot: Shot) {
    const key = `${cam.k.toFixed(3)},${cam.s.toFixed(4)},${cam.sp.toFixed(4)},${theme.name},${this.q},${this.shadowLayers}`;
    if (key !== this.camKey) this.forget();
    this.camKey = key;
    this.cam = cam;
    this.theme = theme;
    this.shot = shot;
  }
  forget() {
    this.sprites.clear();
    this.once.clear();
    this.camKey = "";
    this.floorPic = null;
  }

  private trace(g: CanvasRenderingContext2D, p: readonly Vec2[], close = true) {
    g.beginPath();
    p.forEach((q, k) => (k ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
    if (close) g.closePath();
  }

  // The floor -----------------------------------------------------------------------------

  floor(box: Box, w: number, h: number, steady: boolean) {
    const key = `${this.camKey},${this.cam.ox.toFixed(1)},${this.cam.oy.toFixed(1)},${w},${h}`;
    // Kept as soon as the camera has not moved since the last frame, even while pieces move.
    steady ||= this.floorWas === key;
    this.floorWas = key;
    if (steady && this.floorPic?.key === key) {
      this.g.drawImage(this.floorPic.cv, 0, 0, w, h);
      return;
    }
    let g = this.g;
    let cv: HTMLCanvasElement | null = null;
    if (steady) {
      cv = document.createElement("canvas");
      cv.width = Math.round(w * this.q);
      cv.height = Math.round(h * this.q);
      g = cv.getContext("2d")!;
      g.scale(this.q, this.q);
    }
    const t = this.theme;
    const r = g.createRadialGradient(w * 0.5, h * 0.44, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    r.addColorStop(0, css(t.bg2));
    r.addColorStop(1, css(t.bg));
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
    this.grid(g, box);
    if (cv) {
      this.floorPic = { key, cv };
      this.g.drawImage(cv, 0, 0, w, h);
    }
  }

  private grid(g: CanvasRenderingContext2D, b: Box) {
    const { cam, theme: t } = this;
    if (cam.sp < 0.03 || t.gridAlpha === 0) return;
    const cx = (b[0] + b[1]) / 2, cy = (b[2] + b[3]) / 2, R = Math.max(b[1] - b[0], b[3] - b[2]) * 0.72 + 3, z = this.shot.floor ?? 0;
    const st = R > 12 ? 2.2 : 1.1;
    // Trees face the reader; their floor still turns into diamonds in the isometric view.
    const turn = this.shot.yaw === 0 ? ((1 - (cam.sp - 0.577) / 0.423) * Math.PI) / 4 : 0;
    const ct = Math.cos(turn), sn = Math.sin(turn), at = (u: number, v: number) => cam.project(cx + u * ct - v * sn, cy + u * sn + v * ct, z);
    g.lineWidth = 1;
    const n = Math.ceil(R / st);
    for (let q = -n; q <= n; q++) {
      const d = q * st, L = Math.sqrt(Math.max(0, R * R - d * d));
      if (L < 0.1) continue;
      const al = t.gridAlpha * Math.pow(1 - Math.abs(d) / (R + st), 1.3);
      for (const [A, B] of [[at(d, -L), at(d, L)], [at(-L, d), at(L, d)]] as const) {
        const gr = g.createLinearGradient(A[0], A[1], B[0], B[1]);
        gr.addColorStop(0, css(t.grid, 0));
        gr.addColorStop(0.5, css(t.grid, al));
        gr.addColorStop(1, css(t.grid, 0));
        g.strokeStyle = gr;
        g.beginPath();
        g.moveTo(A[0], A[1]);
        g.lineTo(B[0], B[1]);
        g.stroke();
      }
    }
  }

  // Stamps --------------------------------------------------------------------------------

  /** Draw through a cached picture, made by `paint` around the projected point (x, y, z). */
  private stamp(key: string, x: number, y: number, z: number, alpha: number, steady: boolean, reach: () => readonly Vec2[], margin: number, paint: (g: CanvasRenderingContext2D) => void) {
    const { cam, q, g } = this;
    const [px, py] = cam.project(x, y, z);
    let s = this.sprites.get(key);
    if (!s && !steady && alpha > 0.995 && !this.once.has(key)) {
      if (this.once.size > 2000) this.once.clear();
      this.once.add(key);
      paint(g);
      return;
    }
    if (!s) {
      const b = boundsOf(reach());
      // The picture's origin lies on a whole device pixel, so a steady stamp stays sharp.
      const x0 = Math.floor((b.x - px - margin) * q) / q, y0 = Math.floor((b.y - py - margin) * q) / q;
      const w = Math.ceil((b.x + b.w - px + margin - x0) * q), h = Math.ceil((b.y + b.h - py + margin - y0) * q);
      if (w <= 0 || h <= 0 || w > 4096 || h > 4096) return;
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const c = cv.getContext("2d")!;
      c.setTransform(q, 0, 0, q, (-px - x0) * q, (-py - y0) * q);
      paint(c);
      s = { cv, dx: x0, dy: y0, w: w / q, h: h / q };
      if (this.sprites.size > 700) this.sprites.clear();
      this.sprites.set(key, s);
    }
    let X = px + s.dx, Y = py + s.dy;
    if (steady) {
      X = Math.round(X * q) / q;
      Y = Math.round(Y * q) / q;
    }
    g.globalAlpha = alpha;
    g.drawImage(s.cv, X, Y, s.w, s.h);
    g.globalAlpha = 1;
  }

  shadow(p: Solid, steady: boolean) {
    if (p.ns || p.ghost || p.a < 0.02 || this.cam.sp < 0.03 || this.theme.shadowAlpha === 0) return;
    const base = p.fl ?? 0;
    const lift = Math.round(Math.max(0, p.z - base) * 20) / 20;
    const soft = 0.16 + lift * 0.34, n = this.shadowLayers, off = 0.07 + lift * 0.1;
    const al = (this.theme.shadowAlpha * (1 - p.dim * 0.5)) / (1 + lift * 1.1) / n;
    const w = p.w.toFixed(2), d = p.d.toFixed(2);
    const outline = (e: number) => ring(p.w + 2 * e, p.d + 2 * e, p.r + Math.max(0, e) + 0.05).map((u) => this.cam.project(p.x + u[0] + off, p.y + u[1] + off, base));
    this.stamp(`s${w},${d},${p.r.toFixed(2)},${lift},${p.dim.toFixed(1)}`, p.x, p.y, base, p.a, steady, () => outline(soft), 2, (g) => {
      g.fillStyle = css(this.theme.shadow, al);
      for (let q = 0; q < n; q++) {
        const e = lerp(-soft * 0.55, soft, n > 1 ? q / (n - 1) : 0.4);
        if (p.w + 2 * e <= 0 || p.d + 2 * e <= 0) continue;
        this.trace(g, outline(e));
        g.fill();
      }
    });
  }

  solid(p: Solid, steady: boolean) {
    if (p.a < 0.01) return;
    if (p.blend) {
      this.g.globalAlpha = p.a;
      this.paintSolid(this.g, p);
      this.g.globalAlpha = 1;
      return;
    }
    const n = (v: number) => v.toFixed(3);
    const key = `b${n(p.w)},${n(p.d)},${n(p.h)},${n(p.r)},${p.f ?? "sand"},${p.dim.toFixed(2)},${p.glow.toFixed(2)},${p.t ?? ""},${n(p.fs)},${p.lt ?? ""},${p.lh ?? ""}${p.left ? "l" : ""}${p.quiet ? "q" : ""}${p.ghost ? "g" : ""}${p.flat ? "f" : ""}`;
    const reach = () => {
      const pts: Vec2[] = [];
      for (const z of [p.z, p.z + p.h]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) pts.push(this.cam.project(p.x + (a * p.w) / 2, p.y + (b * p.d) / 2, z));
      return pts;
    };
    this.stamp(key, p.x, p.y, p.z, p.a, steady, reach, p.glow > 0.02 ? 24 : 2, (g) => this.paintSolid(g, p));
  }

  private paintSolid(g: CanvasRenderingContext2D, p: Solid) {
    const { cam, theme: t } = this, { project: P } = cam;
    const R = ring(p.w, p.d, p.r), n = R.length;
    const col = p.dim > 0 ? (p.c.map((c) => mix(c, t.bg, p.dim * DIM)) as Solid["c"]) : p.c;
    const top = R.map((u) => P(p.x + u[0], p.y + u[1], p.z + p.h));
    const line = t.hc && p.dim > 0 ? mix(t.fam.sand[3], t.bg, p.dim * 0.35) : col[3];
    g.lineJoin = "round";
    if (p.ghost) {
      this.trace(g, top);
      g.setLineDash([4, 3.5]);
      g.strokeStyle = css(t.hc ? t.muted : mix(t.muted, t.bg, 0.25));
      g.lineWidth = 1.3;
      g.stroke();
      g.setLineDash([]);
      if (p.t) this.label(g, p);
      return;
    }
    const bot = R.map((u) => P(p.x + u[0], p.y + u[1], p.z));
    const vis = (u: (typeof R)[number]) => u[2] * cam.s + u[3] * cam.c > 1e-4;
    if (p.glow > 0.02 && !t.hc) {
      g.save();
      g.shadowColor = css(col[1], 0.9 * p.glow);
      g.shadowBlur = 22 * this.q;
      this.trace(g, cam.sp > 0.02 ? top : [...top, ...bot]);
      g.fillStyle = css(col[1]);
      g.fill();
      g.restore();
    }
    if (cam.cp > 0.02 && p.h * cam.k * cam.cp > 0.4) {
      let s = 0;
      for (let k = 0; k < n; k++) if (vis(R[k]!) && !vis(R[(k + n - 1) % n]!)) s = k;
      const run: number[] = [];
      for (let k = 0; k < n && vis(R[(s + k) % n]!); k++) run.push((s + k) % n);
      const xs = run.map((k) => bot[k]![0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
      const gr = g.createLinearGradient(x0, 0, x1, 0);
      run
        .map((k): [number, string] => {
          const nx = R[k]![2], q = clamp(nx);
          return [clamp((bot[k]![0] - x0) / (x1 - x0 || 1)), css(nx < 0 ? mix(col[1], WHITE, 0.16 * -nx) : mix(col[1], col[2], q * q * (3 - 2 * q)))];
        })
        .sort((a, b) => a[0] - b[0])
        .forEach(([o, c]) => gr.addColorStop(o, c));
      const back = [...run].reverse();
      const side = [...run.map((k) => top[k]!), ...back.map((k) => bot[k]!)];
      this.trace(g, side);
      g.fillStyle = gr;
      g.fill();
      for (let q = 1; q <= 3; q++) {
        const zz = p.z + Math.min(p.h, 0.34) * (q / 3.4);
        this.trace(g, [...run.map((k) => P(p.x + R[k]![0], p.y + R[k]![1], zz)), ...back.map((k) => bot[k]!)]);
        g.fillStyle = css(col[3], 0.06);
        g.fill();
      }
      this.trace(g, side);
      g.strokeStyle = css(line, t.hc ? 1 : 0.85);
      g.lineWidth = t.hc ? 1.6 : 1;
      g.stroke();
    }
    if (cam.sp > 0.02) {
      const b = boundsOf(top);
      const gr = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
      gr.addColorStop(0, css(mix(col[0], WHITE, t.hc ? 0 : t.dark ? 0.12 : 0.55)));
      gr.addColorStop(1, css(mix(col[0], col[1], 0.22 + 0.3 * clamp((cam.sp - 0.577) / 0.423))));
      this.trace(g, top);
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = css(line, t.hc ? 1 : 0.85);
      g.lineWidth = t.hc ? 1.6 : 1;
      g.stroke();
    }
    if (t.hc) this.mark(g, p);
    else if (cam.sp > 0.02) {
      const e = Math.min(0.045, p.w * 0.06, p.d * 0.06);
      this.trace(g, ring(p.w - 2 * e, p.d - 2 * e, Math.max(0.01, p.r - e)).map((u) => P(p.x + u[0], p.y + u[1], p.z + p.h)));
      g.strokeStyle = css(WHITE, t.rim * (p.flat ? 0.5 : 1) * (1 - p.dim * 0.6));
      g.lineWidth = 1.3;
      g.stroke();
    }
    if (p.t) this.label(g, p);
  }

  /** High contrast: the state as a line inside the top, or inside the front once that is
   * what the reader sees. */
  private mark(g: CanvasRenderingContext2D, p: Solid) {
    const m = MARKS[p.f ?? "sand"], { cam, theme: t } = this, { project: P } = cam;
    if (!m || p.flat || p.dim > 0.5) return;
    const front = cam.sp < 0.3, w = p.w * cam.k, d = (front ? p.h * cam.cp : p.d * cam.sp) * cam.k;
    if (Math.min(w, d) < 9) return;
    const at = (inset: number): Vec2[] => {
      const e = inset / cam.k;
      if (front) return [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => P(p.x + a! * (p.w / 2 - e), p.y + p.d / 2, p.z + (b ? p.h - e : e)));
      return ring(p.w - 2 * e, p.d - 2 * e, Math.max(0.01, p.r - e)).map((u) => P(p.x + u[0], p.y + u[1], p.z + p.h));
    };
    g.save();
    g.strokeStyle = css(labelColour({ ...p, quiet: false }, t, front ? 1 : 0));
    g.lineWidth = MARK_W;
    g.lineCap = m.dash[0] === 1.5 ? "round" : "butt";
    g.setLineDash([...m.dash]);
    this.trace(g, at(MARK_W));
    g.stroke();
    if (m.twice && Math.min(w, d) > 22) {
      g.setLineDash([]);
      g.lineWidth = 1.2;
      this.trace(g, at(MARK_W * 2.6));
      g.stroke();
    }
    g.restore();
  }

  private label(g: CanvasRenderingContext2D, p: Solid) {
    const { cam, theme: t } = this, { project: P } = cam;
    const f = frontness(p, cam, this.shot.flat), rows = lines(p.t!);
    const weight = p.quiet ? 600 : 700;
    const write = (al: number, colour: RGB) => {
      g.globalAlpha *= al;
      g.fillStyle = css(colour);
      g.textAlign = p.left ? "left" : "center";
      g.textBaseline = "middle";
      g.font = `${weight} 100px ${MONO_FONT}`;
      rows.forEach((row, k) => g.fillText(row, 0, 6 + (k - (rows.length - 1) / 2) * 112));
    };
    const lx = p.left ? -p.w / 2 + 0.14 * p.fs : 0;
    if (f > 0.02) {
      const o = P(0, 0, 0), X = P(1, 0, 0), Z = P(0, 0, -1);
      const at = P(p.x + lx, p.y + p.d / 2, p.z + (p.lh === undefined ? p.h / 2 : p.h - p.lh));
      g.save();
      g.transform(X[0] - o[0], X[1] - o[1], Z[0] - o[0], Z[1] - o[1], at[0], at[1]);
      g.scale(p.fs / 100, p.fs / 100);
      write(f, labelColour(p, t, 1));
      g.restore();
    }
    if (f < 0.98) {
      const at = P(p.x + lx, p.y, p.z + p.h), s = (p.fs * cam.k) / 100;
      g.save();
      g.translate(at[0], at[1]);
      g.scale(s, s);
      write(1 - f, labelColour(p, t, 0));
      g.restore();
    }
  }

  // Lines ---------------------------------------------------------------------------------

  edge(e: LiveEdge, path: EdgePath) {
    const { g, theme: t, cam } = this, f = t.fam[e.f ?? "slate"].map((c) => (e.dim ? mix(c, t.bg, 0.55) : c)) as StageTheme["fam"]["slate"];
    const s = clamp(cam.k / 40, 0.55, 1.1) * (e.strong ? 1.25 : 1);
    const end = path.t0 + ((e.arrow ? path.t1 : 1) - path.t0) * e.grow;
    const n = e.bend ? 18 : 1;
    const run = (to: number, dx = 0, dy = 0) => {
      g.beginPath();
      for (let k = 0; k <= n; k++) {
        const [x, y] = path.at((to * k) / n);
        if (k) g.lineTo(x + dx, y + dy);
        else g.moveTo(x + dx, y + dy);
      }
    };
    g.save();
    g.globalAlpha = e.a1;
    g.lineCap = e.dash ? "butt" : "round";
    g.lineJoin = "round";
    if (e.dash) {
      g.setLineDash([6, 5]);
      run(end);
      g.strokeStyle = css(t.hc ? t.ink : t.name === "ink" ? f[1] : f[3]);
      g.lineWidth = 3 * s;
      g.stroke();
      g.setLineDash([]);
    } else {
      const tip = e.arrow ? Math.max(path.t0, end - (6 * s) / (Math.hypot(path.at(1)[0] - path.at(0)[0], path.at(1)[1] - path.at(0)[1]) || 1)) : end;
      if (t.shadowAlpha > 0) {
        run(tip, 2, 4);
        g.strokeStyle = css(t.shadow, t.shadowAlpha * 0.35);
        g.lineWidth = 8 * s;
        g.stroke();
      }
      run(tip);
      g.strokeStyle = css(f[3]);
      g.lineWidth = 6.2 * s;
      g.stroke();
      g.strokeStyle = css(f[1]);
      g.lineWidth = 4.2 * s;
      g.stroke();
      run(tip, 0, -s);
      g.strokeStyle = css(mix(f[0], WHITE, t.dark && t.name !== "ink" ? 0 : 0.3), 0.9);
      g.lineWidth = 1.3 * s;
      g.stroke();
    }
    if (e.arrow && e.grow > 0.3) this.head(path.at(Math.max(0, end - 0.02)), path.at(end), 7 * s + 3, f[1], f[3]);
    g.restore();
  }

  private head(from: Vec2, tip: Vec2, size: number, fill: RGB, line: RGB) {
    const g = this.g, a = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
    this.trace(g, [tip, [tip[0] - Math.cos(a - 0.5) * size * 1.35, tip[1] - Math.sin(a - 0.5) * size * 1.35], [tip[0] - Math.cos(a + 0.5) * size * 1.35, tip[1] - Math.sin(a + 0.5) * size * 1.35]]);
    g.fillStyle = css(fill);
    g.fill();
    g.strokeStyle = css(line);
    g.lineWidth = 1.2;
    g.stroke();
  }

  private toneOf(c: Tone | "muted" | "ink" | undefined): RGB {
    return c === undefined || c === "muted" ? this.theme.muted : c === "ink" ? this.theme.ink : this.theme.tone[c];
  }

  line(l: LiveLine) {
    if (l.a1 < 0.02 || l.pts.length < 2) return;
    const { g, cam } = this, c = this.toneOf(l.c), pts = l.pts.map((p) => cam.project(...p));
    g.save();
    g.globalAlpha = l.a1;
    g.lineCap = "round";
    g.lineJoin = "round";
    this.trace(g, pts, !!l.closed);
    if (l.fill) {
      g.fillStyle = css(c, 0.14);
      g.fill();
    }
    if (l.dash) g.setLineDash([6, 6]);
    else {
      g.strokeStyle = css(this.theme.bg, 0.75);
      g.lineWidth = (l.w ?? 3) + 3;
      g.stroke();
    }
    g.strokeStyle = css(c);
    g.lineWidth = l.w ?? 3;
    g.stroke();
    g.setLineDash([]);
    if (l.arrow) this.head(pts[pts.length - 2]!, pts[pts.length - 1]!, (l.w ?? 3) + 5, c, c);
    g.restore();
  }

  // Labels --------------------------------------------------------------------------------

  stem(A: Vec2, B: Vec2, tone: Tone, alpha: number) {
    const g = this.g;
    g.globalAlpha = alpha;
    g.strokeStyle = g.fillStyle = css(this.theme.tone[tone]);
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(A[0], A[1]);
    g.lineTo(B[0], B[1]);
    g.stroke();
    g.beginPath();
    g.arc(A[0], A[1], 3.2, 0, 7);
    g.fill();
    g.globalAlpha = 1;
  }

  pill(at: Vec2, w: number, h: number, text: string, tone: Tone, alpha: number) {
    const { g, theme: t } = this, [x, y] = at;
    g.save();
    g.globalAlpha = alpha;
    // A soft edge below the pill; a real blur here would cost more than the pill itself.
    g.fillStyle = css(t.shadow, t.shadowAlpha * 0.35);
    g.beginPath();
    g.roundRect(x - w / 2 - 0.5, y - h / 2 + 2.5, w + 1, h, 8.5);
    g.fill();
    g.fillStyle = css(t.tone[tone]);
    g.beginPath();
    g.roundRect(x - w / 2, y - h / 2, w, h, 8.5);
    g.fill();
    g.fillStyle = css(t.onTone);
    g.font = `700 ${PIN_PX}px ${MONO_FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, x, y + 0.8);
    g.restore();
  }

  tag(tag: LiveTag, p: Placed, at: Vec2, alpha: number) {
    const { g, theme: t } = this;
    g.save();
    g.globalAlpha = alpha;
    if (tag.chip) {
      g.fillStyle = css(t.pill, 0.92);
      g.beginPath();
      g.roundRect(at[0] - p.w / 2, at[1] - p.h / 2, p.w, p.h, 6);
      g.fill();
    }
    g.font = `${tag.bold ? 700 : 600} ${tag.size ?? TAG_PX}px ${/^[\d\s.,:|∞+−-]+$/.test(tag.t) ? MONO_FONT : SANS_FONT}`;
    g.textBaseline = "middle";
    const left = tag.side === "start" || tag.side === "over" || tag.side === "under", x = left ? at[0] - p.w / 2 : at[0], rows = tag.t.split("\n"), step = (tag.size ?? TAG_PX) * 1.25;
    g.textAlign = left ? "left" : "center";
    rows.forEach((text, k) => {
      const y = at[1] + 0.5 + (k - (rows.length - 1) / 2) * step;
      if (tag.loose) {
        g.lineJoin = "round";
        g.lineWidth = 3.5;
        g.strokeStyle = css(t.bg, 0.9);
        g.strokeText(text, x, y);
      }
      g.fillStyle = css(this.toneOf(tag.tone));
      g.fillText(text, x, y);
    });
    g.restore();
  }

  weight(e: LiveEdge, at: Vec2, alpha: number) {
    const { g, theme: t } = this, w = edgeWidth(e.t!), h = EDGE_H;
    g.save();
    g.globalAlpha = alpha * e.a1;
    g.fillStyle = css(t.pill);
    g.strokeStyle = css(t.fam[e.f ?? "slate"][3], e.dim ? 0.35 : 0.8);
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(at[0] - w / 2, at[1] - h / 2, w, h, 6);
    g.fill();
    g.stroke();
    g.fillStyle = css(e.dim ? t.muted : t.ink);
    g.font = `700 ${EDGE_PX}px ${MONO_FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(e.t!, at[0], at[1] + 0.7);
    g.restore();
  }

  /** The scene goes on past this side: fade it out instead of cutting it. */
  fade(spill: readonly boolean[], w: number, h: number) {
    const { g, theme: t } = this, d = 22;
    const side = (x0: number, y0: number, x1: number, y1: number, x: number, y: number, ww: number, hh: number) => {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, css(t.bg, 0.95));
      gr.addColorStop(1, css(t.bg, 0));
      g.fillStyle = gr;
      g.fillRect(x, y, ww, hh);
    };
    if (spill[3]) side(0, 0, d, 0, 0, 0, d, h);
    if (spill[1]) side(w, 0, w - d, 0, w - d, 0, d, h);
    if (spill[0]) side(0, 0, 0, d, 0, 0, w, d);
    if (spill[2]) side(0, h, 0, h - d, 0, h - d, w, d);
  }
}
