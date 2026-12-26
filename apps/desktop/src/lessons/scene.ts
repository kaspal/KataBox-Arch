// A scene of a lesson as the living diagram sees it (ADR 0037, 0040): parts on a grid, wires with
// their corners, what travels, callouts. Everything a state needs is written in its file; here it
// is only put into the diagram's words and into Arch's colours.
import type { TFunction } from "i18next";
import type { ComponentKind, Mood, Scene, ScenePart, SceneState, StoryColour, Tone, Words } from "@/bindings";
import { busyOf, SLOT, variant, type Diagram, type FlowPart, type FlowStream, type FlowTrip, type FlowWire, type TagTone } from "@/flow";
import { sizeOf } from "@/flow/kinds";
import { UNIT } from "@/flow/camera";
import { kindName } from "@/solve/registry";

/** Lessons are written in these two languages; every other reader gets English, as in the Guide. */
export type LessonLang = "en" | "es";
export const lessonLang = (ui: string): LessonLang => (ui.startsWith("es") ? "es" : "en");
export const say = (w: Words | null | undefined, lang: LessonLang) => w?.[lang] ?? "";

const TONES: Record<Tone, TagTone> = { ok: "good", warn: "note", bad: "bad", note: "info" };
const STATES: Partial<Record<Mood, FlowPart["state"]>> = { hot: "hot", down: "dead" };
/** What lies on a wire to or from one of these is a message, whatever the text calls it. */
const BROKERS = new Set<ComponentKind | null | undefined>(["queue", "stream", "pubsub", "dlq", "mqtt"]);
const family = (c: StoryColour | null | undefined) => c ?? undefined;
const wireId = (a: string, b: string) => `${a}-${b}`;

/** The name a state writes under a part, or says aloud when there is no room for it. */
export const partName = (p: ScenePart, lang: LessonLang, t: TFunction) => (p.name ? p.name[lang] : p.kind ? kindName(t, p.kind) : "");

function build(st: SceneState, full: number, lang: LessonLang, t: TFunction, room: ReadonlyMap<string, number>, close: ReadonlySet<string>, kinds: ReadonlyMap<string, FlowWire["kind"]>): Diagram {
  const by = new Map(st.parts.map((p) => [p.id, p]));
  const parts = st.parts.map((p): FlowPart => ({
    id: p.id,
    kind: variant(p.kind ?? SLOT, { size: (p.size ?? 1) * (close.has(p.id) ? 0.88 : 1), glyph: p.glyph ?? "", tone: family(p.tone), room: room.get(p.id) ?? 0 }),
    x: p.x * UNIT,
    y: p.y * UNIT,
    name: p.quiet ? "" : partName(p, lang, t),
    state: (p.mood && STATES[p.mood]) || "ok",
    empty: p.mood === "empty",
    dim: p.mood === "faint",
    fresh: p.mood === "new",
    waiting: p.items ?? (p.mood === "empty" ? 0 : undefined),
    people: p.people ?? undefined,
  }));
  const drawn = new Map(parts.map((p) => [p.id, p]));
  const at = (id: string): [number, number] => [by.get(id)!.x * UNIT, by.get(id)!.y * UNIT];
  /** An empty place shows its question mark: the wire ends at its edge. */
  const cut = (path: [number, number][], id: string, end: number, next: number) => {
    if (by.get(id)!.kind) return;
    const [x, y] = path[end]!, [u, v] = path[next]!, l = Math.hypot(u - x, v - y), r = Math.min((sizeOf(drawn.get(id)!.kind).w / 2) * UNIT, l * 0.6);
    path[end] = [x + ((u - x) / l) * r, y + ((v - y) / l) * r];
  };
  const wires = st.wires.map((w): FlowWire => {
    const path: [number, number][] = [at(w.from), ...(w.via ?? []).map(([x, y]): [number, number] => [x * UNIT, y * UNIT]), at(w.to)], id = wireId(w.from, w.to);
    cut(path, w.from, 0, 1);
    cut(path, w.to, path.length - 1, path.length - 2);
    return { id, from: w.from, to: w.to, kind: kinds.get(id) ?? "request", path, dim: !!w.dim, ...(w.dash ? { dash: "dashed" as const } : {}) };
  });
  const ids = new Set(wires.map((w) => w.id));
  const streams = (st.flows ?? []).map((f): FlowStream => {
    const broker = BROKERS.has(by.get(f.from)?.kind) || BROKERS.has(by.get(f.to)?.kind);
    return { wire: wireId(f.from, f.to), what: broker && (f.what === "copy" || f.what === "ask") ? "message" : f.what, busy: busyOf(f.rate, full), back: !!f.back, pace: f.pace ?? undefined, big: !!f.big, tone: family(f.tone) };
  });
  const under = (id: string) => {
    const s = sizeOf(drawn.get(id)!.kind);
    return (Math.min(s.w, s.d) / 2) * UNIT;
  };
  const trips = (st.trips ?? []).map((tr): FlowTrip => {
    const names = tr.stops.map((s) => s.at), last = names.length - 1, far = Math.max(...names.map((n) => names.indexOf(n)));
    return {
      id: names.join(">"),
      stops: tr.stops.map((s, i) => {
        const end = i === 0 || i === last;
        return { at: s.at, stay: s.stay ?? (end ? 0 : 0.45), on: !end || typeof s.stay === "number" };
      }),
      hops: names.slice(1).map((to, i) => {
        const from = names[i]!, ahead = ids.has(wireId(from, to));
        return { wire: ahead ? wireId(from, to) : wireId(to, from), back: !ahead, out: under(from), in: under(to) };
      }),
      turn: tr.one_way || far === 0 ? names.length : far,
      rest: tr.rest ?? 0.6,
      start: tr.start ?? 0,
      tone: family(tr.tone),
    };
  });
  return {
    parts,
    wires,
    streams,
    trips,
    lines: (st.queues ?? []).map((q) => ({ wire: wireId(q.from, q.at), n: q.n })),
    tags: (st.calls ?? []).map((c) => ({ at: c.at, text: c.text[lang], tone: TONES[c.tone] })),
  };
}

