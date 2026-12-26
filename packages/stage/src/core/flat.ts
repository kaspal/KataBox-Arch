// The flat (2D) vocabulary: round nodes, cards and cells with a family fill, a hard drop of
// the side colour below (the "solid" look) and an ink outline. Same theme, same families.

import { h, g, num, type VNode } from "./vnode";
import { gradId, loadColour, type Family, type Theme } from "./theme";
import { badge } from "./prism";
import { ICONS } from "../icons";
import { FONT_MONO, FONT_SANS } from "./faces";

export interface Node2Spec {
  fam?: Family;
  r?: number;
  text?: string | number;
  fs?: number;
  /** Selection / focus ring. */
  ring?: boolean;
  dim?: boolean;
  badge?: string | null;
  badgeCol?: string | null;
}

export function node2(t: Theme, [x, y]: readonly [number, number], o: Node2Spec = {}): VNode {
  const fam = o.fam ?? "sand",
    f = t.fam[fam],
    r = o.r ?? 22;
  const kids: VNode[] = [
    h("circle", { cx: x, cy: y + 5, r, fill: f[2], opacity: o.dim ? 0.4 : 1 }),
    h("circle", { cx: x, cy: y, r, fill: `url(#${gradId(t, fam)})`, stroke: o.ring ? t.pkt.info : t.ink, "stroke-width": o.ring ? 3.4 : 2.2, opacity: o.dim ? 0.5 : 1 }),
    h("ellipse", { cx: x - r * 0.28, cy: y - r * 0.38, rx: r * 0.38, ry: r * 0.2, fill: "#fff", opacity: 0.35 }),
  ];
  if (o.text != null)
    kids.push(
      h("text", { x, y: y + 5.5, "text-anchor": "middle", "font-size": o.fs ?? 15, "font-weight": 800, "font-family": FONT_MONO, fill: t.text }, [], String(o.text)),
    );
  if (o.badge) kids.push(badge(t, [x, y - r + 4], o.badge, o.badgeCol));
  return g({}, kids);
}

export interface CellSpec {
  fam: Family;
  w?: number;
  text?: string | number;
  sub?: string;
  dim?: boolean;
  lift?: number;
}

/** A square cell (array element) with its side drop. */
export function cell2(t: Theme, x: number, y: number, o: CellSpec): VNode {
  const f = t.fam[o.fam],
    w = o.w ?? 50,
    Y = y - (o.lift ?? 0);
  const kids: VNode[] = [
    h("rect", { x, y: Y + 5, width: w, height: w, rx: 12, fill: f[2] }),
    h("rect", { x, y: Y, width: w, height: w, rx: 12, fill: f[1], stroke: t.ink, "stroke-width": 2, opacity: o.dim ? 0.45 : 1 }),
  ];
  if (o.text != null)
    kids.push(
      h("text", { x: x + w / 2, y: Y + w / 2 + 6, "text-anchor": "middle", "font-size": 17, "font-weight": 800, "font-family": FONT_MONO, fill: t.text, opacity: o.dim ? 0.5 : 1 }, [], String(o.text)),
    );
  if (o.sub != null)
    kids.push(h("text", { x: x + w / 2, y: Y + w + 22, "text-anchor": "middle", "font-size": 11, "font-family": FONT_MONO, fill: t.text, opacity: 0.55 }, [], o.sub));
  return g({}, kids);
}

export interface Card2Spec {
  fam: Family;
  icon: string;
  title: string;
  sub?: string;
  w?: number;
  h?: number;
  selected?: boolean;
  /** Load 0–1 during a run: a bar under the text, and a "hot" badge above 85%. */
  load?: number | null;
  ports?: boolean;
  dim?: boolean;
  id?: string;
}

