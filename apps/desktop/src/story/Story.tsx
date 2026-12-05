// N8 story mode: "From 100 users to 100 million". /story shows the chapters in order, each
// with its lesson before it and its game day after it; Home shows the chapter map. A chapter
// is a problem (`story--<chapter>`) that opens when the one before is solved and starts from
// the player's own design of it (Rust builds it; the UI only links). Q3: the Story page shows
// the map too, larger, and each chapter has its own art drawn with the stage.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { BookOpen, CheckCircle2, CircleDot, Lock, Play, Siren } from "lucide-react";
import type { ChapterView } from "@/bindings";
import { Markdown } from "@/components/Markdown";
import { EmptyState, Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { describeError } from "@/lib/errors";
import { contentLang, pick } from "@/lib/lang";
import { useStory } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { SceneView } from "@/scenes/SceneView";
import { chapterScene } from "@/scenes/scenes";

type Status = "locked" | "open" | "attempted" | "solved";

function StatusIcon({ status, className }: { status: string; className?: string }) {
  const Icon = status === "solved" ? CheckCircle2 : status === "locked" ? Lock : status === "attempted" ? CircleDot : Play;
  return <Icon aria-hidden className={cn("size-4", status === "solved" && "text-ok", className)} />;
}

/** The chapter to continue with: the first one not solved (None when all are). */
export function nextChapter(chapters: ChapterView[]): ChapterView | undefined {
  return chapters.find((c) => c.status !== "solved" && c.status !== "locked");
}

/**
 * The chapter map, a line of numbered stops, and where to continue. Home shows it compact;
 * the Story page (Q3) shows it larger, with each stop's title and a progress bar.
 */
export function StoryMap({ variant = "home" }: { variant?: "home" | "page" }) {
  const { t, i18n } = useTranslation();
  const story = useStory();
  const lang = contentLang(i18n.language);
  if (!story.data) return null;
  const s = story.data;
  const next = nextChapter(s.chapters);
  const page = variant === "page";
  const progress = t("story.progress", { solved: s.solved, total: s.chapters.length });
  return (
    <section aria-labelledby="story-map-title" className="flex flex-col gap-3 rounded-xl border bg-card p-4" data-testid={page ? "story-map-page" : "story-map"}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="story-map-title" className="font-display text-xl font-semibold">
          {page ? t("story.mapTitle") : pick(lang, s.title, s.title_es, s.title_pt)}
        </h2>
        <span className="text-sm text-muted-foreground" data-testid={page ? "story-progress" : undefined}>
          {progress}
        </span>
      </div>
      {page && (
        <div
          role="progressbar"
          aria-label={progress}
          aria-valuemin={0}
          aria-valuemax={s.chapters.length}
          aria-valuenow={s.solved}
          className="h-2 w-full overflow-hidden rounded-full border border-line bg-muted"
        >
          <div className="h-full bg-fam-yellow" style={{ width: `${(100 * s.solved) / Math.max(1, s.chapters.length)}%` }} />
        </div>
      )}
      <ol className={cn("flex gap-1", page ? "items-start" : "items-center")} aria-label={t("story.chapters")}>
        {s.chapters.map((c, i) => {
          const title = pick(lang, c.title, c.title_es, c.title_pt);
          const label = t("story.stop", { n: c.number, title, status: t(`story.status.${c.status as Status}`) });
          return (
            <li key={c.id} className={cn("flex flex-1 gap-1", page ? "items-start" : "items-center")}>
              <div className={cn("flex flex-col items-center gap-1", page && "w-20 shrink-0")}>
                <Link
                  to="/story"
                  hash={`chapter-${c.id}`}
                  aria-label={label}
                  title={label}
                  className={cn(
                    "flex shrink-0 items-center justify-center rounded-full border-[1.5px] font-mono font-bold",
                    page ? "size-11 text-sm" : "size-8 text-xs",
                    c.status === "solved" ? "border-ol bg-fam-yellow text-foreground" : c.status === "locked" ? "border-dashed border-line text-muted-foreground" : "border-ol bg-card",
                    next?.id === c.id && "ring-2 ring-ring ring-offset-2 ring-offset-card",
                  )}
                >
                  {c.status === "solved" ? <CheckCircle2 aria-hidden className={page ? "size-5" : "size-4"} /> : c.status === "locked" ? <Lock aria-hidden className={page ? "size-4" : "size-3"} /> : c.number}
                </Link>
                {page && (
                  <span aria-hidden className={cn("line-clamp-2 text-center text-xs leading-tight", c.status === "locked" && "text-muted-foreground")}>
                    {title}
                  </span>
                )}
              </div>
              {i < s.chapters.length - 1 && <span aria-hidden className={cn("h-0.5 flex-1", page && "mt-[21px]", c.status === "solved" ? "bg-foreground" : "bg-line")} />}
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        {next ? (
          <Button asChild>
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
        {!page && (
          <Link to="/story" className="text-sm underline">
            {t("story.all")}
          </Link>
        )}
      </div>
    </section>
  );
}

function Chapter({ c }: { c: ChapterView }) {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language);
  const locked = c.status === "locked";
  const art = useMemo(() => chapterScene(c.id), [c.id]);
  return (
    <li id={`chapter-${c.id}`} className={cn("flex flex-col gap-3 rounded-xl border bg-card p-4", locked && "opacity-80")} data-testid="story-chapter">
      {c.lesson && (
        <Link to="/samples/$id" params={{ id: c.lesson.id }} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <BookOpen aria-hidden className="size-4" />
          {t(c.lesson.done ? "story.lessonDone" : "story.lesson", { title: pick(lang, c.lesson.title, c.lesson.title_es, c.lesson.title_pt) })}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-4">
          <SceneView scene={art} className={cn("h-24 w-40 shrink-0", locked && "opacity-60")} testId="story-chapter-art" />
          <div className="flex flex-col gap-1">
            <span className="font-mono text-xs text-muted-foreground">{t("story.chapter", { n: c.number })}</span>
            <h2 className="font-display text-xl font-semibold">{pick(lang, c.title, c.title_es, c.title_pt)}</h2>
            <p className="italic">{pick(lang, c.headline, c.headline_es, c.headline_pt)}</p>
          </div>
        </div>
        <span className="flex items-center gap-1 text-sm">
          <StatusIcon status={c.status} />
          {t(`story.status.${c.status as Status}`)}
          {c.best_score != null && ` · ${t("story.best", { score: c.best_score })}`}
        </span>
      </div>
      {!locked && <Markdown>{pick(lang, c.brief, c.brief_es, c.brief_pt)}</Markdown>}
      <div className="flex flex-wrap items-center gap-2">
        {locked ? (
          <span className="text-sm text-muted-foreground">{t("story.lockedHint")}</span>
        ) : (
          <Button asChild variant={c.status === "solved" ? "outline" : "default"}>
            <Link to="/problems/$id" params={{ id: c.problem_id }}>
              <Play aria-hidden />
              {c.status === "solved" ? t("story.reopen") : c.status === "attempted" ? t("story.keepGoing") : c.number === 1 ? t("story.begin") : t("story.startFrom", { n: c.number - 1 })}
            </Link>
          </Button>
        )}
        {c.game_day &&
          (c.status === "solved" ? (
            <Button asChild variant="outline">
              <Link to="/gameday/$id" params={{ id: c.game_day.id }}>
                <Siren aria-hidden />
                {t(c.game_day.done ? "story.gameDayDone" : "story.gameDay", { title: pick(lang, c.game_day.title, c.game_day.title_es, c.game_day.title_pt) })}
              </Link>
            </Button>
          ) : (
            <span className="flex items-center gap-1 text-sm text-muted-foreground">
              <Siren aria-hidden className="size-4" />
              {t("story.gameDayLater")}
            </span>
          ))}
      </div>
    </li>
  );
}

export function StoryPage() {
  const { t, i18n } = useTranslation();
  const story = useStory();
  const lang = contentLang(i18n.language);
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
  const s = story.data;
  return (
    <Page eyebrow={t("story.eyebrow")} title={pick(lang, s.title, s.title_es, s.title_pt)}>
      <Markdown>{pick(lang, s.intro, s.intro_es, s.intro_pt)}</Markdown>
      <StoryMap variant="page" />
      <ol className="flex flex-col gap-3">
        {s.chapters.map((c) => (
          <Chapter key={c.id} c={c} />
        ))}
      </ol>
    </Page>
  );
}
