// What travels on the wires. Two sources, one list of marks:
// - Live: every ball is a packet of a simulator frame. The frame says when it left and how long
//   it travelled; a screen cannot show half a millisecond, so travel times are stretched (longer
//   ones stay longer). The simulator traces the way out; the answer comes back on the same wire
//   once the request has arrived, unless it was dropped there. Before a wire that drops requests
//   the share of answers the simulator counts as failed comes back as errors.
// - Calm: a few balls along the real wires in the real direction. It says how things are
//   connected and measures nothing.
import { frac } from "./math";
import type { WireKind } from "./types";

export const REQUEST = 0;
export const ANSWER = 1;
export const MESSAGE = 2;
export const COPY = 3;
export const FAILED = 4;
/** An error on its way back to who asked; it is drawn as FAILED. */
const BAD_ANSWER = 6;
/** An answer from memory: a ring that opens at the cache. */
export const HIT = 5;
export type MarkKind = 0 | 1 | 2 | 3 | 4 | 5;

/** One mark: which wire, how far along it (0 at the sender), how visible, and for a failed
 * one how far it has fallen (0–1). */
export type Visit = (wire: number, u: number, kind: MarkKind, alpha: number, fall: number) => void;

/** The parts of a simulator frame the traffic needs (`solve/run/frames.ts` has the whole). */
export type PacketFrame = {
  windowMs: number;
  packetCount: number;
  packetEdge: ArrayLike<number>;
  packetType: ArrayLike<number>;
  packetStart: ArrayLike<number>;
  packetTravel: ArrayLike<number>;
  /** The share of requests that failed in the last simulated second (0 to 1). */
  errorRate?: number;
};
const ASYNC = 8, IS_HIT = 16, DROP = 32, REVERSE = 64;

const RING = 4096;
const GOLD = 0.61803398875;
/** Two balls on one wire keep at least this many design px between them. */
export const SPACING = 26;
const MAX_HITS = 2;
const MAX_DROPS = 5;
/** How long (ms on screen) a wire counts as failing after a request was dropped on it. */
const FAILING_MS = 1500;

/** Time on screen for a hop: grows with the simulated travel time (0.1 ms units) and with the
 * wire, inside bounds the eye can follow. */
export function hopMs(travel: number, len: number): number {
  const t = 520 + 130 * Math.log10(1 + travel / 10);
  return Math.min(1500, Math.max(420, t * Math.min(1.7, Math.max(0.75, len / 260))));
}

const smooth = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** Balls appear from under a part and vanish under the next one. */
const edge = (u: number) => Math.min(1, u * 9, (1 - u) * 9);

export class LiveTraffic {
  clock = 0;
  private wire = new Int32Array(RING).fill(-1);
  private kind = new Uint8Array(RING);
  private back = new Uint8Array(RING);
  private start = new Float64Array(RING);
  private dur = new Float32Array(RING);
  private head = 0;
  private last: Float64Array = new Float64Array(0);
  private owed: Uint16Array = new Uint16Array(0);
  private len: number[] = [];
  private kinds: WireKind[] = [];
  private ends: readonly (readonly [string, string])[] = [];
  /** When a wire last dropped a request. */
  private dropped: Float64Array = new Float64Array(0);
  /** Wires into a part that needs, sooner or later, a wire that drops requests. */
  private before: Uint8Array = new Uint8Array(0);
  private failing = "";
  private turn = 0;
  /** 1 = normal; larger leaves wider gaps between balls. */
  spacing = 1;

