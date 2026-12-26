// The Iso editor's hands (ADR 0038): our own pointer code on the diagram's floor. It writes the
// same saved positions as the 2D view, on the same grid. Everything the pointer does has a key:
// each part, wire, zone and note is a button in reading order for the keyboard and a screen reader.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Spline } from "lucide-react";
import type { Point } from "@/bindings";
import type { Flow, Target } from "@/flow/flow";
import { UNIT } from "@/flow/camera";
import { GRID, isTyping, snapTo, type Hands } from "@/solve/canvas/shared";
import { statOf } from "@/solve/canvas/StatText";
import { useLoads } from "@/solve/canvas/loads";
import { useProblemMode } from "@/solve/problem/context";
import { useEditor } from "@/solve/store";

export type Connect = { from: string; target: string | null };
type Props = {
  flow: Flow | null;
  snapping: boolean;
  names: { part: (id: string) => string; wire: (id: string) => string };
  connect: Connect | null;
  /** Why the two parts pointed at cannot be connected, in words. */
  blocked: string | null;
  setConnect: (c: Connect | null) => void;
  onReady: (hands: Hands | null) => void;
  onZoom: (zoom: number) => void;
  onWire: (from: string, to: string) => void;
};
type Press = { mode: "press" | "move" | "pan" | "wire"; id: number; at: Point; last: Point; hit: Target | null; add: boolean; from: Point; items: { id: string; position: Point }[] };

/** The pointer must travel this far before a click becomes a drag. */
const SLACK = 4;

