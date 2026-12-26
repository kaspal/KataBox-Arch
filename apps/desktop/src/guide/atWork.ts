// The twelve behaviours of "Parts at work": each a small design (every wire is one the editor
// allows; a test checks it) in one or more states. They say how a part behaves and measure
// nothing, so no number is on them.
import type { ComponentKind, Protocol } from "@/bindings";
import { UNIT } from "@/flow/camera";
import type { Diagram, FlowPart, FlowTag, FlowWire, TagTone } from "@/flow/types";

type Part = Omit<FlowPart, "name" | "x" | "y"> & { kind: ComponentKind; x: number; y: number };
type Wire = { from: string; to: string; protocol: Protocol } & Partial<FlowWire>;
export type WorkTag = "down" | "empty" | "hit" | "rush" | "primary" | "newPrimary" | "tooBusy" | "copies" | "failing" | "setAside";
export type WorkState = { key: "calm" | "dies" | "hits" | "emptied" | "rush" | "primaryDies" | "quiet" | "crowd" | "added"; parts: Part[]; wires: Wire[]; tags: { at: string; tag: WorkTag; tone: TagTone }[] };
export type Work = { id: "lb" | "cache" | "queue" | "db" | "autoscale" | "ratelimit" | "pubsub" | "stream" | "dlq" | "cdn" | "infer" | "scheduler"; /** Its Guide page. */ kind: ComponentKind; states: WorkState[] };

const p = (id: string, kind: ComponentKind, x: number, y: number, more: Partial<Part> = {}): Part => ({ id, kind, x: x * UNIT, y: y * UNIT, ...more });
const w = (from: string, to: string, protocol: Protocol, rate = 1, more: Partial<Wire> = {}): Wire => ({ from, to, protocol, rate, ...more });
const s = (key: WorkState["key"], parts: Part[], wires: Wire[], tags: WorkState["tags"] = []): WorkState => ({ key, parts, wires, tags });

const lb = (dead: boolean) =>
  s(
    dead ? "dies" : "calm",
    [p("l", "lb", 0, 0), p("a", "app", 3.6, -2.5, dead ? { state: "dead" } : {}), p("b", "app", 3.6, 0), p("c", "app", 3.6, 2.5)],
    [w("l", "a", "http", dead ? 0 : 0.8, { dim: dead }), w("l", "b", "http", dead ? 1.2 : 0.8), w("l", "c", "http", dead ? 1.2 : 0.8)],
    dead ? [{ at: "a", tag: "down", tone: "bad" }] : [],
  );
const cache = (empty: boolean) =>
  s(
    empty ? "emptied" : "hits",
    [p("a", "app", 0, 0), p("c", "cache", 3.6, -1.9, { empty }), p("d", "sql", 3.6, 1.9)],
    [w("a", "c", "query", 1.3), w("a", "d", "query", empty ? 1.4 : 0.2)],
    [empty ? { at: "c", tag: "empty", tone: "note" } : { at: "c", tag: "hit", tone: "good" }],
  );
const queue = (rush: boolean) =>
  s(rush ? "rush" : "calm", [p("a", "app", 0, 0), p("q", "queue", 3.7, 0, { waiting: rush ? 40 : 2 }), p("w", "worker", 7.3, 0)], [w("a", "q", "publish", rush ? 2 : 0.7), w("q", "w", "consume", 0.8)], rush ? [{ at: "q", tag: "rush", tone: "note" }] : []);
const db = (dead: boolean) =>
  s(
    dead ? "primaryDies" : "calm",
    [p("a", "app", 0, 0), p("m", "sql", 3.7, -1.9, dead ? { state: "dead" } : {}), p("r", "sql", 3.7, 1.9)],
    [w("a", "m", "query", dead ? 0 : 1, { dim: dead }), w("a", "r", "query", dead ? 1 : 0.4), w("m", "r", "replicate", dead ? 0 : 0.8, { dim: dead })],
    [dead ? { at: "r", tag: "newPrimary", tone: "good" } : { at: "m", tag: "primary", tone: "info" }],
  );
