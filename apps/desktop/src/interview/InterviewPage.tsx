// I3 · Interview mode (no AI): /interview/$id. A timed problem in three steps: pick the
// requirement questions you would ask (the brief answers them), design and run on the
// problem's page, then a rubric score with a short debrief. The AI review plugs in later (A9).
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleHelp, Mic, Shuffle, Sparkles, Timer, XCircle } from "lucide-react";
import type { InterviewAnswer, InterviewAsk, InterviewRubric } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { useAiConfig, useProblemBrief, useProblems } from "@/lib/queries";
import { aiReady } from "@/ai/useAiRequest";
import { cn } from "@/lib/utils";
import { kindName } from "@/solve/registry";
import { INTERVIEW_MINUTES, clock, useInterview } from "./interviewStore";

/** Seconds left on the interview clock (ticks once a second). */
export function useInterviewClock(): number {
  const startedAt = useInterview((s) => s.startedAt);
  const endedAt = useInterview((s) => s.endedAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (endedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [endedAt]);
  return INTERVIEW_MINUTES * 60 - ((endedAt ?? now) - startedAt) / 1000;
}

function ClockBadge() {
  const { t } = useTranslation();
  const left = useInterviewClock();
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-sm tabular-nums", left < 0 ? "border-destructive text-destructive" : "border-line")}
      role="timer"
      aria-label={left < 0 ? t("interview.overTime", { time: clock(-left) }) : t("interview.timeLeft", { time: clock(left) })}
      data-testid="interview-clock"
    >
      <Timer aria-hidden className="size-4" />
      {clock(left)}
    </span>
  );
}

function useAnswerText() {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const n = (v: number, digits = 0) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(v);
  const pct = (v: number) => `${n(v * 100, v * 100 < 10 ? 1 : 0)} %`.replace(" %", i18n.language.startsWith("es") ? " %" : "%");
  return (a: InterviewAnswer): string => {
    if (a.items.length > 0) {
      return a.items
        .map((it) => (a.ask === "request_types" ? `${es ? it.name_es : it.name} (${pct(it.value)})` : t("interview.answer.provider", { name: it.name, ms: n(it.value) })))
        .join(" · ");
    }
    if (a.value == null) return t("interview.answer.notRelevant");
    switch (a.ask) {
      case "peak_rps":
        return t("interview.answer.peakRps", { v: n(a.value) });
      case "read_mix":
        return t("interview.answer.readMix", { v: pct(a.value) });
      case "latency_target":
        return t("interview.answer.latency", { v: n(a.value) });
      case "availability":
        return t("interview.answer.availability", { v: pct(a.value) });
      case "budget":
        return t("interview.answer.budget", { v: n(a.value) });
      case "externals":
        return t("interview.answer.noProviders");
      default:
        return t("interview.answer.notRelevant");
    }
  };
}

