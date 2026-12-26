// The Metrics tab beside a run, in three cards: the goals with a mark each, the busiest parts,
// and what is happening in words. Every value is text; colour only reinforces it (CLAUDE.md).
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { formatMs, percentileLabel } from "@/lib/format";
import { contentLang, pick } from "@/lib/lang";
import { BUSY, HOT } from "@/flow/flow";
import { cn } from "@/lib/utils";
import { useGuideLinks } from "@/solve/guideLinks";
import { useProblemMode } from "@/solve/problem/context";
import { sceneName } from "@/solve/registry";
import { useEditor } from "@/solve/store";
import { BreakingPoint } from "@/solve/run/BreakingPoint";
import { useRun } from "@/solve/run/runStore";
import { useTelemetry } from "@/solve/run/telemetry";
import { useStory } from "@/solve/run/useStory";

/** One goal: what it is, the limit (or what it means), the value now, and whether it is met. */
function Goal({ name, limit, value, ok, testId }: { name: string; limit: string; value: string; ok: boolean | null; testId: string }) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center gap-3 py-2">
      {ok !== null && (
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg", ok ? "bg-[color-mix(in_srgb,var(--green)_16%,var(--card))] text-green" : "bg-[color-mix(in_srgb,var(--destructive)_16%,var(--card))] text-destructive")}>{ok ? <Check aria-label={t("live.ok")} className="size-4" /> : <X aria-label={t("live.miss")} className="size-4" />}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block leading-snug font-semibold">{name}</span>
        <span className="block text-[13px] leading-snug text-muted-foreground">{limit}</span>
      </span>
      <span className={cn("shrink-0 font-mono text-base font-bold whitespace-nowrap tabular-nums", ok === true && "text-green", ok === false && "text-destructive")} data-testid={testId}>
        {value}
      </span>
    </li>
  );
}

const Title = ({ children }: { children: React.ReactNode }) => <h3 className="text-[15px] font-bold">{children}</h3>;

