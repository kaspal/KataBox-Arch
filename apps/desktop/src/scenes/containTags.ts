// C0: keep every name tag inside a thumbnail's frame. The stage fits the drawing, then grows the
// tags so they stay readable (--stg-tag, up to 2.4×), so a tag near the top or a side can end up
// outside the fitted box. After each fit, widen the viewBox to hold the grown tags too.

export type Box = { x: number; y: number; width: number; height: number };

/** The smallest box holding `view` and every `tag` with `pad` around the tags; `null` when they already fit. */
export function containBox(view: Box, tags: readonly Box[], pad: number): Box | null {
  let x0 = view.x,
    y0 = view.y,
    x1 = view.x + view.width,
    y1 = view.y + view.height;
  for (const t of tags) {
    x0 = Math.min(x0, t.x - pad);
    y0 = Math.min(y0, t.y - pad);
    x1 = Math.max(x1, t.x + t.width + pad);
    y1 = Math.max(y1, t.y + t.height + pad);
  }
  const eps = 0.5;
  if (x0 >= view.x - eps && y0 >= view.y - eps && x1 <= view.x + view.width + eps && y1 <= view.y + view.height + eps) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

const parse = (v: string | null): Box | null => {
  const n = (v ?? "").trim().split(/[\s,]+/).map(Number);
  return n.length === 4 && n.every(Number.isFinite) ? { x: n[0], y: n[1], width: n[2], height: n[3] } : null;
};

/** A tag's box in the svg's own units (its on-screen box mapped back through the svg's transform). */
function tagBoxes(svg: SVGSVGElement): Box[] {
  const m = svg.getScreenCTM?.();
  if (!m) return [];
  const inv = m.inverse();
  const out: Box[] = [];
  for (const el of svg.querySelectorAll(".stg-name")) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const a = new DOMPoint(r.left, r.top).matrixTransform(inv);
    const b = new DOMPoint(r.right, r.bottom).matrixTransform(inv);
    out.push({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) });
  }
  return out;
}

/** Watch an svg's viewBox (set by the stage's fit) and widen it to hold the tags. Returns a disposer. */
export function watchTags(svg: SVGSVGElement, pad = 6): () => void {
  const fix = () => {
    const view = parse(svg.getAttribute("viewBox"));
    if (!view) return;
    const next = containBox(view, tagBoxes(svg), pad);
    if (next) svg.setAttribute("viewBox", `${next.x.toFixed(1)} ${next.y.toFixed(1)} ${next.width.toFixed(1)} ${next.height.toFixed(1)}`);
  };
  const o = new MutationObserver(fix);
  o.observe(svg, { attributes: true, attributeFilter: ["viewBox", "style"] });
  fix();
  return () => o.disconnect();
}
