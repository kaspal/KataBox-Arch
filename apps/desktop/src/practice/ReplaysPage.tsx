// /replays: outage replays (M10). Each is a well-known kind of incident, told plainly, then
// replayed on the design as it was ("Watch it happen", in the walkthrough player) and fixed
// on the Solve layout as the problem `outage--<id>` ("Fix it"), judged on the incident, a
// normal day and an aftershock.
import { useTranslation } from "react-i18next";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { CheckCircle2, Circle, History, Siren, Wrench } from "lucide-react";
import { Crumbs, EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PartPicture } from "@/flow/PartPicture";
import { describeError } from "@/lib/errors";
import { DifficultyBadge } from "@/pages/Problems";
import { useOutages, useOutageStory, useRegistry } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { kindName } from "@/solve/registry";
import { Player } from "@/tour/Player";

export function ReplaysPage() {
  const { t, i18n } = useTranslation();
  const outages = useOutages();
  const es = i18n.language.startsWith("es");
  if (outages.error) {
    return (
      <Page title={t("replays.title")}>
        <EmptyState icon={History} title={t("guide.unavailable")} body={describeError(i18n, outages.error).summary} />
      </Page>
    );
  }
  if (!outages.data) {
    return (
      <Page title={t("replays.title")}>
        <Skeleton className="h-80 w-full" />
      </Page>
    );
  }
  const fixed = outages.data.filter((o) => o.solved).length;
  return (
    <Page
      title={t("replays.title")}
      intro={t("replays.intro")}
      actions={
        <>
          <span className="mr-2 text-sm text-muted-foreground" data-testid="replays-progress">
            {t("replays.progress", { fixed, total: outages.data.length })}
          </span>
          <Button variant="secondary" size="lg" asChild>
            <Link to="/gameday">
              <Siren aria-hidden />
              {t("gameday.title")}
            </Link>
          </Button>
        </>
      }
    >
      {outages.data.length === 0 ? (
        <EmptyState icon={History} title={t("replays.none")} body={t("replays.noneBody")} />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(21rem,1fr))] gap-4" data-testid="replay-list">
          {outages.data.map((o) => (
            <li key={o.id}>
              <Link to="/replays/$id" params={{ id: o.id }} className="panel flex h-full flex-col gap-3 px-5 py-4 hover:bg-control" data-testid="replay-row">
                <span className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                  <span className="font-mono">#{o.number}</span>
                  <DifficultyBadge d={o.difficulty} />
                </span>
                <span className="flex min-h-14 items-center" title={o.kinds.map((k) => kindName(t, k)).join(", ")}>
                  {o.kinds.slice(0, 5).map((k) => (
                    <PartPicture key={k} kind={k} w={62} h={52} />
                  ))}
                  <span className="sr-only">{o.kinds.map((k) => kindName(t, k)).join(", ")}</span>
                </span>
                <span>
                  <span className="block text-base font-bold">{es ? o.title_es : o.title}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{es ? o.summary_es : o.summary}</span>
                </span>
                <span className={cn("mt-auto inline-flex items-center gap-1.5 text-sm font-semibold", o.solved ? "text-green" : "text-muted-foreground")}>
                  {o.solved ? <CheckCircle2 aria-hidden className="size-4" /> : <Circle aria-hidden className="size-4" />}
                  {t(o.solved ? "replays.fixed" : "replays.open")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

/** /replays/$id: what happened, then the walkthrough, with "Fix it" always at hand. */
export function ReplayPage() {
  const { t, i18n } = useTranslation();
  const { id } = useParams({ from: "/replays/$id" });
  const story = useOutageStory(id);
  const registry = useRegistry();
  const es = i18n.language.startsWith("es");
  const [whole, setWhole] = useState(false);
  if (story.error) {
    return (
      <Page title={t("replays.title")}>
        <EmptyState icon={History} title={t("guide.unavailable")} body={describeError(i18n, story.error).summary} />
      </Page>
    );
  }
  if (!story.data || !registry.data) {
    return <Skeleton className="m-4 h-[calc(100%-2rem)]" />;
  }
  const s = story.data;
  const title = es ? s.summary.title_es : s.summary.title;
  const w = s.walkthrough;
  return (
    <div className="flex min-h-full flex-col">
      <header className="flex shrink-0 items-start justify-between gap-8 px-7 pt-5 pb-4 [@media(max-height:760px)]:pt-3 [@media(max-height:760px)]:pb-3">
        <div className="min-w-0">
          <Crumbs crumbs={[{ to: "/replays", label: t("replays.title") }]} />
          <h1 className="text-2xl leading-tight font-[750]">{title}</h1>
          <section aria-label={t("replays.whatHappened")} data-testid="replay-story" className="mt-1.5 max-w-[78rem] text-[15px] leading-relaxed">
            <p className={cn(!whole && "[@media(max-height:760px)]:line-clamp-2")}>
              <span className="font-semibold">{t("replays.whatHappened")}: </span>
              <span className="text-muted-foreground">{es ? s.story_es : s.story}</span>
            </p>
            {/* A low window keeps the room for the picture. */}
            <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="hidden text-sm font-semibold text-primary underline-offset-4 hover:underline [@media(max-height:760px)]:inline">
              {t(whole ? "replays.less" : "replays.all")}
            </button>
            {s.summary.solved && (
              <p className="mt-1" data-testid="replay-lesson">
                <span className="font-semibold">{t("replays.lesson")} </span>
                {es ? s.lesson_es : s.lesson}
              </p>
            )}
          </section>
        </div>
        <Button asChild size="lg" className="shrink-0" data-testid="replay-fix">
          <Link to="/problems/$id" params={{ id: `outage--${id}` }}>
            <Wrench aria-hidden />
            {t("replays.fixIt")}
          </Link>
        </Button>
      </header>
      {/* A low window scrolls to the picture instead of squeezing it. */}
      <div className="flex min-h-[30rem] flex-1 [&>*]:h-auto">
        <Player story={{ title, problemId: w.def.problem ?? null, steps: w.def.steps, snapshots: w.snapshots }} />
      </div>
    </div>
  );
}
