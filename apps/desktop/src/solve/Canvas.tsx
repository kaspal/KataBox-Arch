// The design canvas (ADR 0038): one living diagram, and two pairs of hands on it. In 2D React
// Flow does the selecting, wiring and resizing with see-through parts; in Iso our own pointer
// code works on the floor. Both write the same saved positions, wiring is checked against Rust's
// rule table either way, and everything works from the keyboard.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ComponentKind, Flavour, Node, Point, Protocol, Registry } from "@/bindings";
import { useAiFocus } from "@/ai/focus";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Flow } from "@/flow/flow";
import { FlowView } from "@/flow/FlowView";
import { Legend, travelsIn } from "@/flow/Legend";
import type { FlowTag, FlowWire, RingState } from "@/flow/types";
import { reducedMotion, useReducedMotion, useRootSetting } from "@/lib/motion";
import { EDGE_LABELS, PACKET_DENSITIES, useSnap, type PacketDensity } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { registerCanvasAdd, type AddRequest } from "@/solve/bridge";
import { FlatHands } from "@/solve/canvas/FlatHands";
import { IsoHands, type Connect } from "@/solve/canvas/IsoHands";
import { useLoads } from "@/solve/canvas/loads";
import { between, FIT_MIN_ZOOM, GRID, frameFlat, isTyping, roomFor, snapTo, useUnmoved, Ways, WaysContext, type Hands } from "@/solve/canvas/shared";
import { CanvasContext, useCanvas } from "@/solve/context";
import { copiesOf, diagramOf, flowWords } from "@/solve/diagram";
import { EmptyCanvas } from "@/solve/EmptyCanvas";
import { FloatingPicker } from "@/solve/FloatingPicker";
import { cycle, nearestInDirection, type Direction, type Placed } from "@/solve/keyboardWiring";
import { usePulse } from "@/solve/problem/runHistory";
import { ZoomControls } from "@/solve/canvas/ZoomControls";
import { TipBar } from "@/solve/quiet/TipBar";
import { defaultProps, flavourName, kindName, kindSpec } from "@/solve/registry";
import { isActive, onFrame, useRun } from "@/solve/run/runStore";
import { useProblemMode } from "@/solve/problem/context";
import { AskCard, AskNumbers } from "@/solve/ask/AskCard";
import { useChosenAsk, useShownAsks } from "@/solve/ask/askStore";
import { askTags } from "@/solve/ask/askWords";
import { ReplayCard } from "@/solve/problem/ReplayCard";
import { WhatIf } from "@/solve/run/WhatIf";
import { useTelemetry } from "@/solve/run/telemetry";
import { CARD_H, CARD_W, NOTE_SIZE, ZONE_SIZE, useEditor } from "@/solve/store";
import { useCanvasView, type CanvasView } from "@/solve/view";
import { checkWire, makeWiring } from "@/solve/wiring";

export { FIT_MIN_ZOOM, GRID };
export const KIND_MIME = "application/x-katabox-arch-item";
const SPACING: Record<PacketDensity, number> = { few: 2.5, normal: 1, many: 0.5 };
/** Room for what stands on the canvas: the hint and the switch above, the tip below. */
const SLIDE_MS = 260;

type Picker =
  | { type: "flavour"; kind: ComponentKind; at: Point; screen: Point; free: boolean }
  | { type: "protocol"; from: string; to: string; protocols: Protocol[]; screen: Point };

function useAltKey() {
  const [alt, setAlt] = useState(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => setAlt(e.altKey), off = () => setAlt(false);
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", on);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("keyup", on);
      window.removeEventListener("blur", off);
    };
  }, []);
  return alt;
}