export function IsoHands({ flow, snapping, names, connect, blocked, setConnect, onReady, onZoom, onWire }: Props) {
  const { t } = useTranslation();
  const doc = useEditor((s) => s.doc), selection = useEditor((s) => s.selection), store = useEditor.getState;
  const pane = useRef<HTMLDivElement>(null), press = useRef<Press | null>(null), port = useRef<HTMLButtonElement>(null), line = useRef<SVGLineElement>(null), why = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState<Target | null>(null);
  // The part last pointed at keeps its port while the pointer is on its way there.
  const [near, setNear] = useState<string | null>(null);
  const pointer = useRef<Point>({ x: 0, y: 0 });
  const local = useCallback((p: Point): Point => {
    const r = pane.current?.getBoundingClientRect();
    return { x: p.x - (r?.left ?? 0), y: p.y - (r?.top ?? 0) };
  }, []);

  // The part whose port shows: the one being wired, pointed at, or the only one selected.
  const only = selection.length === 1 && doc.nodes.some((n) => n.id === selection[0]) ? selection[0]! : null;
  // Nobody wires during a replay.
  const replaying = !!useProblemMode()?.results;
  const portOf = replaying ? null : connect?.from ?? (over?.type === "part" ? over.id : (near ?? only));

  /** Whatever stands beside a part follows the picture. */
  const follow = useCallback(() => {
    if (!flow) return;
    onZoom(flow.isoFrame.k / UNIT);
    const b = portOf ? flow.boxOf(portOf) : null;
    if (port.current) {
      port.current.style.display = b ? "" : "none";
      if (b) port.current.style.transform = `translate(${b.x + b.w - 14}px, ${b.y - 12}px)`;
    }
    if (line.current && connect) {
      const a = flow.boxOf(connect.from), to = connect.target ? flow.boxOf(connect.target) : null, end = to ? { x: to.x + to.w / 2, y: to.y + to.h / 2 } : pointer.current;
      if (a) for (const [k, v] of Object.entries({ x1: a.x + a.w / 2, y1: a.y + a.h / 2, x2: end.x, y2: end.y })) line.current.setAttribute(k, String(v));
      if (why.current) why.current.style.transform = `translate(${Math.max(8, Math.min(end.x + 16, (pane.current?.clientWidth ?? 9999) - 276))}px, ${end.y + 14}px)`;
    }
  }, [flow, portOf, connect, onZoom]);
  useLayoutEffect(() => {
    if (!flow) return;
    flow.onDrawn = follow;
    flow.kick();
    return () => {
      if (flow.onDrawn === follow) flow.onDrawn = null;
    };
  }, [flow, follow]);

  useEffect(() => {
    const at = (p: Point) => local(p);
    onReady({
      toDesign: (p) => {
        const q = at(p), f = flow?.floorAt(q.x, q.y);
        return f ? { x: f[0], y: f[1] } : q;
      },
      toClient: (p) => {
        const r = pane.current?.getBoundingClientRect(), s = flow?.screenOf(p.x, p.y) ?? [p.x, p.y];
        return { x: s[0] + (r?.left ?? 0), y: s[1] + (r?.top ?? 0) };
      },
      zoomBy: (f) => flow?.zoomBy(f),
      fit: (ids, animate = true) => flow?.fit(animate, ids),
      refit: () => flow?.refit(),
    });
    return () => onReady(null);
  }, [flow, local, onReady]);

  // Wheel: zoom where the pointer is. React's own wheel listener cannot stop the page's.
  useEffect(() => {
    const el = pane.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local({ x: e.clientX, y: e.clientY });
      flow?.zoomBy(Math.pow(2, -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.02 : 0.002)), p.x, p.y);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [flow, local]);

  const point = (to: Target | null) => {
    setNear((n) => {
      if (to?.type === "part") return to.id;
      const b = n && flow?.boxOf(n), p = pointer.current;
      return b && p.x > b.x - 16 && p.x < b.x + b.w + 28 && p.y > b.y - 24 && p.y < b.y + b.h + 8 ? n : null;
    });
    setOver((o) => (o?.id === to?.id && o?.type === to?.type && o?.grip === to?.grip ? o : to));
    flow?.setHover(to);
  };
  const choose = (id: string, add: boolean) => {
    const s = store();
    if (!add) s.setSelection([id]);
    else s.setSelection(s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id]);
  };
  const reach = (from: string, p: Point) => {
    const hit = flow?.hit(p.x, p.y, 8), target = hit?.type === "part" && hit.id !== from ? hit.id : null;
    if (connect?.target !== target || connect.from !== from) setConnect({ from, target });
    flow?.kick();
  };

  const down = (e: React.PointerEvent) => {
    if ((e.button !== 0 && e.button !== 1) || !flow) return;
    const p = local({ x: e.clientX, y: e.clientY }), hit = flow.hit(p.x, p.y), f = flow.floorAt(p.x, p.y);
    // The keys (arrows, Escape) are heard here.
    pane.current?.focus({ preventScroll: true });
    pane.current?.setPointerCapture?.(e.pointerId);
    press.current = { mode: "press", id: e.pointerId, at: p, last: p, hit: e.button === 1 ? null : hit, add: e.shiftKey || e.ctrlKey || e.metaKey, from: { x: f[0], y: f[1] }, items: [] };
  };
  const move = (e: React.PointerEvent) => {
    if (!flow) return;
    const p = local({ x: e.clientX, y: e.clientY }), d = press.current;
    pointer.current = p;
    if (!d) {
      if (connect) reach(connect.from, p);
      else point(flow.hit(p.x, p.y));
      return;
    }
    if (d.mode === "press" && Math.hypot(p.x - d.at.x, p.y - d.at.y) > SLACK) {
      const hold = !connect && d.hit && (d.hit.type === "part" || d.hit.type === "note" || (d.hit.type === "zone" && d.hit.grip));
      d.mode = hold ? "move" : "pan";
      if (hold && d.hit) {
        const s = store();
        if (!s.selection.includes(d.hit.id)) choose(d.hit.id, d.add);
        const chosen = new Set(store().selection);
        d.items = [...s.doc.nodes, ...s.doc.groups, ...s.doc.notes].filter((x) => chosen.has(x.id)).map((x) => ({ id: x.id, position: x.position }));
        flow.freeze(true);
        s.beginDrag();
      }
    }
    if (d.mode === "move") {
      const f = flow.floorAt(p.x, p.y), dx = f[0] - d.from.x, dy = f[1] - d.from.y;
      store().moveItems(d.items.map((x) => ({ id: x.id, position: snapping ? { x: snapTo(x.position.x + dx), y: snapTo(x.position.y + dy) } : { x: x.position.x + dx, y: x.position.y + dy } })));
    } else if (d.mode === "pan") flow.panBy(p.x - d.last.x, p.y - d.last.y);
    else if (d.mode === "wire" && connect) reach(connect.from, p);
    d.last = p;
  };
  const up = (e: React.PointerEvent) => {
    const d = press.current;
    if (!d || !flow) return;
    press.current = null;
    pane.current?.releasePointerCapture?.(e.pointerId);
    if (d.mode === "move") {
      store().endDrag();
      return;
    }
    if (d.mode !== "press" || e.type === "pointercancel") return;
    if (connect) {
      // A click after "connect": on a part it wires, on the floor it stops.
      const target = d.hit?.type === "part" && d.hit.id !== connect.from ? d.hit.id : null, from = connect.from;
      setConnect(null);
      if (target) onWire(from, target);
      return;
    }
    if (d.hit) choose(d.hit.id, d.add);
    else if (!d.add) store().setSelection([]);
  };

  // The port: pull it to another part, or click it and then click the part.
  const portDown = (e: React.PointerEvent) => {
    if (!portOf || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = local({ x: e.clientX, y: e.clientY });
    pointer.current = p;
    press.current = { mode: "wire", id: e.pointerId, at: p, last: p, hit: null, add: false, from: p, items: [] };
    setConnect({ from: portOf, target: null });
  };
  const portMove = (e: React.PointerEvent) => {
    if (press.current?.mode !== "wire") return;
    e.stopPropagation();
    const p = local({ x: e.clientX, y: e.clientY });
    pointer.current = p;
    if (connect) reach(connect.from, p);
  };
  const portUp = (e: React.PointerEvent) => {
    const d = press.current;
    if (d?.mode !== "wire") return;
    e.stopPropagation();
    press.current = null;
    const p = local({ x: e.clientX, y: e.clientY });
    if (Math.hypot(p.x - d.at.x, p.y - d.at.y) <= SLACK) return; // Clicked: now pick the part.
    const c = connect;
    setConnect(null);
    if (c?.target) onWire(c.from, c.target);
  };

  // Delete works wherever the focus is, as in the 2D view, except in a field or a dialog.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.key !== "Delete" && e.key !== "Backspace") || isTyping(e.target) || (e.target instanceof Element && e.target.closest("[role=dialog]"))) return;
      const s = store();
      if (!s.selection.length) return;
      e.preventDefault();
      s.removeItems(s.selection);
      pane.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [store]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], s = store();
    if (e.key === "Escape") s.setSelection([]);
    if (!step || e.ctrlKey || e.metaKey) return;
    const chosen = [...s.doc.nodes, ...s.doc.groups, ...s.doc.notes].filter((x) => s.selection.includes(x.id));
    if (!chosen.length) return;
    e.preventDefault();
    const by = GRID * (e.shiftKey ? 4 : 1);
    s.moveItems(chosen.map((x) => ({ id: x.id, position: { x: x.position.x + step[0]! * by, y: x.position.y + step[1]! * by } })));
  };

  const item = (type: Target["type"], id: string, label: string) => (
    <li key={id}>
      <button type="button" aria-pressed={selection.includes(id)} data-testid={`iso-${type}`} data-id={id} onFocus={() => flow?.setHover({ type, id })} onBlur={() => flow?.setHover(null)} onClick={(e) => choose(id, e.shiftKey)}>
        {label}
      </button>
    </li>
  );
  const cursor = connect ? "crosshair" : over && (over.type !== "zone" || over.grip) ? (over.type === "wire" ? "pointer" : "grab") : "default";
  return (
    <div className="absolute inset-0 overflow-hidden" onKeyDown={onKeyDown} data-testid="iso-hands">
      <div ref={pane} tabIndex={-1} className="absolute inset-0 touch-none outline-none active:cursor-grabbing" style={{ cursor }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={(e) => !press.current && !connect && e.relatedTarget !== port.current && point(null)} data-testid="iso-pane" />
      {connect && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
          <line ref={line} stroke={blocked ? "var(--destructive)" : "var(--primary)"} strokeWidth={3} strokeLinecap="round" strokeDasharray={blocked ? "3 8" : "10 7"} />
        </svg>
      )}
      {connect && blocked && (
        <div ref={why} role="tooltip" className="pointer-events-none absolute left-0 top-0 w-65 rounded-xl bg-foreground px-3 py-2 text-xs text-background shadow-float" data-testid="wiring-blocked">
          {blocked}
        </div>
      )}
      <button
        ref={port}
        type="button"
        tabIndex={-1}
        aria-label={t("canvas.connectFrom", { name: portOf ? names.part(portOf) : "" })}
        title={t("canvas.portHint")}
        className="absolute left-0 top-0 grid size-7.5 cursor-crosshair touch-none place-items-center rounded-full border border-card-line bg-card text-primary shadow-float"
        style={{ display: "none" }}
        onPointerDown={portDown}
        onPointerMove={portMove}
        onPointerUp={portUp}
        onPointerCancel={portUp}
        data-testid="iso-port"
      >
        <Spline aria-hidden className="size-4" />
      </button>
      <IsoList label={t("canvas.isoList")}>
        {(stat) => (
          <>
            {doc.nodes.map((n) => item("part", n.id, [names.part(n.id), stat(n.id)].filter(Boolean).join(", ")))}
            {doc.edges.map((e) => item("wire", e.id, names.wire(e.id)))}
            {doc.groups.map((g) => item("zone", g.id, `${t(`canvas.zone.${g.kind}`)} ${g.label}`.trim()))}
            {doc.notes.map((n) => item("note", n.id, t("canvas.noteAria", { text: n.text.slice(0, 60) })))}
          </>
        )}
      </IsoList>
    </div>
  );
}

function IsoList({ label, children }: { label: string; children: (stat: (id: string) => string) => React.ReactNode }) {
  const { t } = useTranslation(), loads = useLoads();
  return (
    <ul className="sr-only" aria-label={label} data-testid="iso-list">
      {children((id) => (loads?.[id] ? statOf(t, loads[id]) : ""))}
    </ul>
  );
}
