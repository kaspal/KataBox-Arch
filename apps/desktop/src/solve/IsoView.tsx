// Watch · Iso (A5): the design on the stage, read-only, from the editor's document and the
// run's telemetry (D7: it reads frames and the design, nothing else). Each card is its kind's
// shape in the design's arrangement (spaced evenly: R2), named on a tag, with a load bar and a % badge
// while a run plays, a ✕ when down, and packets along every connection.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { Stage } from "@katabox/stage/react";
import { P, SHAPES, Scene, UV, g, layersOf, loadColour, lookOf, nameTag, ringFor, tagWidth, type Pt, type Stream, type Theme, type ThemeId } from "@katabox/stage";
import { useReducedMotion } from "@/lib/motion";
import { kindName } from "@/solve/registry";
import { isActive, useRun } from "@/solve/run/runStore";
import { useTelemetry, type NodeHealth } from "@/solve/run/telemetry";
import { CARD_H, CARD_W, useEditor } from "@/solve/store";

/** Spacing between neighbouring cards on the stage, in layout units (R2). */
export const ISO_GAP = 4.4;
/** Shape size on the stage: large enough to read on a 17-card design (R2). */
const ISO_SHAPE = 1.35;
/** Longest name on a tag; longer names end in "…". */
const TAG_MAX = 14;

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

/**
 * Card centres → layout units (R2). The 2D canvas is wider than tall and its cards sit close
 * vertically, so a straight px → unit map left the shapes tiny and crowded on a large design.
 * Columns and rows are each scaled so their median neighbour gap is ISO_GAP: the drawing keeps
 * the design's arrangement and order, and the fit then shows the shapes at a readable size.
 */
export function isoLayout(nodes: readonly { id: string; position: { x: number; y: number } }[]): Map<string, [number, number]> {
  const cs = nodes.map((n) => ({ id: n.id, x: n.position.x + CARD_W / 2, y: n.position.y + CARD_H / 2 }));
  // Column gap: distinct x positions (cards within ~half a card width share a column).
  const xs = [...cs.map((c) => c.x)].sort((a, b) => a - b);
  const cols: number[] = [];
  for (const x of xs) if (!cols.length || x - cols[cols.length - 1]! > CARD_W * 0.6) cols.push(x);
  const gx = median(cols.slice(1).map((x, i) => x - cols[i]!));
  // Row gap: each card's nearest neighbour in its own column.
  const dys: number[] = [];
  for (const a of cs) {
    let best = Infinity;
    for (const b of cs) if (a !== b && Math.abs(a.x - b.x) < CARD_W * 0.6) best = Math.min(best, Math.abs(a.y - b.y));
    if (best > 0 && Number.isFinite(best)) dys.push(best);
  }
  const gy = median(dys);
  let su = gx ? ISO_GAP / gx : null,
    sv = gy ? ISO_GAP / gy : null;
  // One row or one column: keep the 2D proportions for the missing axis (26 px : 30 px per unit).
  if (su == null && sv == null) [su, sv] = [1 / 26, 1 / 30];
  else if (su == null) su = (sv! * 30) / 26;
  else if (sv == null) sv = (su * 26) / 30;
  return new Map(cs.map((c) => [c.id, [c.x * su!, c.y * sv!]]));
}

const tagOf = (s: string) => (s.length > TAG_MAX ? s.slice(0, TAG_MAX - 1).trimEnd() + "…" : s);

