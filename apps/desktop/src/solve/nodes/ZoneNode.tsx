// A zone in the 2D editor, as React Flow holds it: Region and AZ, and Autoscaling groups. The
// living diagram draws the frame and its name (ADR 0038); this is what the pointer takes hold
// of. Only the name is a drag handle (the inside lets clicks through to the canvas and the
// parts); a selected zone can be resized.
import { memo } from "react";
import { NodeResizer, useStore, type Node as FlowNode, type NodeProps } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import type { Group } from "@/bindings";
import { useCanvas } from "@/solve/context";
import { flavourName, kindSpec } from "@/solve/registry";
import { useEditor } from "@/solve/store";

export type ZoneData = { group: Group };
export type ZoneFlowNode = FlowNode<ZoneData, "zone">;

export const ZoneNode = memo(function ZoneNode({ data, selected }: NodeProps<ZoneFlowNode>) {
  const { t } = useTranslation();
  const { group } = data;
  const beginDrag = useEditor((s) => s.beginDrag);
  const endDrag = useEditor((s) => s.endDrag);
  const kindLabel = t(`canvas.zone.${group.kind}`);
  const { registry } = useCanvas();
  // The drawn name never gets smaller than readable: from there on, its handle grows with it.
  const grow = useStore((s) => Math.max(1, Math.round((0.62 / s.transform[2]) * 20) / 20));
  const scaling = group.kind === "autoscale" ? group.scaling : null;
  // Props missing from the file take the Autoscaling kind's defaults, as in the simulator.
  const prop = (key: string) => {
    const v = scaling?.props[key] ?? kindSpec(registry, "autoscale").props.find((p) => p.key === key)?.default;
    return typeof v === "number" ? v : "?";
  };
  const range = scaling ? `${prop("min_instances")}–${prop("max_instances")} · ${flavourName(t, scaling.flavour)}` : null;
  const label = group.label.trim();
  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={160}
        minHeight={120}
        lineClassName="kb-zone-resize"
        handleClassName="kb-zone-resize"
        // Live sizes arrive through the canvas's onNodesChange; one resize is one undo step.
        onResizeStart={() => beginDrag()}
        onResizeEnd={() => endDrag()}
      />
      <div className="relative size-full" data-testid="zone">
        <div
          className="kb-zone-handle absolute left-1 top-0 flex h-9 origin-left cursor-grab items-center gap-1.5 whitespace-nowrap px-3 text-[12.5px] font-semibold opacity-0"
          style={{ transform: `translateY(-50%) scale(${grow})` }}
        >
          <span>{label || kindLabel}</span>
          {label && <span>· {kindLabel}</span>}
          {range && <span>· {range}</span>}
        </div>
      </div>
    </>
  );
});
