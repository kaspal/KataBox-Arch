import { describe, expect, it } from "vitest";
import { P, S2, UV, isoOfLayout, faceMatrix } from "./projection";
import { SHAPES, isConvex, ngon, rect, rounded } from "./outline";
import { depthKey, depthSort } from "./depth";
import { prism, visibleSides } from "./prism";
import { PAPER, INK, BLUEPRINT, THEMES, FAMILIES, gradId, shadowId, loadColour } from "./theme";
import { contrast, mix } from "./color";
import { toSvgString, countNodes, num } from "./vnode";
import { Scene, cachedPrism, clearGeometryCache, geometryCacheStats, layersOf } from "./scene";
import { defs } from "./defs";
import { gridRoute, isoWire, line2 } from "./wires";
import { KIND_LOOK, ringFor } from "./catalog";
import { ICONS, KIND_ICONS, DATA_ICONS, UI_ICONS, iconBounds } from "../icons";

const r2 = (p: readonly number[]) => p.map((v) => Math.round(v * 100) / 100);

describe("projection", () => {
  it("projects the ground origin to the screen origin and lifts z straight up", () => {
    expect(P(0, 0)).toEqual([0, 0]);
    expect(r2(P(1, 0))).toEqual([25.98, 15]);
    expect(r2(P(0, 1))).toEqual([-25.98, 15]);
    expect(P(2, 3, 1)[0]).toBeCloseTo(P(2, 3, 0)[0]);
    expect(P(2, 3, 1)[1]).toBeCloseTo(P(2, 3, 0)[1] - 30);
  });

  it("keeps a layout point's screen position when the view flips (2D ⇄ Iso, within 0.1%)", () => {
    for (const [u, v] of [
      [0, 0],
      [-13, 0],
      [6, -3.5],
      [11, 4],
      [100, 50],
    ] as const) {
      const flat = S2(u, v),
        iso = isoOfLayout(u, v);
      expect(Math.abs(flat[0] - iso[0])).toBeLessThanOrEqual(Math.abs(u) * 0.03 + 1e-9);
      expect(iso[1]).toBeCloseTo(flat[1], 9);
    }
    expect(UV(2, 0)).toEqual([1, -1]);
  });

  it("writes a face matrix with three-decimal precision", () => {
    expect(faceMatrix(0, 0, 1)).toBe("matrix(25.981,15,-25.981,15,0,-30)");
  });
});

describe("outlines", () => {
  it("rounds every corner into seg + 1 points and stays convex", () => {
    const hex = SHAPES.hex(1);
    expect(hex).toHaveLength(6 * 6);
    expect(isConvex(hex)).toBe(true);
    expect(SHAPES.cube(1.5)).toHaveLength(4 * 4);
    expect(SHAPES.cyl(0.9)).toHaveLength(28);
    expect(isConvex(SHAPES.slab(2, 1.3))).toBe(true);
  });

  it("clamps the corner radius to half of each edge", () => {
    const r = rounded(rect(1, 1), 5, 1);
    for (const [x, y] of r) {
      expect(Math.abs(x)).toBeLessThanOrEqual(0.5 + 1e-9);
      expect(Math.abs(y)).toBeLessThanOrEqual(0.5 + 1e-9);
    }
  });

  it("refuses a concave polygon", () => {
    expect(() =>
      SHAPES.poly([
        [0, 0],
        [2, 0],
        [1, 0.3],
        [2, 2],
        [0, 2],
      ]),
    ).toThrow(/convex/);
    expect(SHAPES.poly(ngon(5, 1), 0.1).length).toBe(5 * 6);
  });

  it("snapshots the shape grammar outlines", () => {
    const s = (ring: readonly (readonly [number, number])[]) => ring.map(([x, y]) => `${num(x)},${num(y)}`).join(" ");
    expect(s(SHAPES.cube(1))).toMatchSnapshot();
    expect(s(SHAPES.slab(2, 1.3))).toMatchSnapshot();
  });
});

