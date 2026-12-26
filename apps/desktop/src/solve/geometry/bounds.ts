// Where a design lies, and the 2D view that shows it whole.
import type { Viewport } from "@xyflow/react";
import type { Design } from "@/bindings";
import { CARD_H, CARD_W } from "@/solve/store";

export type Box = { x: number; y: number; w: number; h: number };

/** The design's bounding box in flow coordinates (cards at their nominal size). */
export function designBounds(d: Design): Box | null {
  const rects: Box[] = [
    ...d.nodes.map((n) => ({ x: n.position.x, y: n.position.y, w: CARD_W, h: CARD_H })),
    ...d.groups.map((g) => ({ x: g.position.x, y: g.position.y, w: g.size.w, h: g.size.h })),
    ...d.notes.map((n) => ({ x: n.position.x, y: n.position.y, w: n.size.w, h: n.size.h })),
  ];
  if (rects.length === 0) return null;
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** A viewport that shows `box` inside a pane of `size`, with a margin, zoomed `minZoom`–1. */
export function fitBox(box: Box | null, size: { w: number; h: number }, margin = 32, minZoom = 0.3): Viewport {
  if (!box || size.w <= 0 || size.h <= 0) return { x: 0, y: 0, zoom: 1 };
  const zoom = Math.min(1, Math.max(minZoom, Math.min((size.w - 2 * margin) / box.w, (size.h - 2 * margin) / box.h)));
  return {
    x: size.w / 2 - (box.x + box.w / 2) * zoom,
    y: size.h / 2 - (box.y + box.h / 2) * zoom,
    zoom,
  };
}
