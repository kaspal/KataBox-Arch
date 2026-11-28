// The curved edge (ADR 0004): re-routed from both cards' live boxes every render, so it
// follows a card while it is dragged and its anchors switch sides as the card passes its
// neighbour. The protocol chip sits at the curve's midpoint (t = 0.5). During a live run with
// reduced motion (no packets), the chip also shows the connection's throughput.
import { memo, useState } from "react";
import {
  EdgeLabelRenderer,
  useInternalNode,
  type Edge as FlowEdge,
  type EdgeProps,
  type InternalNode,
} from "@xyflow/react";
import { useTranslation } from "react-i18next";
import type { Protocol } from "@/bindings";
import { useReducedMotion } from "@/lib/motion";
import { useRootSetting } from "@/lib/motion";
import { EDGE_LABELS } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { bezierAngle, bezierPoint, routeEdge, toPath, type Rect } from "@/solve/geometry/routeEdge";
import type { EdgeSlots } from "@/solve/geometry/slots";
import { useTelemetry } from "@/solve/run/telemetry";
import { CARD_H, CARD_W, useEditor } from "@/solve/store";
import { protocolStyle } from "@/solve/wiring";

export type CurvedEdgeData = { protocol: Protocol; slots?: EdgeSlots; /** No live numbers (see CardData.still). */ still?: boolean };
export type CurvedFlowEdge = FlowEdge<CurvedEdgeData, "curved">;

export function nodeRect(n: InternalNode): Rect {
  const p = n.internals.positionAbsolute;
  return { x: p.x, y: p.y, w: n.measured.width ?? CARD_W, h: n.measured.height ?? CARD_H };
}

const DASH: Record<ReturnType<typeof protocolStyle>, string | undefined> = {
  solid: undefined,
  dashed: "7 6",
  dotted: "0.5 6",
};

const ARROW = 9;

/** A chip's width in px, from its text (11 px mono, 8 px padding each side). */
export function chipWidth(text: string): number {
  return text.length * 6.7 + 16;
}

/**
 * Review F5: a connection shorter than its chip plus 8 px on each side hides the chip until
 * the connection is hovered, focused or selected, so the chip never sits over cards.
 * `gap` is the straight distance between the curve's ends.
 */
export function chipFits(gap: number, text: string): boolean {
  return gap >= chipWidth(text) + 16;
}

export const CurvedEdge = memo(function CurvedEdge({ id, source, target, data, selected }: EdgeProps<CurvedFlowEdge>) {
  const { t, i18n } = useTranslation();
  const reduced = useReducedMotion();
  const rate = useTelemetry((s) => (reduced && !data?.still ? s.edgeRates[id] : undefined));
  const a = useInternalNode(source);
  const b = useInternalNode(target);
  const setSelection = useEditor((s) => s.setSelection);
  const [hover, setHover] = useState(false);
  const labels = useRootSetting("edgeLabels", "always", EDGE_LABELS);
  if (!a || !b || !data) return null;
  const route = routeEdge(nodeRect(a), nodeRect(b), data.slots);
  const mid = bezierPoint(route, 0.5);
  // The arrowhead sits on the target's side, pointing along the curve's last tangent.
  const angle = bezierAngle(route, 1);
  const tip = route.p3;
  const left = { x: tip.x - ARROW * Math.cos(angle - 0.45), y: tip.y - ARROW * Math.sin(angle - 0.45) };
  const right = { x: tip.x - ARROW * Math.cos(angle + 0.45), y: tip.y - ARROW * Math.sin(angle + 0.45) };
  const style = protocolStyle(data.protocol);
  // Stage language (A5): ink connections; replication dashed in the data family's mark.
  const stroke = selected ? "var(--primary)" : data.protocol === "replicate" ? "var(--fam-violet-mark)" : "var(--ol)";
  const running = rate !== undefined;
  const label = t(`protocol.${data.protocol}`);
  const rateText =
    rate === undefined
      ? null
      : t("canvas.rate", { rate: new Intl.NumberFormat(i18n.language, { notation: "compact", maximumFractionDigits: 1 }).format(rate) });
  const gap = Math.hypot(route.p3.x - route.p0.x, route.p3.y - route.p0.y);
  // Settings → Canvas → Connection labels (A4): always (when the chip fits), on hover, never.
  const fits = labels === "always" && chipFits(gap, rateText ? `${label} · ${rateText}` : label);
  const shown = fits || (labels !== "never" && hover) || selected;
  return (
    <>
      {/* A wide invisible stroke makes the curve easy to click. */}
      <path
        d={toPath(route)}
        fill="none"
        stroke="transparent"
        strokeWidth={14}
        className="react-flow__edge-interaction"
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
      />
      <path
        d={toPath(route)}
        fill="none"
        stroke={stroke}
        strokeWidth={selected ? 2.4 : 1.8}
        strokeDasharray={DASH[style]}
        strokeLinecap="round"
        data-testid="edge-path"
        data-protocol={data.protocol}
      />
      {/* While a run plays, dashes flow along the connection (CSS; stopped in reduced motion). */}
      {running && style === "solid" && <path d={toPath(route)} fill="none" stroke="var(--pkt-req)" strokeWidth={1.8} className="kb-flow" aria-hidden />}
      <path
        d={`M${left.x},${left.y} L${tip.x},${tip.y} L${right.x},${right.y}`}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <EdgeLabelRenderer>
        <button
          type="button"
          className={cn(
            "nodrag nopan absolute rounded-full border-[1.5px] bg-chip px-2 py-0.5 font-mono text-[11px] text-foreground",
            selected ? "border-primary" : "border-ol",
            // A short connection keeps its chip out of the way until it's needed (F5).
            !shown && "opacity-0 focus-visible:opacity-100",
          )}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          data-hidden-chip={shown ? undefined : "true"}
          style={{ transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px)`, pointerEvents: "all" }}
          onClick={() => setSelection([id])}
          aria-label={t("canvas.edgeLabel", { protocol: label })}
          data-testid="protocol-chip"
        >
          {label}
          {rateText && <span data-testid="edge-rate">{` · ${rateText}`}</span>}
        </button>
      </EdgeLabelRenderer>
    </>
  );
});