describe("prism", () => {
  it("draws only the sides that face the viewer", () => {
    const vis = visibleSides(rect(2, 2));
    // rect corners: (-1,-1)(1,-1)(1,1)(-1,1): the +x and +y sides face the viewer.
    expect(vis).toEqual([false, true, true, false]);
  });

  it("snapshots a hex service with a label, a load bar and a badge", () => {
    clearGeometryCache();
    const v = prism(PAPER, { x: 0, y: 0, ring: SHAPES.hex(1.2), h: 1.2, fam: "blue", icon: "app", label: "Feed API", fill: 0.9, badge: "90%", badgeCol: PAPER.pkt.bad });
    expect(toSvgString(v)).toMatchSnapshot();
  });

  it("marks a down card with a ✕ and a dimmed one with opacity, never colour alone", () => {
    const v = toSvgString(prism(INK, { x: 1, y: 1, ring: SHAPES.cyl(0.9), h: 1.4, fam: "violet", down: true, dim: true }));
    expect(v).toContain("✕");
    expect(v).toContain('opacity="0.35"');
    expect(v).toContain(`url(#${gradId(INK, "violet")})`);
  });

  it("puts a name tag on a post, with the badge and the ✕ beside it on one row (no second post)", () => {
    const v = toSvgString(prism(PAPER, { x: 0, y: 0, ring: SHAPES.hex(1), h: 1, fam: "blue", icon: "app", tag: "App Server", badge: "96%", badgeCol: PAPER.pkt.bad, down: false }));
    expect(v).toContain('class="stg-name"');
    expect(v).toContain(">App Server</text>");
    expect(v).toContain("Inter");
    expect(v.match(/<line /g)?.length).toBe(1 + (v.includes("stg-load") ? 1 : 0));
    expect(v).toMatch(/translate\(\d+(\.\d+)? 0\)/);
    const d = toSvgString(prism(INK, { x: 0, y: 0, ring: SHAPES.cube(1), h: 1, fam: "sand", tag: "db", down: true }));
    expect(d).toContain("✕");
    expect(d).toContain(`stroke="${INK.ink}"`);
  });

  it("caches geometry per spec and theme", () => {
    clearGeometryCache();
    const spec = { x: 0, y: 0, ring: SHAPES.cube(1), h: 1, fam: "yellow" as const };
    const a = cachedPrism(PAPER, spec);
    const b = cachedPrism(PAPER, { ...spec });
    const c = cachedPrism(BLUEPRINT, spec);
    expect(b).toBe(a);
    expect(c).not.toBe(a);
    expect(geometryCacheStats()).toMatchObject({ size: 2, hits: 1, misses: 2 });
  });
});

describe("depth", () => {
  it("draws back to front, and stacked items after every ground item", () => {
    const items = [
      { id: "front", x: 3, y: 3 },
      { id: "stacked", x: -5, y: -5, z: 0.4 },
      { id: "back", x: -2, y: 0 },
      { id: "mid-a", x: 0, y: 1 },
      { id: "mid-b", x: 1, y: 0 },
    ];
    expect(depthSort(items).map((o) => o.id)).toEqual(["back", "mid-a", "mid-b", "front", "stacked"]);
    expect(depthKey({ x: 1, y: 2 })).toBe(3);
  });

  it("orders a scene's bodies by depth and snapshots the layers", () => {
    clearGeometryCache();
    const sc = new Scene(PAPER);
    sc.floor({ x0: -3, x1: 3, y0: -2, y1: 2 });
    sc.prism({ x: 2, y: 0, ring: SHAPES.cyl(0.9), h: 1.4, fam: "violet", icon: "sql", label: "db" });
    sc.prism({ x: -2, y: 0, ring: SHAPES.hex(1), h: 1, fam: "blue", icon: "app", label: "api" });
    sc.wire([-2, 0], [2, 0]);
    expect(sc.order().map((o) => o.label)).toEqual(["api", "db"]);
    const svg = layersOf(sc.build()).map(toSvgString).join("\n");
    expect(svg).toMatchSnapshot();
  });
});

describe("wires", () => {
  it("routes x first by default, y first on request, and trims at both ends", () => {
    expect(gridRoute([0, 0], [4, 3], { ra: 1, rb: 1 })).toEqual([
      [1, 0],
      [4, 0],
      [4, 2],
    ]);
    expect(gridRoute([0, 0], [4, 3], { ra: 1, rb: 1, yFirst: true })).toEqual([
      [0, 1],
      [0, 3],
      [3, 3],
    ]);
    expect(gridRoute([0, 0], [4, 0], { ra: 1, rb: 1 })).toHaveLength(2);
  });

  it("returns the screen path packets ride, with a chevron near the end", () => {
    const w = isoWire(PAPER, [0, 0], [4, 3]);
    expect(w.path).toHaveLength(3);
    expect(w.nodes).toHaveLength(3);
    const l = line2(PAPER, [0, 0], [100, 0], { ra: 10, rb: 10, arrow: true });
    expect(l.path).toEqual([
      [10, 0],
      [90, 0],
    ]);
  });
});

