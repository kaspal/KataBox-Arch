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
import { SHAPES } from "./outline";
import { FONT_MONO } from "./faces";

const CACHE_LIMIT = 2000;
const cache = new Map<string, VNode>();
let hits = 0,
  misses = 0;

function keyOf(t: Theme, o: PrismSpec): string {
  // The ring is part of the key by value: two rings with the same points share geometry.
  return t.id + "|" + JSON.stringify(o);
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
  cache.set(k, v);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return v;
}

export function geometryCacheStats() {
  return { size: cache.size, hits, misses };
}

export function clearGeometryCache() {
  cache.clear();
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
  private items: PrismSpec[] = [];
  private overlays: VNode[] = [];

  constructor(theme: Theme) {
    this.theme = theme;
  }

  floor(spec: FloorSpec): this {
    this.floors.push(floor(this.theme, spec));
    return this;
  }

  /** A grid wire between ground points; returns its screen path for packets. */
  wire(a: Pt, b: Pt, o: WireOpts = {}): Pt[] {
    const w: Wire = isoWire(this.theme, a, b, o);
    this.wireNodes.push(...w.nodes);
    return w.path;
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
      wires: g({ class: "stg-wires" }, this.wireNodes),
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
