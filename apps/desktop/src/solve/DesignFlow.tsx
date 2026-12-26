// A design to look at, not to edit: the living diagram with a hand to move and zoom it, and the
// same facts in words for a screen reader. Compare, the player and the pages that show a design
// use it. Two views can share one camera (`viewport`), which is how Compare links them.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Viewport } from "@xyflow/react";
import type { Design } from "@/bindings";
import { UNIT } from "@/flow/camera";
import type { Flow, Source, ViewName } from "@/flow/flow";
import { FlowView } from "@/flow/FlowView";
import type { FlowTag, PartLoad, RingState } from "@/flow/types";
import { cn } from "@/lib/utils";
import { diagramOf, flowWords } from "@/solve/diagram";
import { ZoomControls } from "@/solve/canvas/ZoomControls";
import { kindName, sceneName } from "@/solve/registry";

export type DesignFlowProps = {
  design: Design;
  /** What the picture shows ("Your design"). */
  label: string;
  view?: ViewName;
  measured?: Record<string, PartLoad> | null;
  source?: Source;
  edges?: readonly string[];
  playing?: boolean;
  /** Parts in the light; the rest is faded. */
  focus?: readonly string[] | null;
  rings?: Readonly<Record<string, RingState>>;
  tags?: readonly FlowTag[];
  /** Requests a second on each wire, written on it (a still picture of a run). */
  rates?: Readonly<Record<string, number>> | null;
  pad?: readonly [number, number, number, number];
  /** Slide to a new design over this many ms. */
  ms?: number;
  /** Can it be moved and zoomed? */
  hands?: boolean;
  /** Zoom buttons in a corner (only with `hands`). */
  zoom?: boolean;
  /** 2D only: the camera is the caller's, in design px. */
  viewport?: Viewport;
  onViewport?: (v: Viewport) => void;
  bare?: boolean;
  /** A design's notes. */
  notes?: boolean;
  /** Names beside the parts (yes, unless the picture is too small for them). */
  names?: boolean;
  className?: string;
  testId?: string;
  onFlow?: (flow: Flow | null) => void;
  children?: ReactNode;
};

/** How much one turn of the wheel zooms. */
const wheelZoom = (e: WheelEvent) => Math.pow(2, -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.02 : 0.002));

export function DesignFlow(props: DesignFlowProps) {
  const { design, label, view = "iso", measured = null, source = "calm", edges, playing, focus, rings, tags, rates, pad, ms = 0, hands = true, zoom = false, viewport, onViewport, bare, notes, names, className, testId, onFlow, children } = props;
  const { t, i18n } = useTranslation();
  const [flow, setFlow] = useState<Flow | null>(null), [scale, setScale] = useState(1);
  const box = useRef<HTMLDivElement>(null), at = useRef<{ x: number; y: number; id: number } | null>(null), vp = useRef(viewport);
  vp.current = viewport;
  const rateTexts = useMemo(() => {
    if (!rates) return null;
    const n = new Intl.NumberFormat(i18n.language, { notation: "compact", maximumFractionDigits: 1 });
    return Object.fromEntries(Object.entries(rates).map(([id, r]) => [id, t("canvas.rate", { rate: n.format(r) })]));
  }, [rates, t, i18n.language]);
  const diagram = useMemo(() => diagramOf(t, design, { focus, rings, tags, rateTexts }), [t, design, focus, rings, tags, rateTexts]);
  const words = useMemo(() => flowWords(t, i18n.language), [t, i18n.language]);
  const ready = useCallback(
    (f: Flow | null) => {
      setFlow(f);
      onFlow?.(f);
    },
    [onFlow],
  );
  const linked = viewport !== undefined;
  useLayoutEffect(() => {
    if (flow && viewport) flow.setFlat(viewport.x, viewport.y, viewport.zoom);
  }, [flow, viewport]);
  useEffect(() => {
    if (!flow || !zoom) return;
    flow.onDrawn = () => setScale((flow.view === "2d" ? flow.flatFrame.k : flow.isoFrame.k) / UNIT);
    flow.kick();
    return () => {
      flow.onDrawn = null;
    };
  }, [flow, zoom]);

  const pan = (dx: number, dy: number) => {
    const v = vp.current;
    if (!linked) flow?.panBy(dx, dy);
    else if (v) onViewport?.({ ...v, x: v.x + dx, y: v.y + dy });
  };
  const zoomAt = useRef<(f: number, x: number, y: number) => void>(() => {});
  zoomAt.current = (f, x, y) => {
    const v = vp.current;
    if (!linked) return flow?.zoomBy(f, x, y);
    if (!v) return;
    const to = Math.min(2, Math.max(0.1, v.zoom * f)), r = to / v.zoom;
    onViewport?.({ x: x - (x - v.x) * r, y: y - (y - v.y) * r, zoom: to });
  };
  // React's own wheel listener cannot stop the page from scrolling.
  useEffect(() => {
    const el = box.current;
    if (!el || !hands) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt.current(wheelZoom(e), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [hands]);

  const state = (id: string) => {
    const h = measured?.[id];
    if (!h) return "";
    return `, ${h.down ? t("flow.down") : t(h.overloaded ? "canvas.badgeHot" : "canvas.badge", { util: h.util })}`;
  };
  return (
    <div ref={box} className={cn("relative overflow-hidden", className)} data-testid={testId}>
      <FlowView diagram={diagram} view={view} measured={measured} source={source} edges={edges} playing={playing} words={words} label={label} pad={pad} ms={ms} bare={bare} grid={bare ? false : undefined} notes={notes} names={names} className="absolute inset-0" onFlow={ready} />
      {hands && (
        <div
          className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => {
            if (e.button > 1) return;
            at.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            const p = at.current;
            if (!p || p.id !== e.pointerId) return;
            pan(e.clientX - p.x, e.clientY - p.y);
            at.current = { x: e.clientX, y: e.clientY, id: p.id };
          }}
          onPointerUp={() => (at.current = null)}
          onPointerCancel={() => (at.current = null)}
        />
      )}
      <ul className="sr-only" aria-label={label}>
        {design.nodes.map((n) => {
          const name = sceneName(t, n), kind = kindName(t, n.kind);
          return (
            <li key={n.id} data-testid="diagram-part" data-lit={focus?.length ? focus.includes(n.id) : undefined}>
              {name === kind ? name : `${name}, ${kind}`}
              {state(n.id)}
            </li>
          );
        })}
      </ul>
      {hands && zoom && (
        <div className="absolute bottom-3 left-3 z-10">
          <ZoomControls zoom={scale} hands={{ zoomBy: (f) => flow?.zoomBy(f), fit: () => flow?.fit() }} />
        </div>
      )}
      {children}
    </div>
  );
}
