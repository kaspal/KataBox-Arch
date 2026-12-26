// A9.4 /interview/$id/ai: start an AI interview on this problem (or a random Set 1–2 one),
// resume one under way, or read a finished one: the judge's result and the AI debrief side by
// side, clearly apart, with the transcript. The debrief never changes the score.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, GraduationCap, ListChecks, Loader2, Play, Shuffle, Sparkles, User } from "lucide-react";
import type { AiInterview, DebriefOut, PractiseLink, Verdict } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { describeError, isAppError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys, useAiConfig, useProblemBrief, useProblems, useSubmissions } from "@/lib/queries";
import { uiLang } from "@/ai/lang";
import { AiError, AiSetupNotice, RubricBars } from "@/ai/parts";
import { aiReady, newRequestId } from "@/ai/useAiRequest";
import { PartPicture } from "@/flow/PartPicture";
import { ProblemPicture } from "@/learn/pictures";
import { VerdictChip } from "@/solve/problem/VerdictChip";
import { clock } from "./interviewStore";
import { PHASES, useAiInterview } from "./aiInterview";

/** A random Set 1 or Set 2 problem other than `not`. */
function useRandomProblem(not: string) {
  const problems = useProblems();
  return () => {
    const pool = (problems.data ?? []).filter((p) => (p.set === 1 || p.set === 2) && p.id !== not);
    return pool.length ? pool[Math.floor(Math.random() * pool.length)]!.id : null;
  };
}

function StartCard({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const random = useRandomProblem(id);
  const config = useAiConfig();
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const iv = await api.aiInterviewStart(id, uiLang(i18n.language));
      qc.setQueryData(queryKeys.aiInterview(iv.id), iv);
      useAiInterview.getState().run(id, iv.id);
      void navigate({ to: "/problems/$id", params: { id } });
    } catch (e) {
      setError(isAppError(e) ? { code: e.code, message: e.message } : { code: "internal", message: String(e) });
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-5 xl:min-h-[min(38rem,70vh)] xl:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]">
    <section className="panel space-y-5 p-7" aria-labelledby="ai-start-h" data-testid="ai-interview-start">
      <PartPicture kind="infer" w={120} h={96} />
      <h2 id="ai-start-h" className="text-xl font-[750]">
        {t("interview.ai.startTitle")}
      </h2>
      <p className="text-sm">{t("interview.ai.startIntro")}</p>
      <ol className="flex flex-wrap gap-2 text-sm" aria-label={t("interview.ai.phases")}>
        {PHASES.map((p) => (
          <li key={p.id} className="well rounded-xl px-3.5 py-2 font-semibold">
            {t(`interview.ai.phase.${p.id}`)} · {t("interview.ai.minutes", { count: p.minutes })}
          </li>
        ))}
      </ol>
      <p className="text-sm text-muted-foreground">{t("interview.ai.startRules")}</p>
      <p className="well p-3 text-sm" data-testid="ai-start-sent">
        {t("interview.ai.sentEachTurn", { provider: config.data?.fake ? "fake" : (config.data?.provider ?? ""), model: config.data?.fake ? "fake" : (config.data?.model ?? "") })}
      </p>
      {error && <AiError code={error.code} message={error.message} />}
      <div className="flex flex-wrap gap-2">
        <Button className="gap-2" onClick={() => void start()} disabled={busy} data-testid="ai-interview-go">
          <Play aria-hidden className="size-4" />
          {t("interview.ai.start")}
        </Button>
        <Button
          variant="outline"
          className="gap-2"
          onClick={() => {
            const next = random();
            if (next) void navigate({ to: "/interview/$id/ai", params: { id: next }, search: {} });
          }}
        >
          <Shuffle aria-hidden className="size-4" />
          {t("interview.ai.random")}
        </Button>
        <Button variant="ghost" asChild>
          <Link to="/interview/$id" params={{ id }}>
            {t("interview.ai.classicInstead")}
          </Link>
        </Button>
      </div>
    </section>
    <div className="hidden min-h-64 overflow-hidden rounded-3xl bg-canvas shadow-card xl:block">
      <ProblemPicture id={id} className="size-full" />
    </div>
    </div>
  );
}

