// The picture of the lesson to go on with (`nextLesson.ts`), at the step where the reader stopped.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "@tanstack/react-router";
import { FlowView } from "@/flow/FlowView";
import { sceneDiagrams } from "@/lessons/scene";
import { useLessonText } from "@/lessons/learning";
import { useLesson } from "@/lib/queries";
import type { Next } from "./nextLesson";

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
