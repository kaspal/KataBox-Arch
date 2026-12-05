// The Brief tab: the statement, the numbers to meet, the traffic, external providers, the
// tests (hidden ones by name only), hints revealed tier by tier, and the editorial once solved.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Calculator, CheckCircle2, ChevronDown, GitBranch, Lightbulb, Lock, Mic, Ruler, Wallet } from "lucide-react";
import type { ProblemBrief } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Markdown } from "@/components/Markdown";
import { RelatedInKatabox } from "@/guide/RelatedInKatabox";
import { formatMs, percentileLabel } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { contentLang, pick, pickList } from "@/lib/lang";
import { queryKeys, useDrills, useEstimateStatuses, useTradeOff } from "@/lib/queries";
import { EstimateDrill } from "@/practice/EstimateDrill";
import { DifficultyBadge, problemNumber, StatusMark, useLocalized } from "@/pages/Problems";
import { toDesign, useEditor } from "@/solve/store";
import { CompareButton } from "@/solve/compare/CompareButton";
import { TradeOffChart } from "@/solve/problem/TradeOffChart";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border bg-card px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-mono text-sm tabular-nums">{value}</div>
    </div>
  );
}

/** Reveal hint `tier` of problem `id` (recorded in Rust), then refresh the brief. */
export function useUnlockHint(id: string) {
  const report = useReportError();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const unlock = async (tier: number) => {
    setBusy(true);
    try {
      await api.unlockHint(id, tier);
      await qc.invalidateQueries({ queryKey: queryKeys.brief(id) });
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  };
  return { unlock, busy };
}

/** M8.5: the "same SLO, half the cost" challenge: locked until the problem is solved, then
 * its target, the best try, and a button that judges the canvas against the target. */
export function ChallengeBanner({ brief }: { brief: ProblemBrief }) {
  const { t, i18n } = useTranslation();
  const report = useReportError();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ passed: boolean; cost: number } | null>(null);
  const c = brief.summary.challenge;
  if (!c) return null;
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const label = c.ratio <= 0.5 ? t("challenge.half").toLowerCase() : t("challenge.minus", { pct: Math.round((1 - c.ratio) * 100) });
  const submit = async () => {
    setBusy(true);
    try {
      const j = await api.submitChallenge(brief.summary.id, toDesign(useEditor.getState()));
      setOutcome({ passed: j.verdict === "accepted", cost: j.cost_month });
      await qc.invalidateQueries({ queryKey: queryKeys.brief(brief.summary.id) });
      await qc.invalidateQueries({ queryKey: queryKeys.problems });
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-2 rounded-xl border border-dashed bg-card p-3" data-testid="challenge-banner" aria-labelledby="challenge-h">
      <h3 id="challenge-h" className="flex items-center gap-1.5 text-sm font-semibold">
        <Wallet aria-hidden className="size-4" />
        {t("challenge.filter")}
        {c.solved && <CheckCircle2 aria-label={t("challenge.solved")} className="size-4 text-green" />}
      </h3>
      {!brief.solved ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock aria-hidden className="size-3.5" />
          {t("challenge.locked")}
        </p>
      ) : (
        <>
          <p className="text-xs">{t("challenge.banner", { label, target: usd.format(c.target_cost), pct: Math.round(c.ratio * 100) })}</p>
          {c.best_cost !== null && <p className="text-xs text-muted-foreground">{t("challenge.best", { cost: usd.format(c.best_cost) })}</p>}
          <Button size="sm" variant="outline" className="h-auto w-full gap-2 whitespace-normal py-1.5 text-left" disabled={busy} onClick={() => void submit()} data-testid="challenge-submit">
            <Wallet aria-hidden className="size-3.5" />
            {t("challenge.submit")}
          </Button>
          {outcome && (
            <p role="status" className={outcome.passed ? "text-xs text-green" : "text-xs text-terracotta-ink"}>
              {t(outcome.passed ? "challenge.passed" : "challenge.failed", { cost: usd.format(outcome.cost), target: usd.format(c.target_cost) })}
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function BriefPanel({ brief }: { brief: ProblemBrief }) {
  const { t, i18n } = useTranslation();
  const loc = useLocalized();
  const p = brief.summary;
  const { unlock, busy } = useUnlockHint(p.id);
  const n0 = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 });
  const pct = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 2 });
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const hints = pickList(loc.lang, brief.hints_en, brief.hints_es, brief.hints_pt);
  // A Find-the-flaw drill (M5.3) runs as the problem `flaw--<id>`: no difficulty, no topic.
  const drill = p.id.startsWith("flaw--");
  // An outage replay (M10) runs as the problem `outage--<id>`.
  const replay = p.id.startsWith("outage--");
  // Text from an imported pack renders with images as alt text (M6.4).
  const trust = p.pack !== null ? "pack" : "app";

  return (
    <div className="space-y-5" data-testid="brief">
      <div className="space-y-1">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-muted-foreground">{problemNumber(p)}</span>
          {drill ? <span className="text-xs font-semibold text-terracotta-ink">{t("flaws.drill")}</span> : <DifficultyBadge d={p.difficulty} />}
          {replay && <span className="text-xs font-semibold text-terracotta-ink">{t("replays.drill")}</span>}
          <StatusMark status={p.status} />
        </div>
        {drill ? <p className="text-xs text-muted-foreground">{t("flaws.task")}</p> : replay ? <p className="text-xs text-muted-foreground">{t("replays.task")}</p> : <p className="text-xs text-muted-foreground">{t("brief.teaches", { what: loc.teaches(p) })}</p>}
      </div>
      <Markdown trust={trust}>{pick(loc.lang, brief.statement_en, brief.statement_es, brief.statement_pt)}</Markdown>
      <Section title={t("brief.targets")}>
        <div className="grid grid-cols-2 gap-2">
          <Stat label={t("brief.peak")} value={`${n0.format(brief.nfr.peak_rps)} ${t("units.rps")}`} />
          <Stat label={percentileLabel(t, "p95", brief.judged_on)} value={`≤ ${formatMs(i18n.language, brief.nfr.p95_ms)}`} />
          {brief.p99_ms != null && <Stat label={percentileLabel(t, "p99", brief.judged_on)} value={`≤ ${formatMs(i18n.language, brief.p99_ms)}`} />}
          <Stat label={t("brief.availability")} value={`≥ ${pct.format(brief.nfr.availability)}`} />
          <Stat label={t("brief.budget")} value={`${usd.format(brief.nfr.budget_usd)}${t("metrics.perMonth")}`} />
        </div>
        <Link to="/numbers" className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary underline-offset-4 hover:underline" data-testid="numbers-link">
          <Calculator aria-hidden className="size-3.5" />
          {t("brief.numbers")}
        </Link>
      </Section>
      <ChallengeBanner brief={brief} />
      <EstimateFirst problemId={p.id} />
      {!p.id.includes("--") && (
        <Link
          to="/interview/$id"
          params={{ id: p.id }}
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary hover:underline"
          data-testid="interview-link"
        >
          <Mic aria-hidden className="size-3.5" />
          {t("interview.practise")}
        </Link>
      )}
      <Section title={t("brief.traffic")}>
        <ul className="space-y-1 text-sm">
          {brief.request_types.map((r) => (
            <li key={r.id} className="flex justify-between gap-2">
              <span>{pick(loc.lang, r.name, r.name_es, r.name_pt) ?? r.id}</span>
              <span className="font-mono tabular-nums text-muted-foreground">{pct.format(r.share)}</span>
            </li>
          ))}
        </ul>
      </Section>
      {brief.externals.length > 0 && (
        <Section title={t("brief.externals")}>
          <ul className="space-y-1 text-sm" data-testid="externals">
            {brief.externals.map((x) => (
              <li key={x.name} className="flex justify-between gap-2">
                <span className="font-mono">{x.name}</span>
                <span className="text-xs text-muted-foreground">
                  {t("brief.externalLatency", { median: n0.format(x.median_ms), p99: n0.format(x.p99_ms) })}
                  {x.rate_limit !== null && ` · ${t("brief.externalLimit", { limit: n0.format(x.rate_limit) })}`}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={t("brief.tests")}>
        <ul className="space-y-1 text-sm" data-testid="tests">
          {brief.tests.map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-2">
              <span>{pick(loc.lang, x.name, x.name_es, x.name_pt)}</span>
              {x.hidden ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Lock aria-hidden className="size-3" />
                  {t("brief.hidden")}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {t("brief.seconds", { s: x.duration_s })}
                  {x.availability != null && ` · ${t("brief.testAvailability", { a: pct.format(x.availability) })}`}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>
      <RelatedInKatabox target={`problem:${p.id}`} />
      <Section title={t("brief.hints")}>
        {hints.map((h, i) => (
          <div key={i} className="rounded-md border bg-card p-3" data-testid="hint">
            <div className="mb-1 text-xs font-semibold text-muted-foreground">{t("brief.hint", { n: i + 1 })}</div>
            <Markdown trust={trust}>{h}</Markdown>
          </div>
        ))}
        {brief.hints_unlocked < 3 && (
          <Button variant="outline" size="sm" className="gap-2" disabled={busy} onClick={() => void unlock(brief.hints_unlocked + 1)}>
            <Lightbulb aria-hidden className="size-4" />
            {t("brief.showHint", { n: brief.hints_unlocked + 1 })}
          </Button>
        )}
      </Section>
      <RunsSection brief={brief} />
      <TwistsSection brief={brief} />
      {brief.solved && pick(loc.lang, brief.editorial_en, brief.editorial_es, brief.editorial_pt) && (
        <Section title={t("brief.editorial")}>
          <Markdown trust={trust}>{pick(loc.lang, brief.editorial_en, brief.editorial_es, brief.editorial_pt) ?? ""}</Markdown>
        </Section>
      )}
    </div>
  );
}

/**
 * "Estimate first" (M5.2): the problem's back-of-the-envelope drills, scored lightly: a count
 * of drills done, never part of the judge's score. Folded until opened.
 */
function EstimateFirst({ problemId }: { problemId: string }) {
  const { t } = useTranslation();
  const drills = useDrills();
  const statuses = useEstimateStatuses();
  const [open, setOpen] = useState(false);
  const mine = (drills.data ?? []).filter((d) => d.problem_id === problemId);
  if (mine.length === 0) return null;
  const done = new Set((statuses.data ?? []).filter((s) => s.problem_id === problemId && s.done).map((s) => s.drill_id));
  const count = mine.filter((d) => done.has(d.id)).length;
  return (
    <section className="space-y-2" data-testid="estimate-first">
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 text-left"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <Ruler aria-hidden className="size-3.5" />
          {t("brief.estimateFirst")}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground" data-testid="estimate-count">
          {t("brief.estimated", { done: count, total: mine.length })}
          <ChevronDown aria-hidden className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      {open && (
        <div className="space-y-3">
          {mine.map((d) => (
            <EstimateDrill key={d.id} drill={d} done={done.has(d.id)} />
          ))}
        </div>
      )}
    </section>
  );
}

/** N4: the problem's "what if" twists: locked until it is solved, then each opens like a
 * problem of its own (`<problem>~<twist>`) starting from your best accepted design. */
function TwistsSection({ brief }: { brief: ProblemBrief }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  if (brief.twists.length === 0) return null;
  return (
    <Section title={t("twists.title")}>
      <p className="text-xs text-muted-foreground">{t(brief.solved ? "twists.intro" : "twists.locked")}</p>
      <ul className="space-y-2" data-testid="twists">
        {brief.twists.map((tw) => (
          <li key={tw.id} className="rounded-md border bg-card p-3" data-testid="twist">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                {tw.locked ? <Lock aria-hidden className="size-4 text-muted-foreground" /> : <GitBranch aria-hidden className="size-4 text-primary" />}
                {pick(lang, tw.title, tw.title_es, tw.title_pt)}
              </span>
              {tw.status === "solved" && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-green">
                  <CheckCircle2 aria-hidden className="size-3.5" />
                  {t("twists.solved")}
                </span>
              )}
            </div>
            {!tw.locked && (
              <>
                <p className="mt-1 text-sm text-muted-foreground">{pick(lang, tw.brief, tw.brief_es, tw.brief_pt) ?? ""}</p>
                <Link to="/problems/$id" params={{ id: tw.id }} className="mt-2 inline-flex text-sm font-medium text-primary hover:underline" data-testid="twist-open">
                  {t(tw.status ? "twists.continue" : "twists.start")}
                </Link>
              </>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** N1: where your judged runs sit on cost and latency (from the first one), and once solved a
 * comparison with the reference, whose design and the naive one join the chart. */
function RunsSection({ brief }: { brief: ProblemBrief }) {
  const { t } = useTranslation();
  const chart = useTradeOff(brief.summary.id);
  if (!brief.solved && !chart.data?.runs.length) return null;
  return (
    <Section title={t(brief.solved ? "brief.compare" : "tradeoff.title")}>
      {brief.solved && brief.reference && <CompareButton reference={brief.reference} />}
      {chart.data && <TradeOffChart data={chart.data} />}
    </Section>
  );
}
