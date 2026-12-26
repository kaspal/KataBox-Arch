// The app's glyphs are small pieces of SVG markup (24 px grid). The canvas needs paths, so the
// few shapes they use are read here once. No DOM parser: this runs in tests and exports too.
type Attrs = Record<string, number>;
const attrs = (s: string): { n: Attrs; d: string; dash: number[] } => {
  const n: Attrs = {};
  let d = "", dash: number[] = [];
  for (const m of s.matchAll(/([\w-]+)="([^"]*)"/g)) {
    if (m[1] === "d") d = m[2]!;
    else if (m[1] === "stroke-dasharray") dash = m[2]!.split(/[ ,]+/).map(Number);
    else n[m[1]!] = Number(m[2]);
  }
  return { n, d, dash };
};

/** One path from a glyph's markup; `make` builds a Path2D (none in jsdom). */
export function glyphPath(markup: string): Path2D | null {
  if (typeof Path2D === "undefined") return null;
  const out = new Path2D();
  for (const m of markup.matchAll(/<(path|rect|circle|ellipse)\s([^>]*?)\/?>/g)) {
    const { n, d } = attrs(m[2]!), v = (k: string) => n[k] ?? 0;
    if (m[1] === "path") out.addPath(new Path2D(d));
    else {
      const p = new Path2D();
      if (m[1] === "rect") p.roundRect(v("x"), v("y"), v("width"), v("height"), n.rx ?? 0);
      else if (m[1] === "circle") p.arc(v("cx"), v("cy"), v("r"), 0, Math.PI * 2);
      else p.ellipse(v("cx"), v("cy"), v("rx"), v("ry"), 0, 0, Math.PI * 2);
      out.addPath(p);
    }
  }
  return out;
}
