// A8.3: the results' "Why this verdict": each failed check in words (the limit it broke and by
// how much, the card that gave way and when), linked to its moment on the timeline (Replay
// starts there) with the card pulsing; and the run compare with the previous judged run of
// this problem (tests side by side, card diff, cost waterfall).
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ArrowRight, CircleX, Crosshair } from "lucide-react";
import type { Design, Judgement, TestResult } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatMs } from "@/lib/format";
import { flavourName, kindName } from "@/solve/registry";
import { useEditor } from "@/solve/store";
import { cardDiff, type JudgedRun } from "./runHistory";
import { VerdictChip } from "./ResultsDialog";
import { useTestName } from "@/solve/problem/context";

/** The limits a test broke, in words. */
function brokenLimits(t: (k: never, o?: object) => string, lang: string, x: TestResult): string[] {
  const out: string[] = [];
  const pct = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 2 });
  const tt = t as unknown as (k: string, o?: object) => string;
  if (x.limits.p95_ms != null && x.p95_ms > x.limits.p95_ms) out.push(tt("why.p95", { got: formatMs(lang, x.p95_ms), limit: formatMs(lang, x.limits.p95_ms) }));
  if (x.limits.p99_ms != null && x.p99_ms > x.limits.p99_ms) out.push(tt("why.p99", { got: formatMs(lang, x.p99_ms), limit: formatMs(lang, x.limits.p99_ms) }));
  if (x.limits.error_rate != null && x.error_rate > x.limits.error_rate) out.push(tt("why.errors", { got: pct.format(x.error_rate), limit: pct.format(x.limits.error_rate) }));
  if (x.limits.availability != null && x.availability < x.limits.availability) out.push(tt("why.availability", { got: pct.format(x.availability), limit: pct.format(x.limits.availability) }));
  if (x.limits.lost != null && x.lost > x.limits.lost) out.push(tt("why.lost", { got: Math.round(x.lost) }));
  return out;
}

