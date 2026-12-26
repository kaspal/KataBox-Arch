// The lessons as cards with small living pictures: the 13 modules on Learn, and the lessons of
// one module on its page.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { CheckCircle2, Circle, CircleDot } from "lucide-react";
import type { LearnMark, LessonEntry, LessonIndex, LessonModule } from "@/bindings";
import { Bar } from "@/learn/Bar";
import { CoverPicture, useCovers } from "@/lessons/CoverPicture";
import { markKey, useLessonText } from "@/lessons/learning";
import { cn } from "@/lib/utils";

export type Marks = ReadonlyMap<string, LearnMark>;
export const lessonDone = (marks: Marks, id: string) => !!marks.get(markKey("lesson", id))?.done_at;
export const CARD_GRID = "grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] gap-4";
const CARD = "panel flex h-full flex-col overflow-hidden rounded-[18px] hover:bg-control";

export function ModuleCards({ index, marks }: { index: LessonIndex; marks: Marks }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), covers = useCovers("modules");
  return (
    <ul className={CARD_GRID}>
      {index.modules.map((m) => {
        const done = m.lessons.filter((id) => lessonDone(marks, id)).length;
        return (
          <li key={m.id} data-live>
            <Link to="/learn/module/$id" params={{ id: m.id }} className={CARD} data-testid="module-card">
              <CoverPicture cover={covers.get(m.id)} className="h-32 shrink-0 bg-canvas" />
              <span className="flex flex-1 flex-col gap-1 px-[18px] pt-3 pb-4">
                <span className="text-base leading-snug font-bold">{say(m.title)}</span>
                <span className="text-[13px] leading-snug text-muted-foreground">{say(m.line)}</span>
                <span className="mt-auto flex items-center gap-3 pt-2.5">
                  <Bar done={done} total={m.lessons.length} label={t("learn.lessonsDone", { done, total: m.lessons.length })} />
                  <span className="font-mono text-[13px] font-semibold tabular-nums">
                    {done}/{m.lessons.length}
                  </span>
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function State({ mark, steps, fresh }: { mark: LearnMark | undefined; steps: number; fresh: string }) {
  const { t } = useTranslation(), done = !!mark?.done_at, Icon = done ? CheckCircle2 : mark ? CircleDot : Circle;
  return (
    <span className={cn("mt-auto flex items-center gap-1.5 pt-2.5 text-[13px] font-semibold", done ? "text-green" : "text-muted-foreground")}>
      <Icon aria-hidden className="size-4" />
      {done ? t("practice.done") : mark ? t("player.stepOf", { n: mark.step + 1, total: steps }) : fresh}
    </span>
  );
}

export function LessonCards({ module, index, marks }: { module: LessonModule; index: LessonIndex; marks: Marks }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), covers = useCovers(module.id), check = index.tasks.find((x) => x.kind === "check" && x.module === module.id);
  const lessons = module.lessons.flatMap((id): LessonEntry[] => index.lessons.filter((l) => l.id === id)), best = check && marks.get(markKey("task", check.id));
  return (
    <ol className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-4" data-testid="lesson-cards">
      {lessons.map((l, i) => (
        <li key={l.id} data-live>
          <Link to="/learn/$id" params={{ id: l.id }} className={CARD} data-testid="lesson-card">
            <CoverPicture cover={covers.get(l.id)} className="h-40 shrink-0 bg-canvas" />
            <span className="flex flex-1 flex-col gap-1 px-[18px] pt-3 pb-4">
              <span className="text-base leading-snug font-bold">
                {i + 1}. {say(l.title)}
              </span>
              <span className="text-[13.5px] leading-snug text-muted-foreground">{say(l.line)}</span>
              <State mark={marks.get(markKey("lesson", l.id))} steps={l.steps} fresh={t("learn.minutes", { count: l.minutes })} />
            </span>
          </Link>
        </li>
      ))}
      {check && (
        <li>
          <Link to="/practice/$id" params={{ id: check.id }} className={cn(CARD, "justify-center")} data-testid="module-check">
            <span className="grid h-40 shrink-0 place-items-center bg-canvas font-mono text-5xl font-semibold text-muted-foreground" aria-hidden>
              ?
            </span>
            <span className="flex flex-1 flex-col gap-1 px-[18px] pt-3 pb-4">
              <span className="text-base leading-snug font-bold">{t("lesson.kind.check")}</span>
              <span className="text-[13.5px] leading-snug text-muted-foreground">{t("learn.checkNote")}</span>
              <span className={cn("mt-auto flex items-center gap-1.5 pt-2.5 text-[13px] font-semibold", best?.done_at ? "text-green" : "text-muted-foreground")}>
                {best?.done_at ? <CheckCircle2 aria-hidden className="size-4" /> : <Circle aria-hidden className="size-4" />}
                {best?.best != null ? t("practice.best", { right: best.best, total: 8 }) : t("practice.questions", { count: 8 })}
              </span>
            </span>
          </Link>
        </li>
      )}
    </ol>
  );
}
