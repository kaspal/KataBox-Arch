// The packet layer (plan M1.4): one <canvas> over the React Flow pane, drawn in flow
// coordinates with the viewport's transform. Each packet in a frame becomes a dot that
// rides its connection's curve (the same slotted route the edge draws); async messages get
// a comet tail; a cache hit is a ring at the far end; a drop is a cross in the danger colour.
//
// - Packets live in a fixed ring of typed arrays: nothing is allocated per packet.
// - Packets read as single requests, not a bead line (M1–M3 review F1): on each connection
//   and direction a new packet starts only after a gap that keeps dots at least
//   `MIN_SPACING_PX` apart along the curve, dots skip the protocol chip's stretch of the
//   curve, and the canvas sits below React Flow's renderer, so chips and cards paint above
//   the packets.
// - The animation clock only advances while the run plays and the window is visible, so a
//   pause freezes the picture and a resume carries on from it.
// - With reduced motion there are no packets (connections show their throughput instead).
import { useEffect, useRef } from "react";
import { useStoreApi } from "@xyflow/react";
import { useReducedMotion } from "@/lib/motion";
import { useRootSetting } from "@/lib/motion";
import { PACKET_DENSITIES, type PacketDensity } from "@/lib/settings";
import { nodeRect, type CurvedFlowEdge } from "@/solve/edges/CurvedEdge";
import { routeEdge, type Route } from "@/solve/geometry/routeEdge";
import { onFrame, useRun } from "@/solve/run/runStore";
import { PACKET_ASYNC, PACKET_DROP, PACKET_HIT, PACKET_REVERSE, type Frame } from "@/solve/run/frames";

/** Packets the ring holds (about two seconds at the frame cap). */
export const RING = 4096;
/** Wall-clock ms a hop takes on screen, and a hit or drop mark lasts. */
export const HOP_MS = 600;
export const EVENT_MS = 450;
/** Frames arrive about every 33 ms: a frame's packets start spread over that span. */
const FRAME_MS = 33;
const RADIUS = 2.75;
/** The closest two dots on one connection may ride, along its curve (flow px). */
export const MIN_SPACING_PX = 14;
/** The stretch of the curve (0–1) the protocol chip covers: no dot is drawn there. */
export const CHIP_GAP: readonly [number, number] = [0.4, 0.6];
/** Connections a run can have (frame edge indices are u16). */
const MAX_EDGES = 65536;
/** Marks drawn per frame: a busy cache hits hundreds of times a second, and its rings would
 * pile up into a blob. A few per frame keep the sparkle; drops get more room. */
export const MAX_HITS_PER_FRAME = 2;
export const MAX_DROPS_PER_FRAME = 6;

/** The packets of one frame, appended to the ring (exported for the dev perf page's test). */
export type Ring = {
  edge: Int32Array;
  type: Uint8Array;
  start: Float64Array;
  dur: Float32Array;
  head: number;
  /** Per connection and direction (edge × 2 + reverse): the last accepted start. */
  lastStart: Float64Array;
  /** Per connection: the smallest start gap (ms) between two of its dots; 0 = no limit. */
  gapMs: Float32Array;
};

export function newRing(): Ring {
  return {
    edge: new Int32Array(RING).fill(-1),
    type: new Uint8Array(RING),
    start: new Float64Array(RING),
    dur: new Float32Array(RING),
    head: 0,
    lastStart: new Float64Array(2 * MAX_EDGES).fill(-Infinity),
    gapMs: new Float32Array(MAX_EDGES),
  };
}

/** The start gap that keeps dots `MIN_SPACING_PX` apart on a curve this long. */
export function spacingGapMs(lengthPx: number, density: PacketDensity = "normal"): number {
  return lengthPx > 0 ? ((HOP_MS * MIN_SPACING_PX) / lengthPx) * DENSITY_SPACING[density] : 0;
}

/** Settings → Canvas → Packet density: the minimum spacing between packets on a connection. */
export const DENSITY_SPACING: Record<PacketDensity, number> = { few: 2.5, normal: 1, many: 0.5 };

