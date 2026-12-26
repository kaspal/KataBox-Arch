// /grow: whole systems that grow, each a card with a small living picture of its middle size.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { ChartNoAxesColumnIncreasing, CheckCircle2, Circle } from "lucide-react";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { CoverPicture, useCovers } from "@/lessons/CoverPicture";
import { markKey, useLessonText, useMarks } from "@/lessons/learning";
import { describeError } from "@/lib/errors";
import { useLessonIndex } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const SIZES = 5;

export function GrowPage() {
  const { t, i18n } = useTranslation();
  const { say } = useLessonText(), index = useLessonIndex(), marks = useMarks(), covers = useCovers("grow");
  return (
    <Page title={t("lesson.kind.grow")} intro={t("grow.intro")} crumbs={[{ label: t("nav.learn"), to: "/learn" }]} testId="grow">
      {index.error ? (
        <EmptyState icon={ChartNoAxesColumnIncreasing} title={t("grow.unavailable")} body={describeError(i18n, index.error).summary} />
      ) : !index.data || !marks ? (
        <Skeleton className="h-80 w-full" />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-4">
          {index.data.blueprints.map((x) => {
            const mark = marks.get(markKey("blueprint", x.id)), done = !!mark?.done_at;
            return (
              <li key={x.id} data-live>
                <Link to="/grow/$id" params={{ id: x.id }} className="panel flex h-full flex-col overflow-hidden rounded-[18px] hover:bg-control" data-testid="system-card">
                  <CoverPicture cover={covers.get(x.id)} className="h-44 shrink-0 bg-canvas" />
                  <span className="flex flex-1 flex-col gap-1 px-[18px] pt-3 pb-4">
                    <span className="text-base leading-snug font-bold">{say(x.title)}</span>
                    <span className="text-[13.5px] leading-snug text-muted-foreground">{say(x.line)}</span>
                    <span className={cn("mt-auto flex items-center gap-1.5 pt-2.5 text-[13px] font-semibold", done ? "text-green" : "text-muted-foreground")}>
                      {done ? <CheckCircle2 aria-hidden className="size-4" /> : <Circle aria-hidden className="size-4" />}
                      {t("grow.seen", { n: mark ? mark.reached + 1 : 0, total: SIZES })}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
