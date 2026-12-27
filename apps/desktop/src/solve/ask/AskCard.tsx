// Over the canvas while a question is on it: what we switched off, or what the question is
// about, and three numbers of that run.
import { useTranslation } from "react-i18next";
import type { AskItem } from "@/bindings";
import { formatMs } from "@/lib/format";
import { cn } from "@/lib/utils";
import { askWords } from "@/solve/ask/askWords";
import { useRun } from "@/solve/run/runStore";
import { useEditor } from "@/solve/store";

export function AskCard({ item }: { item: AskItem }) {
  const { t, i18n } = useTranslation();
  const nodes = useEditor((s) => s.doc.nodes);
  const { card } = askWords(t, i18n.language, item, nodes);
  return (
    <div className="max-w-md rounded-2xl border border-card-line bg-card px-5 py-3.5 shadow-card" data-testid="ask-card">
      <p className="text-[13px] text-muted-foreground">{card.over}</p>
      <p className="text-lg leading-snug font-bold">{card.title}</p>
      {/* In a low window the canvas needs the room, and the panel says it too. */}
      {card.line && <p className="mt-0.5 leading-snug [@media(max-height:700px)]:hidden">{card.line}</p>}
    </div>
  );
}

/** What the whole run came to: as measured for a loss, as it goes for the calm day. */
export function AskNumbers({ item, className }: { item: AskItem; className?: string }) {
  const { t, i18n } = useTranslation();
  const frame = useRun((s) => s.frame);
  const loss = item.about.about === "switched_off" ? item.about.loss : null;
  const p95 = loss?.p95_ms ?? frame?.p95Ms, failed = loss?.failed ?? frame?.errorRate, cost = frame?.costMonth;
  if (p95 === undefined || failed === undefined) return null;
  const pct = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 1 }).format(failed);
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const box = (label: string, value: string, bad = false) => (
    <div className="min-w-24 rounded-2xl border border-card-line bg-card px-4 py-2.5 shadow-card">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className={cn("font-mono text-lg font-bold tabular-nums", bad ? "text-destructive" : "text-green")}>{value}</dd>
    </div>
  );
  return (
    <dl className={cn("hidden gap-2.5 @2xl:flex [@media(max-height:700px)]:hidden", className)} data-testid="ask-numbers">
      {box(t("metrics.slowest"), formatMs(i18n.language, p95))}
      {box(t("ask.failed"), pct, item.about.about === "switched_off")}
      {cost !== undefined && box(t("ask.cost"), usd.format(cost))}
    </dl>
  );
}