export function MetricsPanel() {
  // The live p95 measures what the problem's limits measure (review F2).
  const mode = useProblemMode();
  const judged = mode?.brief.judged_on ?? "response", nfr = mode?.brief.nfr;
  const problemTest = useRun((s) => s.problemTest);
  const playingTest = problemTest ? mode?.brief.tests.find((x) => x.id === problemTest.test_id) : undefined;
  const { t, i18n } = useTranslation();
  const frame = useRun((s) => s.frame);
  const info = useRun((s) => s.info);
  const nodes = useEditor((s) => s.doc.nodes), loads = useTelemetry((s) => s.byId);
  const told = useStory(), guide = useGuideLinks();
  if (!frame) {
    return (
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">{t("metrics.empty")}</p>
        {guide && <BreakingPoint />}
      </div>
    );
  }
  const n0 = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 });
  const pct = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 2 });
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const busiest = Object.entries(loads)
    .filter(([id, x]) => byId.get(id)?.kind !== "client" && (x.util > 0 || x.down))
    .sort((a, b) => b[1].util - a[1].util || a[0].localeCompare(b[0]))
    .slice(0, 4)
    .map(([id, x]) => ({ id, util: x.util, down: x.down }));
  const p95 = percentileLabel(t, "p95", judged);
  // Where every request fails there is no answer to time.
  const answered = frame.p95Ms > 0 || frame.errorRate < 1;

  return (
    <div className="divide-y divide-border [&>section]:py-5 [&>section:first-child]:pt-0" data-testid="metrics">
      <section aria-label={t(nfr ? "metrics.goals" : "metrics.now")}>
        <Title>{t(nfr ? "metrics.goals" : "metrics.now")}</Title>
        <ul className="mt-1">
          <Goal name={judged === "response" ? t("metrics.slowest") : p95} limit={nfr ? t("metrics.orLess", { what: p95, limit: formatMs(i18n.language, nfr.p95_ms) }) : p95} value={answered ? formatMs(i18n.language, frame.p95Ms) : "–"} ok={nfr && answered ? frame.p95Ms <= nfr.p95_ms : null} testId="metric-p95" />
          <Goal name={t("metrics.failed")} limit={nfr ? t("metrics.atMost", { limit: pct.format(1 - nfr.availability) }) : t("metrics.lastSecondShort")} value={pct.format(frame.errorRate)} ok={nfr ? 1 - frame.errorRate >= nfr.availability : null} testId="metric-errors" />
          <Goal name={t("metrics.rps")} limit={nfr ? t("metrics.peak", { rps: n0.format(nfr.peak_rps) }) : t("metrics.lastSecondShort")} value={n0.format(frame.rps)} ok={null} testId="metric-rps" />
          <Goal name={t("metrics.costMonth")} limit={nfr ? t("metrics.budget", { usd: usd.format(nfr.budget_usd) }) : t("metrics.listPrices")} value={usd.format(frame.costMonth)} ok={nfr ? frame.costMonth <= nfr.budget_usd : null} testId="metric-cost" />
        </ul>
        {(frame.staleRate > 0 || frame.retried > 0) && (
          <dl className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
            <div className="well rounded-xl px-3 py-2">
              <dt className="text-muted-foreground">{t("metrics.stale")}</dt>
              <dd className="font-mono font-bold tabular-nums" data-testid="metric-stale">
                {pct.format(frame.staleRate)}
              </dd>
            </div>
            <div className="well rounded-xl px-3 py-2">
              <dt className="text-muted-foreground">{t("metrics.retried")}</dt>
              <dd className="font-mono font-bold tabular-nums" data-testid="metric-retried">
                {n0.format(frame.retried)}
              </dd>
            </div>
          </dl>
        )}
      </section>
      {busiest.length > 0 && (
        <section aria-label={t("metrics.busiest")}>
          <Title>{t("metrics.busiest")}</Title>
          <ul className="mt-3 space-y-3.5">
            {busiest.map((b) => {
              const node = byId.get(b.id);
              return (
                <li key={b.id} className="space-y-1.5" data-testid="busiest-row">
                  <div className="flex justify-between gap-2 font-semibold">
                    <span className="truncate">{node ? sceneName(t, node) : b.id}</span>
                    <span className={cn("font-mono tabular-nums", (b.down || b.util >= 85) && "text-destructive")}>{b.down ? t("metrics.down") : `${b.util}%`}</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted" aria-hidden>
                    <div className={cn("h-full rounded-full transition-[width] duration-200", b.util >= HOT * 100 ? "bg-destructive" : b.util >= BUSY * 100 ? "bg-amber" : "bg-green")} style={{ width: `${Math.min(100, b.util)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {told && (
        <section aria-label={t("metrics.happening")} data-testid="happening">
          <Title>{t("metrics.happening")}</Title>
          <div className="mt-1.5 space-y-2 leading-relaxed text-muted-foreground">
            {told.body.map((s) => (
              <p key={s}>{s}</p>
            ))}
          </div>
          {told.kind && guide && (
            <Link to="/guide/$kind" params={{ kind: told.kind }} className="mt-3 inline-block font-semibold text-primary-ink hover:underline">
              {t("metrics.readPart")}
            </Link>
          )}
        </section>
      )}
      {guide && (
        <section>
          <BreakingPoint />
        </section>
      )}
      <section className="space-y-2 text-xs text-muted-foreground">
        <p>{t("metrics.lastSecond")}</p>
        {playingTest && <p data-testid="cost-test">{t("metrics.costTest", { name: pick(contentLang(i18n.language), playingTest.name, playingTest.name_es, playingTest.name_pt) })}</p>}
        {info && info.sample_factor < 1 && <p>{t("metrics.sampled", { pct: n0.format(info.sample_factor * 100) })}</p>}
      </section>
    </div>
  );
}
