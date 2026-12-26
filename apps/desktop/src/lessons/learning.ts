// Where the reader is in lessons, practice and growing systems: read from Rust, kept in step here
// after every change so the pages do not ask again.
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import type { LearnKind, LearnMark, LessonEntry, LessonIndex, LessonModule } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { api } from "@/lib/api";
import { queryKeys, useLearning } from "@/lib/queries";
import { lessonLang, say, type LessonLang } from "@/lessons/scene";
import type { Words } from "@/bindings";

/** The language of the lessons' own texts, and a way to say them. */
export function useLessonText(): { lang: LessonLang; say: (w: Words | null | undefined) => string } {
  const lang = lessonLang(useTranslation().i18n.language);
  return useMemo(() => ({ lang, say: (w) => say(w, lang) }), [lang]);
}

export const markKey = (kind: LearnKind, id: string) => `${kind}:${id}`;

/** Every mark by `kind:id`; null while they load. */
export function useMarks(): ReadonlyMap<string, LearnMark> | null {
  const marks = useLearning();
  return useMemo(() => (marks.data ? new Map(marks.data.map((m) => [markKey(m.kind, m.id), m])) : marks.isError ? new Map() : null), [marks.data, marks.isError]);
}

export type Marker = (kind: LearnKind, id: string, step: number, done?: boolean, right?: number | null) => void;
export function useMarker(): Marker {
  const qc = useQueryClient(), report = useReportError();
  return useCallback(
    (kind, id, step, done = false, right = null) => {
      api
        .markLearning(kind, id, step, done, right)
        .then((m) => qc.setQueryData<LearnMark[]>(queryKeys.learning, (was) => [m, ...(was ?? []).filter((x) => x.kind !== kind || x.id !== id)]))
        .catch(report);
    },
    [qc, report],
  );
}

/** A lesson's module and its place in it. */
export function placeOf(index: LessonIndex, id: string): { module: LessonModule; n: number; next: LessonEntry | null } | null {
  const module = index.modules.find((m) => m.lessons.includes(id));
  if (!module) return null;
  const all = index.modules.flatMap((m) => m.lessons), next = all[all.indexOf(id) + 1];
  return { module, n: module.lessons.indexOf(id), next: index.lessons.find((l) => l.id === next) ?? null };
}

/** What to go on with: the lesson opened last if it is not finished, else the first unfinished one. */
export function lessonToContinue(index: LessonIndex, marks: ReadonlyMap<string, LearnMark>): { lesson: LessonEntry; mark: LearnMark | null } | null {
  const order = index.modules.flatMap((m) => m.lessons).flatMap((id) => index.lessons.find((l) => l.id === id) ?? []);
  const open = [...marks.values()].filter((m) => m.kind === "lesson" && m.done_at === null).sort((a, b) => b.updated_at - a.updated_at);
  for (const m of open) {
    const lesson = order.find((l) => l.id === m.id);
    if (lesson) return { lesson, mark: m };
  }
  const lesson = order.find((l) => !marks.get(markKey("lesson", l.id))?.done_at);
  return lesson ? { lesson, mark: null } : null;
}
