// The results of a submission, beside the canvas that replays them: how many tests passed, each
// test (hidden ones too, by name and numbers), what to try next, the score, the run before, and
// the AI review (A9.2: an opinion beside the score, never part of it). Picking a test replays it
// on the canvas. Every verdict colour comes with an icon and words.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Film, Lightbulb, RotateCcw, X } from "lucide-react";
import type { TestResult } from "@/bindings";
import { ReviewPanel } from "@/ai/ReviewPanel";
import { Markdown } from "@/components/Markdown";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatMs, percentileLabel } from "@/lib/format";
import { contentLang, pickList } from "@/lib/lang";
import { cn } from "@/lib/utils";
import { AskPanel } from "@/solve/ask/AskPanel";
import { closeStrict, useAsk, useAskAbout } from "@/solve/ask/askStore";
import { StrictPanel } from "@/solve/ask/StrictPanel";
import { CompareButton } from "@/solve/compare/CompareButton";
import { webmType } from "@/solve/export/animation";
import { openAnimation } from "@/solve/export/animationStore";
import { useUnlockHint } from "@/solve/problem/BriefPanel";
import { useProblemMode, useTestName, type Results } from "@/solve/problem/context";
import { RunCompare } from "@/solve/problem/RunCompare";
import { useRunHistory, type JudgedRun } from "@/solve/problem/runHistory";
import { VerdictChip } from "@/solve/problem/VerdictChip";
import { brokenLimits } from "@/solve/problem/verdictWords";
import { kindName, sceneName } from "@/solve/registry";
import { useEditor } from "@/solve/store";

