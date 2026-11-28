// A tiny SVG display list. The core only builds data (VNode trees), so geometry is pure,
// testable without a DOM (snapshots) and renderable to a DOM, to a string (export) or by a
// framework. Nothing here knows about React.

export type AttrValue = string | number;
export type Attrs = Record<string, AttrValue>;

export interface VNode {
  tag: string;
  attrs: Attrs;
  children: VNode[];
  /** Text content (for <text>, <title>, <style>); escaped when serialised. */
  text?: string;
}

export function h(tag: string, attrs: Attrs = {}, children: VNode[] = [], text?: string): VNode {
  const n: VNode = { tag, attrs, children };
  if (text != null) n.text = text;
  return n;
}

/** A group: `<g>` with attributes. */
export const g = (attrs: Attrs, children: VNode[]): VNode => h("g", attrs, children);

/** Numbers are written with at most 2 decimals: smaller output, stable snapshots. */
export function num(v: number): string {
  if (Number.isInteger(v)) return String(v);
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
}

export type Pt = readonly [number, number];

/** `x,y x,y …` for polygon/polyline points. */
export const pts = (p: readonly Pt[]): string => p.map(([x, y]) => `${num(x)},${num(y)}`).join(" ");

/** `M x,y L x,y …` for an open path. */
export const pathOf = (p: readonly Pt[]): string =>
  p.length === 0 ? "" : "M" + p.map(([x, y]) => `${num(x)},${num(y)}`).join(" L");

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ESC[c] ?? c);

function attrString(a: Attrs): string {
  let out = "";
  for (const k of Object.keys(a)) {
    const v = a[k];
    if (v === undefined) continue;
    out += ` ${k}="${esc(typeof v === "number" ? num(v) : v)}"`;
  }
  return out;
}

/** Serialise to SVG markup (export, snapshots, server-side). */
export function toSvgString(n: VNode): string {
  const inner = (n.text != null ? esc(n.text) : "") + n.children.map(toSvgString).join("");
  return inner === "" ? `<${n.tag}${attrString(n.attrs)}/>` : `<${n.tag}${attrString(n.attrs)}>${inner}</${n.tag}>`;
}

export const SVG_NS = "http://www.w3.org/2000/svg";

/** Build real DOM nodes (in the SVG namespace). */
export function toDom(n: VNode, doc: Document = document): SVGElement {
  const e = doc.createElementNS(SVG_NS, n.tag) as SVGElement;
  for (const k of Object.keys(n.attrs)) {
    const v = n.attrs[k];
    if (v !== undefined) e.setAttribute(k, typeof v === "number" ? num(v) : v);
  }
  if (n.text != null) e.textContent = n.text;
  for (const c of n.children) e.appendChild(toDom(c, doc));
  return e;
}

/** Replace a parent's children with the display list (one DOM write per step). */
export function mount(parent: Element, nodes: VNode[], doc: Document = parent.ownerDocument): void {
  const frag = doc.createDocumentFragment();
  for (const n of nodes) frag.appendChild(toDom(n, doc));
  parent.replaceChildren(frag);
}

/** Count nodes (a cheap budget check in tests and the benchmark). */
export function countNodes(n: VNode): number {
  return 1 + n.children.reduce((s, c) => s + countNodes(c), 0);
}
