// The lesson to go on with: the one opened last at its step, else the next one in order.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import type { LearnMark, LessonEntry } from "@/bindings";
import { FlowView } from "@/flow/FlowView";
import { sceneDiagrams } from "@/lessons/scene";
import { lessonToContinue, placeOf, useLessonText, useMarks } from "@/lessons/learning";
import { useLesson, useLessonIndex } from "@/lib/queries";

export type Next = { lesson: LessonEntry; mark: LearnMark | null; over: string; go: string };

/** Undefined while it loads, null when every lesson is read (or there are none). */
export function useNextLesson(): Next | null | undefined {
  const { t } = useTranslation();
  const { say } = useLessonText(), index = useLessonIndex(), marks = useMarks();
  return useMemo(() => {
    if (index.isError) return null;
    if (!index.data || !marks) return undefined;
    const next = lessonToContinue(index.data, marks), place = next && placeOf(index.data, next.lesson.id);
    if (!next || !place) return null;
    return { ...next, over: t("lesson.place", { module: say(place.module.title), n: place.n + 1, total: place.module.lessons.length }), go: next.mark && next.mark.step > 0 ? t("learn.continueAt", { n: next.mark.step + 1 }) : t(next.mark ? "learn.continue" : "learn.start") };
  }, [index.isError, index.data, marks, say, t]);
}

const PAD = [30, 40, 26, 40] as const;
/** Its living picture at that step. Clicking it opens the lesson, as the button beside it does. */
export function LessonPicture({ next, className }: { next: Next; className?: string }) {
  const { t } = useTranslation();
  const { lang } = useLessonText(), lesson = useLesson(next.lesson.id).data, navigate = useNavigate();
  const diagram = useMemo(() => {
    if (!lesson) return null;
    const step = lesson.steps[Math.min(next.mark?.step ?? 0, lesson.steps.length - 1)]!, state = next.mark ? (step.ask ?? step.scene) : lesson.sheet.scene;
    return sceneDiagrams(`next:${lesson.id}`, { full: lesson.scene.full, states: lesson.scene.states.filter((s) => s.id === state) }, lang, t).get(state) ?? null;
  }, [lesson, next.mark, lang, t]);
  return (
    <div className={className} onClick={() => void navigate({ to: "/learn/$id", params: { id: next.lesson.id } })}>
      {diagram && <FlowView diagram={diagram} pad={PAD} kmax={52} label="" className="size-full cursor-pointer" testId="continue-picture" />}
    </div>
  );
}
