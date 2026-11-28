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
  /** Reused across steps (cached geometry): keep a DOM template to clone. */
  keep?: boolean;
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

// What each DOM element was built from, so the next step can keep it when the display list
// reuses the same (cached) VNode, and patch only what changed.
const mounted = new WeakMap<Element, VNode>();

// DOM templates for display-list nodes that are reused across steps (cached geometry): a
// step that redraws an unchanged shape clones its template instead of building it again.
const templates = new WeakMap<VNode, SVGElement>();

/** Build real DOM nodes (in the SVG namespace), cloning a template when the same VNode was
 * built before (VNodes are immutable once built). */
export function toDom(n: VNode, doc: Document = document): SVGElement {
  const tpl = n.keep ? templates.get(n) : undefined;
  if (tpl && tpl.ownerDocument === doc) {
    const c = tpl.cloneNode(true) as SVGElement;
    mounted.set(c, n);
    return c;
  }
  const e = build(n, doc);
  if (n.keep) templates.set(n, e.cloneNode(true) as SVGElement);
  return e;
}

function build(n: VNode, doc: Document): SVGElement {
  const e = doc.createElementNS(SVG_NS, n.tag) as SVGElement;
  mounted.set(e, n);
  for (const k of Object.keys(n.attrs)) {
    const v = n.attrs[k];
    if (v !== undefined) e.setAttribute(k, typeof v === "number" ? num(v) : v);
  }
  if (n.text != null) e.textContent = n.text;
  for (const c of n.children) e.appendChild(toDom(c, doc));
  return e;
}


function sameShell(a: VNode, b: VNode): boolean {
  return a.tag === b.tag && a.text === b.text;
}

function patchAttrs(e: Element, a: Attrs, b: Attrs) {
  for (const k of Object.keys(a)) if (!(k in b)) e.removeAttribute(k);
  for (const k of Object.keys(b)) {
    const v = b[k]!;
    if (a[k] !== v) e.setAttribute(k, typeof v === "number" ? num(v) : v);
  }
}

function patchChildren(parent: Element, next: readonly VNode[], doc: Document) {
  const live = Array.from(parent.children);
  for (let i = 0; i < next.length; i++) {
    const n = next[i]!;
    const el = live[i];
    const was = el ? mounted.get(el) : undefined;
    if (el && was === n) continue; // the same cached geometry: keep the node as it is
    if (el && was && sameShell(was, n) && !was.keep && !n.keep) {
      patchAttrs(el, was.attrs, n.attrs);
      patchChildren(el, n.children, doc);
      mounted.set(el, n);
      continue;
    }
    const fresh = toDom(n, doc);
    mounted.set(fresh, n);
    if (el) parent.replaceChild(fresh, el);
    else parent.appendChild(fresh);
  }
  for (let i = live.length - 1; i >= next.length; i--) live[i]!.remove();
}

/** Show a display list in a parent element. Elements built from the same VNode as last step
 * are kept; layer groups are patched in place; only changed shapes are rebuilt. */
export function mount(parent: Element, nodes: VNode[], doc: Document = parent.ownerDocument): void {
  patchChildren(parent, nodes, doc);
}

/** Count nodes (a cheap budget check in tests and the benchmark). */
export function countNodes(n: VNode): number {
  return 1 + n.children.reduce((s, c) => s + countNodes(c), 0);
}
