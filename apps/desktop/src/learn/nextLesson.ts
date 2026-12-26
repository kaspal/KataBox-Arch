// The lesson to go on with: the one opened last at its step, else the next one in order. Home asks
// for it when the app starts, so it stands apart from everything that draws a lesson.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { LearnMark, LessonEntry } from "@/bindings";
import { lessonToContinue, placeOf, useLessonText, useMarks } from "@/lessons/learning";
import { useLessonIndex } from "@/lib/queries";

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