function Requirements({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const asked = useInterview((s) => s.asked);
  const answers = useQuery({ queryKey: ["interview", id], queryFn: () => api.interviewAnswers(id), staleTime: Infinity });
  const text = useAnswerText();
  if (answers.error) return <p className="text-sm text-destructive">{describeError(i18n, answers.error).summary}</p>;
  if (!answers.data) return <Skeleton className="h-64 w-full" />;
  return (
    <section className="space-y-4" aria-labelledby="interview-req">
      <div>
        <h2 id="interview-req" className="font-display text-xl font-semibold">
          {t("interview.step1")}
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">{t("interview.step1Intro")}</p>
      </div>
      <ul className="grid gap-2 md:grid-cols-2" data-testid="interview-questions">
        {answers.data.map((a) => {
          const was = asked.includes(a.ask);
          return (
            <li key={a.ask} className="rounded-lg border bg-card p-3" data-testid="interview-question">
              <div className="flex items-start justify-between gap-3">
                <span className="text-sm font-semibold">{t(`interview.ask.${a.ask}`)}</span>
                {!was && (
                  <Button size="sm" variant="outline" className="shrink-0 gap-1" onClick={() => useInterview.getState().ask(a.ask)}>
                    <CircleHelp aria-hidden className="size-4" />
                    {t("interview.askIt")}
                  </Button>
                )}
              </div>
              {was && (
                <p className="mt-1 text-sm text-muted-foreground" data-testid="interview-answer">
                  {text(a)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <Button
        onClick={() => {
          useInterview.getState().toDesign();
          void navigate({ to: "/problems/$id", params: { id } });
        }}
        data-testid="interview-to-design"
      >
        {t("interview.toDesign")}
      </Button>
    </section>
  );
}

function Bar({ label, points, max, testId }: { label: string; points: number; max: number; testId: string }) {
  return (
    <div className="space-y-1" data-testid={testId}>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="font-mono tabular-nums">
          {points} / {max}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={points}>
        <div className="h-full bg-green" style={{ width: `${(100 * points) / max}%` }} />
      </div>
    </div>
  );
}

function Debrief({ id, rubric }: { id: string; rubric: InterviewRubric }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const left = useInterviewClock();
  const used = INTERVIEW_MINUTES * 60 - left;
  const money = (v: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }).format(v);
  // F7: questions end in "?", so a list of them is shown as a list, never joined with punctuation.
  const lines: { ok: boolean; text: string; items?: string[] }[] = [
    rubric.missed.length === 0
      ? { ok: true, text: t("interview.debrief.allAsked") }
      : { ok: false, text: t("interview.debrief.missed"), items: rubric.missed.map((a: InterviewAsk) => t(`interview.ask.${a}`)) },
    ...(rubric.off_topic.length
      ? [{ ok: false, text: t("interview.debrief.offTopic"), items: rubric.off_topic.map((a: InterviewAsk) => t(`interview.ask.${a}`)) }]
      : []),
    rubric.failed_tests.length === 0
      ? { ok: true, text: t("interview.debrief.allTests", { count: rubric.tests_total }) }
      : { ok: false, text: t("interview.debrief.failed"), items: rubric.failed_tests.map((f) => (es ? f.name_es : f.name)) },
    rubric.cost_month <= rubric.budget
      ? { ok: true, text: t("interview.debrief.inBudget", { cost: money(rubric.cost_month), budget: money(rubric.budget) }) }
      : { ok: false, text: t("interview.debrief.overBudget", { cost: money(rubric.cost_month), budget: money(rubric.budget) }) },
    rubric.missing_pieces.length === 0
      ? { ok: true, text: t("interview.debrief.allPieces") }
      : { ok: false, text: t("interview.debrief.missingPieces", { list: rubric.missing_pieces.map((k) => kindName(t, k)).join(", ") }) },
    { ok: used <= INTERVIEW_MINUTES * 60, text: t("interview.debrief.time", { time: clock(used), limit: INTERVIEW_MINUTES }) },
  ];
  return (
    <section className="grid gap-6 lg:grid-cols-[18rem_1fr]" aria-labelledby="interview-score" data-testid="interview-debrief">
      <div className="space-y-4 rounded-xl border bg-card p-5">
        <h2 id="interview-score" className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          {t("interview.score")}
        </h2>
        <p className="font-mono text-6xl font-extrabold tabular-nums" data-testid="interview-total">
          {rubric.total}
          <span className="text-2xl text-muted-foreground">/100</span>
        </p>
        <Bar label={t("interview.rubric.requirements")} points={rubric.requirements.points} max={rubric.requirements.max} testId="rubric-requirements" />
        <Bar label={t("interview.rubric.slos")} points={rubric.slos.points} max={rubric.slos.max} testId="rubric-slos" />
        <Bar label={t("interview.rubric.cost")} points={rubric.cost.points} max={rubric.cost.max} testId="rubric-cost" />
        <Bar label={t("interview.rubric.pieces")} points={rubric.pieces.points} max={rubric.pieces.max} testId="rubric-pieces" />
      </div>
      <div className="space-y-3">
        <h2 className="font-display text-xl font-semibold">{t("interview.debriefTitle")}</h2>
        <ul className="space-y-2" data-testid="interview-lines">
          {lines.map((l, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              {l.ok ? <CheckCircle2 aria-label={t("interview.good")} className="mt-0.5 size-4 shrink-0 text-green" /> : <XCircle aria-label={t("interview.toWork")} className="mt-0.5 size-4 shrink-0 text-destructive" />}
              <div>
                <span>{l.text}</span>
                {l.items && (
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
                    {l.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t("interview.aiLater")}</p>
        <div className="flex gap-2 pt-2">
          <Button onClick={() => useInterview.getState().start(id, Date.now())}>{t("interview.again")}</Button>
          <Button variant="outline" asChild>
            <Link to="/problems/$id" params={{ id }} onClick={() => useInterview.getState().quit()}>
              {t("interview.backToProblem")}
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/** A9.4 (D12): with AI set up, the classic interview (the default, focused first) or the AI one. */
function ChoiceCard({ id, onClassic }: { id: string; onClassic: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const problems = useProblems();
  const random = () => {
    const pool = (problems.data ?? []).filter((p) => p.set === 1 || p.set === 2);
    const next = pool.length ? pool[Math.floor(Math.random() * pool.length)]!.id : id;
    void navigate({ to: "/interview/$id/ai", params: { id: next }, search: {} });
  };
  return (
    <section className="max-w-3xl space-y-4" aria-labelledby="interview-choice-h" data-testid="interview-choice">
      <h2 id="interview-choice-h" className="font-display text-xl font-semibold">
        {t("interview.ai.choiceTitle")}
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <button type="button" autoFocus onClick={onClassic} className="space-y-1 rounded-lg border bg-card p-4 text-left hover:bg-accent">
          <span className="flex items-center gap-2 font-semibold">
            <Mic aria-hidden className="size-4" />
            {t("interview.ai.classic")}
          </span>
          <span className="block text-sm text-muted-foreground">{t("interview.ai.classicHint")}</span>
        </button>
        <Link to="/interview/$id/ai" params={{ id }} search={{}} className="space-y-1 rounded-lg border bg-card p-4 hover:bg-accent">
          <span className="flex items-center gap-2 font-semibold">
            <Sparkles aria-hidden className="size-4" />
            {t("interview.ai.aiOption")}
          </span>
          <span className="block text-sm text-muted-foreground">{t("interview.ai.aiHint")}</span>
        </Link>
      </div>
      <Button variant="outline" className="gap-2" onClick={random}>
        <Shuffle aria-hidden className="size-4" />
        {t("interview.ai.random")}
      </Button>
    </section>
  );
}

export function InterviewPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams({ from: "/interview/$id" });
  const brief = useProblemBrief(id);
  const active = useInterview((s) => s.problemId);
  const phase = useInterview((s) => s.phase);
  const rubric = useInterview((s) => s.rubric);
  const navigate = useNavigate();
  const config = useAiConfig();
  const ai = aiReady(config.data);
  const [chosen, setChosen] = useState<string | null>(null);
  const choosing = active !== id && ai && chosen !== id;
  // Arriving here starts this problem's interview (unless it is already under way). With AI
  // set up, the choice comes first (A9.4); with AI off, it starts at once, as in I3.
  useEffect(() => {
    if (active === id || config.isPending || (ai && chosen !== id)) return;
    useInterview.getState().start(id, Date.now());
  }, [active, id, ai, chosen, config.isPending]);

  if (brief.error) {
    return (
      <Page title={t("interview.title")}>
        <EmptyState icon={Mic} title={t("interview.unavailable")} body={describeError(i18n, brief.error).summary} />
      </Page>
    );
  }
  const title = brief.data ? pick(contentLang(i18n.language), brief.data.summary.title_en, brief.data.summary.title_es, brief.data.summary.title_pt) : "…";
  return (
    <Page title={t("interview.titleFor", { title })} actions={phase !== "debrief" && active === id && !choosing ? <ClockBadge /> : undefined}>
      {choosing ? (
        <ChoiceCard id={id} onClassic={() => setChosen(id)} />
      ) : active !== id ? (
        <Skeleton className="h-64 w-full" />
      ) : phase === "debrief" && rubric ? (
        <Debrief id={id} rubric={rubric} />
      ) : phase === "design" ? (
        <div className="space-y-3">
          <p className="text-sm">{t("interview.designing")}</p>
          <Button onClick={() => void navigate({ to: "/problems/$id", params: { id } })}>{t("interview.backToCanvas")}</Button>
        </div>
      ) : (
        <Requirements id={id} />
      )}
    </Page>
  );
}
