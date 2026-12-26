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
/** What is said to a person, or over an open line, is a message too. A file or a film is data. */
const TALKS = new Set<ComponentKind | null | undefined>(["client", "external", "streamproc", "batch", "metrics", "lb", "gateway"]);
type Kind = ComponentKind | null | undefined;
/** A clock's sign to start, and the "I am here" of a part to the register, are messages. */
const SIGNS = new Set<Kind>(["scheduler", "coord"]);
/** Kept things that can be there with nothing in them: a word says so, or they look broken. */
const KEEPS = new Set<Kind>(["cache", "cdn"]);
const isMessage = (from: Kind, to: Kind) => (from !== to && (SIGNS.has(from) || SIGNS.has(to))) || BROKERS.has(from) || BROKERS.has(to) || from === "ws" || to === "ws" || (to === "client" && (from === "app" || TALKS.has(from))) || (from === "client" && TALKS.has(to));
const family = (c: StoryColour | null | undefined) => c ?? undefined;
const wireId = (a: string, b: string) => `${a}-${b}`;

/** The name a state writes under a part, or says aloud when there is no room for it. */
export const partName = (p: ScenePart, lang: LessonLang, t: TFunction) => (p.name ? p.name[lang] : p.kind ? kindName(t, p.kind) : "");

function build(st: SceneState, full: number, lang: LessonLang, t: TFunction, room: ReadonlyMap<string, number>, close: ReadonlySet<string>, kinds: ReadonlyMap<string, FlowWire["kind"]>, doors: ReadonlySet<string>): Diagram {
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
    // A part that nobody can open is only a box of the picture: dark, it is closed and not down.
    ...(p.no_card && p.mood === "down" ? { closed: true } : {}),
  }));
  const drawn = new Map(parts.map((p) => [p.id, p]));
  const down = (id: string) => by.get(id)?.mood === "down";
  // What a dead part would send does not leave it.
  const flows = (st.flows ?? []).filter((f) => f.what === "both" || f.what === "fail" || !down(f.back ? f.to : f.from));
  /** What somebody hands to a carrier (a network, a firm) stays the same thing behind it. */
  const carries = (id: string) => by.get(id)?.kind === "external" && flows.some((f) => f.what === "copy" && f.to === id && !f.back && by.get(f.from)?.kind === "client");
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
    // An arrow points where things go, also when all of them come back along the wire.
    const on = flows.filter((f) => f.from === w.from && f.to === w.to), flip = on.length > 0 && on.every((f) => f.back && (f.what === "copy" || f.what === "ask"));
    return { id, from: w.from, to: w.to, ...(flip ? { flip } : {}), kind: kinds.get(id) ?? "request", path, dim: !!w.dim || (!on.length && !w.dash && (down(w.from) || down(w.to)) && !st.trips?.length), ...(w.dash ? { dash: "dashed" as const } : {}) };
  });
  const ids = new Set(wires.map((w) => w.id));
  const streams = flows.map((f): FlowStream => {
    const a = by.get(f.from)?.kind, b = by.get(f.to)?.kind, broker = (BROKERS.has(a) || BROKERS.has(b)) && !doors.has(f.from) && !doors.has(f.to);
    // An answer that says "no" in red is a failure, drawn as everywhere else.
    const no = f.what === "answer" && f.tone === "red";
    return { wire: wireId(f.from, f.to), what: no ? "fail" : (broker && f.what === "ask") || (f.what === "copy" && (f.back ? isMessage(b, a) || carries(f.to) : isMessage(a, b) || carries(f.from))) ? "message" : f.what, busy: busyOf(f.rate, full), back: !!f.back, pace: f.pace ?? undefined, big: !!f.big, tone: no ? undefined : family(f.tone) };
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
    // A red part with a line in front of it is overloaded; any other is in trouble, and says so
    // when the lesson has no callout for it.
    tags: [...(st.calls ?? []).map((c) => ({ at: c.at, text: c.text[lang], tone: TONES[c.tone] })), ...parts.filter((p) => p.state === "hot" && !st.calls?.some((c) => c.at === p.id)).map((p) => ({ at: p.id, text: st.queues?.some((q) => q.at === p.id) ? t("flow.overloaded") : t("lesson.trouble"), tone: "bad" as const })), ...st.parts.filter((p) => p.mood === "empty" && KEEPS.has(p.kind) && !p.quiet && !st.calls?.some((c) => c.at === p.id)).map((p) => ({ at: p.id, text: t("lesson.empty"), tone: "info" as const }))],
  };
}

/** Every state of a scene, by its name. They share one frame, so the camera stands still. */
export function sceneDiagrams(key: string, scene: Pick<Scene, "full" | "states">, lang: LessonLang, t: TFunction): Map<string, Diagram> {
  const room = new Map<string, number>(), kinds = new Map<string, FlowWire["kind"]>();
  // A crowd's plate is the widest part: beside a near neighbour it draws in a little.
  const close = new Set<string>();
  // A tray that answers is no line of messages (a bucket of tokens): questions go through it.
  const doors = new Set(scene.states.flatMap((s) => (s.flows ?? []).filter((f) => f.what === "both").flatMap((f) => [f.from, f.to]).filter((id) => BROKERS.has(s.parts.find((p) => p.id === id)?.kind))));
  for (const s of scene.states) for (const p of s.parts) if (p.kind === "client" && s.parts.some((q) => q !== p && Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) < 2.4 * ((p.size ?? 1) + (q.size ?? 1)) / 2)) close.add(p.id);
  for (const s of scene.states) {
    const kind = new Map(s.parts.map((p) => [p.id, p.kind]));
    // A tray is as long as its longest line, in every state: it does not grow under the letters.
    for (const p of s.parts) if (p.kind === "queue" || p.kind === "dlq" || p.kind === "stream") room.set(p.id, Math.max(room.get(p.id) ?? 0, p.items ?? 0));
    for (const w of s.wires) {
      const id = wireId(w.from, w.to), on = (s.flows ?? []).filter((f) => f.from === w.from && f.to === w.to), a = kind.get(w.from), b = kind.get(w.to), broker = !doors.has(w.from) && !doors.has(w.to) && isMessage(...(on.length && on.every((f) => f.back) ? ([b, a] as const) : ([a, b] as const)));
      const now: FlowWire["kind"] | null = !on.length ? null : on.some((f) => f.what === "both") ? "request" : broker ? "message" : on.every((f) => f.what === "copy") ? "copy" : "request";
      if (now === "request" || !kinds.has(id)) kinds.set(id, now ?? kinds.get(id) ?? (broker ? "message" : "request"));
      else if (now && kinds.get(id) !== "request") kinds.set(id, now);
    }
  }
  const all = scene.states.map((s) => [s.id, build(s, scene.full, lang, t, room, close, kinds, doors)] as const);
  const frame = { id: `${key}:${lang}`, states: all.map(([, d]) => d) };
  return new Map(all.map(([id, d]) => [id, { ...d, scene: frame }]));
}
