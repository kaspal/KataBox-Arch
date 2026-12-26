// The questions of a lesson, or of a module's quick check, one at a time. Rust judges them: a
// missed one comes back in Review, like every other quiz question of the app.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, RotateCcw } from "lucide-react";
import type { LessonQuestion, QuizResult } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Bars, PanelBody } from "@/lessons/Panel";
import { QuizQuestionCard } from "@/practice/QuizBlock";

export function QuizRun({
  page,
  questions,
  order,
  onEnd,
  again,
  after,
  onAt,
  foot,
  children,
}: {
  /** `lesson:<id>` or `check:<id>`. */
  page: string;
  questions: readonly LessonQuestion[];
  /** The order they are asked in; absent: as written. */
  order?: readonly number[];
  onEnd: (right: number) => void;
  again: () => void;
  /** Under an answered question. */
  after?: (q: LessonQuestion, r: QuizResult) => React.ReactNode;
  /** The question now on screen, counted from 0. */
  onAt?: (at: number) => void;
  /** The buttons under the result. */
  foot?: React.ReactNode;
  /** Under the result. */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [at, setAt] = useState(0), [results, setResults] = useState<QuizResult[]>([]);
  const list = useMemo(() => order ?? questions.map((_, i) => i), [order, questions]), total = list.length, right = results.filter((r) => r.correct).length;
  const n = list[at], q = n === undefined ? undefined : questions[n], answered = results.length > at, finished = at >= total;
  useEffect(() => {
    if (results.length === total) onEnd(right);
    // Once, when the last answer is in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results.length === total]);
  const next = () => {
    setAt(at + 1);
    onAt?.(at + 1);
  };
  if (finished || !q || n === undefined)
    return (
      <PanelBody scrollKey="end" foot={foot}>
        <div className="space-y-6 pt-5" data-testid="quiz-end">
          <div role="status">
            <p className="font-mono text-[40px] leading-none font-semibold">
              {right}/{total}
            </p>
            <p className="mt-2 text-[15px]">{t(right === total ? "lesson.quiz.all" : "lesson.quiz.some", { count: total - right })}</p>
          </div>
          <Button variant="secondary" onClick={again}>
            <RotateCcw aria-hidden />
            {t("lesson.quiz.again")}
          </Button>
          {children}
        </div>
      </PanelBody>
    );
  return (
    <PanelBody
      scrollKey={String(at)}
      foot={
        <Button size="lg" className="h-14 flex-1 text-base" disabled={!answered} onClick={next}>
          {t(!answered ? "lesson.pickFirst" : at + 1 < total ? "quiz.next" : "lesson.quiz.result")}
          {answered && <ChevronRight aria-hidden />}
        </Button>
      }
    >
      <div className="space-y-4 pt-5">
        <Bars total={total} done={results.length} />
        <p className="text-[13px] text-muted-foreground" data-testid="quiz-position">
          {t("quiz.position", { n: at + 1, total })}
        </p>
        <QuizQuestionCard
          key={n}
          item={{ id: `${page}:${n + 1}`, q: q.q.en, q_es: q.q.es, options: q.options.map((o) => o.en), options_es: q.options.map((o) => o.es), q_pt: null, options_pt: [] }}
          onAnswered={(r) => setResults((s) => [...s, r])}
          className="space-y-4"
          large
        />
        {answered && after?.(q, results[at]!)}
      </div>
    </PanelBody>
  );
}
