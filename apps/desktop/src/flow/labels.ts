// Where each part's name goes. A name belongs to its part, so the places tried are all beside
// it: under, right, left, over. The cheapest place wins: never over a part or another name if
// it can be helped, off the wires if possible, and where it was before if that is still good,
// so names do not hop while something moves.
import { lengthInside, meet, overlap, type Pt, type Rect } from "./math";

export type Side = "below" | "right" | "left" | "above" | "belowRight" | "belowLeft" | "aboveRight" | "aboveLeft";
export const SIDES: readonly Side[] = ["below", "right", "left", "above", "belowRight", "belowLeft", "aboveRight", "aboveLeft"];
export type TextBlock = { lines: string[]; w: number; h: number; sub: boolean; wrapped: boolean; /** The load as a bar with its number, or only the number. */ bar: boolean };
export type LabelItem = {
  id: string;
  body: Rect;
  /** Ways to write it, the fullest first. */
  blocks: TextBlock[];
  /** Always shown: pointed at, selected, in trouble. */
  pinned?: boolean;
  prev?: { side: Side; block: number } | undefined;
  /** Where the name of this part wants to stand: callouts stay out of it. */
  home?: Rect | undefined;
};
export type Placed = { id: string; side: Side; block: number; rect: Rect; shown: boolean };

const diagonal = (s: Side) => s.length > 5;
/** Which edge of the text is nearest to its part. */
export const alignOf = (s: Side): "left" | "right" | "center" => (s === "right" || s.endsWith("Right") ? "left" : s === "left" || s.endsWith("Left") ? "right" : "center");

export const SIDE_COST: Record<Side, number> = { below: 0, right: 16, left: 26, above: 34, belowRight: 20, belowLeft: 24, aboveRight: 36, aboveLeft: 38 };

/** A callout stands over its part, where a name stands under it. */
export const CALL_COST: Record<Side, number> = { above: 0, aboveRight: 14, aboveLeft: 16, right: 24, left: 26, belowRight: 32, belowLeft: 34, below: 30 };

export function rectAt(body: Rect, b: TextBlock, side: Side, gap: number): Rect {
  const cx = body.x + body.w / 2, cy = body.y + body.h / 2;
  switch (side) {
    case "below":
      return { x: cx - b.w / 2, y: body.y + body.h + gap * 0.5, w: b.w, h: b.h };
    case "above":
      return { x: cx - b.w / 2, y: body.y - gap * 0.6 - b.h, w: b.w, h: b.h };
    case "right":
      return { x: body.x + body.w + gap, y: cy - b.h / 2, w: b.w, h: b.h };
    case "left":
      return { x: body.x - gap - b.w, y: cy - b.h / 2, w: b.w, h: b.h };
    // Beside a corner: the text starts (or ends) near the part's middle.
    case "belowRight":
      return { x: cx + body.w * 0.08, y: body.y + body.h * 0.9 + gap * 0.4, w: b.w, h: b.h };
    case "belowLeft":
      return { x: cx - body.w * 0.08 - b.w, y: body.y + body.h * 0.9 + gap * 0.4, w: b.w, h: b.h };
    case "aboveRight":
      return { x: cx + body.w * 0.2, y: body.y - gap * 0.2 - b.h, w: b.w, h: b.h };
    case "aboveLeft":
      return { x: cx - body.w * 0.2 - b.w, y: body.y - gap * 0.2 - b.h, w: b.w, h: b.h };
  }
}

/** The gap between two boxes, 0 when they touch. */
const apart = (a: Rect, b: Rect) => Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));

/** `scale` is the text's size on screen: costs are in px of full-size text. */
export function placeLabels(items: readonly LabelItem[], wires: readonly (readonly Pt[])[], taken: readonly Rect[], scale: number, sides: readonly Side[] = SIDES, prefer: Readonly<Record<Side, number>> = SIDE_COST, reach: readonly number[] = [1]): Map<string, Placed> {
  const out = new Map<string, Placed>();
  const gap = 8 * scale, unit = 1 / Math.max(scale, 0.05), area = unit * unit;
  // Segments once, with their boxes, so most are skipped at a glance.
  const segs: { a: Pt; b: Pt; x0: number; x1: number; y0: number; y1: number }[] = [];
  for (const w of wires)
    for (let k = 1; k < w.length; k++) {
      const a = w[k - 1]!, b = w[k]!;
      segs.push({ a, b, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
    }
  const costOf = (it: LabelItem, r: Rect, side: Side, block: number): { c: number; hard: number } => {
    let hard = 0, c = prefer[side];
    const b = it.blocks[block]!;
    if (block > 0) c += (b.wrapped ? 5 : 0) + (b.sub ? 0 : 46) + (b.bar ? 0 : 30);
    if (it.prev && it.prev.side === side) c -= 9;
    if (it.prev && it.prev.block === block) c -= 4;
    for (const o of items) if ((o.id !== it.id || diagonal(side)) && meet(r, o.body)) hard += overlap(r, o.body) * area;
    for (const t of taken) if (meet(r, t)) hard += overlap(r, t) * area;
    for (const [id, p] of out) if (id !== it.id && p.shown && meet(r, p.rect, 1.5 * scale)) hard += (overlap(r, p.rect) + 2 * scale) * area;
    // Closer to another part than to its own, a name reads as the other one's.
    const own = apart(r, it.body);
    if (items.some((o) => o.id !== it.id && apart(r, o.body) < own + 2 * scale)) c += 22;
    if (items.some((o) => o.home && meet(r, o.home, 3 * scale))) c += 9;
    let wire = 0;
    for (const s of segs) if (s.x1 > r.x && s.x0 < r.x + r.w && s.y1 > r.y && s.y0 < r.y + r.h) wire += lengthInside(s.a, s.b, r);
    c += wire * unit * 1.1;
    return { c: c + hard * 1.5, hard };
  };
  const place = (it: LabelItem) => {
    let best: Placed | null = null, bc = Infinity, bh = 0;
    for (let k = 0; k < it.blocks.length; k++)
      for (const side of sides) for (const far of reach) {
        const rect = rectAt(it.body, it.blocks[k]!, side, gap * far), own = costOf(it, rect, side, k), hard = own.hard, c = own.c + (far - 1) * 9;
        if (c < bc) {
          bc = c;
          bh = hard;
          best = { id: it.id, side, block: k, rect, shown: true };
        }
      }
    if (!best) return;
    best.shown = it.pinned === true || bh < 14;
    out.set(it.id, best);
  };
  // Names that must show go first; then from the top of the picture down. Later rounds let the
  // first ones move out of the way of the last.
  const order = [...items].filter((i) => i.blocks.length).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || a.body.y - b.body.y || a.body.x - b.body.x);
  for (let round = 0; round < 3; round++) for (const it of order) place(it);
  return out;
}

/** Break a name into two lines of about equal width, at a space (or after a hyphen or slash). */
export function wrap(text: string, width: (s: string) => number): string[] | null {
  let best: string[] | null = null, bw = Infinity;
  for (let i = 1; i < text.length - 1; i++) {
    const cut = text[i] === " " ? [text.slice(0, i), text.slice(i + 1)] : /[-/·]/.test(text[i]!) ? [text.slice(0, i + 1), text.slice(i + 1).trimStart()] : null;
    if (!cut || !cut[1]) continue;
    const w = Math.max(width(cut[0]!), width(cut[1]));
    if (w < bw) {
      bw = w;
      best = cut;
    }
  }
  return best && bw < width(text) * 0.82 ? best : null;
}
