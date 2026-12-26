// The traffic of a lesson: what travels is said in words, not measured by a run here. A stream
// runs along one wire; a trip is one traveller that goes from part to part and stops at each.
// Everything is a function of the time, so a picture can be made of any moment.
import type { Family } from "@katabox/stage/canvas";
import { clamp, frac } from "./math";
import { along, type Track } from "./route";
import { ANSWER, COPY, FAILED, MESSAGE, REQUEST, type MarkKind } from "./traffic";

export type StreamWhat = "both" | "ask" | "answer" | "fail" | "copy" | "message";
export type FlowStream = {
  wire: string;
  what: StreamWhat;
  /** 0 to 1, against the busiest wire of the scene. */
  busy: number;
  /** The other way along the wire. */
  back?: boolean;
  pace?: "slow" | "fast";
  big?: boolean;
  /** A colour that belongs to the story. */
  tone?: Family;
};
export type FlowTrip = {
  id: string;
  stops: readonly { at: string; stay: number; on: boolean }[];
  /** The wire of each hop, whether it is walked from its end, and the px at both ends that lie
   * under the two parts. */
  hops: readonly { wire: string; back: boolean; out: number; in: number }[];
  /** The hop after which it carries the answer. */
  turn: number;
  rest: number;
  start: number;
  tone?: Family;
};
export type StoryMark = {
  /** The wire it is on ("" while it is on a part). */
  wire: string;
  /** The one traveller of a trip keeps to the middle of the wire. */
  solo?: boolean;
  x: number;
  y: number;
  dx: number;
  dy: number;
  kind: MarkKind;
  tone?: Family;
  alpha: number;
  /** How far a failed one has fallen, 0 to 1. */
  fall: number;
  big: boolean;
  /** It is on top of this part (0 to 1: how far up), not on a wire. */
  on?: string;
  up?: number;
};

/** Which parts of a lesson give something back now: answers, copies, or a trip that comes by. */
export function speaking(d: { wires: readonly { id: string; from: string; to: string }[]; streams?: readonly FlowStream[]; trips?: readonly FlowTrip[] }): ReadonlySet<string> {
  const ends = new Map(d.wires.map((w) => [w.id, w])), out = new Set((d.trips ?? []).flatMap((t) => t.stops.map((s) => s.at)));
  for (const s of d.streams ?? []) if (s.what !== "ask" && s.what !== "fail") out.add(ends.get(s.wire)?.from ?? "").add(ends.get(s.wire)?.to ?? "");
  return out;
}

/** Which parts something leaves now. The letters on any other tray lie still. */
export function emptied(d: Parameters<typeof speaking>[0]): ReadonlySet<string> {
  const ends = new Map(d.wires.map((w) => [w.id, w]));
  return new Set((d.streams ?? []).filter((s) => s.what !== "fail").map((s) => (s.back ? ends.get(s.wire)?.to : ends.get(s.wire)?.from) ?? "").concat((d.trips ?? []).flatMap((t) => t.stops.map((s) => s.at))));
}

/** px of wire a second. */
const PACE = 92;
/** Two marks on a full wire ride this far apart. */
const CLOSE = 30;
const GOLD = 0.61803398875;
/** Seconds to climb onto a part, and to come down again. */
const HOP = 0.16;
const DOOR = 14;
const KIND: Record<Exclude<StreamWhat, "both">, MarkKind> = { ask: REQUEST, answer: ANSWER, fail: FAILED, copy: COPY, message: MESSAGE };

/** Every doubling of the traffic adds the same amount: a quiet wire still shows something. */
export const busyOf = (rate: number, full: number) => (rate <= 0 ? 0 : clamp(1 - 0.15 * Math.log2(Math.max(1, full / rate)), 0.1, 1));

const seedOf = (s: string) => {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973;
  return h / 9973;
};
const keyOf = (s: FlowStream) => `${s.wire} ${s.what} ${s.back ? 1 : 0} ${s.tone ?? ""}`;
type Living = { s: FlowStream; a: number; on: boolean; seed: number };

/** The stretch of a wire between its two parts. */
const open = (h: { out: number; in: number }, len: number) => Math.max(8, len - h.out - h.in);

export class StoryTraffic {
  clock = 3;
  private streams = new Map<string, Living>();
  private trips = new Map<string, { t: FlowTrip; since: number }>();

  /** What travels from now on. What went on before keeps going; the rest fades in or out. */
  set(streams: readonly FlowStream[], trips: readonly FlowTrip[], fade: boolean) {
    const keep = new Set<string>();
    for (const s of streams) {
      const key = keyOf(s), old = this.streams.get(key);
      keep.add(key);
      if (old) {
        old.s = s;
        old.on = true;
      } else this.streams.set(key, { s, a: fade ? 0 : 1, on: true, seed: seedOf(key) });
    }
    for (const [key, l] of this.streams)
      if (!keep.has(key)) {
        if (fade) l.on = false;
        else this.streams.delete(key);
      }
    const now = new Map<string, { t: FlowTrip; since: number }>();
    for (const t of trips) now.set(t.id, { t, since: this.trips.get(t.id)?.since ?? this.clock });
    this.trips = now;
  }
  /** True while something still fades. */
  step(ms: number): boolean {
    let busy = false;
    for (const [key, l] of this.streams) {
      const to = l.on ? 1 : 0;
      if (l.a === to) continue;
      l.a = to ? Math.min(1, l.a + ms / 420) : Math.max(0, l.a - ms / 260);
      busy = true;
      if (!l.on && l.a === 0) this.streams.delete(key);
    }
    return busy;
  }
  get empty() {
    return !this.streams.size && !this.trips.size;
  }