/** Every state of a scene, by its name. They share one frame, so the camera stands still. */
export function sceneDiagrams(key: string, scene: Pick<Scene, "full" | "states">, lang: LessonLang, t: TFunction): Map<string, Diagram> {
  const room = new Map<string, number>(), kinds = new Map<string, FlowWire["kind"]>();
  // A crowd's plate is the widest part: beside a near neighbour it draws in a little.
  const close = new Set<string>();
  for (const s of scene.states) for (const p of s.parts) if (p.kind === "client" && s.parts.some((q) => q !== p && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) < 2.4 * ((p.size ?? 1) + (q.size ?? 1)) / 2)) close.add(p.id);
  for (const s of scene.states) {
    const kind = new Map(s.parts.map((p) => [p.id, p.kind]));
    // A tray is as long as its longest line, in every state: it does not grow under the letters.
    for (const p of s.parts) if (p.kind === "queue" || p.kind === "dlq" || p.kind === "stream") room.set(p.id, Math.max(room.get(p.id) ?? 0, p.items ?? 0));
    for (const w of s.wires) {
      const id = wireId(w.from, w.to), broker = BROKERS.has(kind.get(w.from)) || BROKERS.has(kind.get(w.to)), on = (s.flows ?? []).filter((f) => f.from === w.from && f.to === w.to);
      const now: FlowWire["kind"] | null = !on.length ? null : on.some((f) => f.what === "both") ? "request" : broker ? "message" : on.every((f) => f.what === "copy") ? "copy" : "request";
      if (now === "request" || !kinds.has(id)) kinds.set(id, now ?? kinds.get(id) ?? (broker ? "message" : "request"));
      else if (now && kinds.get(id) !== "request") kinds.set(id, now);
    }
  }
  const all = scene.states.map((s) => [s.id, build(s, scene.full, lang, t, room, close, kinds)] as const);
  const frame = { id: `${key}:${lang}`, states: all.map(([, d]) => d) };
  return new Map(all.map(([id, d]) => [id, { ...d, scene: frame }]));
}
