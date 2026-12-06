// The "index card" for a component: sheet body, 1px rule border, 12px radius, the kind's
// icon tile, the product (flavour) name, the kind, and one stat line: "—" until a run
// starts, then its live utilisation and queue, with a bar along the bottom edge whose colour
// follows the number (green, amber, terracotta); overloaded cards shake, dead ones grey out.
import { usePulse } from "@/solve/problem/runHistory";
import { memo } from "react";
import { Handle, Position, useConnection, type Node as FlowNode, type NodeProps } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import type { KindSpec, Node } from "@/bindings";
import { cn } from "@/lib/utils";
import { useRootSetting } from "@/lib/motion";
import { GlyphTile, familyOf } from "@/solve/icons";
import { CARD_W } from "@/solve/store";
import { flavourName, kindName } from "@/solve/registry";
import { useTelemetry } from "@/solve/run/telemetry";
import { useAiFocus } from "@/ai/focus";
import { Sparkles } from "lucide-react";

export type CardData = {
  node: Node;
  spec: KindSpec;
  /** Keyboard wiring: this card is the source, or the current target (ok or blocked). */
  wiring?: "source" | "target-ok" | "target-blocked";
  /** A still picture (a gallery thumbnail): never shows live numbers, which are keyed by
   * node id and belong to whichever design is running. */
  still?: boolean;
};
export type CardFlowNode = FlowNode<CardData, "component">;

const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];

export const ComponentCard = memo(function ComponentCard({ data, selected }: NodeProps<CardFlowNode>) {
  const { t } = useTranslation();
  const { node, spec, wiring } = data;
  const connecting = useConnection((c) => c.inProgress);
  const product = flavourName(t, node.flavour);
  const kind = kindName(t, node.kind);
  const title = node.label.trim() || product;
  const health = useTelemetry((s) => (data.still ? undefined : s.byId[node.id]));
  // Settings → Canvas → Load on cards (A4).
  const cardLoad = useRootSetting("cardLoad", "on", ["on", "off"] as const) === "on";
  // The full stat for the tooltip and screen readers; a short form that fits the card (F5).
  const stat = !health
    ? null
    : health.down
      ? t("canvas.statDown")
      : health.queue > 0
        ? t("canvas.statQueued", { util: health.util, queue: health.queue })
        : t("canvas.statBusy", { util: health.util });
  const statShort = !health
    ? null
    : health.down
      ? t("canvas.statDown")
      : health.queue > 0
        ? t("canvas.statShortQueued", { util: health.util, queue: health.queue })
        : t("canvas.statShortBusy", { util: health.util });
  const subtitle = node.label.trim() ? `${product} · ${kind}` : kind;
  // A8.3: "Why this verdict" points at the card that gave way.
  const pulsing = usePulse((s) => s.id === node.id);
  // A9: an AI answer points at this card (an outline and a sparkle badge: never colour alone).
  const aiMarked = useAiFocus((s) => !data.still && s.highlight.includes(node.id));
  const fam = familyOf(node.kind, spec.category);
  const load = health && !health.down && cardLoad ? health.util : null;
  // Several instances read as a stacked card (screen 21).
  const instances = typeof node.props.instances === "number" ? node.props.instances : 1;
  return (
    <div
      className={cn(
        "kb-card relative flex items-center gap-3 rounded-[14px] border-[1.5px] border-ol bg-card px-3 py-2.5 text-card-foreground",
        selected && "outline-[1.5px] outline-offset-[5px] outline-dashed outline-primary",
        wiring === "source" && "ring-2 ring-primary ring-offset-2 ring-offset-canvas",
        wiring === "target-ok" && "outline-2 outline-offset-4 outline-dashed outline-primary",
        wiring === "target-blocked" && "outline-2 outline-offset-4 outline-dashed outline-destructive",
        health?.overloaded && !health.down && "kb-overloaded",
        pulsing && "kb-pulse",
        aiMarked && "kb-ai-mark",
        health?.down && "opacity-55 grayscale",
      )}
      style={{
        width: CARD_W,
        // Solid (stage language): a hard drop in the family's side colour, two for a stack.
        boxShadow: instances > 1 ? `0 4px 0 var(--fam-${fam}-side), 4px 8px 0 -1px var(--card), 4px 8px 0 0 var(--ol)` : `0 4px 0 var(--fam-${fam}-side)`,
      }}
      data-testid="component-card"
      data-ai-mark={aiMarked || undefined}
      data-kind={node.kind}
      data-family={fam}
    >
      <GlyphTile icon={spec.icon} category={spec.category} kind={node.kind} className="size-9 [&_svg]:size-5" />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate font-semibold">{title}</div>
        <div className="line-clamp-2 break-words text-xs text-muted-foreground" title={subtitle}>
          {subtitle}
        </div>
        {stat ? (
          <div className="truncate font-mono text-xs text-muted-foreground" data-testid="card-stat" title={stat}>
            <span aria-hidden>{statShort}</span>
            <span className="sr-only">{stat}</span>
          </div>
        ) : (
          <div className="font-mono text-xs text-muted-foreground" aria-label={t("canvas.statPending")}>
            —
          </div>
        )}
      </div>
      {load != null && (
        <>
          <div className="pointer-events-none absolute bottom-1.5 left-[60px] right-3 h-[5px] overflow-hidden rounded-full bg-line" aria-hidden data-testid="card-load">
            <div
              className={cn("h-full rounded-full transition-[width] duration-100", load >= 85 ? "bg-bad" : load >= 60 ? "bg-warn" : "bg-ok")}
              style={{ width: `${load}%` }}
            />
          </div>
          {/* The busy % as a badge; red with the word "hot" past 85% (never colour alone). */}
          <span
            aria-hidden
            className={cn(
              "pointer-events-none absolute -top-2.5 right-2 rounded-full border-[1.5px] border-ol px-1.5 font-mono text-[10px] font-bold leading-4",
              load >= 85 ? "bg-bad text-white" : "bg-chip text-foreground",
            )}
            data-testid="card-badge"
          >
            {t(load >= 85 ? "canvas.badgeHot" : "canvas.badge", { util: load })}
          </span>
        </>
      )}
      {aiMarked && (
        <span className="pointer-events-none absolute -left-2.5 -top-2.5 grid size-5 place-items-center rounded-full border-[1.5px] border-ol bg-card" style={{ color: "var(--stage-accent)" }} data-testid="ai-mark">
          <Sparkles aria-hidden className="size-3" />
          <span className="sr-only">{t("ai.marked")}</span>
        </span>
      )}
      {SIDES.map((side) => (
        <Handle key={side} id={side} type="source" position={side} aria-label={t("canvas.connectFrom", { name: title })} />
      ))}
      {/* While a wire is being dragged, the whole card is a drop target. */}
      <Handle
        id="drop"
        type="target"
        position={Position.Top}
        className="kb-drop-handle"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          transform: "none",
          borderRadius: 12,
          border: 0,
          background: "transparent",
          opacity: 0,
          pointerEvents: connecting ? "all" : "none",
        }}
        isConnectableStart={false}
      />
    </div>
  );
});
