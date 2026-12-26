// N8 story mode: "From 100 users to 100 million". /story shows the chapters in order, each
// with its lesson before it and its game day after it; Home shows the chapter map. A chapter
// is a problem (`story--<chapter>`) that opens when the one before is solved and starts from
// the player's own design of it (Rust builds it; the UI only links). The Story page shows one
// chapter at a time as a living picture, and a slider under it that grows the service.
import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "@tanstack/react-router";
import { BookOpen, CheckCircle2, CircleDot, Lock, Play, Siren } from "lucide-react";
import type { ChapterView, StoryView } from "@/bindings";
import { Markdown } from "@/components/Markdown";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewSwitch } from "@/components/ViewSwitch";
import type { ViewName } from "@/flow/flow";
import { Legend, travelsIn } from "@/flow/Legend";
import type { PartLoad } from "@/flow/types";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { queryKeys, useStory } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { DesignFlow } from "@/solve/DesignFlow";
import { diagramOf } from "@/solve/diagram";
import { chapterDrawing } from "@/story/art";
import { STEP_MS, Tile } from "@/tour/story";

type Status = "locked" | "open" | "attempted" | "solved";

function StatusIcon({ status, className }: { status: string; className?: string }) {
  const Icon = status === "solved" ? CheckCircle2 : status === "locked" ? Lock : status === "attempted" ? CircleDot : Play;
  return <Icon aria-hidden className={cn("size-4", status === "solved" && "text-ok", className)} />;
}

/** The chapter to continue with: the first one not solved (None when all are). */
export function nextChapter(chapters: ChapterView[]): ChapterView | undefined {
  return chapters.find((c) => c.status !== "solved" && c.status !== "locked");
}

