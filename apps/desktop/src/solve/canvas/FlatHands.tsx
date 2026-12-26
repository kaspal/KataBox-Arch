// The 2D editor's hands (ADR 0038): React Flow selects, marquees, wires, resizes and speaks to
// screen readers. Its parts and wires are see-through; the living diagram draws under them and
// looks exactly where React Flow looks, in the same frame.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ConnectionMode, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow, type Connection, type Edge as RFEdge, type EdgeChange, type EdgeTypes, type NodeChange, type NodeTypes } from "@xyflow/react";
import { useTranslation } from "react-i18next";
import type { Design, Edge, Group, Node, Note, Point } from "@/bindings";
import type { Flow } from "@/flow/flow";
import { reducedMotion } from "@/lib/motion";
import { useCanvas } from "@/solve/context";
import { PartNode, type PartFlowNode } from "@/solve/canvas/PartNode";
import { cameraAgain, FIT_MIN_ZOOM, GRID, frameFlat, keeper, type Hands, type Left, type Room } from "@/solve/canvas/shared";
import { WireEdge, type WireFlowEdge } from "@/solve/canvas/WireEdge";
import { ConnectionLine } from "@/solve/edges/ConnectionLine";
import { NoteNode, type NoteFlowNode } from "@/solve/nodes/NoteNode";
import { ZoneNode, type ZoneFlowNode } from "@/solve/nodes/ZoneNode";
import { kindSpec } from "@/solve/registry";
import { CARD_H, CARD_W, useEditor } from "@/solve/store";
import { checkWire } from "@/solve/wiring";

const nodeTypes: NodeTypes = { component: PartNode, zone: ZoneNode, note: NoteNode };
const edgeTypes: EdgeTypes = { wire: WireEdge };
type FlowNode = PartFlowNode | ZoneFlowNode | NoteFlowNode;
const BOX = { width: CARD_W, height: CARD_H };

type Props = {
  flow: Flow | null;
  snapping: boolean;
  /** The camera has arrived: until then the diagram is still turning. */
  shown: boolean;
  names: { part: (id: string) => string; wire: (id: string) => string };
  /** What must stay clear above and below the design. */
  room: () => Room;
  onReady: (hands: Hands | null) => void;
  onZoom: (zoom: number) => void;
  onWire: (from: string, to: string) => void;
};

export function FlatHands(props: Props) {
  return (
    <ReactFlowProvider>
      <Inner {...props} />
    </ReactFlowProvider>
  );
}

/** The camera outlives the canvas: another page may be on screen while the window changes. */
let left: Left | null = null;
type Drawn = Pick<Design, "nodes" | "groups" | "notes">;
/** Only what is drawn counts: the design also keeps where the camera is. */
const same = (a: Drawn | null, b: Drawn) => !!a && a.nodes === b.nodes && a.groups === b.groups && a.notes === b.notes;

