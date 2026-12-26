// What the two pairs of hands on one design share: where a point on screen is in the design, how
// to move the camera, and the ways the wires take (drawn by the diagram, touched in the 2D view).
import { createContext, useContext, useRef, useSyncExternalStore } from "react";
import type { Design, Node, Point, Viewport } from "@/bindings";
import type { Flow } from "@/flow/flow";
import { along, toSvg, track } from "@/flow/route";
import { CARD_H, CARD_W } from "@/solve/store";

export const GRID = 8;
/** "Fit the design" never zooms out past this in 2D: names stay readable (F5; the diagram keeps
 * its text at reading size while the parts get smaller). */
export const FIT_MIN_ZOOM = 0.55;
/** On a big screen a small design may grow this far past its real size. */
export const FIT_MAX_ZOOM = 1.6;
/** A view this big (px) shows a design at its real size at most; a larger one lets it grow. */
const REAL = { w: 1400, h: 800 };
/** Room kept free for what floats over the canvas. */
export type Room = { top: number; bottom: number };
const ROOM: Room = { top: 84, bottom: 132 }, SIDE = 48;
/** A canvas lower than this has no room to spare. */
const LOW = 480;
/** There the lowest part keeps this much free under it: its name, product and load may stand there. */
const LOW_UNDER = 58;
/** The room to keep above and below, from what stands there now: `top` the row above, `zoom` the row
 * with the zoom, `tip` what the quiet check says (0: nothing). A high canvas keeps the tip's place
 * free until it comes. In a low one the zoom stands in its corner, beside the design. */
export function roomFor(h: number, top: number, zoom: number, tip: number, running: boolean): Room {
  const low = h < LOW, above = 16 + top + (low ? 8 : 18), under = tip ? tip + 12 : 0;
  return { top: above, bottom: low ? LOW_UNDER + (tip ? tip : 0) : 16 + zoom + 16 + (running ? 0 : Math.max(under, 60)) };
}
type Box = { x: number; y: number; w: number; h: number };
type Drawn = Pick<Design, "nodes" | "groups" | "notes">;
/** What stands at the top of a canvas, at both sides: the list of what could go wrong, and the view switch. */
const TOP_LEFT = 196, TOP_RIGHT = 142;
/** Beside it a name takes this much, and a part is drawn this wide (its card is wider). */
const NAME = 86, BODY = 64;
/** In a low canvas a design that is one tall row of parts stands between what floats in the two upper
 * corners, not under it. This is its camera, or null when it is too wide for that. */
export function between(doc: Drawn, w: number, h: number): Viewport | null {
  if (!w || h >= LOW || !doc.nodes.length || doc.groups.length || doc.notes.length) return null;
  const xs = doc.nodes.map((n) => n.position.x), ys = doc.nodes.map((n) => n.position.y), x0 = Math.min(...xs), y0 = Math.min(...ys), wide = Math.max(...xs) - x0, high = Math.max(...ys) - y0 + CARD_H;
  const top = 20, zoom = Math.min(1, (h - top - LOW_UNDER) / high), room = w - TOP_LEFT - TOP_RIGHT, need = (wide + BODY) * zoom + NAME;
  if (high < wide || zoom < LOW_MIN_ZOOM || need > room) return null;
  return { zoom, x: TOP_LEFT + (room - need) / 2 + (BODY / 2) * zoom - (x0 + CARD_W / 2) * zoom, y: top - y0 * zoom };
}
/** In a low canvas a design may be shown smaller: seeing all of it matters more there. */
const LOW_MIN_ZOOM = 0.36;
/** The 2D viewport that shows a whole design never below the readable zoom; it grows past
 * its real size only when the view is large.  */
