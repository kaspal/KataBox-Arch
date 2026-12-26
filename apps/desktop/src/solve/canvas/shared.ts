// What the two pairs of hands on one design share: where a point on screen is in the design, how
// to move the camera, and the ways the wires take (drawn by the diagram, touched in the 2D view).
import { createContext, useContext, useSyncExternalStore } from "react";
import type { Point } from "@/bindings";
import type { Flow } from "@/flow/flow";
import { along, toSvg } from "@/flow/route";

export const GRID = 8;
/** "Fit the design" never zooms out past this in 2D: names stay readable (F5). */
export const FIT_MIN_ZOOM = 0.8;
export const snapTo = (v: number) => Math.round(v / GRID) * GRID;

/** The view's own hands on the camera: React Flow's in 2D, the diagram's in Iso. */
export type Hands = {
  /** A point of the window → the design. */
  toDesign: (client: Point) => Point;
  toClient: (design: Point) => Point;
  zoomBy: (factor: number) => void;
  fit: (ids?: readonly string[], animate?: boolean) => void;
};

export type Way = { d: string; mid: Point };
export class Ways {
  private flow: Flow | null = null;
  private made = new Map<string, Way | null>();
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
      const track = this.flow?.wayOf(id) ?? null, spot: [number, number, number, number] = [0, 0, 0, 0];
      if (track) along(track, 0.5, spot);
      way = track && { d: toSvg(track), mid: { x: spot[0], y: spot[1] } };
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