/** How many of the tests passed, as a ring and as words. */
function Ring({ passed, total }: { passed: number; total: number }) {
  const { t } = useTranslation();
  const R = 50, all = 2 * Math.PI * R, share = total ? passed / total : 0;
  return (
    <svg viewBox="0 0 120 120" className="size-24 shrink-0" role="img" aria-label={t("results.passed", { passed, total })}>
      <circle cx="60" cy="60" r={R} fill="none" stroke="var(--muted)" strokeWidth="12" />
      {share > 0 && <circle cx="60" cy="60" r={R} fill="none" stroke={share === 1 ? "var(--green)" : "var(--amber)"} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${all * share} ${all}`} transform="rotate(-90 60 60)" />}
      <text x="60" y="69" textAnchor="middle" className="fill-foreground font-mono text-[26px] font-bold">
        {passed}/{total}
      </text>
    </svg>
  );
}

function ScoreBar({ label, value, max }: { label: string; value: number; max: number }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between gap-3 text-[13px]">
        <span>{label}</span>
        <span className="shrink-0 font-mono tabular-nums">
          {value} / {max}
        </span>
      </div>
      <div className="h-2 rounded-full bg-muted" aria-hidden>
        <div className="h-full rounded-full bg-primary" style={{ width: `${(value / max) * 100}%` }} />
      </div>
    </div>
  );
}

/** One test: press it to watch it again. What it measured opens under the one being watched. */
function TestRow({ test, playing, onReplay, onExport }: { test: TestResult; playing: boolean; onReplay: () => void; onExport?: () => void }) {
  const { t, i18n } = useTranslation();
  const testName = useTestName();
  const nodes = useEditor((s) => s.doc.nodes);
  // What the latency limits measure: the answer, or finished async work (review F2).
  const judged = useProblemMode()?.brief.judged_on ?? "response";
  const pct = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 2 }), short = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 1 });
  const ok = test.verdict === "accepted", valid = test.verdict !== "invalid_design";
  const b = test.bottleneck, card = b ? nodes.find((n) => n.id === b.node) : undefined;
  const who = b ? (card ? sceneName(t, card) : kindName(t, b.kind)) : "";
  const limits = test.limits, failing = limits.error_rate != null && test.error_rate > limits.error_rate;
  const cell = (label: string, value: string, limit: string | null, testId?: string) => (
    <div data-testid={testId}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono tabular-nums">
        {value}
        {limit !== null && ` / ${limit}`}
      </dd>
    </div>
  );
  return (
    <li className={cn("rounded-2xl", playing && "bg-control")} data-testid="test-result" data-verdict={test.verdict}>
      <button type="button" onClick={onReplay} disabled={!valid} aria-pressed={playing} aria-label={t("results.watch", { name: testName(test) })} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-control disabled:hover:bg-transparent">
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-[10px]", ok ? "bg-[color-mix(in_srgb,var(--green)_16%,var(--card))] text-green" : "bg-[color-mix(in_srgb,var(--destructive)_16%,var(--card))] text-destructive")}>
          {ok ? <Check aria-hidden className="size-4" /> : <X aria-hidden className="size-4" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-semibold">{testName(test)}</span>
          <span className="block text-[13px] leading-snug text-muted-foreground">{t(test.hidden ? "results.wasHidden" : "results.wasSeen")}</span>
          {!ok && !playing && valid && (
            <span className="block text-[13px] leading-snug text-destructive" data-testid="broke">
              {brokenLimits(t, i18n.language, test)[0] ?? t(`results.verdict.${test.verdict}`)}
            </span>
          )}
        </span>
        {valid && <span className={cn("shrink-0 font-mono text-sm font-bold whitespace-nowrap", ok ? "text-green" : "text-destructive")}>{failing ? t("results.failShare", { pct: short.format(test.error_rate) }) : formatMs(i18n.language, test.p95_ms)}</span>}
      </button>
      {(playing || !valid) && (
        <div className="space-y-3 px-3 pt-1 pb-3.5 text-[13px]" data-testid="test-detail">
          <VerdictChip v={test.verdict} />
          {brokenLimits(t, i18n.language, test).map((l) => (
            <p key={l}>{l}</p>
          ))}
          {b && <p data-testid="bottleneck">{t(`results.bottleneck.${b.reason}`, { name: who, at: b.from_s })}</p>}
          {test.lost > 0 && valid && (
            <p className="text-destructive" data-testid="lost">
              {t("results.lost", { n: new Intl.NumberFormat(i18n.language).format(Math.round(test.lost)), limit: Math.round(limits.lost ?? 0) })}
            </p>
          )}
          {(test.retried ?? 0) > 0 && valid && (
            <p className="text-muted-foreground" data-testid="retried">
              {t("results.retried", { count: Math.round(test.retried ?? 0), n: new Intl.NumberFormat(i18n.language).format(Math.round(test.retried ?? 0)) })}
            </p>
          )}
          {valid && (
            <details>
              <summary className="cursor-pointer text-muted-foreground">{t("results.numbers")}</summary>
            <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
              {cell(percentileLabel(t, "p95", judged), formatMs(i18n.language, test.p95_ms), limits.p95_ms != null ? formatMs(i18n.language, limits.p95_ms) : null)}
              {limits.p99_ms != null && cell(percentileLabel(t, "p99", judged), formatMs(i18n.language, test.p99_ms), formatMs(i18n.language, limits.p99_ms), "p99")}
              {cell(t("metrics.errorRate"), pct.format(test.error_rate), limits.error_rate != null ? pct.format(limits.error_rate) : null)}
              {cell(t("metrics.availability"), pct.format(test.availability), limits.availability != null ? `≥ ${pct.format(limits.availability)}` : null, "availability")}
            </dl>
            </details>
          )}
          {test.replay_at_s !== null && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" className="bg-card px-2.5" onClick={onReplay} data-testid="replay">
                <RotateCcw aria-hidden className="size-3.5" />
                {t("why.show", { at: Math.round(test.replay_at_s) })}
              </Button>
              {onExport && (
                <Button size="sm" variant="outline" className="bg-card px-2.5" onClick={onExport}>
                  <Film aria-hidden className="size-3.5" />
                  {t("results.exportReplay")}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

const NO_RUNS: JudgedRun[] = [];

export function ResultsPanel({ results }: { results: Results }) {
  const { t, i18n } = useTranslation();
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const testName = useTestName(), mode = useProblemMode();
  const { result, playing, replay } = results, j = result.judgement;
  const history = useRunHistory((s) => (mode ? (s.byProblem[mode.id] ?? NO_RUNS) : NO_RUNS));
  const mayAsk = useAskAbout(mode?.id ?? null, result.submission_id), asks = useAsk((s) => (mayAsk ? s.list : null));
  // The tests come first: the questions never open by themselves.
  const [tab, setTab] = useState<"tests" | "ask">("tests"), asking = tab === "ask" && asks !== null;
  useEffect(() => setTab("tests"), [result]);
  const left = asks?.solved && asks.measured && asks.items.length ? asks.items.filter((x) => x.answer === null).length : null;
  const passed = j.tests.filter((x) => x.verdict === "accepted").length;
  // New results are what the reader came for: the keyboard and the screen reader start here.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => top.current?.focus({ preventScroll: true }), [result]);
  // Escape goes back to the design, unless a dialog or a menu took it.
  const close = results.close;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && (useAsk.getState().strict ? closeStrict() : close());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);
  const strict = useAsk((s) => s.strict !== null);
  // A failed test exports its window as a video (M7b.2); hidden tests only this way.
  const canExport = webmType() !== null;
  const exportReplay = (test: TestResult) =>
    openAnimation({
      source: { type: "submission", submission_id: result.submission_id, test_id: test.id },
      label: testName(test),
      minStart: test.replay_at_s ?? 0,
      durationS: mode?.brief.tests.find((x) => x.id === test.id)?.duration_s ?? 60,
    });
  if (strict) return <StrictPanel results={results} />;
  return (
    <aside ref={top} tabIndex={-1} aria-label={t("results.title")} className="kb-results -mx-2 flex h-full min-h-0 flex-col gap-3.5 overflow-y-auto px-2 pb-2 text-sm outline-none" data-testid="results">
      <section className="panel flex shrink-0 items-center gap-5 p-5">
        <Ring passed={passed} total={j.tests.length} />
        <div className="min-w-0 space-y-1.5">
          <VerdictChip v={j.verdict} className="text-lg" />
          <p className="leading-snug text-muted-foreground">{asking && asks.solved && j.verdict === "accepted" ? t("ask.final") : result.first_solve ? t("results.firstSolve") : t("results.summary", { passed, total: j.tests.length, cost: usd.format(j.cost_month) })}</p>
        </div>
      </section>
      {j.lint.length > 0 && (
        <ul className="panel shrink-0 list-disc space-y-1 p-5 pl-9 text-destructive" data-testid="lint">
          {j.lint.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      )}
      {(j.tests.length > 0 || asks) && (
        <Tabs value={asking ? "ask" : "tests"} onValueChange={(v) => setTab(v as "tests" | "ask")} className="panel shrink-0 gap-2 p-2.5">
          {asks ? (
            <TabsList className="w-full" aria-label={t("ask.tabs")}>
              <TabsTrigger value="tests">{t("results.tests")}</TabsTrigger>
              <TabsTrigger value="ask" data-testid="ask-tab">
                {left === null ? t("ask.tab") : t("ask.tabOpen", { count: left })}
              </TabsTrigger>
            </TabsList>
          ) : (
            <h2 className="px-3 pt-2.5 text-[15px]">{t("results.tests")}</h2>
          )}
          <TabsContent value="tests">
            <ul className="space-y-1">
              {j.tests.map((x) => (
                <TestRow key={x.id} test={x} playing={playing === x.id} onReplay={() => replay(x)} onExport={canExport ? () => exportReplay(x) : undefined} />
              ))}
            </ul>
          </TabsContent>
          <TabsContent value="ask">
            <AskPanel results={results} />
          </TabsContent>
        </Tabs>
      )}
      {!asking && (
        <>
          <ResultsExtras accepted={j.verdict === "accepted"} />
          <section className="panel shrink-0 space-y-3 p-5" data-testid="score">
            <div className="flex items-baseline justify-between">
              <h2 className="text-[15px]">{t("results.score")}</h2>
              <span className="font-mono text-2xl font-bold tabular-nums">{j.score.total}</span>
            </div>
            <ScoreBar label={t("results.correctness")} value={j.score.correctness} max={70} />
            <ScoreBar label={t("results.cost", { cost: usd.format(j.cost_month), ref: usd.format(j.ref_cost) })} value={j.score.cost} max={20} />
            <ScoreBar label={t("results.latency")} value={j.score.latency} max={10} />
            <p className="text-xs text-muted-foreground" data-testid="cost-note">
              {t("results.costNote", { test: j.tests[0] ? testName(j.tests[0]) : "" })}
            </p>
            <p className="text-xs text-muted-foreground">{t("results.best", { score: result.best_score })}</p>
            {mode?.brief.summary.challenge && j.verdict === "accepted" && (
              <p className="text-xs" data-testid="challenge-vs-target">
                {t("challenge.vsTarget")}: {usd.format(j.cost_month)} / {usd.format(mode.brief.summary.challenge.target_cost)}
              </p>
            )}
          </section>
          {history.length === 2 && mode && <RunCompare problemId={mode.id} previous={history[0]!} current={history[1]!} />}
          <div className="panel shrink-0 p-5">
            <ReviewPanel problemId={mode?.id ?? null} submissionId={result.submission_id} sandbox={false} />
          </div>
        </>
      )}
    </aside>
  );
}

/** On the Solve page: the next hint after a failed submission, and Compare once solved. */
function ResultsExtras({ accepted }: { accepted: boolean }) {
  const { t, i18n } = useTranslation();
  const problem = useProblemMode();
  const { unlock, busy } = useUnlockHint(problem?.id ?? "");
  if (!problem) return null;
  const { brief } = problem;
  const hints = pickList(contentLang(i18n.language), brief.hints_en, brief.hints_es, brief.hints_pt);
  const last = hints.at(-1);
  const offerHint = !accepted && (brief.hints_unlocked < 3 || last);
  if (!offerHint && !(brief.solved && brief.reference)) return null;
  return (
    <>
      {offerHint && (
        <section className="panel space-y-3 p-5" data-testid="results-hint">
          <h2 className="text-[15px]">{t("results.stuck")}</h2>
          {last && (
            <div className="text-sm">
              <div className="mb-1 text-xs font-semibold text-muted-foreground">{t("brief.hint", { n: brief.hints_unlocked })}</div>
              <Markdown trust={brief.summary.pack !== null ? "pack" : "app"}>{last}</Markdown>
            </div>
          )}
          {brief.hints_unlocked < 3 && (
            <Button variant="secondary" disabled={busy} onClick={() => void unlock(brief.hints_unlocked + 1)}>
              <Lightbulb aria-hidden className="size-4" />
              {t("brief.showHint", { n: brief.hints_unlocked + 1 })}
            </Button>
          )}
        </section>
      )}
      {brief.solved && brief.reference && (
        <section className="panel flex flex-wrap items-center gap-2 p-5">
          <CompareButton reference={brief.reference} />
        </section>
      )}
    </>
  );
}