function practiseLink(l: PractiseLink, i: number) {
  const cls = "inline-flex items-center gap-1 text-sm text-primary underline underline-offset-2";
  switch (l.target.type) {
    case "guide":
      return (
        <Link key={i} to="/guide/$kind" params={{ kind: l.target.kind as never }} className={cls}>
          <BookOpen aria-hidden className="size-3.5" />
          {l.text}
        </Link>
      );
    case "lesson":
      return (
        <Link key={i} to="/samples/$id" params={{ id: l.target.id }} className={cls}>
          <GraduationCap aria-hidden className="size-3.5" />
          {l.text}
        </Link>
      );
    case "problem":
      return (
        <Link key={i} to="/problems/$id" params={{ id: l.target.id }} search={{}} className={cls}>
          <ListChecks aria-hidden className="size-3.5" />
          {l.text}
        </Link>
      );
  }
}

function DebriefView({ d }: { d: DebriefOut }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4" data-testid="ai-debrief">
      <section className="space-y-2">
        <h4 className="text-sm font-semibold">{t("interview.ai.byPhase")}</h4>
        <ul className="space-y-1.5 text-sm">
          {d.phases.map((p, i) => (
            <li key={i}>
              <strong className="font-semibold">{t(`interview.ai.phase.${p.phase}`)}:</strong> {p.note}
            </li>
          ))}
        </ul>
      </section>
      <RubricBars rubric={d.rubric} />
      {d.strengths && d.strengths.length > 0 && (
        <section className="space-y-1">
          <h4 className="text-sm font-semibold">{t("ai.review.strengths")}</h4>
          <ul className="list-disc space-y-0.5 pl-5 text-sm">
            {d.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </section>
      )}
      {d.practise && d.practise.length > 0 && (
        <section className="space-y-1" data-testid="ai-practise">
          <h4 className="text-sm font-semibold">{t("interview.ai.practise")}</h4>
          <ul className="space-y-1">{d.practise.map((l, i) => <li key={i}>{practiseLink(l, i)}</li>)}</ul>
        </section>
      )}
    </div>
  );
}

