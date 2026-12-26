// What a part does while it works: people move, messages wait on a tray, a worker's wheel turns,
// lights blink with the load. A dead part does nothing. Everything is a function of the time, so
// a still picture (reduced motion) is simply one moment of it.
import { css, type Family, type RGB } from "@katabox/stage/canvas";
import { blocksOf, lookOf } from "./kinds";
import { clamp, frac, type Pt } from "./math";
import type { Painter } from "./paint";
import type { PartState } from "./types";

export type DecoPart = {
  kind: string;
  /** Where the part's centre is on screen. */
  x: number;
  y: number;
  state: PartState;
  alpha: number;
  dim: boolean;
  /** 0–1 when measured, else null: a calm picture shows no load. */
  load: number | null;
  /** Requests or messages waiting, when measured. */
  queue: number | null;
  empty: boolean;
  /** Something for each part to differ by, so they do not move in step. */
  seed: number;
};

const TAU = Math.PI * 2;
const PERSON = { w: 0.32, d: 0.32, h: 0.34, r: 0.16 }, HEAD = { w: 0.25, d: 0.25, h: 0.2, r: 0.125 };
const CROWD: readonly (readonly [number, number, Family])[] = [[-0.5, -0.5, "orange"], [0.45, -0.45, "blue"], [0, 0.02, "green"], [-0.45, 0.5, "violet"], [0.52, 0.45, "yellow"]];
const LETTER = { w: 0.27, d: 0.72, h: 0.17, r: 0.07 };
const RECORD = { w: 0.27, d: 0.5, h: 0.15, r: 0.07 };
const BOXES = new Set(["app", "micro", "serverless", "batch", "media", "infer", "worker", "streamproc", "connector", "dbproxy"]);

/** How many of the five places on a tray are taken. Each further one stands for many more. */
export const waitingShown = (n: number) => (n <= 0 ? 0 : Math.min(5, 1 + Math.floor(Math.log2(n + 1) / 1.4)));

/** Does this kind's glyph move? Then it is not part of the still picture. */
export const glyphMoves = (kind: string, state: PartState) => state !== "dead" && (kind === "worker" || kind === "scheduler");

