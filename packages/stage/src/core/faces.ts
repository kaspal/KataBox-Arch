// Icons and text on a prism's top face, in perspective. The face group is placed with
// `faceMatrix` (ground units, so sizes here are in ground units too) and rotated −45° so
// text reads along the screen's horizontal.

import { h, type VNode } from "./vnode";
import { faceMatrix } from "./projection";
import { ICONS } from "../icons";

export interface FaceSpec {
  icon?: string;
  /** Icon size in ground units (0.5 by default). */
  iconSize?: number;
  label?: string;
  /** Monospace text (a value: a number in an array cell, a %). */
  text?: string;
  /** Font size in ground units. */
  fs?: number;
  colour: string;
}

export const FONT_SANS = "Inter,system-ui,sans-serif";
export const FONT_MONO = "JetBrains Mono,ui-monospace,monospace";

export function iconPath(name: string, dy: number, colour: string, size: number): VNode {
  const d = ICONS[name];
  if (!d) throw new Error(`unknown icon ${name}`);
  const s = size / 24;
  return h("path", {
    d,
    transform: `rotate(-45) translate(${round(-12 * s)},${round(dy - size / 2)}) scale(${round(s)})`,
    fill: "none",
    stroke: colour,
    "stroke-width": 1.8,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "vector-effect": "non-scaling-stroke",
  });
}

const round = (v: number) => Math.round(v * 10000) / 10000;

/** The top-face group for a prism whose top centre is at ground (x, y, z). */
export function face(x: number, y: number, z: number, f: FaceSpec): VNode | null {
  if (!f.icon && !f.label && f.text == null) return null;
  const children: VNode[] = [];
  if (f.icon) children.push(iconPath(f.icon, f.label ? -0.18 : 0, f.colour, f.iconSize ?? 0.5));
  if (f.label)
    children.push(
      h(
        "text",
        {
          x: 0,
          y: f.icon ? 0.32 : 0.08,
          "text-anchor": "middle",
          "font-size": f.fs ?? 0.27,
          "font-weight": 800,
          "font-family": FONT_SANS,
          fill: f.colour,
          transform: "rotate(-45)",
        },
        [],
        f.label,
      ),
    );
  if (f.text != null)
    children.push(
      h(
        "text",
        {
          x: 0,
          y: 0.09,
          "text-anchor": "middle",
          "font-size": f.fs ?? 0.3,
          "font-weight": 800,
          "font-family": FONT_MONO,
          fill: f.colour,
          transform: "rotate(-45)",
        },
        [],
        f.text,
      ),
    );
  return h("g", { transform: faceMatrix(x, y, z) }, children);
}