function ResultView({ iv }: { iv: AiInterview }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const subs = useSubmissions(iv.problem_id);
  const sub = subs.data?.find((s) => s.id === iv.submission_id);
  const [state, setState] = useState<{ kind: "idle" } | { kind: "loading" } | { kind: "error"; code: string; message: string }>({ kind: "idle" });
  const money = (v: number) => new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
  const retry = async () => {
    if (iv.submission_id === null) return;
    setState({ kind: "loading" });
    try {
      qc.setQueryData(queryKeys.aiInterview(iv.id), await api.aiInterviewDebrief(iv.id, iv.submission_id, newRequestId()));
      setState({ kind: "idle" });
    } catch (e) {
      setState(isAppError(e) ? { kind: "error", code: e.code, message: e.message } : { kind: "error", code: "internal", message: String(e) });
    }
  };
  const pausedMs = iv.pauses.reduce((a, p) => a + Math.max(0, (p.to ?? p.from) - p.from), 0);
  return (
    <div className="space-y-6" data-testid="ai-interview-result">
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section className="panel space-y-4 p-6" aria-labelledby="ai-judge-h" data-testid="ai-judge-column">
          <h2 id="ai-judge-h" className="text-[15px] font-bold">
            {t("interview.ai.judgeColumn")}
          </h2>
          {iv.submission_id === null ? (
            <p className="text-sm">{t("interview.ai.notSubmitted")}</p>
          ) : !sub ? (
            <Skeleton className="h-24 w-full" />
          ) : (
            <>
              <p className="font-mono text-6xl font-extrabold tabular-nums" data-testid="ai-judge-score">
                {sub.score}
                <span className="text-2xl text-muted-foreground">/100</span>
              </p>
              <VerdictChip v={sub.verdict as Verdict} />
              <p className="text-sm text-muted-foreground">{t("interview.ai.judgeLine", { cost: money(sub.cost_usd), p95: Math.round(sub.p95_ms) })}</p>
              <Button variant="outline" size="sm" asChild>
                <Link to="/problems/$id" params={{ id: iv.problem_id }} search={{}}>
                  {t("interview.backToProblem")}
                </Link>
              </Button>
            </>
          )}
        </section>
        <section className="panel space-y-4 p-6" aria-labelledby="ai-opinion-h" data-testid="ai-opinion-column">
          <h2 id="ai-opinion-h" className="flex items-center gap-2 text-[15px] font-bold">
            <Sparkles aria-hidden className="size-4" />
            {t("interview.ai.opinionColumn")}
          </h2>
          {iv.debrief ? (
            <DebriefView d={iv.debrief} />
          ) : state.kind === "loading" ? (
            <p className="flex items-center gap-2 text-sm">
              <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              {t("interview.ai.debriefing")}
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-sm">{t("interview.ai.noDebrief")}</p>
              {state.kind === "error" && <AiError code={state.code} message={state.message} />}
              {iv.submission_id !== null && (
                <Button size="sm" onClick={() => void retry()} data-testid="ai-debrief-retry">
                  {t("interview.ai.askDebrief")}
                </Button>
              )}
            </div>
          )}
          <p className="border-t pt-2 text-xs text-muted-foreground">
            <strong className="font-semibold text-foreground">{t("ai.review.notScore")}</strong>{" "}
            {t("ai.review.usage", { model: iv.model, input: new Intl.NumberFormat(i18n.language).format(iv.input_tokens), output: new Intl.NumberFormat(i18n.language).format(iv.output_tokens) })}
          </p>
        </section>
      </div>
      <details className="panel p-5" data-testid="ai-transcript-replay">
        <summary className="cursor-pointer text-sm font-semibold">
          {t("interview.ai.transcript", { count: iv.questions })}
          {iv.pauses.length > 0 && ` · ${t("interview.ai.pausesNote", { count: iv.pauses.length, time: clock(pausedMs / 1000) })}`}
        </summary>
        <ol className="mt-3 space-y-2 text-sm">
          {iv.turns.map((x) => (
            <li key={x.n} className={x.ai ? "" : "rounded-xl bg-control px-3.5 py-2.5"}>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                {x.ai ? <Sparkles aria-hidden className="size-3" /> : <User aria-hidden className="size-3" />}
                {x.ai ? t("interview.ai.interviewer") : t("interview.ai.you")} · {t(`interview.ai.phase.${x.phase}`)}
              </span>
              <p className="whitespace-pre-wrap">{x.text}</p>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

function ResumeCard({ iv }: { iv: AiInterview }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <section className="panel max-w-3xl space-y-4 p-7" data-testid="ai-interview-resume">
      <p className="text-sm">{t("interview.ai.underWay", { count: iv.questions })}</p>
      <Button
        className="gap-2"
        onClick={() => {
          useAiInterview.getState().run(iv.problem_id, iv.id);
          void navigate({ to: "/problems/$id", params: { id: iv.problem_id } });
        }}
      >
        <Play aria-hidden className="size-4" />
        {t("interview.ai.resumeInterview")}
      </Button>
    </section>
  );
}

export function AiInterviewPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams({ from: "/interview/$id/ai" });
  const { session } = useSearch({ from: "/interview/$id/ai" });
  const brief = useProblemBrief(id);
  const config = useAiConfig();
  const iv = useQuery({ queryKey: queryKeys.aiInterview(session ?? 0), queryFn: () => api.aiInterview(session!), enabled: session !== undefined });
  const title = brief.data ? pick(contentLang(i18n.language), brief.data.summary.title_en, brief.data.summary.title_es, brief.data.summary.title_pt) : "…";
  if (brief.error) {
    return (
      <Page title={t("interview.ai.title")}>
        <EmptyState icon={Sparkles} title={t("interview.unavailable")} body={describeError(i18n, brief.error).summary} />
      </Page>
    );
  }
  let body: React.ReactNode;
  if (session !== undefined) {
    if (iv.error) body = <p className="text-sm text-destructive">{describeError(i18n, iv.error).summary}</p>;
    else if (!iv.data) body = <Skeleton className="h-64 w-full" />;
    else body = iv.data.submission_id === null && iv.data.ended_at === null ? <ResumeCard iv={iv.data} /> : <ResultView iv={iv.data} />;
  } else if (config.isPending) {
    body = <Skeleton className="h-40 w-full" />;
  } else if (!aiReady(config.data)) {
    body = <AiSetupNotice />;
  } else {
    body = <StartCard id={id} />;
  }
  return <Page title={t("interview.ai.titleFor", { title })}>{body}</Page>;
}
