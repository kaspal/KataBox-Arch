// A prism: an outline extruded by h. Lit side faces (visible ones only), a gradient top, an
// inner highlight on round tops, a silhouette outline, a contact shadow (radial gradient, no
// blur filters: D4), and the overlays a run needs: a load bar, a badge, a "down" mark, dim.

import { h, num, pts, type Pt, type VNode } from "./vnode";
import { P, SQ, U } from "./projection";
import { gradId, loadColour, shadowId, type Family, type Theme } from "./theme";
import { mix } from "./color";
import { isRound, type Ring } from "./outline";
import { face, FONT_MONO, FONT_SANS } from "./faces";

export interface PrismSpec {
  x: number;
  y: number;
  /** Base height (stacked items sit on a base). */
  z?: number;
  h: number;
  ring: Ring;
  fam: Family;
  icon?: string;
  iconSize?: number;
  label?: string;
  /** A name tag on a post above the top (readable at any shape size; the badge and ✕ sit beside it). */
  tag?: string | null;
  text?: string;
  fs?: number;
  /** A thin outline (crowds, out-of-range cells). */
  thin?: boolean;
  noShadow?: boolean;
  /** Load 0–1: a bar up the front edge, coloured ok / warn / bad. */
  fill?: number | null;
  badge?: string | null;
  badgeCol?: string | null;
  /** Down: a ✕ mark above the top (always with the mark, never colour alone). */
  down?: boolean;
  /** Focus dimming (players): drawn at reduced opacity. */
  dim?: boolean;
  /** A class on the group (styling hooks, hit testing). */
  cls?: string;
  /** Data id on the group. */
  id?: string;
}

/** Visible side faces: the outward normal points towards the viewer (+x+y on the ground). */
export function visibleSides(ring: Ring): boolean[] {
  const n = ring.length;
  let cx = 0,
    cy = 0;
  for (const [u, v] of ring) {
    cx += u;
    cy += v;
  }
  cx /= n;
  cy /= n;
  const vis: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const a = ring[i]!,
      b = ring[(i + 1) % n]!;
    let nx = b[1] - a[1],
      ny = -(b[0] - a[0]);
    const mx = (a[0] + b[0]) / 2 - cx,
      my = (a[1] + b[1]) / 2 - cy;
    if (nx * mx + ny * my < 0) {
      nx = -nx;
      ny = -ny;
    }
    const L = Math.hypot(nx, ny) || 1;
    vis.push(nx / L + ny / L > 0.02);
  }
  return vis;
}

/** How lit a side is (0 = side colour, 1 = base colour), from its normal. */
function litOf(a: Pt, b: Pt, c: Pt): number {
  let nx = b[1] - a[1],
    ny = -(b[0] - a[0]);
  const mx = (a[0] + b[0]) / 2 - c[0],
    my = (a[1] + b[1]) / 2 - c[1];
  if (nx * mx + ny * my < 0) {
    nx = -nx;
    ny = -ny;
  }
  const L = Math.hypot(nx, ny) || 1;
  return Math.max(0, Math.min(1, (-nx / L) * 0.55 + (ny / L) * 0.85 + 0.15));
}

export function badge(t: Theme, [x, y]: readonly [number, number], label: string, col?: string | null, post = true): VNode {
  const w = Math.max(20, label.length * 7.2 + 12);
  const filled = !!col && col !== "#fff";
  return h("g", { class: "stg-badge" }, [
    ...(post ? [h("line", { x1: x, y1: y - 4, x2: x, y2: y - 22, stroke: t.ink, "stroke-width": 1.6 })] : []),
    h("rect", { x: x - w / 2, y: y - 40, width: w, height: 19, rx: 9.5, fill: col || "#fff", stroke: t.ink, "stroke-width": 1.6 }),
    h(
      "text",
      {
        x,
        y: y - 26.5,
        "text-anchor": "middle",
        "font-size": 11,
        "font-weight": 800,
        "font-family": FONT_MONO,
        fill: filled ? "#fff" : "#26231f",
      },
      [],
      label,
    ),
  ]);
}

/** The tag's width (Inter 11 px, approximate advance). */
export const tagWidth = (label: string) => Math.max(28, label.length * 6.6 + 14);

/** A name tag on a post: card fill, ink outline and text (text never sits on the floor alone). */
export function nameTag(t: Theme, [x, y]: readonly [number, number], label: string, beside: VNode[] = []): VNode {
  const w = tagWidth(label);
  // Scaled about the post's foot by the stage's --stg-tag (set after the fit: readable at any zoom).
  const style = `transform-box:view-box;transform-origin:${num(x)}px ${num(y)}px;transform:scale(var(--stg-tag,1))`;
  return h("g", { class: "stg-name", style }, [
    h("line", { x1: x, y1: y - 4, x2: x, y2: y - 22, stroke: t.ink, "stroke-width": 1.6 }),
    h("rect", { x: x - w / 2, y: y - 40, width: w, height: 19, rx: 5, fill: t.card, stroke: t.ink, "stroke-width": 1.6 }),
    h("text", { x, y: y - 26.5, "text-anchor": "middle", "font-size": 11, "font-weight": 600, "font-family": FONT_SANS, fill: t.ink }, [], label),
    ...beside,
  ]);
}

