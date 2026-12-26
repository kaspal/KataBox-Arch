// /daily: the daily kata (F3, ADR 0029). One problem, one twist and one estimation drill, the
// same for everyone on the same local date; Rust picks them and checks what is done. An optional
// clock times the whole kata (wall time, in the UI only: the simulation never sees it); a done
// timed kata keeps its time, and the streak counts days with a kata done.
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { CalendarCheck, CheckCircle2, Circle, Flame, Play, Square, Timer } from "lucide-react";
import type { DailyProblem } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useReportError } from "@/app/dialogs";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { useDailyKata } from "@/lib/queries";
import { EstimateDrill } from "@/practice/EstimateDrill";
import { ProblemPicture } from "@/learn/pictures";
import { DifficultyBadge } from "@/pages/Problems";
import { clockText, stopClock, startClock, useClockSeconds, useDailyClock } from "@/practice/dailyClock";

/** The clock's target for a whole kata, in minutes. */
export const TARGET_MIN = 60;

function Done({ done }: { done: boolean }) {
  const { t } = useTranslation();
  return done ? (
    <span className="inline-flex items-center gap-1 text-sm font-semibold text-green" data-testid="daily-part-done">
      <CheckCircle2 aria-hidden className="size-3.5" />
      {t("daily.partDone")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <Circle aria-hidden className="size-3.5" />
      {t("daily.partOpen")}
    </span>
  );
}

function ProblemPart({ part, label, testId }: { part: DailyProblem; label: string; testId: string }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  const title = pick(lang, part.title, part.title_es, part.title_pt);
  const base = part.base_title ? pick(lang, part.base_title, part.base_title_es ?? part.base_title, part.base_title_pt) : null;
  return (
    <Link
      to="/problems/$id"
      params={{ id: part.id }}
      className="panel flex h-full flex-col overflow-hidden hover:bg-control"
      data-live
      data-testid={testId}
    >
      <ProblemPicture id={part.id} className="h-52 shrink-0" />
      <span className="flex flex-1 flex-col gap-1.5 px-6 pt-4 pb-5">
        <span className="flex items-center justify-between gap-2">
          <span className="text-sm text-muted-foreground">{label}</span>
          <Done done={part.done} />
        </span>
        <span className="text-[17px] leading-snug font-bold">
          #{part.number} {base ? t("daily.twistOf", { twist: title, problem: base }) : title}
        </span>
        <DifficultyBadge d={part.difficulty} />
      </span>
    </Link>
  );
}

export function DailyPage() {
  const { t, i18n } = useTranslation();
  const report = useReportError();
  const kata = useDailyKata();
  const clock = useDailyClock();
  const seconds = useClockSeconds();
  const k = kata.data;
  const lang = contentLang(i18n.language);

  // A timed kata that turns done keeps its time, once.
  const timing = !!k && clock.day === k.day && clock.startedAt != null;
  useEffect(() => {
    if (!k || !k.done || !timing) return;
    const s = seconds;
    stopClock();
    api
      .dailyTime(k.day, s)
      .then(() => kata.refetch())
      .catch(report);
  }, [k, timing, seconds, kata, report]);

  if (kata.error) {
    return (
      <Page title={t("daily.title")}>
        <EmptyState icon={CalendarCheck} title={t("daily.unavailable")} body={describeError(i18n, kata.error).summary} />
      </Page>
    );
  }
  if (!k) {
    return (
      <Page title={t("daily.title")}>
        <Skeleton className="h-40 w-full" />
      </Page>
    );
  }
  const parts = 1 + (k.twist ? 1 : 0) + (k.drill ? 1 : 0);
  const doneParts = (k.problem.done ? 1 : 0) + (k.twist?.done ? 1 : 0) + (k.drill?.done ? 1 : 0);
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "full" }).format(new Date(`${k.day}T12:00:00`));
  return (
    <Page eyebrow={date} title={t("daily.title")} intro={t("daily.description")}>
      <div className="flex flex-wrap items-center gap-4" data-testid="daily-summary">
        <span className="inline-flex items-center gap-1.5 text-sm font-semibold">
          <CalendarCheck aria-hidden className="size-4" />
          {k.done ? t("daily.allDone") : t("daily.progress", { done: doneParts, total: parts })}
        </span>
        <span className="inline-flex items-center gap-1.5 text-sm" data-testid="daily-streak">
          <Flame aria-hidden className="size-4 text-terracotta" />
          {t("daily.streak", { count: k.streak })}
        </span>
        {k.seconds != null && (
          <span className="inline-flex items-center gap-1.5 text-sm" data-testid="daily-time">
            <Timer aria-hidden className="size-4" />
            {t("daily.doneIn", { time: clockText(k.seconds) })}
          </span>
        )}
        {k.best_seconds != null && <span className="text-sm text-muted-foreground">{t("daily.best", { time: clockText(k.best_seconds) })}</span>}
      </div>

      {!k.done && (
        <div className="panel flex flex-wrap items-center gap-x-4 gap-y-2 px-6 py-3.5" data-testid="daily-clock">
          <Timer aria-hidden className="size-5" />
          {timing ? (
            <>
              <span className="font-mono text-2xl font-semibold tabular-nums" role="timer" aria-label={t("daily.clockLabel")}>
                {clockText(seconds)}
              </span>
              <span className={seconds > TARGET_MIN * 60 ? "text-sm font-semibold text-amber-ink" : "text-sm text-muted-foreground"}>
                {seconds > TARGET_MIN * 60 ? t("daily.over", { min: TARGET_MIN }) : t("daily.target", { min: TARGET_MIN })}
              </span>
              <Button size="sm" variant="secondary" className="ml-auto" onClick={stopClock}>
                <Square aria-hidden className="size-3.5" />
                {t("daily.stopClock")}
              </Button>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 text-sm">{t("daily.clockHint", { min: TARGET_MIN })}</span>
              <Button size="sm" className="ml-auto" onClick={() => startClock(k.day)}>
                <Play aria-hidden className="size-3.5" />
                {t("daily.startClock")}
              </Button>
            </>
          )}
        </div>
      )}

      <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr))]">
        <ProblemPart part={k.problem} label={t("daily.problem")} testId="daily-problem" />
        {k.twist && <ProblemPart part={k.twist} label={t("daily.twist")} testId="daily-twist" />}
      {k.drill && (
        <section aria-labelledby="daily-drill-title" className="panel flex flex-col gap-4 px-6 py-5" data-testid="daily-drill">
          <h2 id="daily-drill-title" className="flex items-start justify-between gap-3 text-[17px] leading-snug font-bold">
            {t("daily.estimate", { problem: pick(lang, k.drill.problem_title, k.drill.problem_title_es, k.drill.problem_title_pt) })}
            <Done done={k.drill.done} />
          </h2>
          <EstimateDrill drill={k.drill.drill} done={k.drill.done} className="flex-1" />
        </section>
      )}
      </div>
    </Page>
  );
}
