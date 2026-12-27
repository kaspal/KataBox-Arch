// The words of a question: about a part, a missing load balancer, or the problem itself.
import type { TFunction } from "i18next";
import type { AskItem, AskList, Loss, Node } from "@/bindings";
import type { FlowTag } from "@/flow/types";
import { contentLang, pick } from "@/lib/lang";
import { sceneName } from "@/solve/registry";

export type AskWords = {
  /** The question. */
  ask: string;
  /** What we found, in one line; null while the answer is locked. */
  found: string | null;
  bad: boolean;
  /** The answer, or what happened. */
  body: string | null;
  /** The card over the canvas. */
  card: { over: string; title: string; line: string };
};

function share(lang: string, x: number): string {
  return new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: x < 0.001 ? 2 : 1 }).format(x);
}

function foundOf(t: TFunction, lang: string, l: Loss): string {
  if (l.outcome === "work_stops") return t("ask.offWork", { pct: share(lang, l.undone) });
  if (l.outcome === "loses") return t("ask.offLost", { count: Math.round(l.lost), n: new Intl.NumberFormat(lang).format(Math.round(l.lost)) });
  return t("ask.off", { pct: share(lang, l.failed) });
}

export function askWords(t: TFunction, lang: string, item: AskItem, nodes: readonly Node[]): AskWords {
  const about = item.about, node = (id: string) => nodes.find((n) => n.id === id), name = (id: string) => (node(id) ? sceneName(t, node(id)!) : id);
  if (about.about === "problem") {
    const w = pick(contentLang(lang), about.en, about.es, about.pt);
    return { ask: w.ask, found: w.answer === null ? null : t(item.answer ? "ask.read" : "ask.about"), bad: false, body: w.answer, card: { over: t("ask.card.problem"), title: w.name, line: w.line } };
  }
  if (about.about === "no_balancer") {
    const many = about.servers.length > 1;
    return {
      ask: many ? t("ask.frontMany", { cards: about.servers.length }) : t("ask.frontAsk", { count: about.copies }),
      found: t("ask.frontSub"),
      bad: false,
      body: t("ask.frontBody"),
      card: { over: t("ask.card.design"), title: t("ask.frontName"), line: t("ask.frontLine") },
    };
  }
  const part = node(about.part), l = about.loss, only = !!part && nodes.filter((n) => n.kind === part.kind).length === 1;
  const key = `ask.one.${part?.kind ?? ""}` as "ask.one.lb";
  const happens = l ? t(`ask.happens.${l.outcome}`) : null;
  const pct = (x: number) => new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 }).format(x);
  return {
    ask: only && t(key, { defaultValue: "" }) ? t(key) : t("ask.named", { name: name(about.part) }),
    found: l && foundOf(t, lang, l),
    bad: true,
    body: happens && [happens, l?.busier ? t("ask.busier", { name: name(l.busier.part), before: pct(l.busier.before), after: pct(l.busier.after) }) : ""].filter(Boolean).join(" "),
    card: l && l.copies > 1 ? { over: t("strict.cardCopy"), title: t("strict.cardCopyName", { name: name(about.part) }), line: happens ?? "" } : { over: t("ask.card.off"), title: t("ask.card.without", { name: name(about.part) }), line: happens ?? "" },
  };
}

/** The few words at the parts of the design, while its question is on the canvas. `gone`: the
 * part is away by now. */
export function askTags(t: TFunction, lang: string, list: AskList | null, chosen: string | null, gone: boolean, nodes: readonly Node[] = []): FlowTag[] {
  const item = list?.solved ? list.items.find((x) => x.key === chosen) : undefined;
  if (!item) return [];
  const about = item.about;
  if (about.about === "no_balancer") return about.servers.map((at) => ({ at, text: t("ask.frontMark"), tone: "info" }));
  if (about.about === "problem") return item.answer ? about.marks.map((m) => ({ at: m.part, text: pick(contentLang(lang), m.en, m.es, m.pt), tone: m.tone === "note" ? "info" : m.tone })) : [];
  if (!gone) return [];
  const l = about.loss, copy = !!l && l.copies > 1, busier = l?.busier?.part;
  // What does the same work and is still there, when the design survives thanks to it.
  const kind = nodes.find((n) => n.id === about.part)?.kind, on = l?.survives && !copy ? nodes.filter((n) => n.kind === kind && n.id !== about.part) : [];
  return [
    { at: about.part, text: t(copy ? "strict.mark.copy" : "ask.mark.off"), tone: copy ? "note" : "bad" },
    ...on.map((n) => ({ at: n.id, text: t("strict.mark.on"), tone: "good" as const })),
    ...(busier && !on.some((n) => n.id === busier) ? [{ at: busier, text: t("ask.mark.busier"), tone: "note" as const }] : []),
  ];
}
