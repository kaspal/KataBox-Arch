// Watch · Iso (A5): the design on the stage, read-only, from the editor's document and the
// run's telemetry (D7: it reads frames and the design, nothing else). Each card is its kind's
// shape at its 2D position (S2 ⇄ UV keep screen positions), with a load bar and a % badge
// while a run plays, a ✕ when down, and packets along every connection.
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Stage } from "@katabox/stage/react";
import { SHAPES, Scene, UV, layersOf, loadColour, lookOf, ringFor, type Pt, type Stream, type Theme, type ThemeId } from "@katabox/stage";
import { useReducedMotion } from "@/lib/motion";
import { kindName } from "@/solve/registry";
import { isActive, useRun } from "@/solve/run/runStore";
import { useTelemetry, type NodeHealth } from "@/solve/run/telemetry";
import { CARD_H, CARD_W, useEditor } from "@/solve/store";

/** A card's centre in 2D (px) → layout units: S2(u, v) = [26u, 30v]. */
const layout = (x: number, y: number): [number, number] => [(x + CARD_W / 2) / 26, (y + CARD_H / 2) / 30];

export function isoScene(
  nodes: { id: string; kind: string; label: string; position: { x: number; y: number } }[],
  edges: { from: string; to: string }[],
  health: Record<string, NodeHealth>,
  running: boolean,
  name: (n: { kind: string; label: string }) => string,
  /** A player's spotlight: cards outside it are dimmed. */
  focus?: ReadonlySet<string> | null,
) {
  return ({ theme }: { theme: Theme }) => {
    const sc = new Scene(theme);
    const at = new Map<string, Pt>();
    for (const n of nodes) {
      const [u, v] = layout(n.position.x, n.position.y);
      at.set(n.id, UV(u, v) as Pt);
    }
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
    for (const n of nodes) {
      const p = at.get(n.id)!;
      const look = lookOf(n.kind);
      const h = health[n.id];
      const load = running && h && !h.down ? h.util / 100 : null;
      if (look.shape === "crowd") {
        sc.crowd(p[0], p[1], 10);
        continue;
      }
      sc.prism({
        x: p[0],
        y: p[1],
        ring: ringFor(look, 1.25),
        h: look.h,
        fam: look.family,
        icon: look.icon,
        label: name(n).slice(0, 14),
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

function themeId(): ThemeId {
  const v = document.documentElement.dataset.theme;
  return v === "ink" || v === "blueprint" ? v : "paper";
}

export function IsoView() {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc);
  const status = useRun((s) => s.status);
  const health = useTelemetry((s) => s.byId);
  const reduced = useReducedMotion();
  const running = isActive(status) || status === "finished";
  const name = useCallback((n: { kind: string; label: string }) => n.label.trim() || kindName(t, n.kind as never), [t]);
  const scene = useMemo(() => {
    const s = isoScene(doc.nodes, doc.edges, health, running, name);
    return ({ theme }: { theme: Theme }) => {
      const out = s({ theme });
      return { ...out, alt: t("canvas.isoAlt", { count: doc.nodes.length }) };
    };
  }, [doc.nodes, doc.edges, health, running, name, t]);
  return (
    <div className="relative h-full w-full bg-canvas" data-testid="iso-view">
      <Stage scene={scene} theme={themeId()} reducedMotion={reduced} className="h-full w-full" pad={40} />
      {doc.nodes.length === 0 && (
        <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">{t("canvas.isoEmpty")}</p>
      )}
    </div>
  );
}

export { SHAPES };