/** The row with the zoom is this high when a question's numbers stand in it: names keep clear of them. */
const NUMBERS_H = 56;
const isFree = (parts: readonly { position: Point }[], q: Point) => parts.every((n) => Math.abs(n.position.x + CARD_W / 2 - q.x) >= CARD_W - 24 || Math.abs(n.position.y + CARD_H / 2 - q.y) >= CARD_H + 32);
/** Beside the part `at`, where the next part of a design usually goes: right of it, else below. */
export function nextTo(parts: readonly { position: Point }[], at: Point, inView: (p: Point) => boolean): Point | null {
  const c = { x: at.x + CARD_W / 2, y: at.y + CARD_H / 2 };
  return [{ x: c.x + 232, y: c.y }, { x: c.x, y: c.y + 144 }, { x: c.x, y: c.y - 144 }, { x: c.x - 232, y: c.y }].find((p) => isFree(parts, p) && inView(p)) ?? null;
}
/** The free place nearest to `p` (a part's centre) that hides no other part. */
export function freeSpot(parts: readonly { position: Point }[], p: Point): Point {
  const free = (q: Point) => isFree(parts, q);
  let best = p, least = Infinity;
  for (let row = -5; row <= 5; row++)
    for (let col = -5; col <= 5; col++) {
      const q = { x: p.x + col * 232, y: p.y + row * 128 }, far = Math.abs(col) * 232 + Math.abs(row) * 200 + (col < 0 ? 4 : 0) + (row < 0 ? 6 : 0);
      if (far < least && free(q)) {
        best = q;
        least = far;
      }
    }
  return best;
}

export function Canvas({ registry }: { registry: Registry }) {
  const wiring = useMemo(() => makeWiring(registry), [registry]);
  const ctx = useMemo(() => ({ registry, wiring }), [registry, wiring]);
  const [ways] = useState(() => new Ways());
  return (
    <CanvasContext.Provider value={ctx}>
      <WaysContext.Provider value={ways}>
        <CanvasInner ways={ways} />
      </WaysContext.Provider>
    </CanvasContext.Provider>
  );
}

