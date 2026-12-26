// How each kind looks: its colour family and its body. The glyph on top comes from
// `solve/glyphs.ts` (handed in by FlowView); sizes are in floor units (one unit is 40 px in 2D).
import type { Family } from "@katabox/stage/canvas";

export type Body = "box" | "plate" | "disc" | "tray" | "track" | "low" | "round" | "steps" | "slot";

export const KINDS: Record<string, readonly [Family, Body]> = {
  client: ["slab", "plate"],
  dns: ["orange", "low"],
  cdn: ["orange", "round"],
  waf: ["orange", "low"],
  lb: ["orange", "low"],
  gateway: ["orange", "low"],
  ratelimit: ["orange", "round"],
  ws: ["orange", "low"],
  idp: ["orange", "low"],
  external: ["sand", "box"],
  app: ["blue", "box"],
  micro: ["blue", "box"],
  worker: ["blue", "box"],
  serverless: ["blue", "box"],
  autoscale: ["sand", "box"],
  infer: ["blue", "box"],
  batch: ["blue", "box"],
  media: ["blue", "box"],
  sql: ["violet", "disc"],
  nosql: ["violet", "disc"],
  cache: ["yellow", "low"],
  object: ["violet", "round"],
  search: ["violet", "disc"],
  vector: ["violet", "disc"],
  warehouse: ["violet", "steps"],
  lakehouse: ["violet", "steps"],
  tsdb: ["violet", "disc"],
  dbproxy: ["violet", "box"],
  graph: ["violet", "disc"],
  coord: ["violet", "disc"],
  queue: ["green", "tray"],
  stream: ["green", "track"],
  pubsub: ["green", "round"],
  dlq: ["red", "tray"],
  scheduler: ["green", "box"],
  streamproc: ["green", "box"],
  mqtt: ["green", "round"],
  connector: ["green", "box"],
  metrics: ["sand", "box"],
  logs: ["sand", "box"],
  tracing: ["sand", "box"],
  config: ["sand", "box"],
};

/** A kind drawn in another way, as lessons need it: smaller, with another drawing on top (a phone,
 * a lock), in a colour of the story, or a tray long enough for its letters. */
export type Variant = { base: string; size: number; glyph: string; tone: Family | null; /** Letters a tray must hold. */ room: number };
const variants = new Map<string, Variant>();
/** The name to draw such a part by: use it as the part's `kind`. */
export function variant(base: string, o: { size?: number; glyph?: string; tone?: Family; room?: number }): string {
  const v: Variant = { base, size: o.size ?? 1, glyph: o.glyph ?? "", tone: o.tone ?? null, room: o.room ?? 0 };
  if (v.size === 1 && !v.glyph && !v.tone && !v.room) return base;
  const key = [base, v.size, v.glyph, v.tone ?? "", v.room].join("~");
  variants.set(key, v);
  return key;
}
export const variantOf = (kind: string): Variant | undefined => variants.get(kind);
/** The registry's kind behind a drawing. */
export const baseOf = (kind: string) => variants.get(kind)?.base ?? kind;
/** People stand on it (a client drawn as a phone is a thing, not a crowd). */
export const isCrowd = (kind: string) => baseOf(kind) === "client" && !variants.get(kind)?.glyph;
/** The empty place of a design to finish. */
export const SLOT = "slot";

export const lookOf = (kind: string): readonly [Family, Body] => {
  const v = variants.get(kind), own = KINDS[v?.base ?? kind] ?? (baseOf(kind) === SLOT ? (["slab", "slot"] as const) : (["sand", "box"] as const));
  if (!v) return own;
  return [v.tone ?? own[0], v.base === "client" && v.glyph ? "low" : own[1]];
};

/** One solid of a body, relative to the part's centre. */
export type Block = { dx: number; dy: number; z: number; w: number; d: number; h: number; r: number; shadow: boolean };

const block = (w: number, d: number, h: number, r: number, z = 0, shadow = true): Block => ({ dx: 0, dy: 0, z, w, d, h, r, shadow });

const shapes = new Map<string, Block[]>();
/** The solids a part is made of, bottom to top. */
export function blocksOf(kind: string, dead: boolean): readonly Block[] {
  const key = kind + (dead ? "-" : "");
  let out = shapes.get(key);
  if (!out) {
    const v = variants.get(kind), body = lookOf(kind)[1], s = v?.size ?? 1, more = body === "tray" ? Math.max(0, (v?.room ?? 0) - 5) * LETTERS : body === "track" ? Math.max(0, Math.ceil((v?.room ?? 0) / 2) - 4) * LETTERS : 0;
    out = bodyOf(body, dead).map((b) => (s === 1 && !more ? b : { ...b, dx: b.dx * s, dy: b.dy * s, w: (b.w + more) * s, d: b.d * s, r: b.r * s, z: b.z * tall(s), h: b.h * tall(s) }));
    shapes.set(key, out);
  }
  return out;
}
/** Units between two letters on a tray. */
export const LETTERS = 0.34;
/** A small part keeps some of its height, or it would look like a tile. */
const tall = (s: number) => (1 + s) / 2;

/** One body. A dead part sinks: flat, no light. */
function bodyOf(body: Body, dead: boolean): Block[] {
  switch (body) {
    case "slot":
      return [block(1.7, 1.7, 0.02, 0.34)];
    case "plate":
      return [block(2, 2, 0.16, 0.36)];
    case "disc": {
      const h = dead ? 0.18 : 0.32;
      return [0, 1, 2].map((k) => block(1.55, 1.55, h, 0.775, k * (h + 0.04), k === 0));
    }
    case "tray":
      return [block(2.5, 1.15, dead ? 0.2 : 0.34, 0.3)];
    case "track":
      return [block(2.5, 1.7, dead ? 0.2 : 0.34, 0.3)];
    case "low":
      return [block(1.6, 1.6, dead ? 0.2 : 0.46, 0.34)];
    case "round":
      return [block(1.65, 1.65, dead ? 0.2 : 0.46, 0.825)];
    case "steps":
      return [block(1.9, 1.9, dead ? 0.2 : 0.4, 0.26), block(1.5, 1.5, dead ? 0.16 : 0.34, 0.22, dead ? 0.24 : 0.44, false)];
    case "box":
      return [block(1.55, 1.55, dead ? 0.22 : 0.7, 0.3)];
  }
}

export type Size = { w: number; d: number; h: number; r: number };
const sizes = new Map<string, Size>();
/** The outer size of a body: its footprint and its top. */
export function sizeOf(kind: string, dead = false): Size {
  const key = kind + (dead ? "-" : "");
  let s = sizes.get(key);
  if (!s) {
    const b = blocksOf(kind, dead);
    s = { w: Math.max(...b.map((x) => x.w)), d: Math.max(...b.map((x) => x.d)), h: Math.max(...b.map((x) => x.z + x.h)), r: b[0]!.r };
    sizes.set(key, s);
  }
  return s;
}

/** Copies drawn behind the first one. */
export const MAX_DRAWN = 4;
export const drawnCopies = (n: number | undefined) => Math.max(1, Math.min(MAX_DRAWN, Math.round(n ?? 1)));