const auto = (key: "quiet" | "crowd" | "added") =>
  s(key, [p("c", "client", 0, 0), p("a", "app", 4, 0, { copies: key === "added" ? 4 : 1, state: key === "crowd" ? "hot" : "ok" })], [w("c", "a", "http", key === "quiet" ? 0.7 : 2)], key === "crowd" ? [{ at: "a", tag: "tooBusy", tone: "bad" }] : key === "added" ? [{ at: "a", tag: "copies", tone: "good" }] : []);

export const WORKS: readonly Work[] = [
  { id: "lb", kind: "lb", states: [lb(false), lb(true)] },
  { id: "cache", kind: "cache", states: [cache(false), cache(true)] },
  { id: "queue", kind: "queue", states: [queue(false), queue(true)] },
  { id: "db", kind: "sql", states: [db(false), db(true)] },
  { id: "autoscale", kind: "autoscale", states: [auto("quiet"), auto("crowd"), auto("added")] },
  { id: "ratelimit", kind: "ratelimit", states: [s("calm", [p("c", "client", 0, 0), p("r", "ratelimit", 3.7, 0), p("a", "app", 7.3, 0)], [w("c", "r", "http", 1.8, { refused: 0.5 }), w("r", "a", "http", 0.7)])] },
  {
    id: "pubsub",
    kind: "pubsub",
    states: [s("calm", [p("a", "app", 0, 0), p("p", "pubsub", 3.6, 0), p("x", "micro", 7.2, -2.5), p("y", "micro", 7.2, 0), p("z", "micro", 7.2, 2.5)], [w("a", "p", "publish", 0.7), w("p", "x", "consume", 0.7), w("p", "y", "consume", 0.7), w("p", "z", "consume", 0.7)])],
  },
  {
    id: "stream",
    kind: "stream",
    states: [s("calm", [p("a", "micro", 0, 0), p("s", "stream", 3.7, 0), p("p", "streamproc", 7.3, -1.8), p("w", "worker", 7.3, 1.8)], [w("a", "s", "publish", 1.1), w("s", "p", "consume", 0.8), w("s", "w", "consume", 0.5)])],
  },
  {
    id: "dlq",
    kind: "dlq",
    states: [
      s(
        "calm",
        [p("q", "queue", 0, 0, { waiting: 6 }), p("w", "worker", 3.7, 0), p("e", "external", 7.3, 0, { state: "hot" }), p("d", "dlq", 0, 3.4, { waiting: 4 })],
        [w("q", "w", "consume", 0.9), w("w", "e", "http", 0.9, { refused: 0.6 }), w("q", "d", "publish", 0.5)],
        [{ at: "e", tag: "failing", tone: "bad" }, { at: "d", tag: "setAside", tone: "note" }],
      ),
    ],
  },
  { id: "cdn", kind: "cdn", states: [s("calm", [p("c", "client", 0, 0), p("d", "cdn", 3.7, 0), p("o", "object", 7.3, 0)], [w("c", "d", "http", 1.8), w("d", "o", "http", 0.25)])] },
  { id: "infer", kind: "infer", states: [s("calm", [p("a", "app", 0, 0), p("m", "infer", 3.7, 1.7), p("v", "vector", 3.7, -1.9)], [w("a", "m", "http", 0.5), w("a", "v", "query", 0.5)])] },
  { id: "scheduler", kind: "scheduler", states: [s("calm", [p("s", "scheduler", 0, 0), p("q", "queue", 3.7, 0, { waiting: 3 }), p("w", "worker", 7.3, 0)], [w("s", "q", "publish", 0.4), w("q", "w", "consume", 0.4)])] },
];

export const wireKind = (protocol: Protocol) => (protocol === "replicate" ? ("copy" as const) : protocol === "publish" || protocol === "consume" ? ("message" as const) : ("request" as const));

/** A state as the living diagram draws it, without names: the words are beside it. */
export function workDiagram(state: WorkState, word: (tag: WorkTag) => string): Diagram {
  return {
    parts: state.parts.map((x) => ({ ...x, name: "" })),
    wires: state.wires.map(({ protocol, ...x }) => ({ ...x, id: `${x.from}-${x.to}`, kind: wireKind(protocol), labelShown: false })),
    tags: state.tags.map((x): FlowTag => ({ at: x.at, text: word(x.tag), tone: x.tone })),
  };
}