/** Badge or ✕ to the right of a name tag, on the same row (no second post). */
function besideTag(n: VNode, dx: number): VNode {
  return h("g", { transform: `translate(${num(dx)} 0)` }, [n]);
}

export function downMark(t: Theme, [x, y]: readonly [number, number]): VNode {
  return h("g", { class: "stg-down" }, [
    h("circle", { cx: x, cy: y - 34, r: 11, fill: t.pkt.bad, stroke: t.ink, "stroke-width": 2 }),
    h("text", { x, y: y - 29.5, "text-anchor": "middle", "font-size": 13, "font-weight": 900, fill: "#fff" }, [], "✕"),
  ]);
}

export function prism(t: Theme, o: PrismSpec): VNode {
  const ring = o.ring,
    z = o.z ?? 0,
    hh = o.h,
    n = ring.length;
  const [, fb, fd] = t.fam[o.fam];
  const B = ring.map(([u, v]) => P(o.x + u, o.y + v, z));
  const T = ring.map(([u, v]) => P(o.x + u, o.y + v, z + hh));
  const kids: VNode[] = [];
  const sw = o.thin ? 1.3 : 2;

  if (!o.noShadow) {
    const [sx, sy] = P(o.x + 0.25, o.y + 0.25, 0);
    const rx = Math.max(...ring.map((p) => Math.abs(p[0]))) * SQ * U * 1.5;
    kids.push(h("ellipse", { cx: sx, cy: sy, rx, ry: rx * 0.55, fill: `url(#${shadowId(t)})` }));
  }

  let cx = 0,
    cy = 0;
  for (const [u, v] of ring) {
    cx += u;
    cy += v;
  }
  const c: Pt = [cx / n, cy / n];
  const vis = visibleSides(ring);
  for (let i = 0; i < n; i++) {
    if (!vis[i]) continue;
    const j = (i + 1) % n;
    const col = mix(fd, fb, litOf(ring[i]!, ring[j]!, c));
    kids.push(
      h("polygon", {
        points: pts([B[i]!, B[j]!, T[j]!, T[i]!]),
        fill: col,
        stroke: col,
        "stroke-width": 0.8,
        "stroke-linejoin": "round",
      }),
    );
  }

  // Silhouette: the bottom edge along the visible run, then up the two ends.
  let s = -1;
  for (let i = 0; i < n; i++)
    if (vis[i] && !vis[(i - 1 + n) % n]) {
      s = i;
      break;
    }
  if (s >= 0) {
    let d = "M" + B[s]!.map(num).join(",");
    let i = s;
    while (vis[i % n]) {
      i++;
      d += " L" + B[i % n]!.map(num).join(",");
      if (i - s > n) break;
    }
    d += " L" + T[i % n]!.map(num).join(",") + " M" + B[s]!.map(num).join(",") + " L" + T[s]!.map(num).join(",");
    kids.push(h("path", { d, fill: "none", stroke: t.ink, "stroke-width": sw, "stroke-linejoin": "round", "stroke-linecap": "round" }));
  }

  kids.push(h("polygon", { points: pts(T), fill: `url(#${gradId(t, o.fam)})`, stroke: t.ink, "stroke-width": sw, "stroke-linejoin": "round" }));
  if (!o.thin && isRound(ring)) {
    const inner = ring.map(([u, v]) => P(o.x + u * 0.8, o.y + v * 0.8, z + hh));
    kids.push(h("polygon", { points: pts(inner), fill: "none", stroke: t.hi, "stroke-width": 1.4 }));
  }

  if (o.fill != null) {
    const f = Math.max(0, Math.min(1, o.fill));
    const k = isRound(ring) ? Math.round(n * 0.62) % n : 1;
    const a = ring[k]!;
    const p0 = P(o.x + a[0] * 1.02, o.y + a[1] * 1.02, z + 0.15);
    const p1 = P(o.x + a[0] * 1.02, o.y + a[1] * 1.02, z + 0.15 + (hh - 0.3) * f);
    kids.push(
      h("line", { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], stroke: loadColour(t, f), "stroke-width": 6, "stroke-linecap": "round", class: "stg-load" }),
    );
  }

  const fg = face(o.x, o.y, z + hh, { icon: o.icon, iconSize: o.iconSize, label: o.label, text: o.text, fs: o.fs, colour: t.text });
  if (fg) kids.push(fg);

  const top = P(o.x, o.y, z + hh);
  if (o.tag) {
    // The badge and the ✕ ride in the tag's group, so they scale with it.
    const beside: VNode[] = [];
    let dx = tagWidth(o.tag) / 2 + 4;
    if (o.badge) {
      const bw = Math.max(20, o.badge.length * 7.2 + 12);
      beside.push(besideTag(badge(t, top, o.badge, o.badgeCol, false), dx + bw / 2));
      dx += bw + 4;
    }
    if (o.down) beside.push(besideTag(downMark(t, [top[0], top[1] + 3.5]), dx + 11));
    kids.push(nameTag(t, top, o.tag, beside));
  } else {
    if (o.badge) kids.push(badge(t, top, o.badge, o.badgeCol));
    if (o.down) kids.push(downMark(t, top));
  }

  const attrs: Record<string, string | number> = {};
  if (o.cls) attrs.class = o.cls;
  if (o.id) attrs["data-id"] = o.id;
  if (o.dim) attrs.opacity = 0.35;
  return h("g", attrs, kids);
}
