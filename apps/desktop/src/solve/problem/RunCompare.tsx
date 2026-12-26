// A8.3: the last judged run beside the one before it: each test, what changed in the design,
// and where the cost moved.
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Design, TestResult } from "@/bindings";
import { api } from "@/lib/api";
import { formatMs } from "@/lib/format";
import { useTestName } from "@/solve/problem/context";
import { cardDiff, type JudgedRun } from "@/solve/problem/runHistory";
import { VerdictChip } from "@/solve/problem/VerdictChip";
import { kindName } from "@/solve/registry";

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
      <h3 className="text-sm font-bold">{t("why.costWaterfall")}</h3>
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
    <section className="panel space-y-4 p-5" aria-labelledby="run-compare" data-testid="run-compare">
      <h2 id="run-compare" className="text-[15px]">
        {t("why.compareTitle")}
      </h2>
      <ul className="space-y-3">
        {current.judgement.tests.map((x) => {
          const p = previous.judgement.tests.find((y) => y.id === x.id);
          const row = (label: string, r: TestResult | undefined) => (
            <div className="flex flex-wrap items-center gap-x-2 text-[13px]">
              <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
              <dd className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
                {r ? (
                  <>
                    <VerdictChip v={r.verdict} />
                    <span className="font-mono tabular-nums">
                      {formatMs(i18n.language, r.p95_ms)} · {pct.format(r.error_rate)}
                    </span>
                  </>
                ) : (
                  t("why.notRun")
                )}
              </dd>
            </div>
          );
          return (
            <li key={x.id} data-testid="compare-row">
              <h3 className="text-sm font-semibold">{testName(x)}</h3>
              <dl>
                {row(t("why.before"), p)}
                {row(t("why.after"), x)}
              </dl>
            </li>
          );
        })}
      </ul>
      <div className="space-y-1" data-testid="card-diff">
        <h3 className="text-sm font-bold">{t("why.cardDiff")}</h3>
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
