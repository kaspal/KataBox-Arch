// /learn/module/$id: the lessons of one module as cards, its quick check, and practice that fits.
import { useTranslation } from "react-i18next";
import { Link, useParams } from "@tanstack/react-router";
import { ChevronRight, GraduationCap } from "lucide-react";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Bar } from "@/learn/Bar";
import { markKey, useLessonText, useMarks } from "@/lessons/learning";
import { LessonCards, lessonDone } from "@/lessons/ModuleCards";
import { describeError } from "@/lib/errors";
import { useLessonIndex } from "@/lib/queries";

export function ModulePage() {
  const { id } = useParams({ from: "/learn/module/$id" });
  const { t, i18n } = useTranslation();
  const { say } = useLessonText(), index = useLessonIndex(), marks = useMarks(), at = index.data?.modules.findIndex((m) => m.id === id) ?? -1, module = index.data?.modules[at];
  if (index.error || (index.data && !module))
    return (
      <Page title={t("nav.learn")}>
        <EmptyState icon={GraduationCap} title={t("lesson.unavailable")} body={index.error ? describeError(i18n, index.error).summary : t("errors.not_found")} />
      </Page>
    );
  if (!index.data || !module || !marks)
    return (
      <Page>
        <Skeleton className="h-96 w-full" />
      </Page>
    );
  const done = module.lessons.filter((l) => lessonDone(marks, l)).length, next = index.data.modules[at + 1], tasks = index.data.tasks.filter((x) => x.module === id && x.kind !== "check");
  return (
    <Page
      title={say(module.title)}
      intro={say(module.line)}
      crumbs={[{ label: t("nav.learn"), to: "/learn" }, { label: t("learn.moduleOf", { n: at + 1, total: index.data.modules.length }) }]}
      testId="module"
      actions={
        <div className="flex items-center gap-3.5 text-sm text-muted-foreground">
          {t("learn.lessonsDone", { done, total: module.lessons.length })}
          <span className="flex w-36">
            <Bar done={done} total={module.lessons.length} label={t("learn.lessonsDone", { done, total: module.lessons.length })} />
          </span>
        </div>
      }
    >
      <LessonCards module={module} index={index.data} marks={marks} />
      {tasks.length > 0 && (
        <section aria-labelledby="module-practice" className="space-y-3.5">
          <h2 id="module-practice" className="text-lg font-bold">
            {t("learn.work")}
          </h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-3">
            {tasks.map((x) => (
              <li key={x.id}>
                <Link to="/practice/$id" params={{ id: x.id }} className="panel flex h-full min-h-14 items-center gap-3 rounded-2xl px-[18px] py-3 hover:bg-control" data-testid="module-task">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] text-muted-foreground">
                      {t(`lesson.kind.${x.kind}`)}
                      {marks.get(markKey("task", x.id))?.done_at && <span className="font-semibold text-green">, {t("practice.done").toLowerCase()}</span>}
                    </span>
                    <span className="block leading-snug font-semibold">{say(x.title)}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {next && (
        <Button variant="secondary" size="lg" asChild className="self-start">
          <Link to="/learn/module/$id" params={{ id: next.id }}>
            {t("learn.nextModule", { name: say(next.title) })}
            <ChevronRight aria-hidden />
          </Link>
        </Button>
      )}
    </Page>
  );
}
