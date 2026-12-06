// F2 request sequence view (ADR 0028): a request type's sample path as a sequence diagram on the
// stage's 2D vocabulary. One lifeline per card in order of first visit; forward hops are solid
// arrows labelled with their mean network latency, the time spent at the card they reach is a
// bar on its lifeline, and a synchronous call's answer is a dashed arrow back. Asynchronous hops
// (publish, consume, work after the answer) are dashed and wait for no answer.
import { Scene, card2, g, h, layersOf, lookOf, type Theme, type VNode } from "@katabox/stage";
import type { SequenceHop } from "@/bindings";

export const COL = 176;
export const ROW = 44;
const TOP = 52;

export type SeqMessage =
  | { kind: "call"; hop: SequenceHop; from: number; to: number; row: number }
  | { kind: "answer"; from: number; to: number; row: number };

export type SeqLayout = { lanes: string[]; messages: SeqMessage[]; rows: number };

/** Lifelines in order of first visit, and the messages with their answers, row by row. */
export function layoutSequence(hops: readonly SequenceHop[]): SeqLayout {
  const lanes: string[] = [];
  const lane = (id: string) => {
    let i = lanes.indexOf(id);
    if (i < 0) i = lanes.push(id) - 1;
    return i;
  };
  const messages: SeqMessage[] = [];
  let row = 0;
  // The callers waiting on an answer, innermost last; async hops wait for none.
  const stack: { id: string; sync: boolean }[] = [];
  const unwindTo = (id: string | null) => {
    while (stack.length > 1 && stack[stack.length - 1]!.id !== id) {
      const top = stack.pop()!;
      if (top.sync) messages.push({ kind: "answer", from: lane(top.id), to: lane(stack[stack.length - 1]!.id), row: row++ });
    }
  };
  for (const hop of hops) {
    if (stack.length === 0) stack.push({ id: hop.from, sync: false });
    if (stack.some((s) => s.id === hop.from)) unwindTo(hop.from);
    messages.push({ kind: "call", hop, from: lane(hop.from), to: lane(hop.to), row: row++ });
    stack.push({ id: hop.to, sync: !hop.is_async });
  }
  unwindTo(null);
  return { lanes, messages, rows: row };
}

export type SeqCard = { id: string; kind: string; name: string };

/** `marked`: A9.3, the hops an Explain step points at get a band behind their row. */
export function sequenceScene(layout: SeqLayout, cards: ReadonlyMap<string, SeqCard>, fmt: (ms: number) => string, marked?: (hop: SequenceHop) => boolean) {
  return ({ theme }: { theme: Theme }) => {
    const sc = new Scene(theme);
    const x = (i: number) => i * COL;
    const y = (r: number) => TOP + 40 + r * ROW;
    const bottom = y(layout.rows) + 8;
    const ink = theme.ink;
    const out: VNode[] = [];
    layout.lanes.forEach((id, i) => {
      out.push(h("line", { x1: x(i), y1: TOP, x2: x(i), y2: bottom, stroke: ink, "stroke-width": 1.4, "stroke-dasharray": "5 5", opacity: 0.55 }));
      const c = cards.get(id);
      const look = lookOf(c?.kind ?? "app");
      out.push(card2(theme, [x(i), 0], { fam: look.family, icon: look.icon, title: c?.name ?? id, w: 150, h: 52, id }));
    });
    for (const m of layout.messages) {
      const x1 = x(m.from),
        x2 = x(m.to),
        yy = y(m.row);
      const dir = x2 >= x1 ? 1 : -1;
      const dashed = m.kind === "answer" || m.hop.is_async;
      const col = m.kind === "call" && m.hop.is_async ? theme.pkt.info : ink;
      if (m.kind === "call" && marked?.(m.hop)) {
        const [lo, hi] = [Math.min(x1, x2), Math.max(x1, x2)];
        out.push(h("rect", { x: lo - 14, y: yy - 24, width: hi - lo + 28, height: 32, rx: 8, fill: theme.pkt.trace, opacity: 0.22, "data-marked": "" }));
      }
      out.push(
        h("line", { x1: x1 + dir * 6, y1: yy, x2: x2 - dir * 10, y2: yy, stroke: col, "stroke-width": 2, "stroke-dasharray": dashed ? "6 4" : "none" }),
        h("path", { d: `M${x2 - dir * 4},${yy} l${-dir * 10},-5 l0,10 z`, fill: col }),
      );
      if (m.kind === "call") {
        const mid = (x1 + x2) / 2;
        out.push(h("text", { x: mid, y: yy - 7, "text-anchor": "middle", "font-size": 12, fill: theme.text }, [], fmt(m.hop.net_ms)));
        if (m.hop.at_ms != null) {
          out.push(
            g({}, [
              h("rect", { x: x2 - 5, y: yy - 4, width: 10, height: ROW - 10, rx: 3, fill: theme.card, stroke: col, "stroke-width": 1.4 }),
              h("text", { x: x2 + dir * 10, y: yy + 16, "text-anchor": dir > 0 ? "start" : "end", "font-size": 11, fill: theme.text, opacity: 0.8 }, [], fmt(m.hop.at_ms)),
            ]),
          );
        }
      }
    }
    sc.overlay(g({ "data-sequence": "" }, out));
    return { layers: layersOf(sc.build()), alt: "" };
  };
}