function CanvasInner({ ways }: { ways: Ways }) {
  const { t, i18n } = useTranslation();
  const { registry, wiring } = useCanvas();
  const doc = useEditor((s) => s.doc), selection = useEditor((s) => s.selection), dragging = useEditor((s) => s.dragging);
  const store = useEditor.getState;
  const view = useCanvasView((s) => s.view), flat = view === "edit";
  const [snap] = useSnap();
  const snapping = snap && !useAltKey();
  const wrapper = useRef<HTMLDivElement>(null);
  const [flow, setFlow] = useState<Flow | null>(null);
  const [hands, setHands] = useState<Hands | null>(null);
  const [zoom, setZoom] = useState(1);
  const [picker, setPicker] = useState<Picker | null>(null);
  const [connect, setConnect] = useState<Connect | null>(null);
  const [announce, setAnnounce] = useState("");
  const onZoom = useCallback((z: number) => setZoom((was) => (Math.round(was * 100) === Math.round(z * 100) ? was : z)), []);

  // --- Names ------------------------------------------------------------------------
  // Screen-reader names (M7.1): "Primary, PostgreSQL SQL Database, 3 instances".
  const named = useUnmoved(doc.nodes);
  const names = useMemo(() => {
    const byId = new Map(named.map((n) => [n.id, n])), wires = new Map(doc.edges.map((e) => [e.id, e]));
    const short = (id: string) => {
      const n = byId.get(id);
      return n ? n.label.trim() || flavourName(t, n.flavour) : id;
    };
    return {
      short,
      part: (id: string) => {
        const n = byId.get(id);
        if (!n) return id;
        const inst = n.props.instances ?? defaultProps(kindSpec(registry, n.kind), n.flavour).instances;
        return [short(id), `${flavourName(t, n.flavour)} ${kindName(t, n.kind)}`, ...(typeof inst === "number" ? [t("canvas.instances", { count: inst })] : [])].join(", ");
      },
      wire: (id: string) => {
        const e = wires.get(id);
        return e ? t("canvas.edgeAria", { protocol: t(`protocol.${e.protocol}`), from: short(e.from), to: short(e.to) }) : id;
      },
    };
  }, [named, doc.edges, registry, t]);

  // --- The picture --------------------------------------------------------------------
  const check = useMemo(() => (connect?.target ? checkWire(wiring, doc.nodes, doc.edges, connect.from, connect.target) : null), [connect, wiring, doc.nodes, doc.edges]);
  const pulsing = usePulse((s) => s.id), marked = useAiFocus((s) => s.highlight);
  const labels = useRootSetting("edgeLabels", "always", EDGE_LABELS), cardLoad = useRootSetting("cardLoad", "on", ["on", "off"] as const) === "on";
  const density = useRootSetting("packets", "normal", PACKET_DENSITIES), reduced = useReducedMotion();
  const status = useRun((s) => s.status), info = useRun((s) => s.info), live = status !== "idle" && info !== null;
  const rates = useTelemetry((s) => (reduced ? s.edgeRates : null));
  const running = isActive(status), problem = useProblemMode();
  const asks = useShownAsks(), asked = useChosenAsk(), gone = useRun((s) => !!asks && !!s.frame && s.frame.tMs >= asks.at_s * 1000);
  const all = useLoads();
  // The people using the system are not a part that can be busy.
  const loads = useMemo(() => all && Object.fromEntries(Object.entries(all).filter(([id]) => doc.nodes.some((n) => n.id === id && n.kind !== "client"))), [all, doc.nodes]);
  const rings = useMemo(() => {
    const r: Record<string, RingState> = {};
    for (const id of selection) r[id] = "select";
    // What an answer or a verdict points at shows as that, selected or not.
    for (const id of marked) r[id] = "mark";
    if (pulsing) r[pulsing] = "mark";
    if (connect) {
      r[connect.from] = "source";
      if (connect.target) r[connect.target] = check?.ok ? "ok" : "blocked";
    }
    return r;
  }, [marked, pulsing, selection, connect, check]);
  const still = useMemo(() => {
    const copies = (n: Node) => copiesOf({ props: { ...defaultProps(kindSpec(registry, n.kind), n.flavour), ...n.props } });
    const range = (g: (typeof doc.groups)[number]) => {
      if (!g.scaling) return "";
      const p = { ...defaultProps(kindSpec(registry, "autoscale"), g.scaling.flavour), ...g.scaling.props };
      return `${String(p.min_instances)}–${String(p.max_instances)} · ${flavourName(t, g.scaling.flavour)}`;
    };
    const d = diagramOf(t, { nodes: [...named], edges: doc.edges, groups: doc.groups, notes: doc.notes });
    return {
      ...d,
      parts: d.parts.map((p, i) => ({ ...p, copies: copies(named[i]!) })),
      zones: d.zones!.map((z, i) => ({ ...z, label: [z.label.trim(), t(`canvas.zone.${doc.groups[i]!.kind}`), range(doc.groups[i]!)].filter(Boolean).join(" · ") })),
    };
  }, [named, doc.edges, doc.groups, doc.notes, registry, t]);
  const base = useMemo(
    () => ({
      ...still,
      parts: still.parts.map((p, i) => {
        const at = doc.nodes[i]!.position, x = at.x + CARD_W / 2, y = at.y + CARD_H / 2;
        return p.x === x && p.y === y ? p : { ...p, x, y };
      }),
    }),
    [still, doc.nodes],
  );
  const diagram = useMemo(() => {
    const compact = new Intl.NumberFormat(i18n.language, { notation: "compact", maximumFractionDigits: 1 });
    const wire = (w: FlowWire): FlowWire => {
      const chosen = selection.includes(w.id), rate = live && rates ? rates[w.id] : undefined;
      return { ...w, ring: chosen ? "select" : undefined, labelShown: labels === "always" || (labels === "never" ? chosen : undefined), rateText: rate === undefined ? undefined : t("canvas.rate", { rate: compact.format(rate) }) };
    };
    const tags: FlowTag[] = [...marked.map((id) => ({ at: id, text: t("ai.markedShort"), tone: "info" as const })), ...askTags(t, i18n.language, asks, asked?.key ?? null, gone, doc.nodes)];
    const chosen = (id: string) => (rings[id] === "select" ? ("select" as const) : undefined);
    return {
      parts: base.parts.map((p) => (rings[p.id] ? { ...p, ring: rings[p.id] } : p)),
      wires: base.wires.map(wire),
      zones: base.zones.map((z) => ({ ...z, ring: chosen(z.id) })),
      notes: base.notes!.map((n) => ({ ...n, ring: chosen(n.id) })),
      tags,
    };
  }, [base, rings, selection, labels, live, rates, marked, asks, asked, gone, doc.nodes, i18n.language, t]);
  const words = useMemo(() => flowWords(t, i18n.language), [t, i18n.language]);

  useEffect(() => onFrame((f) => flow?.push(f)), [flow]);
  // For the scripts that measure and drive the editor in a development build.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __arch: { flow, editor: useEditor, view: useCanvasView } });
  }, [flow]);
  useEffect(() => flow?.setSpacing(SPACING[density]), [flow, density]);
  useLayoutEffect(() => flow?.freeze(dragging), [flow, dragging]);
  useEffect(() => {
    ways.attach(flow);
    return () => ways.attach(null);
  }, [ways, flow]);

  // What floats over the canvas, measured: the design is framed clear of it, and again when it
  // gets higher or lower (a run starts, a replay says which test it is, a tip arrives).
  const above = useRef<HTMLDivElement>(null), zoomRow = useRef<HTMLDivElement>(null), tipRow = useRef<HTMLDivElement>(null);
  const room = useCallback(() => roomFor(wrapper.current?.clientHeight ?? 0, above.current?.offsetHeight || 48, zoomRow.current?.offsetHeight || 44, tipRow.current?.offsetHeight ?? 0, isActive(useRun.getState().status) && (zoomRow.current?.offsetHeight ?? 0) < NUMBERS_H), []);
  const pad = useCallback((): [number, number, number, number] => {
    const r = room();
    return [r.top, 40, r.bottom, 40];
  }, [room]);
  useEffect(() => {
    if (!hands || typeof ResizeObserver === "undefined") return;
    let was = "";
    const ro = new ResizeObserver(() => {
      const r = room(), now = `${r.top},${r.bottom}`;
      if (was && was !== now) hands.refit();
      was = now;
    });
    for (const el of [above.current, zoomRow.current, tipRow.current]) if (el) ro.observe(el);
    return () => ro.disconnect();
  }, [hands, room]);

  // In a low canvas a tall design stands beside the list of what could go wrong, not under it.
  const [size, setSize] = useState([0, 0]);
  useEffect(() => {
    const el = wrapper.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const beside = view === "edit" && between(doc, size[0]!, size[1]!) !== null;

  // --- Two views, one camera -------------------------------------------------------------
  // The hands of a view come on when its camera has arrived.
  const [arrived, setArrived] = useState(view);
  useEffect(() => {
    if (arrived === view) return;
    if (!flow || reducedMotion()) {
      setArrived(view);
      return;
    }
    const wait = setInterval(() => !flow.turning && setArrived(view), 30);
    return () => clearInterval(wait);
  }, [arrived, view, flow]);
  // A design that changed since a view last showed it is framed again when that view comes back.
  const seen = useRef({ edit: view === "edit" ? doc : null, watch: null as typeof doc | null, was: view });
  useLayoutEffect(() => {
    const s = seen.current;
    if (!flow) return;
    if (s.was !== view) {
      if (view === "watch" && s.watch !== doc) flow.fit(false);
      if (view === "edit" && s.edit !== doc) {
        const box = wrapper.current, vp = frameFlat(doc, box?.clientWidth ?? 0, box?.clientHeight ?? 0, room());
        if (vp) store().setViewport(vp);
      }
      if (view === "edit") {
        const vp = store().viewport;
        flow.setFlat(vp.x, vp.y, vp.zoom);
      }
      s.was = view;
    }
    s[view] = doc;
  }, [flow, view, doc, store, room]);
  const docId = useRef(doc.id);
  useLayoutEffect(() => {
    if (!flow || docId.current === doc.id) return;
    docId.current = doc.id;
    flow.fit(false);
  }, [flow, doc.id]);

  // --- Positions ---------------------------------------------------------------------------
  const toLocal = useCallback((client: Point): Point => {
    const r = wrapper.current?.getBoundingClientRect();
    return { x: client.x - (r?.left ?? 0), y: client.y - (r?.top ?? 0) };
  }, []);
  const middle = useCallback((): Point => {
    const r = wrapper.current?.getBoundingClientRect();
    return { x: (r?.left ?? 0) + (r?.width ?? 800) / 2, y: (r?.top ?? 0) + (r?.height ?? 600) / 2 };
  }, []);
  /** Top-left for an item of size `size` centred on `p`, snapped when snapping is on. */
  const placeAt = useCallback(
    (p: Point, size: { w: number; h: number }): Point => {
      const x = p.x - size.w / 2, y = p.y - size.h / 2;
      return snapping ? { x: snapTo(x), y: snapTo(y) } : { x, y };
    },
    [snapping],
  );
  /** Where a part asked for by name goes: beside the selected one, else near `centre`. */
  const spot = useCallback(
    (centre: Point): Point => {
      const { doc: d, selection: sel } = store(), at = sel.length === 1 ? d.nodes.find((n) => n.id === sel[0]) : undefined, r = wrapper.current?.getBoundingClientRect();
      const inView = (p: Point) => {
        const c = hands?.toClient(p);
        return !!c && !!r && c.x > r.left + 70 && c.x < r.right - 70 && c.y > r.top + 90 && c.y < r.bottom - 110;
      };
      return (at && nextTo(d.nodes, at.position, inView)) ?? freeSpot(d.nodes, centre);
    },
    [hands, store],
  );
  /** A part, or for a wrapper kind (Autoscaling) a frame holding its policy. */
  const placeKind = useCallback(
    (kind: ComponentKind, flavour: Flavour, centre: Point, free: boolean) => {
      if (kindSpec(registry, kind).placement === "wrapper") store().addGroup("autoscale", placeAt(centre, ZONE_SIZE.autoscale), { flavour, props: {} });
      else store().addNode(registry, kind, flavour, placeAt(free ? spot(centre) : centre, { w: CARD_W, h: CARD_H }));
    },
    [placeAt, registry, store, spot],
  );
  const early = useRef<[AddRequest, Point | undefined][]>([]);
  const add = useCallback(
    (req: AddRequest, at?: Point) => {
      if (!hands) {
        // The view is still turning or opening: put it down when its hands are there.
        early.current.push([req, at]);
        return;
      }
      const client = at ?? middle(), where = hands.toDesign(client), s = store();
      if ("pattern" in req) s.insertDesign(req.pattern, where);
      else if ("kind" in req) {
        // Put down by hand: exactly there. Asked for by name: the nearest free place.
        if (req.pick) setPicker({ type: "flavour", kind: req.kind, at: where, screen: toLocal(client), free: !at });
        else placeKind(req.kind, kindSpec(registry, req.kind).default_flavour, where, !at);
      } else if (req.meta === "note") s.addNote(placeAt(where, NOTE_SIZE));
      else s.addGroup(req.meta, placeAt(where, ZONE_SIZE[req.meta]));
    },
    [hands, middle, placeAt, placeKind, registry, store, toLocal],
  );
  useEffect(() => {
    if (hands) for (const [req, at] of early.current.splice(0)) add(req, at);
  }, [add, hands]);
  // Take add requests (palette, patterns) only once the view knows where it looks.
  useEffect(() => (hands ? registerCanvasAdd((req) => add(req)) : undefined), [add, hands]);

  // H6: fit the design in view when asked (a draft loaded). A9: an answer's parts come into view.
  const fitRequest = useEditor((s) => s.fitRequest), fitted = useRef(0);
  useEffect(() => {
    if (!hands || fitRequest === fitted.current) return;
    fitted.current = fitRequest;
    hands.fit(undefined, false);
  }, [fitRequest, hands]);
  const aiFocus = useAiFocus((s) => s.focus), focused = useRef(0);
  useEffect(() => {
    if (!hands || aiFocus.n === focused.current || aiFocus.ids.length === 0) return;
    focused.current = aiFocus.n;
    hands.fit(aiFocus.ids);
  }, [aiFocus, hands]);

  // --- Drag and drop from the library ----------------------------------------------------------
  const onDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes(KIND_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };
  const onDrop = (e: React.DragEvent) => {
    const raw = e.dataTransfer.getData(KIND_MIME);
    if (!raw) return;
    e.preventDefault();
    add({ ...(JSON.parse(raw) as AddRequest), pick: true }, { x: e.clientX, y: e.clientY });
  };

  // --- Wiring ------------------------------------------------------------------------------------
  const wire = useCallback(
    (from: string, to: string) => {
      const s = store(), ok = checkWire(wiring, s.doc.nodes, s.doc.edges, from, to);
      if (!ok.ok) {
        setAnnounce(t(`wiring.reason.${ok.reason}`));
        return;
      }
      if (ok.protocols.length === 1) {
        s.addEdge(from, to, ok.protocols[0]!);
        setAnnounce(t("wiring.added", { protocol: t(`protocol.${ok.protocols[0]!}`) }));
        return;
      }
      const n = s.doc.nodes.find((x) => x.id === to), p = { x: (n?.position.x ?? 0) + CARD_W / 2, y: (n?.position.y ?? 0) + CARD_H };
      setPicker({ type: "protocol", from, to, protocols: ok.protocols, screen: toLocal(hands?.toClient(p) ?? p) });
    },
    [hands, store, t, toLocal, wiring],
  );

  /** Where the parts stand as the user sees them: the arrow keys follow the screen. */
  const placed = useCallback(
    (): Placed[] =>
      store().doc.nodes.map((n) => {
        const c = { x: n.position.x + CARD_W / 2, y: n.position.y + CARD_H / 2 }, p = flat || !hands ? c : hands.toClient(c);
        return { id: n.id, x: p.x, y: p.y };
      }),
    [store, flat, hands],
  );
  const describeTarget = (from: string, target: string) => {
    const s = store(), ok = checkWire(wiring, s.doc.nodes, s.doc.edges, from, target), name = names.short(target);
    setAnnounce(ok.ok ? t("wiring.keyboard.target", { name, protocols: ok.protocols.map((p) => t(`protocol.${p}`)).join(", ") }) : t("wiring.keyboard.blocked", { name, reason: t(`wiring.reason.${ok.reason}`) }));
  };
  const onKeyDownCapture = (e: React.KeyboardEvent) => {
    if (isTyping(e.target) || picker) return;
    const s = store();
    if (!connect) {
      const only = s.selection.length === 1 ? s.doc.nodes.find((n) => n.id === s.selection[0]) : undefined;
      if ((e.key === "c" || e.key === "C") && !e.ctrlKey && !e.metaKey && !e.altKey && only) {
        e.preventDefault();
        e.stopPropagation();
        setConnect({ from: only.id, target: null });
        setAnnounce(t("wiring.keyboard.start", { name: names.short(only.id) }));
      }
      return;
    }
    const arrows: Record<string, Direction> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
    let next: string | null | undefined;
    if (e.key in arrows) {
      const cards = placed(), at = cards.find((c) => c.id === (connect.target ?? connect.from));
      next = at ? (nearestInDirection(cards, at, arrows[e.key]!, [connect.from]) ?? connect.target) : null;
    } else if (e.key === "Tab") next = cycle(placed(), connect.target, e.shiftKey ? -1 : 1, [connect.from]);
    else if (e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setConnect(null);
      if (e.key === "Escape") setAnnounce(t("wiring.keyboard.cancelled"));
      else if (connect.target) wire(connect.from, connect.target);
      return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
    if (next) {
      setConnect({ from: connect.from, target: next });
      describeTarget(connect.from, next);
    }
  };
  // Stop connecting when its first part disappears.
  useEffect(() => {
    if (connect && !doc.nodes.some((n) => n.id === connect.from)) setConnect(null);
  }, [connect, doc.nodes]);

  // --- Picker results --------------------------------------------------------------------------------
  const back = () => {
    setPicker(null);
    wrapper.current?.focus();
  };
  const empty = doc.nodes.length === 0 && doc.groups.length === 0 && doc.notes.length === 0;
  const paper = selection.length === 1 && (doc.groups.some((g) => g.id === selection[0]) || doc.notes.some((n) => n.id === selection[0]));
  const hint = connect ? t("wiring.keyboard.hint") : flat ? t("canvas.hintFlat") : paper ? t("canvas.hintFlatOnly") : t("canvas.hintIso");
  return (
    <div ref={wrapper} className="kb-canvas @container relative h-full w-full overflow-hidden bg-canvas outline-none" onDragOver={onDragOver} onDrop={onDrop} onKeyDownCapture={onKeyDownCapture} tabIndex={-1} data-testid="canvas" data-canvas-view={flat ? "2d" : "iso"}>
      <FlowView
        diagram={diagram}
        view={flat ? "2d" : "iso"}
        measured={loads}
        source={live ? "live" : "calm"}
        edges={info?.edges}
        playing={!live || status === "playing"}
        ms={dragging ? 0 : SLIDE_MS}
        words={words}
        label={empty ? "" : t("canvas.alt", { count: doc.nodes.length })}
        pad={pad}
        exact
        loads={cardLoad}
        notes={!(flat && arrived === "edit")}
        className="absolute inset-0"
        testId="living-diagram"
        onFlow={setFlow}
      />
      {flat ? (
        <FlatHands key={doc.id} flow={flow} snapping={snapping} shown={arrived === "edit"} names={names} room={room} onReady={setHands} onZoom={onZoom} onWire={wire} />
      ) : (
        <IsoHands flow={flow} snapping={snapping} names={names} connect={connect} blocked={check && !check.ok ? t(`wiring.reason.${check.reason}`) : null} setConnect={setConnect} onReady={setHands} onZoom={onZoom} onWire={wire} />
      )}

      {empty && hands && <EmptyCanvas onStart={(d) => {
        store().insertDesign(d, hands.toDesign(middle()));
        store().requestFit();
      }} />}

      <div ref={above} className="pointer-events-none absolute inset-x-4 top-4 z-10 flex items-start justify-between gap-3">
        {connect ? null : problem?.results ? asked ? <AskCard item={asked} /> : <ReplayCard results={problem.results} /> : <WhatIf registry={registry} column={beside} />}
        {(connect || (!running && !problem?.results && !empty)) && <p className={cn("rounded-xl bg-card px-4 py-2.5 text-sm font-semibold shadow-card", !connect && "hidden @xl:block")} data-testid="canvas-hint">{hint}</p>}
        <ViewToggle view={view} />
      </div>
      <div className="pointer-events-none absolute inset-x-4 bottom-4 z-10 flex flex-col">
        <div ref={zoomRow} className="flex items-end justify-between gap-3">
          {empty ? <span /> : <ZoomControls zoom={zoom} hands={hands} />}
          {asked && live && <AskNumbers item={asked} className={flat ? "@3xl:mr-44" : undefined} />}
          {!empty && !running && status !== "finished" && <Legend show={travelsIn(diagram, live)} className={cn("hidden rounded-xl bg-card px-3 py-2 shadow-card", flat ? "@3xl:mr-44 @3xl:flex" : "@xl:flex")} />}
        </div>
        <div ref={tipRow} className="[&>section]:mt-3">
          <TipBar />
        </div>
      </div>

      {picker?.type === "flavour" && (
        <FloatingPicker
          title={t("canvas.pickFlavour", { kind: kindName(t, picker.kind) })}
          options={kindSpec(registry, picker.kind).flavours.map((f) => ({ value: f.flavour, label: flavourName(t, f.flavour) }))}
          initial={kindSpec(registry, picker.kind).default_flavour}
          at={picker.screen}
          onPick={(f) => {
            placeKind(picker.kind, f, picker.at, picker.free);
            back();
          }}
          onCancel={() => setPicker(null)}
        />
      )}
      {picker?.type === "protocol" && (
        <FloatingPicker
          title={t("canvas.pickProtocol")}
          options={picker.protocols.map((p) => ({ value: p, label: t(`protocol.${p}`) }))}
          at={picker.screen}
          onPick={(p) => {
            store().addEdge(picker.from, picker.to, p);
            setAnnounce(t("wiring.added", { protocol: t(`protocol.${p}`) }));
            back();
          }}
          onCancel={() => setPicker(null)}
        />
      )}
      <div className="sr-only" role="status" aria-live="polite" data-testid="canvas-announce">
        {announce}
      </div>
    </div>
  );
}

/** Iso and 2D: the same design from two sides, both to edit in. */
export function ViewToggle({ view }: { view: CanvasView }) {
  const { t } = useTranslation();
  return (
    <ToggleGroup type="single" variant="outline" size="lg" value={view} onValueChange={(v) => v && useCanvasView.getState().set(v as CanvasView)} aria-label={t("canvas.viewToggle")} className="pointer-events-auto ml-auto border-card-line bg-card shadow-card" data-testid="view-toggle">
      <ToggleGroupItem value="watch" className="px-4">
        {t("settings.viewValue.watch")}
      </ToggleGroupItem>
      <ToggleGroupItem value="edit" className="px-4">
        {t("settings.viewValue.edit")}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