export function decorate(p: Painter, d: DecoPart, now: number, still: boolean) {
  const { cam, theme: t } = p, dead = d.state === "dead", body = lookOf(d.kind)[1], blocks = blocksOf(body, dead), last = blocks[blocks.length - 1]!, z = last.z + last.h;
  const time = still ? 1.2 : now + d.seed * 1.7, a = d.alpha, g = p.g;
  const at = (dx: number, dy: number, h: number): Pt => {
    const { c, s, sp, cp, k } = cam;
    return [d.x + (dx * c - dy * s) * k, d.y + ((dx * s + dy * c) * sp - h * cp) * k];
  };
  if (a < 0.03) return;
  const fam: Family = dead || d.empty ? "slab" : d.state === "hot" ? "red" : lookOf(d.kind)[0];
  const face = t.fam[fam][0], line = t.fam[fam][3];
  // Too small to see: the body and its glyph are enough.
  const fine = cam.k > 13;

  if (d.kind === "client") {
    const people = CROWD.map(([x, y, f], i) => ({ x, y, f, i })).sort((m, n) => cam.s * (m.x - n.x) + cam.c * (m.y - n.y));
    for (const { x, y, f, i } of people) {
      const hop = still || dead ? 0 : Math.max(0, Math.sin(time * 2.2 + i * 1.7)) * 0.07;
      p.mini(d.x, d.y, x, y, z + hop, PERSON, dead ? "slab" : f, a, d.dim);
      if (fine) p.mini(d.x, d.y, x, y, z + 0.38 + hop, HEAD, dead ? "slab" : "sand", a, d.dim);
    }
    return;
  }
  if (d.kind === "queue" || d.kind === "dlq") {
    const q = d.queue === null ? 3 : waitingShown(d.queue), move = still || dead || q === 0 || q >= 5 ? 0 : frac(time * 0.7), full = (d.queue ?? 0) > 0 && q >= 5;
    for (let i = 0; i < q; i++)
      p.mini(d.x, d.y, 1.0 - (i - move * 0.98) * 0.34, 0, z, LETTER, dead ? "slab" : full ? "orange" : "sand", a * (i === 0 && move ? clamp((1 - move) * 3) : 1), d.dim);
    return;
  }
  if (d.kind === "stream") {
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < 4; i++) {
        const u = dead || still ? (i + 0.5) / 4 : frac(i / 4 + time * (r ? 0.13 : 0.18));
        p.mini(d.x, d.y, -0.36 + u * 1.42, -0.4 + r * 0.8, z, RECORD, dead ? "slab" : r ? "yellow" : "sand", a * Math.min(1, u * 9, (1 - u) * 9), d.dim);
      }
    return;
  }
  if (dead) return;
  if (d.kind === "worker") p.turning(d.x, d.y, "worker", z, 1.02, face, still ? 0 : time * (0.5 + (d.load ?? 0.25) * 2.4), a);
  if (d.kind === "scheduler") dial(p, at, z, time, p.inkOn(face), a);
  if (!fine || d.dim) return;

  if (BOXES.has(d.kind) && cam.cp > 0.25 && !t.hc) lights(p, at, d, last.d, z, now, still, line);
  const topRing = (r: number, col: RGB, alpha: number) => {
    const pts: Pt[] = [];
    for (let k = 0; k < 26; k++) pts.push(at(Math.cos((k / 26) * TAU) * r, Math.sin((k / 26) * TAU) * r, z));
    p.poly(g, pts);
    g.strokeStyle = css(col, alpha * a);
    g.lineWidth = 1.6;
    g.stroke();
  };
  switch (d.kind) {
    case "metrics":
      for (let i = 0; i < 4; i++) p.mini(d.x, d.y, -0.42 + i * 0.28, 0.5, z, { w: 0.2, d: 0.26, h: Math.round((0.1 + 0.34 * (0.5 + 0.5 * Math.sin(time * 1.7 + i * 1.3))) * 25) / 25, r: 0.05 }, (["blue", "green", "yellow", "orange"] as const)[i]!, a);
      break;
    case "autoscale": {
      const on = still ? 2 : 1 + Math.floor(frac(time / 4.2) * 3);
      for (let i = 0; i < 3; i++) p.mini(d.x, d.y, -0.44 + i * 0.44, 0.42, z, { w: 0.3, d: 0.3, h: i < on ? 0.3 : 0.05, r: 0.07 }, i < on ? "blue" : "slab", a);
      break;
    }
    case "ratelimit": {
      const n = still ? 3 : 1 + Math.floor(frac(time / 2.6) * 4);
      for (let i = 0; i < n; i++) p.mini(d.x, d.y, cam.s < -0.01 ? -0.75 : 0.95, -0.75, i * 0.13, { w: 0.36, d: 0.36, h: 0.11, r: 0.18 }, "yellow", a);
      break;
    }
    case "cdn":
      for (let i = 0; i < 3; i++) {
        const w = (still ? 0 : time * 0.9) + (i * TAU) / 3, [x, y] = at(Math.cos(w) * 1.02, Math.sin(w) * 1.02, z + 0.12);
        p.ball(x, y, Math.max(2, cam.k * 0.075), "ball", "blue", a);
      }
      break;
    case "infer":
      if (!still && cam.cp > 0.3)
        for (let i = 0; i < 4; i++) {
          const u = frac(time * 0.6 + i / 4);
          p.mini(d.x, d.y, -0.36 + i * 0.24, 0.3, z + 0.1 + u * 0.8, { w: 0.13, d: 0.13, h: 0.1, r: 0.03 }, "yellow", a * Math.min(1, u * 5, (1 - u) * 2));
        }
      break;
  }
  if (body === "disc" && !still) {
    const u = frac(time * (0.5 + (d.load ?? 0.1)));
    topRing(0.2 + u * 0.52, line, 0.5 * (1 - u));
  }
}

function dial(p: Painter, at: (x: number, y: number, z: number) => Pt, z: number, time: number, ink: RGB, a: number) {
  const g = p.g, pts: Pt[] = [];
  for (let k = 0; k < 28; k++) pts.push(at(Math.cos((k / 28) * TAU) * 0.52, Math.sin((k / 28) * TAU) * 0.52, z));
  p.poly(g, pts);
  g.strokeStyle = css(ink, a);
  g.lineCap = "round";
  g.lineWidth = Math.max(1.2, p.cam.k * 0.05);
  g.stroke();
  for (const [w, l] of [[time * 1.6, 0.4], [time * 0.14, 0.27]] as const) {
    const A = at(0, 0, z), B = at(Math.cos(w) * l, Math.sin(w) * l, z);
    g.beginPath();
    g.moveTo(A[0], A[1]);
    g.lineTo(B[0], B[1]);
    g.stroke();
  }
}

/** Lights on the front wall: they blink faster the busier the part is. */
function lights(p: Painter, at: (x: number, y: number, z: number) => Pt, d: DecoPart, depth: number, top: number, now: number, still: boolean, line: RGB) {
  const g = p.g, b = d.load ?? 0.18, on = d.state === "hot" || b > 0.85 ? "#ffe0da" : "#eafff0", off = css(line, 0.75);
  g.globalAlpha = d.alpha * clamp((p.cam.cp - 0.25) * 3);
  for (let r = 0; r < 2; r++)
    for (let k = 0; k < 4; k++) {
      const z = top * (0.3 + r * 0.32), u = -0.47 + k * 0.28, i = k + r * 5;
      const lit = still ? i % 2 === 0 : Math.sin(now * (3 + b * 16) + i * 2.4 + d.seed * 9) > 0.55 - b * 1.1;
      p.poly(g, [at(u, depth / 2, z), at(u + 0.13, depth / 2, z), at(u + 0.13, depth / 2, z + 0.075), at(u, depth / 2, z + 0.075)]);
      g.fillStyle = lit ? on : off;
      g.fill();
    }
  g.globalAlpha = 1;
}
