// /practice: the short tasks in four kinds (`?kind=`), each a card with a small living picture.
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { CheckCircle2, Circle, Shapes } from "lucide-react";
import type { TaskKind } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CoverPicture, useCovers } from "@/lessons/CoverPicture";
import { markKey, useLessonText, useMarks } from "@/lessons/learning";
import { describeError } from "@/lib/errors";
import { useLessonIndex } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const TASK_KINDS: readonly TaskKind[] = ["fix", "weak", "finish", "check"];

export function PracticePage() {
  const { t, i18n } = useTranslation();
  const kind: TaskKind = useSearch({ from: "/practice" }).kind ?? "fix", navigate = useNavigate();
  const index = useLessonIndex(), marks = useMarks();
  if (index.error)
    return (
      <Page title={t("practice.title")}>
        <EmptyState icon={Shapes} title={t("practice.unavailable")} body={describeError(i18n, index.error).summary} />
      </Page>
    );
  const of = (k: TaskKind) => index.data?.tasks.filter((x) => x.kind === k) ?? [], solved = (k: TaskKind) => of(k).filter((x) => marks?.get(markKey("task", x.id))?.done_at).length;
  return (
    <Page title={t("practice.title")} intro={t("practice.intro")} crumbs={[{ label: t("nav.learn"), to: "/learn" }]} testId="practice">
      {!index.data || !marks ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <Tabs value={kind} onValueChange={(k) => void navigate({ to: "/practice", search: { kind: k as TaskKind }, replace: true })} className="gap-4">
          <TabsList aria-label={t("practice.kinds")} className="max-w-full max-[900px]:!h-auto max-[900px]:flex-wrap">
            {TASK_KINDS.map((k) => (
              <TabsTrigger key={k} value={k} className="gap-2 px-4">
                {t(`lesson.kind.${k}`)}
                <span className="font-mono text-xs font-semibold tabular-nums opacity-80">
                  {solved(k)}/{of(k).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={kind} className="space-y-4">
            <p className="text-[15px] text-muted-foreground">{t(`practice.about.${kind}`)}</p>
            <Tasks kind={kind} />
          </TabsContent>
        </Tabs>
      )}
    </Page>
  );
}

function Tasks({ kind }: { kind: TaskKind }) {
  const { t } = useTranslation();
  const { say } = useLessonText(), index = useLessonIndex().data!, marks = useMarks()!, covers = useCovers(kind === "check" ? "modules" : kind);
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-4" data-testid="task-list">
      {index.tasks
        .filter((x) => x.kind === kind)
        .map((x) => {
          const mark = marks.get(markKey("task", x.id)), done = !!mark?.done_at;
          return (
            <li key={x.id} data-live>
              <Link to="/practice/$id" params={{ id: x.id }} className="panel flex h-full flex-col overflow-hidden rounded-[18px] hover:bg-control" data-testid="task-card">
                <CoverPicture cover={covers.get(kind === "check" ? x.module : x.id)} className="h-36 shrink-0 bg-canvas" />
                <span className="flex flex-1 flex-col gap-1 px-[18px] pt-3 pb-4">
                  <span className="text-base leading-snug font-bold">{say(x.title)}</span>
                  <span className="text-[13.5px] leading-snug text-muted-foreground">{say(x.line)}</span>
                  <span className={cn("mt-auto flex items-center gap-1.5 pt-2.5 text-[13px] font-semibold", done ? "text-green" : "text-muted-foreground")}>
                    {done ? <CheckCircle2 aria-hidden className="size-4" /> : <Circle aria-hidden className="size-4" />}
                    {kind === "check" ? (mark?.best != null ? t("practice.best", { right: mark.best, total: 8 }) : t("practice.questions", { count: 8 })) : t(done ? "practice.done" : "practice.new")}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
    </ul>
  );
}