  private spot: [number, number, number, number] = [0, 0, 0, 0];
  /** `still`: evenly placed, for a reader who wants no movement. */
  each(track: (wire: string) => Track | null, visit: (m: StoryMark) => void, still = false) {
    for (const l of this.streams.values()) {
      const tr = track(l.s.wire);
      if (!tr || tr.len < 8) continue;
      if (l.s.what === "both") {
        this.stream(l, tr, REQUEST, !!l.s.back, 0, visit, still);
        this.stream(l, tr, ANSWER, !l.s.back, 0.5, visit, still);
      } else this.stream(l, tr, KIND[l.s.what], !!l.s.back, 0, visit, still);
    }
    for (const { t, since } of this.trips.values()) this.trip(t, still ? null : this.clock - since + t.start, track, visit);
  }
  private stream(l: Living, tr: Track, kind: MarkKind, back: boolean, shift: number, visit: (m: StoryMark) => void, still: boolean) {
    const { s } = l, wide = s.big ? 1.5 : 1, n = Math.max(1, Math.round((tr.len / (CLOSE * wide)) * s.busy)), pace = (PACE * (s.pace === "slow" ? 0.55 : s.pace === "fast" ? 1.5 : 1)) / tr.len;
    const shown = still ? Math.min(n, Math.max(1, Math.round(tr.len / 70))) : n;
    for (let k = 0; k < shown; k++) {
      // Uneven places look like people, not like a machine; each keeps its own, so none overtakes.
      const place = still ? (k + 0.5) / shown : (k + (frac((k + 1) * GOLD + l.seed) - 0.5) * 0.45 + shift) / n + this.clock * pace + l.seed, u = still ? 0.12 + 0.76 * place : frac(place);
      const failed = kind === FAILED, at = failed ? Math.min(u, 0.8) : u, fall = failed && !still ? Math.max(0, (u - 0.8) / 0.2) : 0;
      along(tr, back ? 1 - at : at, this.spot);
      const [x, y, dx, dy] = this.spot, way = back ? -1 : 1, edge = still ? 1 : failed ? Math.min(1, u * 9) * (1 - fall * fall) : Math.min(1, u * 9, (1 - u) * 9);
      visit({ wire: s.wire, x, y, dx: dx * way, dy: dy * way, kind, tone: s.tone, alpha: edge * l.a, fall, big: !!s.big });
    }
  }
  /** Seconds a trip takes, with its rest. */
  static length(t: FlowTrip, len: (wire: string) => number) {
    return t.stops.reduce((n, s) => n + (s.on ? s.stay + 2 * HOP : s.stay), t.rest) + t.hops.reduce((n, h) => n + open(h, len(h.wire)) / PACE, 0);
  }
  private trip(t: FlowTrip, age: number | null, track: (wire: string) => Track | null, visit: (m: StoryMark) => void) {
    const tracks = t.hops.map((h) => track(h.wire));
    if (tracks.some((x) => !x)) return;
    const kindAt = (hop: number) => (hop >= t.turn ? ANSWER : REQUEST);
    const onWire = (hop: number, u: number, alpha: number) => {
      const h = t.hops[hop]!, way = h.back ? -1 : 1, len = tracks[hop]!.len, at = (h.out + u * open(h, len)) / (len || 1);
      along(tracks[hop]!, h.back ? 1 - at : at, this.spot);
      const [x, y, dx, dy] = this.spot;
      visit({ wire: h.wire, solo: true, x, y, dx: dx * way, dy: dy * way, kind: kindAt(hop), tone: t.tone, alpha, fall: 0, big: true });
    };
    // Without movement: one mark on every stretch, so the whole way can be read.
    if (age === null) {
      t.hops.forEach((_, k) => onWire(k, 0.5, 1));
      return;
    }
    let left = age % StoryTraffic.length(t, (w) => track(w)?.len ?? 0);
    for (const [k, s] of t.stops.entries()) {
      const whole = s.on ? s.stay + 2 * HOP : s.stay;
      if (left < whole) {
        if (!s.on) return;
        const up = clamp(Math.min(left, whole - left) / HOP), turned = k > t.turn || (k === t.turn && left > whole * 0.7);
        visit({ wire: "", solo: true, x: 0, y: 0, dx: 0, dy: 0, kind: turned ? ANSWER : REQUEST, tone: t.tone, alpha: 1, fall: 0, big: true, on: s.at, up });
        return;
      }
      left -= whole;
      const tr = tracks[k];
      if (!tr) return;
      const way = open(t.hops[k]!, tr.len), secs = way / PACE;
      if (left < secs) {
        const u = left / secs, near = (d: number) => clamp(d / DOOR);
        onWire(k, u, k === 0 && !t.stops[0]!.on ? near(u * way) : k === t.hops.length - 1 && !t.stops[k + 1]!.on ? near((1 - u) * way) : 1);
        return;
      }
      left -= secs;
    }
  }
}
