// A wire in the 2D editor, as React Flow holds it: a wide line nobody sees, lying exactly where
// the diagram draws the wire, so it can be pointed at, clicked, focused and deleted. Its name
// (the protocol) and its rate are drawn by the diagram, clear of the parts.
import { memo } from "react";
import type { Edge as FlowEdge, EdgeProps } from "@xyflow/react";
import type { Protocol } from "@/bindings";
import { useWay } from "@/solve/canvas/shared";

export type WireFlowEdge = FlowEdge<{ protocol: Protocol }, "wire">;

export const WireEdge = memo(function WireEdge({ id, data }: EdgeProps<WireFlowEdge>) {
  const way = useWay(id);
  if (!way) return null;
  return <path d={way.d} fill="none" stroke="transparent" strokeWidth={14} strokeLinejoin="round" className="react-flow__edge-interaction kb-wire" data-testid="edge-path" data-protocol={data?.protocol} />;
});