export function frameFlat(doc: Drawn, w: number, h: number, room: Room = ROOM) {
  const boxes: Box[] = [...doc.nodes.map((n) => ({ ...n.position, w: CARD_W, h: CARD_H })), ...[...doc.groups, ...doc.notes].map((g) => ({ ...g.position, ...g.size }))];
  if (!boxes.length || !w || !h) return null;
  const free = between(doc, w, h);
  if (free) return free;
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y)), x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const wide = Math.max(1, w - 2 * SIDE), high = Math.max(1, h - room.top - room.bottom);
  const most = Math.min(FIT_MAX_ZOOM, Math.max(1, Math.min(w / REAL.w, h / REAL.h)));
  const zoom = Math.min(most, Math.max(h < LOW ? LOW_MIN_ZOOM : FIT_MIN_ZOOM, Math.min(wide / (x1 - x0), high / (y1 - y0))));
  // What does not fit at that zoom starts where it can be read from: its top.
  const y = (y1 - y0) * zoom > high ? room.top - y0 * zoom : room.top + high / 2 - ((y0 + y1) / 2) * zoom;
  return { zoom, x: w / 2 - ((x0 + x1) / 2) * zoom, y };
}
/** Where the 2D camera was when its canvas closed. */
export type Left = { viewport: Viewport; w: number; h: number; whole: boolean };
/** The camera for a canvas that opens again: as it was, unless the window has another size now.
 * Then a design that was shown whole is framed again, and any other view keeps its middle. */
export function cameraAgain(left: Left | null, now: Viewport, doc: Parameters<typeof frameFlat>[0], w: number, h: number, room?: Room): Viewport | null {
  if (!left || left.viewport !== now || !w || !h || !left.w || (left.w === w && left.h === h)) return null;
  return left.whole ? frameFlat(doc, w, h, room) : { ...now, x: now.x + (w - left.w) / 2, y: now.y + (h - left.h) / 2 };
}
/** The parts as they were, while only their places change: names and words need no new look then. */
export function useUnmoved(nodes: readonly Node[]): readonly Node[] {
  const kept = useRef(nodes), was = kept.current;
  if (was !== nodes && !(was.length === nodes.length && nodes.every((n, i) => n === was[i] || (n.id === was[i]!.id && n.kind === was[i]!.kind && n.flavour === was[i]!.flavour && n.label === was[i]!.label && n.props === was[i]!.props)))) kept.current = nodes;
  return kept.current;
}

/** Turn a list into elements, and give the same element back for an item that has not changed. */
export function keeper<T extends { id: string }, E>(make: (item: T, selected: boolean) => E): (items: readonly T[], selected: ReadonlySet<string>) => E[] {
  let kept = new Map<T, { on: boolean; made: E }>();
  return (items, selected) => {
    const next: typeof kept = new Map(), out = items.map((item) => {
      const on = selected.has(item.id), had = kept.get(item), entry = had && had.on === on ? had : { on, made: make(item, on) };
      next.set(item, entry);
      return entry.made;
    });
    kept = next;
    return out;
  };
}
export const snapTo = (v: number) => Math.round(v / GRID) * GRID;

/** The view's own hands on the camera: React Flow's in 2D, the diagram's in Iso. */
export type Hands = {
  /** A point of the window → the design. */
  toDesign: (client: Point) => Point;
  toClient: (design: Point) => Point;
  zoomBy: (factor: number) => void;
  fit: (ids?: readonly string[], animate?: boolean) => void;
  /** Frame the design again if it was shown whole and has not changed since. */
  refit: () => void;
};

export type Way = { d: string; mid: Point };
export class Ways {
  private flow: Flow | null = null;
  private made = new Map<string, Way | null>();
  /** A wire that stayed where it was keeps its text. */
  private byPath = new WeakMap<object, Way>();
  private listeners = new Set<() => void>();
  attach(flow: Flow | null) {
    this.flow = flow;
    if (flow) flow.onRoutes = this.changed;
    this.changed();
  }
  changed = () => {
    this.made.clear();
    this.listeners.forEach((l) => l());
  };
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  get(id: string): Way | null {
    let way = this.made.get(id);
    if (way === undefined) {
      const path = this.flow?.pathOf(id) ?? null;
      way = path && (this.byPath.get(path) ?? null);
      if (path && !way) {
        const spot: [number, number, number, number] = [0, 0, 0, 0], line = track(path);
        along(line, 0.5, spot);
        way = { d: toSvg(line), mid: { x: spot[0], y: spot[1] } };
        this.byPath.set(path, way);
      }
      this.made.set(id, way);
    }
    return way;
  }
}
export const WaysContext = createContext(new Ways());
export function useWay(id: string): Way | null {
  const ways = useContext(WaysContext);
  // The text is what changes; the object is made again with every new way.
  const d = useSyncExternalStore(ways.subscribe, () => ways.get(id)?.d ?? "");
  return d ? ways.get(id) : null;
}

export const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