export function WhyVerdict({ judgement, onShow }: { judgement: Judgement; onShow: (t: TestResult) => void }) {
  const { t, i18n } = useTranslation();
  const testName = useTestName();
  const nodes = useEditor((s) => s.doc.nodes);
  const failed = judgement.tests.filter((x) => x.verdict !== "accepted" && x.verdict !== "invalid_design");
  if (failed.length === 0) return null;
  return (
    <section className="space-y-2 rounded-md border border-destructive/40 p-3" aria-labelledby="why-verdict" data-testid="why-verdict">
      <h3 id="why-verdict" className="font-semibold">
        {t("why.title")}
      </h3>
      <ul className="space-y-2">
        {failed.map((x) => {
          const b = x.bottleneck;
          const card = b ? nodes.find((n) => n.id === b.node) : undefined;
          const who = b ? (card ? card.label.trim() || flavourName(t, card.flavour) : kindName(t, b.kind)) : null;
          return (
            <li key={x.id} className="flex items-start gap-2 text-sm" data-testid="why-item">
              <CircleX aria-label={t("why.failed")} className="mt-0.5 size-4 shrink-0 text-destructive" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-medium">{testName(x)}</p>
                {brokenLimits(t as never, i18n.language, x).map((l) => (
                  <p key={l} className="text-muted-foreground">
                    {l}
                  </p>
                ))}
                {b && who && <p className="text-muted-foreground">{t("why.card", { name: who, at: b.from_s })}</p>}
              </div>
              {x.replay_at_s !== null && (
                <Button size="sm" variant="outline" className="h-7 shrink-0 gap-1" onClick={() => onShow(x)} data-testid="why-show">
                  <Crosshair aria-hidden className="size-3.5" />
                  {t("why.show", { at: Math.round(x.replay_at_s) })}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CostWaterfall({ problemId, before, after }: { problemId: string; before: Design; after: Design }) {
  const { t, i18n } = useTranslation();
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const costs = useQuery({
    queryKey: ["design-costs", problemId, JSON.stringify(before), JSON.stringify(after)],
    queryFn: async () => [await api.designCosts(problemId, before), await api.designCosts(problemId, after)] as const,
  });
  if (!costs.data) return null;
  const [a, b] = costs.data;
  const total = (xs: { cost_month: number }[]) => xs.reduce((s, x) => s + x.cost_month, 0);
  const ids = [...new Set([...a.map((x) => x.id), ...b.map((x) => x.id)])];
  const steps = ids
    .map((id) => {
      const x = a.find((c) => c.id === id)?.cost_month ?? 0;
      const y = b.find((c) => c.id === id)?.cost_month ?? 0;
      const node = after.nodes.find((n) => n.id === id) ?? before.nodes.find((n) => n.id === id);
      return { id, label: node ? node.label.trim() || kindName(t, node.kind) : id, delta: y - x };
    })
    .filter((s) => Math.abs(s.delta) >= 1)
    .sort((p, q) => Math.abs(q.delta) - Math.abs(p.delta));
  const start = total(a),
    end = total(b);
  const scale = Math.max(start, end, 1);
  let running = start;
  return (
    <div className="space-y-1" data-testid="cost-waterfall">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("why.costWaterfall")}</h4>
      <ol className="space-y-1 text-xs">
        <li className="flex items-center gap-2">
          <span className="w-36 truncate">{t("why.before")}</span>
          <span className="h-3 rounded-sm bg-muted-foreground/40" style={{ width: `${(60 * start) / scale}%` }} aria-hidden />
          <span className="font-mono tabular-nums">{usd.format(start)}</span>
        </li>
        {steps.map((s) => {
          const from = running;
          running += s.delta;
          return (
            <li key={s.id} className="flex items-center gap-2" data-testid="cost-step">
              <span className="w-36 truncate" title={s.label}>
                {s.label}
              </span>
              <span className="relative h-3 flex-none" style={{ width: "60%" }} aria-hidden>
                <span
                  className={`absolute h-3 rounded-sm ${s.delta > 0 ? "bg-terracotta" : "bg-green"}`}
                  style={{ left: `${(100 * Math.min(from, running)) / scale}%`, width: `${Math.max(1, (100 * Math.abs(s.delta)) / scale)}%` }}
                />
              </span>
              <span className="font-mono tabular-nums">
                {s.delta > 0 ? "+" : "−"}
                {usd.format(Math.abs(s.delta))}
              </span>
            </li>
          );
        })}
        <li className="flex items-center gap-2 font-semibold">
          <span className="w-36 truncate">{t("why.after")}</span>
          <span className="h-3 rounded-sm bg-primary" style={{ width: `${(60 * end) / scale}%` }} aria-hidden />
          <span className="font-mono tabular-nums">{usd.format(end)}</span>
        </li>
      </ol>
    </div>
  );
}

export function RunCompare({ problemId, previous, current }: { problemId: string; previous: JudgedRun; current: JudgedRun }) {
  const { t, i18n } = useTranslation();
  const testName = useTestName();
  const pct = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 1 });
  const diff = cardDiff(previous.design, current.design);
  return (
    <section className="space-y-3 rounded-md border p-3" aria-labelledby="run-compare" data-testid="run-compare">
      <h3 id="run-compare" className="font-semibold">
        {t("why.compareTitle")}
      </h3>
      <table className="w-full text-xs">
        <thead className="text-muted-foreground">
          <tr>
            <th className="text-left font-normal">{t("why.test")}</th>
            <th className="text-left font-normal">{t("why.before")}</th>
            <th className="sr-only">{t("why.to")}</th>
            <th className="text-left font-normal">{t("why.after")}</th>
          </tr>
        </thead>
        <tbody>
          {current.judgement.tests.map((x) => {
            const p = previous.judgement.tests.find((y) => y.id === x.id);
            return (
              <tr key={x.id} data-testid="compare-row">
                <td className="py-1 pr-2">{testName(x)}</td>
                <td className="py-1">
                  {p ? (
                    <span className="flex items-center gap-1">
                      <VerdictChip v={p.verdict} /> <span className="font-mono">{formatMs(i18n.language, p.p95_ms)} · {pct.format(p.error_rate)}</span>
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                <td aria-hidden>
                  <ArrowRight className="size-3.5 text-muted-foreground" />
                </td>
                <td className="py-1">
                  <span className="flex items-center gap-1">
                    <VerdictChip v={x.verdict} /> <span className="font-mono">{formatMs(i18n.language, x.p95_ms)} · {pct.format(x.error_rate)}</span>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="space-y-1" data-testid="card-diff">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("why.cardDiff")}</h4>
        {diff.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t("why.noChange")}</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {diff.map((c) => (
              <li key={c.id}>
                <span className="font-semibold">{t(`why.change.${c.kind}`)}</span> {c.label}
                {c.changes.length > 0 && <span className="font-mono text-muted-foreground"> · {c.changes.join(" · ")}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <CostWaterfall problemId={problemId} before={previous.design} after={current.design} />
    </section>
  );
}