export function isoScene(
  nodes: { id: string; kind: string; label: string; position: { x: number; y: number } }[],
  edges: { from: string; to: string }[],
  health: Record<string, NodeHealth>,
  running: boolean,
  name: (n: { id: string; kind: string; label: string }) => string,
  /** A player's spotlight: cards outside it are dimmed. */
  focus?: ReadonlySet<string> | null,
  /** A8.2: which cards get a name tag (all when absent). */
  tagFor?: ((id: string) => boolean) | null,
  /** F5: cards whose tag always shows, even over another (default: the spotlight's cards). */
  pinned?: ((id: string) => boolean) | null,
  /** F5: the stage's size on screen, to size tags as the stage will (they grow when the fit shrinks). */
  view?: { width: number; height: number } | null,
) {
  return ({ theme }: { theme: Theme }) => {
    const sc = new Scene(theme);
    const at = new Map<string, Pt>();
    for (const [id, [u, v]] of isoLayout(nodes)) at.set(id, UV(u, v) as Pt);
    const xs = [...at.values()].map((p) => p[0]),
      ys = [...at.values()].map((p) => p[1]);
    if (xs.length) sc.floor({ x0: Math.min(...xs) - 2, x1: Math.max(...xs) + 2, y0: Math.min(...ys) - 2, y1: Math.max(...ys) + 2 });
    const streams: Stream[] = [];
    for (const e of edges) {
      const a = at.get(e.from),
        b = at.get(e.to);
      if (!a || !b) continue;
      const path = sc.wire(a, b, { flow: running, col: running ? theme.pkt.req : null });
      if (running) streams.push({ path, n: 3, col: theme.pkt.req, rate: 0.45 });
    }
    const scale = view && xs.length ? tagScale(xs, ys, view) : 1;
    const shown = declutter(nodes, at, health, running, name, tagFor, pinned ?? (focus ? (id) => focus.has(id) : null), scale);
    for (const n of nodes) {
      const p = at.get(n.id)!;
      const look = lookOf(n.kind);
      const h = health[n.id];
      const load = running && h && !h.down ? h.util / 100 : null;
      if (look.shape === "crowd") {
        sc.crowd(p[0], p[1], 10);
        // The tag rises above the crowd's people.
        const [px, py] = P(p[0], p[1], 0.22);
        const tag = nameTag(theme, [px, py - 22], tagOf(name(n)));
        sc.overlay(focus && !focus.has(n.id) ? g({ opacity: 0.35 }, [tag]) : tag);
        continue;
      }
      sc.prism({
        x: p[0],
        y: p[1],
        ring: ringFor(look, ISO_SHAPE),
        h: look.h,
        fam: look.family,
        // R4: icon only on the face; the name goes on a tag on a post (readable at any size).
        icon: look.icon,
        iconSize: 0.6,
        tag: shown.has(n.id) ? tagOf(name(n)) : null,
        fill: load,
        badge: load != null ? `${Math.round(load * 100)}%` : null,
        badgeCol: load != null ? loadColour(theme, load) : null,
        down: running && !!h?.down,
        dim: !!focus && !focus.has(n.id),
        id: n.id,
      });
    }
    return { layers: layersOf(sc.build()), streams, alt: "" };
  };
}

type Box = { x0: number; x1: number; y0: number; y1: number };

/** The stage's --stg-tag for this scene in a view this size: the fit's shrink, inverted, within 1–2.4. */
export function tagScale(xs: number[], ys: number[], view: { width: number; height: number }, pad = 40): number {
  const corners = [Math.min(...xs) - 2, Math.max(...xs) + 2].flatMap((x) => [Math.min(...ys) - 2, Math.max(...ys) + 2].map((y) => P(x, y, 0)));
  const px = corners.map((c) => c[0]),
    py = corners.map((c) => c[1]);
  // The floor's extent, plus room for the tallest cards and their tags above it.
  const w = Math.max(...px) - Math.min(...px),
    h = Math.max(...py) - Math.min(...py) + 80;
  const k = Math.min(view.width / (w + 2 * pad), view.height / (h + 2 * pad));
  return k > 0 && Number.isFinite(k) ? Math.min(2.4, Math.max(1, 1 / k)) : 1;
}
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * F5: the cards whose name tag is drawn. A tag that would overlap one already placed is left
 * out, at any card count: the crowd's and pinned cards' (hovered, selected, hot, in the
 * spotlight) go first, then the rest from the front of the scene to the back.
 */
export function declutter(
  nodes: { id: string; kind: string; label: string }[],
  at: Map<string, Pt>,
  health: Record<string, NodeHealth>,
  running: boolean,
  name: (n: { id: string; kind: string; label: string }) => string,
  tagFor?: ((id: string) => boolean) | null,
  pinned?: ((id: string) => boolean) | null,
  scale = 1,
): Set<string> {
  const placed: Box[] = [];
  const shown = new Set<string>();
  const items = nodes.flatMap((n) => {
    const p = at.get(n.id);
    if (!p) return [];
    const look = lookOf(n.kind);
    const crowd = look.shape === "crowd";
    const [x, y] = crowd ? ((q) => [q[0], q[1] - 22])(P(p[0], p[1], 0.22)) : P(p[0], p[1], look.h);
    const h = health[n.id];
    const load = running && h && !h.down ? `${Math.round(h.util)}%` : null;
    const w = tagWidth(tagOf(name(n)));
    const extra = !crowd && load ? Math.max(20, load.length * 7.2 + 12) + 4 : 0;
    // Tags scale about their post's foot (x, y).
    const box: Box = { x0: x - scale * (w / 2 + 2), x1: x + scale * (w / 2 + extra + 2), y0: y - scale * 42, y1: y - scale * 19 };
    const rank = crowd ? 0 : pinned?.(n.id) ? 1 : 2;
    return [{ id: n.id, crowd, box, rank, y }];
  });
  items.sort((a, b) => a.rank - b.rank || b.y - a.y);
  for (const it of items) {
    if (!it.crowd && tagFor && !tagFor(it.id)) continue;
    if (it.rank === 2 && placed.some((b) => overlaps(b, it.box))) continue;
    placed.push(it.box);
    shown.add(it.id);
  }
  return shown;
}