/** A cubic Bézier's length, from a few chords (good enough for spacing). */
export function routeLength(r: Route): number {
  let len = 0;
  let px = r.p0.x;
  let py = r.p0.y;
  for (let k = 1; k <= 12; k++) {
    const u = k / 12;
    const v = 1 - u;
    const x = v * v * v * r.p0.x + 3 * v * v * u * r.p1.x + 3 * v * u * u * r.p2.x + u * u * u * r.p3.x;
    const y = v * v * v * r.p0.y + 3 * v * v * u * r.p1.y + 3 * v * u * u * r.p2.y + u * u * u * r.p3.y;
    len += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return len;
}

/** Append a frame's packets, spread over `frameMs` of clock (a live frame arrives about every
 * 33 ms; an export's frames are `1000 / fps` apart). */
export function pushFrame(ring: Ring, f: Frame, clock: number, frameMs = FRAME_MS) {
  if (f.windowMs <= 0) return;
  let hits = 0;
  let drops = 0;
  for (let i = 0; i < f.packetCount; i++) {
    const t = f.packetType[i];
    if (t & PACKET_HIT && ++hits > MAX_HITS_PER_FRAME) continue;
    if (t & PACKET_DROP && ++drops > MAX_DROPS_PER_FRAME) continue;
    const edge = f.packetEdge[i];
    const start = clock + (f.packetStart[i] / f.windowMs) * frameMs;
    if (!(t & (PACKET_HIT | PACKET_DROP)) && edge >= 0 && edge < MAX_EDGES) {
      // Too close behind the last dot on this connection and direction: skip it. Edge labels
      // still carry the real rate.
      const gap = ring.gapMs[edge];
      const lane = 2 * edge + (t & PACKET_REVERSE ? 1 : 0);
      if (gap > 0) {
        if (Math.abs(start - ring.lastStart[lane]) < gap) continue;
        ring.lastStart[lane] = start;
      }
    }
    const at = ring.head;
    ring.edge[at] = edge;
    ring.type[at] = t;
    ring.start[at] = start;
    ring.dur[at] = t & (PACKET_HIT | PACKET_DROP) ? EVENT_MS : HOP_MS;
    ring.head = (at + 1) % RING;
  }
}

/** How many packets are on screen at `clock`. */
export function visible(ring: Ring, clock: number): number {
  let n = 0;
  for (let i = 0; i < RING; i++) {
    if (ring.edge[i] >= 0 && clock >= ring.start[i] && clock < ring.start[i] + ring.dur[i]) n++;
  }
  return n;
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** What `forEachMark` hands out: a dot, a hit ring or a drop cross. */
export const MARK_DOT = 0;
export const MARK_RING = 1;
export const MARK_CROSS = 2;
/** `color` for a drop: the danger colour, not a request type's. */
export const COLOR_DANGER = -1;

/**
 * Every mark on screen at `clock`, in ring order, as plain arguments (no object per mark):
 * the packet layer and the animated export (M7b.2) both draw from this, so they show the
 * same picture. `size` is the radius (dots, rings) or half the cross's arm.
 */
export function forEachMark(
  ring: Ring,
  routes: readonly (Route | null)[],
  clock: number,
  visit: (kind: number, x: number, y: number, size: number, alpha: number, color: number) => void,
) {
  for (let i = 0; i < RING; i++) {
    const e = ring.edge[i];
    if (e < 0) continue;
    const s = ring.start[i];
    const d = ring.dur[i];
    if (clock < s || clock >= s + d) continue;
    const r = routes[e];
    if (!r) continue;
    const ty8 = ring.type[i];
    const t = (clock - s) / d;
    const rev = (ty8 & PACKET_REVERSE) !== 0;
    if (ty8 & (PACKET_HIT | PACKET_DROP)) {
      // Marks sit where the packet arrives.
      const p = rev ? r.p0 : r.p3;
      if (ty8 & PACKET_DROP) visit(MARK_CROSS, p.x, p.y, 3 + 7 * t, 1 - t, COLOR_DANGER);
      else visit(MARK_RING, p.x, p.y, 4 + 9 * t, 0.6 * (1 - t), ty8 & 7);
      continue;
    }
    const tail = ty8 & PACKET_ASYNC ? 3 : 1;
    for (let k = 0; k < tail; k++) {
      let u = ease(Math.max(0, t - k * 0.06));
      if (rev) u = 1 - u;
      // Leave the protocol chip clear.
      if (u > CHIP_GAP[0] && u < CHIP_GAP[1]) continue;
      const v = 1 - u;
      // The cubic Bézier, inline (no objects per packet).
      const x = v * v * v * r.p0.x + 3 * v * v * u * r.p1.x + 3 * v * u * u * r.p2.x + u * u * u * r.p3.x;
      const y = v * v * v * r.p0.y + 3 * v * v * u * r.p1.y + 3 * v * u * u * r.p2.y + u * u * u * r.p3.y;
      visit(MARK_DOT, x, y, k === 0 ? RADIUS : RADIUS * 0.8, k === 0 ? 1 : 0.45 / k, ty8 & 7);
    }
  }
}

/** Paint one mark on a 2D context (the packet layer and the export's canvas backend). */
export function paintMark(
  ctx: CanvasRenderingContext2D,
  colors: readonly string[],
  danger: string,
  kind: number,
  x: number,
  y: number,
  size: number,
  alpha: number,
  color: number,
) {
  ctx.globalAlpha = alpha;
  const c = color === COLOR_DANGER ? danger : colors[color % colors.length]!;
  if (kind === MARK_CROSS) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - size, y - size);
    ctx.lineTo(x + size, y + size);
    ctx.moveTo(x + size, y - size);
    ctx.lineTo(x - size, y + size);
    ctx.stroke();
  } else if (kind === MARK_RING) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function PacketLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const store = useStoreApi();
  const reduced = useReducedMotion();
  const density = useRootSetting("packets", "normal", PACKET_DENSITIES);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || reduced) return;
    const ring = newRing();
    let clock = 0;
    let last = performance.now();
    let colors: string[] = [];
    let danger = "#c00";
    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      colors = [1, 2, 3, 4, 5, 6].map((i) => cs.getPropertyValue(`--req-${i}`).trim() || "#888");
      danger = cs.getPropertyValue("--destructive").trim() || danger;
    };
    readColors();
    const themeWatch = new MutationObserver(readColors);
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });

    const offFrame = onFrame((f) => pushFrame(ring, f, clock));

    // Routes by frame edge index, rebuilt when the edge list or a card moves.
    let routes: (Route | null)[] = [];
    let edgesRef: unknown = null;
    let lookupRef: unknown = null;
    let edgeIdsRef: string[] | null = null;
    const ensureRoutes = () => {
      const s = store.getState();
      const ids = useRun.getState().info?.edges ?? null;
      if (s.edges === edgesRef && s.nodeLookup === lookupRef && ids === edgeIdsRef) return;
      edgesRef = s.edges;
      lookupRef = s.nodeLookup;
      edgeIdsRef = ids;
      const byId = new Map((s.edges as CurvedFlowEdge[]).map((e) => [e.id, e]));
      routes = (ids ?? []).map((id) => {
        const e = byId.get(id);
        const a = e && s.nodeLookup.get(e.source);
        const b = e && s.nodeLookup.get(e.target);
        return e && a && b ? routeEdge(nodeRect(a), nodeRect(b), e.data?.slots) : null;
      });
      routes.forEach((r, i) => {
        if (i < MAX_EDGES) ring.gapMs[i] = r ? spacingGapMs(routeLength(r), density) : 0;
      });
    };
    // The spacing needs the routes before the first frame arrives.
    ensureRoutes();

    let cleared = true;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ensureRoutes();
      const [tx, ty, zoom] = store.getState().transform;
      ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * tx, dpr * ty);
      forEachMark(ring, routes, clock, (kind, x, y, size, alpha, color) =>
        paintMark(ctx, colors, danger, kind, x, y, size, alpha, color),
      );
      ctx.globalAlpha = 1;
      cleared = false;
    };

    let raf = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(now - last, 100);
      last = now;
      const status = useRun.getState().status;
      if (status === "idle" || status === "starting") {
        if (!cleared) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ring.edge.fill(-1);
          cleared = true;
        }
        return;
      }
      // Paused, finished or hidden: the picture stays as it is.
      if (status !== "playing" || document.hidden) return;
      clock += dt;
      draw();
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      offFrame();
      themeWatch.disconnect();
    };
  }, [store, reduced, density]);

  if (reduced) return null;
  // z-3: under React Flow's renderer (z-4), so chips and cards paint above the packets; above
  // the pane, which holds the canvas background.
  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 z-[3] size-full" data-testid="packet-layer" />;
}