/** A component card in the 2D view (Edit · 2D): icon tile, title, flavour, ports, load. */
export function card2(t: Theme, [x, y]: readonly [number, number], o: Card2Spec): VNode {
  const W = o.w ?? 112,
    H = o.h ?? 56,
    f = t.fam[o.fam];
  const kids: VNode[] = [
    h("rect", { x: x - W / 2, y: y - H / 2 + 5, width: W, height: H, rx: 15, fill: f[2] }),
    h("rect", { x: x - W / 2, y: y - H / 2, width: W, height: H, rx: 15, fill: t.card, stroke: o.selected ? t.pkt.info : t.ink, "stroke-width": o.selected ? 3.2 : 2 }),
  ];
  if (o.selected)
    kids.push(h("rect", { x: x - W / 2 - 6, y: y - H / 2 - 6, width: W + 12, height: H + 12, rx: 19, fill: "none", stroke: t.pkt.info, "stroke-width": 1.5, "stroke-dasharray": "4 4" }));
  kids.push(h("rect", { x: x - W / 2 + 8, y: y - 16, width: 32, height: 32, rx: 10, fill: `url(#${gradId(t, o.fam)})`, stroke: t.ink, "stroke-width": 1.6 }));
  const d = ICONS[o.icon];
  if (d)
    kids.push(
      h("path", {
        d,
        transform: `translate(${x - W / 2 + 12},${y - 12})`,
        fill: "none",
        stroke: t.dark && t.id === "blueprint" ? t.text : "#26231f",
        "stroke-width": 1.8,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }),
    );
  kids.push(h("text", { x: x - W / 2 + 48, y: y - 3, "font-size": 12.5, "font-weight": 800, "font-family": FONT_SANS, fill: t.dark ? "#f3eee4" : t.text }, [], o.title));
  if (o.sub) kids.push(h("text", { x: x - W / 2 + 48, y: y + 12, "font-size": 10, "font-family": FONT_SANS, fill: t.dark ? "#f3eee4" : t.text, opacity: 0.65 }, [], o.sub));
  if (o.load != null) {
    const l = Math.max(0, Math.min(1, o.load));
    kids.push(h("rect", { x: x - W / 2 + 48, y: y + 18, width: 54, height: 5, rx: 2.5, fill: t.grid }));
    kids.push(h("rect", { x: x - W / 2 + 48, y: y + 18, width: 54 * l, height: 5, rx: 2.5, fill: loadColour(t, l), class: "stg-load" }));
    if (l > 0.85) kids.push(badge(t, [x + W / 2 - 14, y - H / 2 + 4], "hot", t.pkt.bad));
  }
  if (o.ports !== false) for (const dx of [-W / 2, W / 2]) kids.push(h("circle", { cx: x + dx, cy: y, r: 4.5, fill: t.card, stroke: t.ink, "stroke-width": 1.8 }));
  const attrs: Record<string, string | number> = { class: "stg-card" };
  if (o.id) attrs["data-id"] = o.id;
  if (o.dim) attrs.opacity = 0.35;
  return g(attrs, kids);
}

export interface Tile2Spec {
  fam: Family;
  w: number;
  h: number;
  /** Corner radius; min(12, shorter side / 4) by default. */
  rx?: number;
  /** The face in the family's base (default) or lighter top shade. */
  shade?: "top" | "base";
  /** Dashed outline (an item being compared). */
  dash?: string;
  /** Faded (ruled out). */
  dim?: boolean;
  /** A heavier outline (the active item). */
  strong?: boolean;
}

/** The drop under a tile: about a tenth of its size, 2–5 px. */
export const tileDrop = (size: number) => Math.max(2, Math.min(5, size * 0.1));

/**
 * A rounded tile of any size at (x, y) (Learn scenes' array cells, bars, frames, nodes): a
 * hard drop in the side shade (a path, so the face stays the tile's only rect), then the face
 * with the ink outline. The `cell2` look with free width, height and radius.
 */
export function tile2(t: Theme, x: number, y: number, o: Tile2Spec): VNode {
  const f = t.fam[o.fam];
  const { w, h: ht } = o;
  const r = o.rx ?? Math.min(12, Math.min(w, ht) / 4);
  const d = tileDrop(Math.min(w, ht));
  const face: Record<string, string | number> = {
    x,
    y,
    width: w,
    height: ht,
    rx: r,
    fill: o.shade === "top" ? f[0] : f[1],
    stroke: t.ink,
    "stroke-width": o.strong ? 2.6 : 1.8,
  };
  if (o.dash) face["stroke-dasharray"] = o.dash;
  const v = ht - 2 * r + d;
  return g({ opacity: o.dim ? 0.45 : 1, "data-tile": o.fam }, [
    h("path", {
      d: `M${num(x)} ${num(y + r)} v${num(v)} a${num(r)} ${num(r)} 0 0 0 ${num(r)} ${num(r)} h${num(w - 2 * r)} a${num(r)} ${num(r)} 0 0 0 ${num(r)} ${num(-r)} v${num(-v)} z`,
      fill: f[2],
      "aria-hidden": "true",
    }),
    h("rect", face),
  ]);
}
