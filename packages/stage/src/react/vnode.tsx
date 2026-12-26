// VNode → React elements: draw stage primitives (cells, tiles, edges, nodes) inside an app's
// own React SVG, so they stay ordinary keyed React elements (layout animation, transitions)
// instead of a separately mounted display list. Attribute names become React's (camelCase,
// `className`); `data-*` and `aria-*` stay as they are.

import { createElement, type CSSProperties, type Key, type ReactElement, type ReactNode } from "react";
import type { VNode } from "../core/vnode";

export interface ToReactOpts {
  /** The root element's React key. */
  key?: Key;
  /** Extra children appended to the root element (a label drawn by the app). */
  children?: ReactNode;
  /**
   * Move `fill` and `stroke` from attributes into `style` (so CSS transitions animate colour
   * changes and `var(--token)` colours resolve as CSS).
   */
  paintAsStyle?: boolean;
  /** Merged into the style of every element that paints (e.g. `{ transition }`). */
  style?: CSSProperties;
}

const PAINT = new Set(["fill", "stroke"]);

/** `stroke-width` → `strokeWidth`; `class` → `className`; data-/aria- unchanged. */
export function reactAttr(name: string): string {
  if (name === "class") return "className";
  if (name.startsWith("data-") || name.startsWith("aria-")) return name;
  return name.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase());
}

function convert(n: VNode, o: ToReactOpts, key: Key | undefined, extra: ReactNode): ReactElement {
  const props: Record<string, unknown> = {};
  const style: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(n.attrs)) {
    if (v === undefined) continue;
    if (o.paintAsStyle && PAINT.has(k)) style[k] = v;
    else props[reactAttr(k)] = v;
  }
  const paints = Object.keys(style).length > 0 || "fill" in n.attrs || "stroke" in n.attrs;
  if (paints && o.style) Object.assign(style, o.style);
  if (Object.keys(style).length) props.style = style;
  if (key !== undefined) props.key = key;
  const kids: ReactNode[] = n.children.map((c, i) => convert(c, o, i, null));
  if (n.text != null) kids.unshift(n.text);
  if (extra != null) kids.push(extra);
  return createElement(n.tag, props, ...kids);
}

/** The VNode tree as React elements. */
export function toReact(n: VNode, o: ToReactOpts = {}): ReactElement {
  return convert(n, o, o.key, o.children ?? null);
}

/** `<VNodeView node={…} />`: a VNode tree inside a React SVG. */
export function VNodeView({ node, ...o }: { node: VNode } & Omit<ToReactOpts, "key">): ReactElement {
  return toReact(node, o);
}
