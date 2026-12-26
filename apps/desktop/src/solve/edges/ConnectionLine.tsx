// The wire being pulled in the 2D view: a dashed line from the drawn part to the pointer or to
// the part under it, and when that part can't take it, the reason beside the pointer.
import { useStore, useViewport, type ConnectionLineComponentProps, type InternalNode } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import { UNIT } from "@/flow/camera";
import { sizeOf } from "@/flow/kinds";
import type { PartData } from "@/solve/canvas/PartNode";
import { useCanvas } from "@/solve/context";
import { CARD_H, CARD_W, useEditor } from "@/solve/store";
import { checkWire } from "@/solve/wiring";

type P = { x: number; y: number };
const middle = (n: InternalNode): P => ({ x: n.internals.positionAbsolute.x + CARD_W / 2, y: n.internals.positionAbsolute.y + CARD_H / 2 });
/** Where a line from the part's middle towards `to` leaves the drawn body. */
function edgeOf(n: InternalNode, to: P): P {
  const s = sizeOf((n.data as PartData).node?.kind ?? ""), c = middle(n), dx = to.x - c.x, dy = to.y - c.y;
  if (!dx && !dy) return c;
  const f = Math.min(1, Math.min((s.w * UNIT) / 2 / Math.abs(dx || 1e-6), (s.d * UNIT) / 2 / Math.abs(dy || 1e-6)));
  return { x: c.x + dx * f, y: c.y + dy * f };
}

export function ConnectionLine({ fromNode, toNode, toX, toY }: ConnectionLineComponentProps) {
  const { t } = useTranslation();
  const { wiring } = useCanvas();
  const doc = useEditor((s) => s.doc);
  // The line is drawn in canvas coordinates; the tooltip stays at screen size.
  const { x: panX, zoom } = useViewport();
  const paneWidth = useStore((s) => s.width);
  // Near the right edge, the tooltip opens to the pointer's left.
  const flip = toX * zoom + panX + 290 > paneWidth;
  const tipX = flip ? toX - 274 / zoom : toX + 14 / zoom;
  const on = toNode && toNode.id !== fromNode.id ? toNode : null;
  const a = edgeOf(fromNode, on ? middle(on) : { x: toX, y: toY }), b = on ? edgeOf(on, middle(fromNode)) : { x: toX, y: toY };
  const check = toNode ? checkWire(wiring, doc.nodes, doc.edges, fromNode.id, toNode.id) : null;
  const blocked = check && !check.ok ? t(`wiring.reason.${check.reason}`) : null;
  return (
    <g>
      <path
        d={`M${a.x},${a.y}L${b.x},${b.y}`}
        fill="none"
        stroke={blocked ? "var(--destructive)" : "var(--primary)"}
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray={blocked ? "3 8" : "10 7"}
      />
      {blocked && (
        <foreignObject x={tipX} y={toY + 10 / zoom} width={1} height={1} style={{ overflow: "visible" }}>
          <div
            style={{ transform: `scale(${1 / zoom})`, transformOrigin: "0 0", width: 260 }}
            role="tooltip"
            className="rounded-xl bg-foreground px-3 py-2 text-xs text-background shadow-float"
            data-testid="wiring-blocked"
          >
            {blocked}
          </div>
        </foreignObject>
      )}
    </g>
  );
}