function Inner({ flow, snapping, shown, names, room, onReady, onZoom, onWire }: Props) {
  const { t } = useTranslation();
  const { registry, wiring } = useCanvas();
  const doc = useEditor((s) => s.doc), selection = useEditor((s) => s.selection), store = useEditor.getState;
  const rf = useReactFlow<FlowNode, WireFlowEdge>();
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  // The diagram reads the transform React Flow has put on the page, at the start of its own
  // frame: both are painted together, so nothing trails while panning.
  useLayoutEffect(() => {
    const el = host.current?.querySelector<HTMLElement>(".react-flow__viewport");
    if (!flow || !el || !ready) return;
    const read = () => {
      const m = /translate\(([-\d.e]+)px,\s*([-\d.e]+)px\)\s*scale\(([-\d.e]+)\)/.exec(el.style.transform);
      if (m) flow.setFlat(Number(m[1]), Number(m[2]), Number(m[3]));
    };
    read();
    flow.onFrame = read;
    const seen = new MutationObserver(() => flow.kick());
    seen.observe(el, { attributes: true, attributeFilter: ["style"] });
    return () => {
      seen.disconnect();
      if (flow.onFrame === read) flow.onFrame = null;
    };
  }, [flow, ready]);

  // A design that was just framed is framed again at a new size (the panels settle while a page
  // opens). After that, what was in the middle stays in the middle, as in the Iso view.
  const framed = useRef<typeof doc | null>(null);
  const frame = useCallback((duration = 0) => {
    const { doc: d } = store(), el = host.current, vp = el && frameFlat(d, el.clientWidth, el.clientHeight, room());
    framed.current = d;
    if (vp) void rf.setViewport(vp, { duration });
  }, [rf, store, room]);
  useEffect(() => {
    const el = host.current;
    if (!ready || !el) return;
    let was = [el.clientWidth, el.clientHeight];
    const again = cameraAgain(left, store().viewport, store().doc, was[0]!, was[1]!, room());
    const at = store().viewport, whole = frameFlat(store().doc, was[0]!, was[1]!, room());
    // Shown whole when it closed, or framed by the canvas for this very opening.
    if ((left?.whole && left.viewport === at) || (whole && Math.hypot(whole.x - at.x, whole.y - at.y) < 2 && Math.abs(whole.zoom - at.zoom) < 0.001)) framed.current = store().doc;
    if (again) void rf.setViewport(again);
    const ro = new ResizeObserver(() => {
      const now = [el.clientWidth, el.clientHeight], vp = rf.getViewport();
      if (was[0] && now[0] && (was[0] !== now[0] || was[1] !== now[1])) {
        if (same(framed.current, store().doc)) frame();
        else void rf.setViewport({ ...vp, x: vp.x + (now[0]! - was[0]!) / 2, y: vp.y + (now[1]! - was[1]!) / 2 });
      }
      was = now;
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      left = { viewport: store().viewport, w: was[0]!, h: was[1]!, whole: same(framed.current, store().doc) };
    };
  }, [ready, rf, frame, store, room]);

  useEffect(() => {
    if (!ready) return;
    const still = () => reducedMotion();
    onReady({
      toDesign: (p) => rf.screenToFlowPosition(p, { snapToGrid: false }),
      toClient: (p) => rf.flowToScreenPosition(p),
      zoomBy: (f) => void (f > 1 ? rf.zoomIn() : rf.zoomOut()),
      fit: (ids, animate = true) =>
        ids?.length
          ? void rf.fitView({ nodes: ids.map((id) => ({ id })), padding: 0.4, maxZoom: 1, minZoom: FIT_MIN_ZOOM, duration: still() || !animate ? 0 : 300 })
          : frame(still() || !animate ? 0 : 200),
      refit: () => {
        if (same(framed.current, store().doc)) frame(still() ? 0 : 200);
      },
    });
    return () => onReady(null);
  }, [ready, rf, onReady, frame, store]);

  const selected = useMemo(() => new Set(selection), [selection]);
  // A part that is dragged changes; its neighbours keep their elements and are not drawn again.
  const parts = useMemo(() => keeper((n: Node, on: boolean): PartFlowNode => ({ id: n.id, type: "component", position: n.position, data: { node: n }, selected: on, ...BOX, measured: BOX, ariaLabel: names.part(n.id) })), [names]);
  const zones = useMemo(
    () =>
      keeper((g: Group, on: boolean): ZoneFlowNode => ({
        id: g.id,
        type: "zone",
        position: g.position,
        data: { group: g },
        width: g.size.w,
        height: g.size.h,
        measured: { width: g.size.w, height: g.size.h },
        style: { width: g.size.w, height: g.size.h },
        className: "kb-zone",
        dragHandle: ".kb-zone-handle",
        selected: on,
        zIndex: g.kind === "region" ? -2 : -1,
        ariaLabel: `${t(`canvas.zone.${g.kind}`)} ${g.label}`.trim(),
      })),
    [t],
  );
  const notes = useMemo(
    () =>
      keeper((n: Note, on: boolean): NoteFlowNode => ({
        id: n.id,
        type: "note",
        position: n.position,
        data: { note: n, maxLength: registry.limits.max_note },
        width: n.size.w,
        height: n.size.h,
        measured: { width: n.size.w, height: n.size.h },
        style: { width: n.size.w, height: n.size.h },
        selected: on,
        ariaLabel: t("canvas.noteAria", { text: n.text.slice(0, 60) }),
      })),
    [registry, t],
  );
  const nodes = useMemo<FlowNode[]>(() => [...zones(doc.groups, selected), ...notes(doc.notes, selected), ...parts(doc.nodes, selected)], [doc.groups, doc.notes, doc.nodes, selected, zones, notes, parts]);
  const wires = useMemo(() => keeper((e: Edge, on: boolean): WireFlowEdge => ({ id: e.id, source: e.from, target: e.to, type: "wire", data: { protocol: e.protocol }, selected: on, ariaLabel: names.wire(e.id) })), [names]);
  const edges = useMemo(() => wires(doc.edges, selected), [doc.edges, selected, wires]);

  const onNodesChange = useCallback(
    (changes: NodeChange<FlowNode>[]) => {
      const s = store(), moves: { id: string; position: Point }[] = [], removed: string[] = [];
      let sel: Set<string> | null = null;
      for (const c of changes) {
        if (c.type === "position" && c.position) moves.push({ id: c.id, position: { x: c.position.x, y: c.position.y } });
        else if (c.type === "dimensions" && c.dimensions && c.setAttributes) {
          // Someone pulls at a corner.
          const size = { w: c.dimensions.width, h: c.dimensions.height };
          if (s.doc.groups.some((g) => g.id === c.id)) s.updateGroup(c.id, { size });
          else if (s.doc.notes.some((n) => n.id === c.id)) s.updateNote(c.id, { size });
        } else if (c.type === "select") {
          sel ??= new Set(s.selection);
          if (c.selected) sel.add(c.id);
          else sel.delete(c.id);
        } else if (c.type === "remove") removed.push(c.id);
      }
      if (moves.length) s.moveItems(moves);
      if (sel) s.setSelection([...sel]);
      if (removed.length) s.removeItems(removed);
    },
    [store],
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChange<WireFlowEdge>[]) => {
      const s = store(), removed: string[] = [];
      let sel: Set<string> | null = null;
      for (const c of changes) {
        if (c.type === "select") {
          sel ??= new Set(s.selection);
          if (c.selected) sel.add(c.id);
          else sel.delete(c.id);
        } else if (c.type === "remove") removed.push(c.id);
      }
      if (sel) s.setSelection([...sel]);
      if (removed.length) s.removeItems(removed);
    },
    [store],
  );
  const begin = useCallback(() => store().beginDrag(), [store]), end = useCallback(() => store().endDrag(), [store]);
  const isValidConnection = useCallback((c: Connection | RFEdge) => checkWire(wiring, store().doc.nodes, store().doc.edges, c.source, c.target).ok, [store, wiring]);

  return (
    <div
      ref={host}
      className="absolute inset-0"
      style={shown ? undefined : { opacity: 0, pointerEvents: "none" }}
      // A connection with the keyboard shows its name, as one under the pointer does.
      onFocusCapture={(e) => {
        const id = (e.target as Element).closest?.(".react-flow__edge")?.getAttribute("data-id");
        if (id) flow?.setHover({ type: "wire", id });
      }}
      onBlurCapture={(e) => (e.target as Element).closest?.(".react-flow__edge") && flow?.setHover(null)}
    >
      <ReactFlow<FlowNode, WireFlowEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={() => {
          setReady(true);
          onZoom(rf.getZoom());
        }}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStart={begin}
        onNodeDragStop={end}
        onSelectionDragStart={begin}
        onSelectionDragStop={end}
        onNodeMouseEnter={(_, n) => flow?.setHover({ type: n.type === "component" ? "part" : n.type === "zone" ? "zone" : "note", id: n.id })}
        onNodeMouseLeave={() => flow?.setHover(null)}
        onEdgeMouseEnter={(_, e) => flow?.setHover({ type: "wire", id: e.id })}
        onEdgeMouseLeave={() => flow?.setHover(null)}
        onConnect={(c) => onWire(c.source, c.target)}
        isValidConnection={isValidConnection}
        connectionMode={ConnectionMode.Loose}
        connectionLineComponent={ConnectionLine}
        connectionRadius={28}
        defaultViewport={store().viewport}
        onMoveStart={(e) => {
          if (e) framed.current = null;
        }}
        onMove={(_, vp) => onZoom(vp.zoom)}
        onMoveEnd={(_, vp) => store().setViewport({ x: vp.x, y: vp.y, zoom: vp.zoom })}
        snapToGrid={snapping}
        snapGrid={[GRID, GRID]}
        elevateNodesOnSelect={false}
        elevateEdgesOnSelect={false}
        deleteKeyCode={["Delete", "Backspace"]}
        attributionPosition="bottom-center"
        minZoom={0.2}
        maxZoom={2.5}
        style={{ background: "transparent" }}
      >
        {nodes.length > 0 && <MiniMap
          className="kb-minimap"
          style={{ width: 150, height: 104 }}
          pannable
          zoomable
          position="bottom-right"
          ariaLabel={t("canvas.minimap")}
          // Inline colours: the minimap styles each node inline, so CSS classes don't apply.
          nodeColor={(n) => (n.type === "component" ? `var(--cat-${kindSpec(registry, (n as PartFlowNode).data.node.kind).category})` : n.type === "note" ? "var(--note)" : "transparent")}
          nodeStrokeColor={(n) => (n.type === "zone" ? "var(--zone-line)" : "transparent")}
          nodeStrokeWidth={3}
          bgColor="var(--card)"
          maskColor="color-mix(in srgb, var(--desk) 55%, transparent)"
        />}
      </ReactFlow>
    </div>
  );
}
