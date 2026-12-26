// A part in the 2D editor, as React Flow holds it: the same 208 × 64 box, handles and names as
// ever, but nothing to see. The living diagram underneath draws the part (ADR 0038).
import { memo } from "react";
import { Handle, Position, useConnection, type Node as FlowNode, type NodeProps } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import type { Node } from "@/bindings";
import { useAiFocus } from "@/ai/focus";
import { sizeOf } from "@/flow/kinds";
import { UNIT } from "@/flow/camera";
import { StatText } from "@/solve/canvas/StatText";
import { flavourName, kindName } from "@/solve/registry";
import { CARD_H, CARD_W } from "@/solve/store";

export type PartData = { node: Node };
export type PartFlowNode = FlowNode<PartData, "component">;

const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];
const ROOM = 9;

/** Where a port sits: beside the drawn body, not at the edge of the box. */
export function portAt(kind: string, side: Position): { left: number; top: number } {
  const s = sizeOf(kind), hw = (s.w * UNIT) / 2 + ROOM, hd = (s.d * UNIT) / 2 + ROOM;
  const x = side === Position.Left ? -hw : side === Position.Right ? hw : 0, y = side === Position.Top ? -hd : side === Position.Bottom ? hd : 0;
  return { left: CARD_W / 2 + x, top: CARD_H / 2 + y };
}

export const PartNode = memo(function PartNode({ data }: NodeProps<PartFlowNode>) {
  const { t } = useTranslation();
  const { node } = data;
  const connecting = useConnection((c) => c.inProgress);
  const product = flavourName(t, node.flavour), kind = kindName(t, node.kind), title = node.label.trim() || product;
  const body = sizeOf(node.kind), marked = useAiFocus((s) => s.highlight.includes(node.id));
  return (
    <div style={{ width: CARD_W, height: CARD_H }} data-testid="component-card" data-ai-mark={marked || undefined} data-kind={node.kind}>
      {/* The name is drawn under the part: it takes hold of the part too. */}
      <div aria-hidden className="absolute left-1/2 top-full h-9 w-32 -translate-x-1/2" />
      <div aria-hidden className="kb-part-focus absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl" style={{ width: body.w * UNIT + 2 * ROOM, height: body.d * UNIT + 2 * ROOM }} />
      <span className="sr-only">
        {title}, {node.label.trim() ? `${product}, ${kind}` : kind}
        {marked && <span data-testid="ai-mark">, {t("ai.marked")}</span>}
      </span>
      <StatText id={node.id} />
      {SIDES.map((side) => (
        <Handle key={side} id={side} type="source" position={side} style={{ ...portAt(node.kind, side), right: "auto", bottom: "auto", transform: "translate(-50%, -50%)" }} aria-label={t("canvas.connectFrom", { name: title })} />
      ))}
      {/* While a wire is being dragged, the whole box is a drop target. */}
      <Handle
        id="drop"
        type="target"
        position={Position.Top}
        className="kb-drop-handle"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", transform: "none", borderRadius: 12, border: 0, background: "transparent", opacity: 0, pointerEvents: connecting ? "all" : "none" }}
        isConnectableStart={false}
      />
    </div>
  );
});