/** Home: the chapters as a line of numbered stops, and where to continue. */
export function StoryMap() {
  const { t, i18n } = useTranslation();
  const story = useStory();
  const lang = contentLang(i18n.language);
  if (!story.data) return null;
  const s = story.data;
  const next = nextChapter(s.chapters);
  return (
    <section aria-labelledby="story-map-title" className="panel grid items-center gap-x-10 gap-y-4 px-6 py-5 min-[1150px]:grid-cols-[15rem_minmax(0,1fr)_auto]" data-testid="story-map">
      <div>
        <h2 id="story-map-title" className="text-[17px] leading-snug font-bold">
          {pick(lang, s.title, s.title_es, s.title_pt)}
        </h2>
        <span className="mt-1 block text-sm text-muted-foreground">{t("story.progress", { solved: s.solved, total: s.chapters.length })}</span>
      </div>
      <ol className="flex" aria-label={t("story.chapters")}>
        {s.chapters.map((c, i) => {
          const title = pick(lang, c.title, c.title_es, c.title_pt), label = t("story.stop", { n: c.number, title, status: t(`story.status.${c.status as Status}`) });
          return (
            <li key={c.id} className="relative flex flex-1 justify-center">
              {i < s.chapters.length - 1 && <span aria-hidden className={cn("absolute top-[19px] left-1/2 h-[3px] w-full", c.status === "solved" ? "bg-ok" : "bg-line")} />}
              <Link to="/story" hash={`chapter-${c.id}`} aria-label={label} title={label} className="group relative flex flex-col items-center gap-2 px-1">
                <span className={cn(stop(c.status), "size-10 bg-card text-sm", next?.id === c.id && "border-primary bg-primary text-primary-foreground")}>
                  <StopMark c={c} />
                </span>
                <span aria-hidden className={cn("line-clamp-2 text-center text-[12.5px] leading-tight group-hover:underline max-[1149px]:hidden", next?.id === c.id ? "font-semibold" : "text-muted-foreground")}>
                  {title}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3 min-[1150px]:max-w-60 min-[1150px]:flex-col min-[1150px]:items-stretch min-[1150px]:text-center">
        {next ? (
          <Button asChild variant="secondary" size="lg" className="h-auto min-h-11 py-2 whitespace-normal">
            <Link to="/problems/$id" params={{ id: next.problem_id }}>
              <Play aria-hidden />
              {t("story.continue", { n: next.number, title: pick(lang, next.title, next.title_es, next.title_pt) })}
            </Link>
          </Button>
        ) : (
          <span className="flex items-center gap-2 text-sm">
            <CheckCircle2 aria-hidden className="size-4 text-ok" />
            {t("story.finished")}
          </span>
        )}
        <Link to="/story" className="text-sm underline">
          {t("story.all")}
        </Link>
      </div>
    </section>
  );
}

const stop = (status: string) =>
  cn("flex shrink-0 items-center justify-center rounded-full border-[1.5px] font-mono font-bold", status === "solved" ? "border-ok text-ok" : status === "locked" ? "border-dashed border-line text-muted-foreground" : "border-current");
function StopMark({ c }: { c: ChapterView }) {
  return c.status === "solved" ? <CheckCircle2 aria-hidden className="size-4" /> : c.status === "locked" ? <Lock aria-hidden className="size-3" /> : <>{c.number}</>;
}

/** What a chapter's picture shows: your design with the loads of a normal day, or a drawing. */
function useChapterPicture(c: ChapterView) {
  const open = c.status !== "locked";
  const brief = useQuery({ queryKey: queryKeys.brief(c.problem_id), queryFn: () => api.problemBrief(c.problem_id), enabled: open });
  const draft = open ? brief.data?.draft : undefined, empty = !!brief.data && !draft?.nodes.length;
  const own = empty ? undefined : draft;
  const check = useQuery({ queryKey: ["storyCheck", c.id, own], queryFn: () => api.quietCheck(own!, c.problem_id), enabled: !!own });
  const picture = useMemo(() => {
    if (!open || empty || brief.isError) return { ...chapterDrawing(c.id), own: false };
    if (!own) return null;
    const loads = check.data?.loads.map((l): [string, PartLoad] => [l.id, { util: l.util, queue: 0, down: false, overloaded: l.overloaded }]);
    return { design: own, loads: loads?.length ? Object.fromEntries(loads) : null, own: true };
  }, [open, empty, own, brief.isError, c.id, check.data]);
  // While the next chapter loads, the picture before it stays.
  const last = useRef(picture);
  if (picture) last.current = picture;
  return { picture: picture ?? last.current, peak: open ? brief.data?.nfr.peak_rps : undefined };
}

/** Room for the chapter's card (beside the picture on a wide window, above it on a narrow one). */
const PAD = [56, 44, 100, 44] as const;

function ChapterStage({ c }: { c: ChapterView }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language), locked = c.status === "locked", title = pick(lang, c.title, c.title_es, c.title_pt);
  const [view, setView] = useState<ViewName>("iso");
  const { picture, peak } = useChapterPicture(c);
  const caption = t(picture?.own ? "story.yours" : "story.drawing");
  const day = c.game_day;
  return (
    <section className="panel relative grid min-h-[30rem] flex-1 overflow-hidden bg-canvas md:grid-cols-[minmax(20rem,27rem)_minmax(0,1fr)]" aria-label={title}>
      <article id={`chapter-${c.id}`} className="z-10 m-5 flex flex-col gap-3 self-start rounded-2xl border border-card-line bg-card px-[22px] py-5 shadow-card" data-testid="story-chapter" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>{t("story.chapter", { n: c.number })}</span>
          <span className="flex items-center gap-1.5">
            <StatusIcon status={c.status} />
            {t(`story.status.${c.status as Status}`)}
            {c.best_score != null && ` · ${t("story.best", { score: c.best_score })}`}
          </span>
        </div>
        <div>
          <h2 className="text-[22px] leading-tight font-[750]">{title}</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">{pick(lang, c.headline, c.headline_es, c.headline_pt)}</p>
        </div>
        {!locked && (
          <div className="text-[15px] leading-relaxed">
            <Markdown>{pick(lang, c.brief, c.brief_es, c.brief_pt)}</Markdown>
          </div>
        )}
        {locked && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock aria-hidden className="size-4 shrink-0" />
            {t("story.lockedHint")}
          </p>
        )}
        {(c.lesson || day) && (
          <div className="flex flex-col gap-2.5 border-t border-line pt-3 text-sm font-medium">
            {c.lesson && (
              <Link to="/samples/$id" params={{ id: c.lesson.id }} className="flex items-center gap-2 text-primary hover:underline">
                <BookOpen aria-hidden className="size-4 shrink-0" />
                {t(c.lesson.done ? "story.lessonDone" : "story.lesson", { title: pick(lang, c.lesson.title, c.lesson.title_es, c.lesson.title_pt) })}
              </Link>
            )}
            {day &&
              (c.status === "solved" ? (
                <Link to="/gameday/$id" params={{ id: day.id }} className="flex items-center gap-2 text-primary hover:underline">
                  <Siren aria-hidden className="size-4 shrink-0" />
                  {t(day.done ? "story.gameDayDone" : "story.gameDay", { title: pick(lang, day.title, day.title_es, day.title_pt) })}
                </Link>
              ) : (
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Siren aria-hidden className="size-4 shrink-0" />
                  {t("story.gameDayLater")}
                </span>
              ))}
          </div>
        )}
      </article>
      <div className="relative min-h-80">
        {picture && <DesignFlow design={picture.design} label={caption} view={view} measured={picture.loads} notes={false} pad={PAD} ms={STEP_MS} className="absolute inset-0" testId="story-picture" />}
        <div className="pointer-events-none absolute inset-x-5 bottom-5 z-10 flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">{caption}</p>
            {picture && <Legend show={travelsIn(diagramOf(t, picture.design))} />}
          </div>
          {peak !== undefined && <Tile label={t("story.peak")} value={`${new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }).format(peak)} ${t("units.rps")}`} testId="story-peak" />}
        </div>
      </div>
      <ViewSwitch view={view} onChange={setView} className="absolute top-5 right-5 z-10" />
    </section>
  );
}

/** One stop per chapter: drag it, use the arrow keys, or press a stop. */
function Growth({ s, at, onAt }: { s: StoryView; at: number; onAt: (i: number) => void }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language), n = s.chapters.length, progress = t("story.progress", { solved: s.solved, total: n });
  const name = (c: ChapterView) => t("story.stop", { n: c.number, title: pick(lang, c.title, c.title_es, c.title_pt), status: t(`story.status.${c.status as Status}`) });
  return (
    <section className="panel flex shrink-0 flex-col gap-3 px-6 py-4" aria-labelledby="story-grow" data-testid="story-map-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="story-grow" className="text-[15px] font-bold">
          {t("story.grow")}
        </h2>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <span data-testid="story-progress">{progress}</span>
          <div role="progressbar" aria-label={progress} aria-valuemin={0} aria-valuemax={n} aria-valuenow={s.solved} className="well h-2 w-32 overflow-hidden rounded-full">
            <div className="h-full bg-ok" style={{ width: `${(100 * s.solved) / Math.max(1, n)}%` }} />
          </div>
        </div>
      </div>
      {/* The slider starts and ends at the middle of the first and the last stop. */}
      <div style={{ paddingInline: `calc(${50 / n}% - 8px)` }}>
        <input type="range" min={0} max={n - 1} step={1} value={at} onChange={(e) => onAt(Number(e.target.value))} aria-labelledby="story-grow" aria-valuetext={name(s.chapters[at]!)} className="block w-full cursor-grab accent-primary" data-testid="story-slider" />
      </div>
      <ol className="grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-label={t("story.chapters")}>
        {s.chapters.map((c, i) => (
          <li key={c.id} className="flex justify-center">
            <button
              type="button"
              onClick={() => onAt(i)}
              aria-label={name(c)}
              aria-current={i === at ? "step" : undefined}
              title={name(c)}
              className={cn("flex w-full max-w-40 flex-col items-center gap-1.5 rounded-xl px-1.5 py-2 text-center text-[13px] leading-tight font-semibold", i === at ? "bg-nav-on text-nav-on-ink" : "text-muted-foreground hover:bg-control hover:text-foreground")}
            >
              <span className={cn(stop(c.status), "size-7 text-xs")}>
                <StopMark c={c} />
              </span>
              <span className="line-clamp-2">{pick(lang, c.title, c.title_es, c.title_pt)}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function StoryPage() {
  const { t, i18n } = useTranslation();
  const story = useStory();
  if (story.error) {
    return (
      <Page title={t("story.title")}>
        <EmptyState icon={BookOpen} title={t("guide.unavailable")} body={describeError(i18n, story.error).summary} />
      </Page>
    );
  }
  if (story.data === undefined) {
    return (
      <Page title={t("story.title")}>
        <Skeleton className="h-96 w-full" />
      </Page>
    );
  }
  if (story.data === null) {
    return (
      <Page title={t("story.title")}>
        <EmptyState icon={BookOpen} title={t("story.noneTitle")} body={t("story.noneBody")} />
      </Page>
    );
  }
  return <Chapters s={story.data} />;
}

function Chapters({ s }: { s: StoryView }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  // The address may name a chapter (a stop on Home); else the one to continue with.
  const hash = useLocation({ select: (l) => l.hash });
  const named = s.chapters.findIndex((c) => hash === `chapter-${c.id}`), next = nextChapter(s.chapters);
  const [moved, setMoved] = useState<{ hash: string; at: number } | null>(null);
  const at = moved && moved.hash === hash ? moved.at : named >= 0 ? named : next ? s.chapters.indexOf(next) : s.chapters.length - 1;
  const c = s.chapters[at]!;
  return (
    <Page
      title={pick(lang, s.title, s.title_es, s.title_pt)}
      intro={pick(lang, s.intro, s.intro_es, s.intro_pt)}
      className="min-h-full"
      actions={
        c.status !== "locked" ? (
          <Button size="lg" asChild>
            <Link to="/problems/$id" params={{ id: c.problem_id }}>
              <Play aria-hidden />
              {c.status === "solved" ? t("story.reopen") : c.status === "attempted" ? t("story.keepGoing") : c.number === 1 ? t("story.begin") : t("story.startFrom", { n: c.number - 1 })}
            </Link>
          </Button>
        ) : (
          next && (
            <Button size="lg" variant="secondary" onClick={() => setMoved({ hash, at: s.chapters.indexOf(next) })}>
              {t("story.toOpen", { n: next.number })}
            </Button>
          )
        )
      }
    >
      <ChapterStage c={c} />
      <Growth s={s} at={at} onAt={(i) => setMoved({ hash, at: i })} />
    </Page>
  );
}