  /** The wires in the frame's own order: length (0 = not in the picture), kind, and the parts at both ends. */
  setWires(len: number[], kinds: WireKind[], ends: readonly (readonly [string, string])[] = []) {
    if (len.length !== this.len.length) {
      this.last = new Float64Array(len.length * 2).fill(-Infinity);
      this.owed = new Uint16Array(len.length);
      this.dropped = new Float64Array(len.length).fill(-Infinity);
      this.before = new Uint8Array(len.length);
      this.wire.fill(-1);
    }
    this.len = len;
    this.kinds = kinds;
    this.ends = ends;
    this.failing = "";
  }
  clear() {
    this.wire.fill(-1);
    this.last.fill(-Infinity);
    this.owed.fill(0);
    this.dropped.fill(-Infinity);
  }
  /** Walk back from the wires that drop requests to every wire that waits for them. */
  private findBefore() {
    const bad: number[] = [];
    for (let i = 0; i < this.ends.length; i++) if (this.clock - this.dropped[i]! < FAILING_MS) bad.push(i);
    const key = bad.join();
    if (key === this.failing) return;
    this.failing = key;
    this.before.fill(0);
    const next = bad.map((i) => this.ends[i]![0]), seen = new Set<string>();
    for (let at = next.pop(); at !== undefined; at = next.pop()) {
      if (seen.has(at)) continue;
      seen.add(at);
      for (let i = 0; i < this.ends.length; i++)
        if (this.ends[i]![1] === at && this.kinds[i] === "request") {
          this.before[i] = 1;
          next.push(this.ends[i]![0]);
        }
    }
  }
  private add(wire: number, kind: MarkKind | typeof BAD_ANSWER, back: number, start: number, dur: number) {
    const at = this.head;
    this.wire[at] = wire;
    this.kind[at] = kind;
    this.back[at] = back;
    this.start[at] = start;
    this.dur[at] = dur;
    this.head = (at + 1) % RING;
  }
  /** A frame's packets, spread over the time until the next frame. */
  push(f: PacketFrame, frameMs = 33) {
    if (f.windowMs <= 0) return;
    let hits = 0, drops = 0;
    // Drops first: the ball that was dropped must not be answered.
    for (let i = 0; i < f.packetCount; i++) {
      const t = f.packetType[i]!, e = f.packetEdge[i]!, len = this.len[e] ?? 0;
      if (!(t & DROP) || len <= 0) continue;
      if (this.owed[e]! < 60) this.owed[e]!++;
      this.dropped[e] = this.clock;
      if (++drops <= MAX_DROPS) this.add(e, FAILED, t & REVERSE ? 1 : 0, this.clock + (f.packetStart[i]! / f.windowMs) * frameMs, 620);
    }
    this.findBefore();
    const failed = f.errorRate ?? 0;
    for (let i = 0; i < f.packetCount; i++) {
      const t = f.packetType[i]!, e = f.packetEdge[i]!, len = this.len[e] ?? 0;
      if (t & DROP || len <= 0) continue;
      const start = this.clock + (f.packetStart[i]! / f.windowMs) * frameMs, back = t & REVERSE ? 1 : 0;
      if (t & IS_HIT) {
        if (++hits <= MAX_HITS) this.add(e, HIT, back, start, 520);
        continue;
      }
      const dur = hopMs(f.packetTravel[i]!, len), lane = 2 * e + back;
      if (start - this.last[lane]! < (dur * SPACING * this.spacing) / len) continue;
      this.last[lane] = start;
      const kind = this.kinds[e];
      if (kind === "copy") this.add(e, COPY, back, start, dur);
      else if (kind === "message" || t & ASYNC) this.add(e, MESSAGE, back, start, dur);
      else {
        this.add(e, REQUEST, back, start, dur);
        if (this.owed[e]! > 0) this.owed[e]!--;
        else this.add(e, this.before[e] && frac(++this.turn * GOLD) < failed ? BAD_ANSWER : ANSWER, back ? 0 : 1, start + dur + 60, dur);
      }
    }
  }
  /** Is anything still on its way? */
  get busy() {
    for (let i = 0; i < RING; i++) if (this.wire[i]! >= 0 && this.clock < this.start[i]! + this.dur[i]!) return true;
    return false;
  }
  count() {
    let n = 0;
    for (let i = 0; i < RING; i++) if (this.wire[i]! >= 0 && this.clock >= this.start[i]! && this.clock < this.start[i]! + this.dur[i]!) n++;
    return n;
  }
  each(visit: Visit) {
    for (let i = 0; i < RING; i++) {
      const w = this.wire[i]!;
      if (w < 0) continue;
      const p = (this.clock - this.start[i]!) / this.dur[i]!;
      if (p < 0) continue;
      if (p >= 1) {
        this.wire[i] = -1;
        continue;
      }
      const kind = this.kind[i] as MarkKind | typeof BAD_ANSWER, back = this.back[i]!;
      if (kind === HIT) visit(w, back ? 0 : 1, HIT, 1 - p, p);
      else if (kind === FAILED) {
        // It reaches the part's door, and falls.
        const u = 0.62 + 0.16 * Math.min(1, p * 2.4), fall = Math.max(0, (p - 0.42) / 0.58);
        visit(w, back ? 1 - u : u, FAILED, Math.min(1, p * 10) * (1 - fall * fall), fall);
      } else {
        const u = smooth(p);
        visit(w, back ? 1 - u : u, kind === BAD_ANSWER ? FAILED : kind, edge(p), 0);
      }
    }
  }
}

/** px of wire per second a calm ball covers. */
const PACE = 92;

/** `fan`: how many wires leave the same part. On a wide fan-out the wires take turns, or their
 * shared trunk would be one solid line of balls. */
export type CalmWire = { len: number; kind: WireKind; rate: number; fan: number; refused?: number };
export class CalmTraffic {
  clock = 3;
  wires: CalmWire[] = [];
  /** Wires into a dead part: their balls fail at the door and nothing comes back. */
  fails: boolean[] = [];
  each(visit: Visit) {
    const t = this.clock;
    for (let i = 0; i < this.wires.length; i++) {
      const w = this.wires[i]!;
      if (w.len <= 0 || w.rate <= 0) continue;
      const n = Math.max(1, Math.min(9, Math.round((w.len / 150) * w.rate))), pace = PACE / w.len;
      const every = Math.ceil(w.fan / 5);
      const one = (kind: MarkKind, back: boolean, shift: number) => {
        for (let k = 0; k < n; k++) {
          const trip = t * pace + (k + shift) / n + i * GOLD, u = frac(trip);
          if (every > 1 && (Math.floor(trip) + i + k) % every) continue;
          // A share is turned away at the far end, and as many answers fewer come back.
          const refused = !!w.refused && frac((Math.floor(trip) * n + k) * GOLD) < w.refused;
          if (refused && back) continue;
          if ((refused || this.fails[i]) && !back) {
            const fall = Math.max(0, (u - 0.8) / 0.2);
            visit(i, Math.min(u, 0.8), fall > 0 ? FAILED : kind, Math.min(1, u * 9) * (1 - fall), fall);
          } else visit(i, back ? 1 - u : u, kind, edge(u), 0);
        }
      };
      if (w.kind === "copy") one(COPY, false, 0);
      else if (w.kind === "message") one(MESSAGE, false, 0);
      else {
        one(REQUEST, false, 0);
        if (!this.fails[i]) one(ANSWER, true, 0.5);
      }
    }
  }
}
