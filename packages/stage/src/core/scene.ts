// A scene collects floor, wires, bodies and overlays, depth-sorts the bodies and returns the
// layers as display lists. Prism geometry is cached per (spec, theme): a step change only
// rebuilds what changed (D4: shapes built once per step).

import { g, h, type Pt, type VNode } from "./vnode";
import { P } from "./projection";
import type { Theme } from "./theme";
import { defs } from "./defs";
import { floor, type FloorSpec } from "./floor";
import { prism, type PrismSpec } from "./prism";
import { depthSort } from "./depth";
import { isoWire, type WireOpts, type Wire } from "./wires";
import { floorEdge, type EdgeOpts } from "./edges";
import { SHAPES } from "./outline";
import { FONT_MONO } from "./faces";

const CACHE_LIMIT = 2000;
const cache = new Map<string, VNode>();
let hits = 0,
  misses = 0;

// Rings are keyed by identity (SHAPES calls are cheap to hoist; equal rings built twice just
// miss once): stringifying a 36-point ring on every lookup cost more than the cache saved.
const ringIds = new WeakMap<object, number>();
let nextRing = 1;
function ringId(r: object): number {
  let id = ringIds.get(r);
  if (id == null) ringIds.set(r, (id = nextRing++));
  return id;
}

function keyOf(t: Theme, o: PrismSpec): string {
  const { ring, ...rest } = o;
  return t.id + "|" + ringId(ring) + "|" + JSON.stringify(rest);
}

/** The prism's display list, cached (LRU by insertion; an evicted entry is just rebuilt). */
export function cachedPrism(t: Theme, o: PrismSpec): VNode {
  const k = keyOf(t, o);
  const hit = cache.get(k);
  if (hit) {
    hits++;
    cache.delete(k);
    cache.set(k, hit);
    return hit;
  }
  misses++;
  const v = prism(t, o);
  v.keep = true;
  cache.set(k, v);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return v;
}

// Floors and wires rarely change between steps: cache them too (same LRU bound).
const statics = new Map<string, { nodes: VNode[]; path: Pt[] }>();
function cachedStatic(key: string, make: () => { nodes: VNode[]; path: Pt[] }) {
  let v = statics.get(key);
  if (v) {
    statics.delete(key);
    statics.set(key, v);
    return v;
  }
  v = make();
  for (const n of v.nodes) n.keep = true;
  statics.set(key, v);
  if (statics.size > CACHE_LIMIT) statics.delete(statics.keys().next().value as string);
  return v;
}

export function geometryCacheStats() {
  return { size: cache.size, hits, misses };
}

export function clearGeometryCache() {
  cache.clear();
  statics.clear();
  hits = 0;
  misses = 0;
}

export interface SceneLayers {
  defs: VNode;
  floor: VNode;
  wires: VNode;
  bodies: VNode;
  top: VNode;
}

export class Scene {
  readonly theme: Theme;
  private floors: VNode[] = [];
  private wireNodes: VNode[] = [];
  private edgeNodes: VNode[] = [];
  private items: PrismSpec[] = [];
  private overlays: VNode[] = [];

  constructor(theme: Theme) {
    this.theme = theme;
  }

  floor(spec: FloorSpec): this {
    const t = this.theme;
    this.floors.push(...cachedStatic(`f|${t.id}|${spec.x0}|${spec.x1}|${spec.y0}|${spec.y1}`, () => ({ nodes: [floor(t, spec)], path: [] })).nodes);
    return this;
  }

  /** A grid wire between ground points; returns its screen path for packets. */
  wire(a: Pt, b: Pt, o: WireOpts = {}): Pt[] {
    const t = this.theme;
    const w: Wire = cachedStatic(`w|${t.id}|${a[0]},${a[1]}|${b[0]},${b[1]}|${JSON.stringify(o)}`, () => isoWire(t, a, b, o));
    this.wireNodes.push(...w.nodes);
    return w.path;
  }

  /** A straight floor edge between ground points (node-link scenes), drawn under the bodies
   * and before the grid wires. */
  edge(a: Pt, b: Pt, o: EdgeOpts = {}): this {
    this.edgeNodes.push(...floorEdge(this.theme, a, b, o));
    return this;
  }

  /** Add a prism; returns the screen position of its top centre. */
  prism(o: PrismSpec): [number, number] {
    this.items.push(o);
    return P(o.x, o.y, (o.z ?? 0) + o.h);
  }

  /** Something drawn above every body (labels, tags, crowds' people). */
  overlay(n: VNode): this {
    this.overlays.push(n);
    return this;
  }

  /** A crowd: a thin sand slab with up to 12 people on it (traffic source). */
  crowd(x: number, y: number, n: number): Pt {
    this.prism({ x, y, ring: SHAPES.slab(3.6, 2.8, 0.5), h: 0.22, fam: "sand", thin: true });
    const t = this.theme;
    const cols = [t.pkt.req, t.fam.blue[2], t.fam.yellow[1], t.fam.green[2], t.fam.violet[2]];
    let k = 0;
    const people: VNode[] = [];
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4; i++) {
        if (k >= n) break;
        const [px, py] = P(x - 1.2 + i * 0.8, y - 0.9 + j * 0.85, 0.22);
        const c = cols[k++ % cols.length]!;
        people.push(
          h("rect", { x: px - 4.2, y: py - 17, width: 8.4, height: 14, rx: 4.2, fill: c, stroke: t.ink, "stroke-width": 1.5 }),
          h("circle", { cx: px, cy: py - 21, r: 4.2, fill: "#ffe3c9", stroke: t.ink, "stroke-width": 1.5 }),
        );
      }
    this.overlays.push(g({ class: "stg-crowd" }, people));
    return [x, y];
  }

  /** A pill tag on the floor (e.g. "lo", "mid" pointers). */
  tag(x: number, y: number, label: string, col: string): this {
    const [px, py] = P(x, y, 0);
    const w = Math.max(34, label.length * 8 + 12);
    this.overlays.push(
      g({ class: "stg-tag" }, [
        h("rect", { x: px - w / 2, y: py + 4, width: w, height: 18, rx: 9, fill: col, stroke: this.theme.ink, "stroke-width": 1.6 }),
        h("text", { x: px, y: py + 17, "text-anchor": "middle", "font-size": 11, "font-weight": 800, "font-family": FONT_MONO, fill: "#fff" }, [], label),
      ]),
    );
    return this;
  }

  /** The layers, bodies depth-sorted. */
  build(): SceneLayers {
    const sorted = depthSort(this.items);
    return {
      defs: defs(this.theme),
      floor: g({ class: "stg-floors" }, this.floors),
      // Straight edges first (under the grid wires); no group when there are none, so scenes
      // without edges draw exactly as before.
      wires: g({ class: "stg-wires" }, this.edgeNodes.length ? [g({ class: "stg-edges" }, this.edgeNodes), ...this.wireNodes] : this.wireNodes),
      bodies: g({ class: "stg-bodies" }, sorted.map((o) => cachedPrism(this.theme, o))),
      top: g({ class: "stg-top" }, this.overlays),
    };
  }

  /** The bodies in draw order (for tests). */
  order(): PrismSpec[] {
    return depthSort(this.items);
  }
}

/** All layers in paint order. */
export const layersOf = (l: SceneLayers): VNode[] => [l.defs, l.floor, l.wires, l.bodies, l.top];