function themeId(): ThemeId {
  const v = document.documentElement.dataset.theme;
  return v === "ink" || v === "blueprint" ? v : "paper";
}

/** A8.2: from this many cards, tags crowd each other: only hovered, selected and hot cards keep one. */
export const DENSE_CARDS = 12;

/** A card is hot when it is down, overloaded or at least 85% busy. */
export function isHot(h: NodeHealth | undefined): boolean {
  return !!h && (h.down || h.overloaded || h.util >= 85);
}

type PanZoom = { k: number; x: number; y: number };
const NO_ZOOM: PanZoom = { k: 1, x: 0, y: 0 };

export function IsoView() {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const selection = useEditor((s) => s.selection);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pz, setPz] = useState<PanZoom>(NO_ZOOM);
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  // F5: the view's size (to the nearest 50 px), so tags are decluttered at the size they're drawn.
  const box = useRef<HTMLDivElement | null>(null);
  const [view, setView] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const r = e!.contentRect;
      const next = { width: Math.round(r.width / 50) * 50, height: Math.round(r.height / 50) * 50 };
      setView((v) => (v && v.width === next.width && v.height === next.height ? v : next));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const status = useRun((s) => s.status);
  const health = useTelemetry((s) => s.byId);
  const reduced = useReducedMotion();
  const running = isActive(status) || status === "finished";
  const name = useCallback((n: { kind: string; label: string }) => n.label.trim() || kindName(t, n.kind as never), [t]);
  const dense = doc.nodes.length >= DENSE_CARDS;
  const pinned = useCallback(
    (id: string) => id === hovered || selection.includes(id) || (running && isHot(health[id])),
    [hovered, selection, running, health],
  );
  const tagFor = useMemo(() => (dense ? pinned : null), [dense, pinned]);
  const scene = useMemo(() => {
    const s = isoScene(doc.nodes, doc.edges, health, running, name, null, tagFor, pinned, view);
    return ({ theme }: { theme: Theme }) => {
      const out = s({ theme });
      return { ...out, alt: t("canvas.isoAlt", { count: doc.nodes.length }) };
    };
  }, [doc.nodes, doc.edges, health, running, name, t, tagFor, pinned, view]);
  const zoomBy = (f: number, cx = 0, cy = 0) =>
    setPz((p) => {
      const k = Math.min(4, Math.max(0.5, p.k * f));
      // Keep the point under the cursor in place.
      return { k, x: cx - ((cx - p.x) * k) / p.k, y: cy - ((cy - p.y) * k) / p.k };
    });
  return (
    <div
      ref={box}
      className="relative h-full w-full touch-none overflow-hidden bg-canvas"
      data-testid="iso-view"
      onPointerMove={(e) => {
        const d = drag.current;
        if (d) {
          setPz((p) => ({ ...p, x: d.px + e.clientX - d.x, y: d.py + e.clientY - d.y }));
          return;
        }
        const id = (e.target as Element).closest?.("[data-id]")?.getAttribute("data-id") ?? null;
        if (id !== hovered) setHovered(id);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as Element).closest("button")) return;
        drag.current = { x: e.clientX, y: e.clientY, px: pz.x, py: pz.y };
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerLeave={() => {
        drag.current = null;
        setHovered(null);
      }}
      onWheel={(e) => {
        const box = (e.currentTarget as Element).getBoundingClientRect();
        zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
      }}
    >
      <div className="h-full w-full" style={{ transform: `translate(${pz.x}px, ${pz.y}px) scale(${pz.k})` }} data-testid="iso-zoom" data-zoom={pz.k.toFixed(2)}>
        <Stage scene={scene} theme={themeId()} reducedMotion={reduced} className="h-full w-full" pad={40} />
      </div>
      {doc.nodes.length > 0 && (
        <div className="absolute bottom-3 left-3 flex gap-1 rounded-md border bg-card p-1 shadow-sm" role="group" aria-label={t("canvas.isoZoom")}>
          <Button size="icon" variant="ghost" className="size-7" aria-label={t("canvas.zoomIn")} onClick={() => zoomBy(1.25)}>
            <Plus aria-hidden className="size-4" />
          </Button>
          <Button size="icon" variant="ghost" className="size-7" aria-label={t("canvas.zoomOut")} onClick={() => zoomBy(1 / 1.25)}>
            <Minus aria-hidden className="size-4" />
          </Button>
          <Button size="icon" variant="ghost" className="size-7" aria-label={t("canvas.zoomReset")} onClick={() => setPz(NO_ZOOM)} disabled={pz === NO_ZOOM}>
            <Maximize2 aria-hidden className="size-4" />
          </Button>
        </div>
      )}
      {doc.nodes.length === 0 && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">{t("canvas.isoEmpty")}</p>
      )}
    </div>
  );
}

export { SHAPES };
