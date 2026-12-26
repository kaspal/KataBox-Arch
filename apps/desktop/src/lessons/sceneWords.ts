// A picture of a lesson in words, for someone who does not see it: its parts and how they are,
// what is written beside them, and what travels between them.
import type { TFunction } from "i18next";
import type { Diagram, FlowPart } from "@/flow";
import { baseOf, SLOT } from "@/flow/kinds";
import { kindName } from "@/solve/registry";

/** Its name, or what it is when the picture leaves the name out. */
export const spokenName = (p: FlowPart, t: TFunction) => (baseOf(p.kind) === SLOT ? t("lesson.words.slot") : p.name || kindName(t, baseOf(p.kind) as never));

export function partWords(p: FlowPart, d: Diagram, t: TFunction): string {
  const more = [
    p.state === "dead" ? t("flow.down") : p.state === "hot" ? t("flow.overloaded") : "",
    p.fresh ? t("lesson.words.fresh") : "",
    p.empty ? t("lesson.words.empty") : p.waiting ? t("flow.waiting", { count: p.waiting, n: p.waiting }) : "",
    ...(d.tags ?? []).filter((x) => x.at === p.id).map((x) => `“${x.text}”`),
  ].filter(Boolean);
  return more.length ? `${spokenName(p, t)}: ${more.join(", ")}` : spokenName(p, t);
}

export function sceneWords(d: Diagram, t: TFunction): string[] {
  const by = new Map(d.parts.map((p) => [p.id, p])), name = (id: string) => (by.has(id) ? spokenName(by.get(id)!, t) : id);
  const out = [t("lesson.words.parts", { list: d.parts.map((p) => partWords(p, d, t)).join("; ") })];
  for (const s of d.streams ?? []) {
    const w = d.wires.find((x) => x.id === s.wire);
    if (w) out.push(t(`lesson.words.${s.what}`, { from: name(s.back ? w.to : w.from), to: name(s.back ? w.from : w.to) }));
  }
  for (const x of d.trips ?? []) out.push(t("lesson.words.trip", { stops: x.stops.map((s) => name(s.at)).join(", ") }));
  for (const l of d.lines ?? []) {
    const w = d.wires.find((x) => x.id === l.wire);
    if (w) out.push(t("lesson.words.line", { count: l.n, at: name(w.to) }));
  }
  return out;
}
