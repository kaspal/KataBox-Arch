// Quick-check quizzes (M5.5): three questions at the end of each Guide entry and pattern.
// Answers are judged in Rust, which only then reveals the right option and why; a missed
// question comes back for review (tomorrow, then at growing intervals).
import { contentLang, pick as pickText, pickList } from "@/lib/lang";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleX } from "lucide-react";
import type { QuizItem, QuizResult } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { api } from "@/lib/api";
import { localDay } from "@/lib/dates";
import { queryKeys, useQuiz } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useNumberKeys } from "@/lessons/Choices";

/** "Back on 26 Nov" in the reader's language. */
function dueLabel(due: string, lang: string): string {
  const [y, m, d] = due.split("-").map(Number);
  return new Intl.DateTimeFormat(lang, { day: "numeric", month: "short" }).format(new Date(y!, m! - 1, d!));
}

/** In a low window the explanation may be under the fold. */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: "nearest" });

/** One question: pick an option, see whether it was right and why. */
export function QuizQuestionCard({ item, number, onAnswered, className = "panel p-5", large = false }: { /** Alone on its page: bigger, and the keys 1 to 4 answer it. */ large?: boolean; item: QuizItem; number?: number; onAnswered?: (r: QuizResult) => void; /** Its own surface, or none on a card. */ className?: string }) {
  const { t, i18n } = useTranslation();
  const report = useReportError();
  const qc = useQueryClient();
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const lang = contentLang(i18n.language);
  const options = pickList(lang, item.options, item.options_es, item.options_pt);
  const pick = async (i: number) => {
    if (result) return;
    setPicked(i);
    try {
      const r = await api.answerQuiz(item.id, i, localDay());
      setResult(r);
      onAnswered?.(r);
      await Promise.all([qc.invalidateQueries({ queryKey: queryKeys.reviewsDue }), qc.invalidateQueries({ queryKey: queryKeys.paths })]);
    } catch (e) {
      setPicked(null);
      report(e);
    }
  };
  useNumberKeys(large && !result, options.length, (i) => void pick(i));
  const head = `${item.id}-q`;
  return (
    <fieldset className={cn("min-w-0 space-y-3", className)} aria-labelledby={head} data-testid="quiz-question">
      <legend id={head} className="sr-only">
        {pickText(lang, item.q, item.q_es, item.q_pt)}
      </legend>
      <p className={cn("leading-snug font-bold", large ? "text-[19px]" : "text-[15px]")} aria-hidden>
        {number !== undefined && <span className="mr-1.5 font-mono text-muted-foreground">{number}.</span>}
        {pickText(lang, item.q, item.q_es, item.q_pt)}
      </p>
      <div className="grid gap-2">
        {options.map((o, i) => {
          const right = result !== null && i === result.answer;
          const wrong = result !== null && i === picked && !result.correct;
          return (
            <button
              key={o}
              type="button"
              disabled={result !== null}
              aria-pressed={picked === i}
              onClick={() => void pick(i)}
              className={cn(
                "flex min-h-11 items-center gap-2.5 rounded-xl border border-card-line bg-control px-4 py-2 text-left font-medium enabled:hover:bg-control-hover disabled:cursor-default",
                large ? "min-h-12 text-[15px]" : "text-sm",
                right && "border-green bg-green/10",
                wrong && "border-terracotta bg-terracotta/10",
              )}
            >
              {right && <CheckCircle2 aria-label={t("quiz.right")} className="size-4 shrink-0 text-green" />}
              {wrong && <CircleX aria-label={t("quiz.wrong")} className="size-4 shrink-0 text-terracotta-ink" />}
              {large && !right && !wrong && (
                <kbd aria-hidden className="grid size-5 shrink-0 place-items-center rounded-md border border-line font-mono text-[11px] text-muted-foreground">
                  {i + 1}
                </kbd>
              )}
              <span>{o}</span>
            </button>
          );
        })}
      </div>
      {result && (
        <div ref={large ? intoView : undefined} className="space-y-1 text-sm" role="status" aria-live="polite" data-testid="quiz-feedback">
          <p className={result.correct ? "font-semibold text-green" : "font-semibold text-terracotta-ink"}>{result.correct ? t("quiz.correct") : t("quiz.incorrect")}</p>
          <p className="text-muted-foreground">{pickText(lang, result.why, result.why_es, result.why_pt)}</p>
          {result.due_on && <p className="text-xs text-muted-foreground">{t("quiz.backOn", { date: dueLabel(result.due_on, i18n.language) })}</p>}
        </div>
      )}
    </fieldset>
  );
}

/** The three questions at the end of a Guide entry (`guide:<kind>`) or a pattern (`pattern:<id>`). */
export function QuizBlock({ page }: { page: string }) {
  const { t } = useTranslation();
  const quiz = useQuiz(page);
  if (!quiz.data || quiz.data.length === 0) return null;
  return (
    <section className="space-y-3.5" aria-labelledby={`${page}-quiz`} data-testid="quiz">
      <div>
        <h2 id={`${page}-quiz`} className="text-lg font-bold">
          {t("quiz.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("quiz.intro")}</p>
      </div>
      <div className="grid items-start gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr))]">
        {quiz.data.map((item, i) => (
          <QuizQuestionCard key={item.id} item={item} number={i + 1} />
        ))}
      </div>
    </section>
  );
}