describe("themes", () => {
  it("suffixes gradient and shadow ids per theme (two themes on a page never share one)", () => {
    const ids = new Set<string>();
    for (const t of Object.values(THEMES)) {
      const s = toSvgString(defs(t));
      for (const f of FAMILIES) {
        expect(s).toContain(`id="${gradId(t, f)}"`);
        ids.add(gradId(t, f));
      }
      ids.add(shadowId(t));
    }
    expect(ids.size).toBe(3 * (FAMILIES.length + 1));
  });

  it("outlines stand out from the floor (≥ 3:1, WCAG 1.4.11): the ink carries every shape", () => {
    for (const t of Object.values(THEMES)) expect(contrast(t.ink, t.floor), `${t.id} ink`).toBeGreaterThanOrEqual(3);
  });

  it("text on top faces is readable on every family's top colour (≥ 4.5:1)", () => {
    for (const t of Object.values(THEMES))
      for (const f of FAMILIES) {
        // Both ends of the top gradient.
        expect(contrast(t.text, t.fam[f][0]), `${t.id} ${f} top`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t.text, mix(t.fam[f][0], t.fam[f][1], 0.55)), `${t.id} ${f} end`).toBeGreaterThanOrEqual(4.5);
      }
  });

  it("colours load as ok, warn and bad", () => {
    expect(loadColour(PAPER, 0.3)).toBe(PAPER.pkt.res);
    expect(loadColour(PAPER, 0.7)).toBe(PAPER.warn);
    expect(loadColour(PAPER, 0.9)).toBe(PAPER.pkt.bad);
  });
});

describe("icons and catalogue", () => {
  it("has an original icon for each of the 42 Arch kinds, plus data structures and UI (~60)", () => {
    expect(Object.keys(KIND_ICONS)).toHaveLength(42);
    const total = Object.keys(KIND_ICONS).length + Object.keys(DATA_ICONS).length + Object.keys(UI_ICONS).length;
    expect(total).toBeGreaterThanOrEqual(60);
    expect(Object.keys(ICONS)).toHaveLength(total);
  });

  it("keeps every icon inside the 24-unit grid", () => {
    for (const [name, d] of Object.entries(ICONS)) {
      const b = iconBounds(d);
      expect(b.min, name).toBeGreaterThanOrEqual(0);
      expect(b.max, name).toBeLessThanOrEqual(24);
      expect(d.startsWith("M"), name).toBe(true);
    }
  });

  it("gives every kind a look whose icon exists and whose outline builds", () => {
    for (const [kind, look] of Object.entries(KIND_LOOK)) {
      expect(ICONS[look.icon], kind).toBeDefined();
      expect(ringFor(look).length, kind).toBeGreaterThan(3);
    }
    expect(Object.keys(KIND_LOOK)).toEqual(Object.keys(KIND_ICONS));
  });

  it("keeps a whole scene small (node budget)", () => {
    const sc = new Scene(PAPER);
    for (let i = 0; i < 60; i++) sc.prism({ x: i % 10, y: Math.floor(i / 10), ring: SHAPES.hex(0.4), h: 0.6, fam: "blue" });
    const n = layersOf(sc.build()).reduce((s, l) => s + countNodes(l), 0);
    expect(n).toBeLessThan(60 * 30);
  });
});

describe("step reuse", () => {
  it("returns the same ring for the same shape call, so geometry is reused across steps", () => {
    expect(SHAPES.hex(1.2)).toBe(SHAPES.hex(1.2));
    expect(Object.isFrozen(SHAPES.cyl(0.9))).toBe(true);
    clearGeometryCache();
    const a = cachedPrism(PAPER, { x: 0, y: 0, ring: SHAPES.hex(1), h: 1, fam: "blue" });
    const b = cachedPrism(PAPER, { x: 0, y: 0, ring: SHAPES.hex(1), h: 1, fam: "blue" });
    expect(b).toBe(a);
    expect(a.keep).toBe(true);
    expect(toSvgString(a)).not.toContain("keep");
  });
});
