// Home: a system that works, breaks and grows; what to go on with; today's practice; the story,
// the samples and the recent designs.
import { contentLang, pick } from "@/lib/lang";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Calculator, CalendarCheck, FilePlus2, FileText, Flame, FolderOpen, GraduationCap, ListChecks, Play, PlayCircle, RotateCcw, Search, Trash2, X } from "lucide-react";
import type { ProblemSummary } from "@/bindings";
import { usePalette } from "@/app/paletteStore";
import { chip } from "@/components/chip";
import { Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UNIT } from "@/flow/camera";
import type { Pad } from "@/flow/flow";
import { FlowView } from "@/flow/FlowView";
import type { Diagram } from "@/flow/types";
import { useNextLesson } from "@/learn/ContinueLesson";
import { Entry, Mark } from "@/learn/Entry";
import { ItemPicture, ProblemPicture } from "@/learn/pictures";
import { useLessonText } from "@/lessons/learning";
import { api } from "@/lib/api";
import { useReducedMotion } from "@/lib/motion";
import { useDailyKata, useDrills, useEstimateStatuses, usePaths, useProblems, useProgress, useRecentFiles, useReviewsDue, useSamples } from "@/lib/queries";
import { useLocalized } from "@/pages/Problems";
import { NumbersDeck } from "@/practice/NumbersDeck";
import { ItemLink, useActivePath, useItemLabel } from "@/practice/pathItems";
import { DueForResolve } from "@/practice/Resolve";
import { useFileActions } from "@/solve/files";
import { kindName } from "@/solve/registry";
import { StoryMap } from "@/story/Story";

// The samples come with the walkthrough's code: load them apart from Home's own.
const HomeSamples = lazy(() => import("@/tour/HomeSamples").then((m) => ({ default: m.HomeSamples })));

const TOUR_OFFERED = "tour.offered";

/** Offered once: take the tour, or not now. Either answer is remembered; the tour stays in Samples. */
function TourOffer() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const offered = useQuery({ queryKey: ["setting", TOUR_OFFERED], queryFn: () => api.getSetting(TOUR_OFFERED) });
  const tour = useSamples().data?.find((s) => s.tour);
  if (!tour || offered.isLoading || offered.data === true) return null;
  const done = async () => {
    qc.setQueryData(["setting", TOUR_OFFERED], true);
    await api.setSetting(TOUR_OFFERED, true).catch(() => {});
  };
  const title = pick(contentLang(i18n.language), tour.title, tour.title_es, tour.title_pt);
  return (
    <section className="panel flex flex-wrap items-center justify-between gap-4 px-6 py-5" aria-labelledby="tour-offer-title" data-testid="tour-offer">
      <div className="space-y-1">
        <h2 id="tour-offer-title" className="text-[17px] font-bold">
          {t("home.tourTitle")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("home.tourBody", { title })}</p>
      </div>
      <div className="flex gap-2">
        <Button
          className="gap-2"
          onClick={() => {
            void done();
            void navigate({ to: "/samples/$id", params: { id: tour.id } });
          }}
        >
          <PlayCircle aria-hidden className="size-4" />
          {t("home.tourStart")}
        </Button>
        <Button variant="ghost" className="gap-2" onClick={() => void done()}>
          <X aria-hidden className="size-4" />
          {t("home.tourLater")}
        </Button>
      </div>
    </section>
  );
}

function when(ms: number, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}

export const HERO_STATES = ["normal", "failure", "scaled"] as const;
type HeroState = (typeof HERO_STATES)[number];
const NEXT_MS = 7000;

/** The hero's system. It shows how a system behaves and measures nothing: no number is on it. */
export function heroDiagram(state: HeroState, name: (kind: "client" | "lb" | "app" | "sql") => string, tag: { down: string; busy: string; copies: string }): Diagram {
  const at = (x: number, y: number) => ({ x: x * UNIT, y: y * UNIT }), dead = state === "failure";
  const servers = state === "scaled" ? [["web-1", -2.6], ["web-2", 0], ["web-3", 2.6]] as const : [["web-1", -2.6], ["web-2", 2.6]] as const;
  const works = (id: string) => !dead || id !== "web-2";
  return {
    parts: [
      { id: "client", kind: "client", ...at(0, 0), name: name("client") },
      { id: "lb", kind: "lb", ...at(4.4, 0), name: name("lb") },
      ...servers.map(([id, y], i) => ({ id, kind: "app", ...at(8.8, y), name: `${name("app")} ${i + 1}`, state: works(id) ? (dead ? ("hot" as const) : ("ok" as const)) : ("dead" as const) })),
      { id: "sql", kind: "sql", ...at(13.2, 0), name: name("sql") },
    ],
    wires: [
      { id: "client-lb", from: "client", to: "lb", kind: "request", labelShown: false, rate: 2 },
      ...servers.flatMap(([id]) => [
        { id: `lb-${id}`, from: "lb", to: id, kind: "request" as const, labelShown: false, rate: works(id) ? (dead ? 2 : 1) : 0, dim: !works(id), refused: dead && works(id) ? 0.35 : undefined },
        { id: `${id}-sql`, from: id, to: "sql", kind: "request" as const, labelShown: false, rate: works(id) ? 1 : 0, dim: !works(id) },
      ]),
    ],
    tags: dead ? [{ at: "web-2", text: tag.down, tone: "bad" }, { at: "web-1", text: tag.busy, tone: "bad" }] : state === "scaled" ? [{ at: "web-3", text: tag.copies, tone: "good" }] : [],
  };
}

/** The words stand beside the picture or under it, whichever leaves it larger. */
const heroPad = (w: number, h: number): Pad => {
  const beside: Pad = [88, 48, 40, 250], under: Pad = [84, 36, 246, 36];
  const room = (p: Pad) => Math.min((w - p[1] - p[3]) / 1.7, h - p[0] - p[2]);
  return room(under) > room(beside) ? under : beside;
};

function Hero({ onNew }: { onNew: () => void }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion(), tour = useSamples().data?.find((s) => s.tour);
  const [state, setState] = useState<HeroState>("normal"), [own, setOwn] = useState(false);
  // It goes through its states by itself until someone picks one.
  useEffect(() => {
    if (own || reduced) return;
    const id = setInterval(() => setState((s) => HERO_STATES[(HERO_STATES.indexOf(s) + 1) % HERO_STATES.length]!), NEXT_MS);
    return () => clearInterval(id);
  }, [own, reduced]);
  const diagram = useMemo(() => heroDiagram(state, (k) => kindName(t, k), { down: t("atWork.tag.down"), busy: t("atWork.tag.tooBusy"), copies: t("home.hero.added") }), [state, t]);
  return (
    <section className="panel relative min-h-[28rem] overflow-hidden bg-canvas min-[2200px]:min-h-[40rem] [@media(max-height:760px)]:min-h-[24rem]" aria-label={t("home.title")} data-testid="home-hero">
      <FlowView diagram={diagram} label={t("home.hero.alt", { state: t(`home.hero.${state}`) })} pad={heroPad} kmax={46} ms={650} className="absolute inset-0" testId="home-hero-scene" />
      <div role="group" aria-label={t("home.hero.states")} className="absolute top-5 right-5 z-10 flex flex-wrap justify-end gap-2">
        {HERO_STATES.map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={state === s}
            className={chip(state === s)}
            onClick={() => {
              setOwn(true);
              setState(s);
            }}
          >
            {t(`home.hero.${s}`)}
          </button>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-7 left-8 z-10 max-w-[24rem]">
        <p className="text-[42px] leading-[1.04] font-extrabold tracking-tight">
          {t("home.title")
            .split(/(?<=\.)\s+/)
            .map((line) => (
              <span key={line} className="block">
                {line}{" "}
              </span>
            ))}
        </p>
        <div className="pointer-events-auto mt-5 flex flex-wrap gap-2.5">
          <Button size="lg" onClick={onNew}>
            <FilePlus2 aria-hidden />
            {t("home.newDesign")}
          </Button>
          <Button size="lg" variant="secondary" asChild>
            {tour ? (
              <Link to="/samples/$id" params={{ id: tour.id }}>
                <PlayCircle aria-hidden />
                {t("home.watchRun")}
              </Link>
            ) : (
              <Link to="/samples">
                <PlayCircle aria-hidden />
                {t("home.watchRun")}
              </Link>
            )}
          </Button>
        </div>
      </div>
    </section>
  );
}

const BIG = "panel flex flex-1 flex-col overflow-hidden hover:bg-control";
/** The first thing to do next, with its picture. */
function NextWords({ over, title, note }: { over: string; title: string; note: string }) {
  const { t } = useTranslation();
  return (
    <span className="flex items-center justify-between gap-4 px-5 py-4">
      <span className="min-w-0">
        <span className="block text-[13px] text-muted-foreground">{over}</span>
        <span className="block text-[17px] leading-snug font-bold">{title}</span>
        <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{note}</span>
      </span>
      <span aria-hidden className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
        <Play className="size-4" />
        {t("home.open")}
      </span>
    </span>
  );
}

/** What to go on with, and today's practice: the last problem you tried, the next one (the
 * followed path's next step, else the next unsolved problem), the daily kata, reviews,
 * estimations and the streak. */
function Practice() {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es"), loc = useLocalized(), label = useItemLabel();
  const lesson = useNextLesson(), { say } = useLessonText();
  const problems = useProblems(), progress = useProgress(), active = useActivePath(), paths = usePaths();
  const kata = useDailyKata().data, due = useReviewsDue().data?.length ?? 0, drills = useDrills().data, statuses = useEstimateStatuses().data;
  const find = (id: string | null | undefined) => problems.data?.find((p) => p.id === id);
  const path = paths.data?.find((p) => p.id === active.id), item = path?.items.find((i) => !i.done);
  const cont = find(progress.data?.continue_with), next = item ? undefined : find(progress.data?.recommended);
  const pic = "h-40 w-full min-[2200px]:h-60";
  const problem = (p: ProblemSummary, over: string, testId: string) => (
    <Link to="/problems/$id" params={{ id: p.id }} className={BIG} data-testid={testId}>
      <ProblemPicture id={p.id} className={pic} testId={`${testId}-scene`} />
      <NextWords over={over} title={loc.title(p)} note={loc.teaches(p)} />
    </Link>
  );
  const onPath = path ? t("home.onPath", { name: es ? path.title_es : path.title, done: path.items.filter((i) => i.done).length, total: path.items.length }) : "";
  const parts = kata ? [kata.problem.done, ...(kata.twist ? [kata.twist.done] : []), ...(kata.drill ? [kata.drill.done] : [])] : [];
  const done = new Set((statuses ?? []).filter((s) => s.done).map((s) => `${s.problem_id}/${s.drill_id}`));
  const streak = progress.data?.streak;
  return (
    <section aria-label={t("home.practice")} className="flex flex-col gap-4">
      {cont ? (
        problem(cont, t("home.continue"), "home-continue")
      ) : item ? (
        <ItemLink item={item} className={BIG} testId="home-path-next">
          <ItemPicture item={item} className={pic} />
          <NextWords over={t("home.recommended")} title={label(item)} note={onPath} />
        </ItemLink>
      ) : (
        next && problem(next, t("home.recommended"), "home-recommended")
      )}
      <div className="panel flex flex-col px-2 py-2">
        {lesson && <Entry to="/learn/$id" params={{ id: lesson.lesson.id }} icon={GraduationCap} tone="green" title={say(lesson.lesson.title)} note={lesson.mark ? `${lesson.over}, ${t("home.lessonStep", { n: lesson.mark.step + 1 })}` : lesson.over} testId="home-lesson" />}
        {cont && item && (
          <ItemLink item={item} className="flex items-center gap-3.5 rounded-2xl px-4 py-3 hover:bg-control" testId="home-path-next">
            <Mark icon={ListChecks} tone="violet" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] leading-snug font-bold">{label(item)}</span>
              <span className="block text-[13px] text-muted-foreground">{onPath}</span>
            </span>
          </ItemLink>
        )}
        {cont && next && next.id !== cont.id && <Entry to="/problems/$id" params={{ id: next.id }} icon={ListChecks} tone="violet" title={loc.title(next)} note={t("home.recommended")} testId="home-recommended" />}
        {kata && <Entry to="/daily" icon={CalendarCheck} tone="blue" title={t("home.dailyTitle")} note={kata.done ? t("home.dailyDone") : t("home.dailyBody", { done: parts.filter(Boolean).length, total: parts.length })} testId="home-daily" />}
        {due > 0 && <Entry to="/review" icon={RotateCcw} tone="orange" title={t("home.dueForReview")} note={t("home.dueBody")} value={t("home.dueCount", { count: due })} testId="home-review" />}
        {!!drills?.length && <Entry to="/estimate" search={{}} icon={Calculator} tone="green" title={t("home.estimateTitle")} note={t("estimate.progress", { done: drills.filter((d) => done.has(`${d.problem_id}/${d.id}`)).length, total: drills.length })} testId="home-estimate" />}
        {streak !== undefined && <Streak streak={streak} />}
      </div>
    </section>
  );
}

/** The streak, and the last seven days: a day is lit while the streak covers it. */
function Streak({ streak }: { streak: number }) {
  const { t } = useTranslation();
  const lit = Math.min(7, Math.max(0, streak));
  return (
    <div className="flex items-center gap-3.5 px-4 py-3" data-testid="home-streak">
      <Mark icon={Flame} tone="sand" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-bold">{t("home.streakTitle")}</span>
        <span className="block text-[13px] text-muted-foreground">{t("home.streak", { count: streak })}</span>
      </span>
      <span aria-hidden className="flex gap-1" data-testid="streak-week">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} data-on={i >= 7 - lit} className="size-3.5 rounded-[5px] bg-control data-[on=true]:bg-terracotta [.hc_&]:border" />
        ))}
      </span>
    </div>
  );
}

/** Good morning, afternoon or evening, by the clock on the wall. */
const greeting = (hour: number) => (hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 19 ? "afternoon" : "evening");

export function Home() {
  const { t, i18n } = useTranslation();
  const files = useFileActions();
  const recents = useRecentFiles();
  return (
    <Page
      title={t(`home.greeting.${greeting(new Date().getHours())}`)}
      actions={
        <>
          <button type="button" onClick={() => usePalette.getState().set(true)} className="flex h-11 w-72 items-center gap-3 rounded-xl bg-control px-4 text-left text-sm text-muted-foreground hover:text-foreground" data-testid="home-search">
            <Search aria-hidden className="size-4" />
            <span className="flex-1 truncate">{t("home.search")}</span>
            <kbd aria-hidden className="font-mono text-xs">Ctrl K</kbd>
          </button>
          <Button size="lg" variant="secondary" onClick={() => void files.open()}>
            <FolderOpen aria-hidden />
            {t("files.openEllipsis")}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 min-[1150px]:grid-cols-[minmax(0,1fr)_23rem] min-[2200px]:grid-cols-[minmax(0,1fr)_32rem]">
        <Hero onNew={() => void files.newDesign()} />
        <Practice />
      </div>
      <TourOffer />
      <DueForResolve />
      <StoryMap />
      <Suspense fallback={<Skeleton className="h-56 w-full" />}>
        <HomeSamples />
      </Suspense>
      <NumbersDeck />
      <section aria-labelledby="recent-title" className="space-y-3.5">
        <h2 id="recent-title" className="text-lg font-bold">
          {t("home.recent")}
        </h2>
        {recents.isLoading && <Skeleton className="h-28 w-full" />}
        {recents.data?.length === 0 && (
          <div className="panel px-6 py-8 text-center text-muted-foreground">
            {t("home.noRecent")}
          </div>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-4">
          {(recents.data ?? []).map((r) => (
            <li
              key={r.path}
              className="panel flex flex-col gap-3 rounded-[18px] px-[18px] py-4 data-[missing=true]:opacity-70"
              data-missing={!r.exists}
              data-testid="recent-file"
            >
              <div className="flex items-start gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-[13px] bg-control text-muted-foreground" aria-hidden>
                  <FileText className="size-4.5" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">{r.name}</h3>
                  <p className="truncate font-mono text-xs text-muted-foreground" title={r.path}>
                    {r.path}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.exists ? when(r.opened_at, i18n.language) : t("home.missing")}
                  </p>
                </div>
              </div>
              <div className="mt-auto flex gap-2">
                {r.exists && (
                  <Button size="sm" variant="secondary" onClick={() => void files.openRecent(r.path)} aria-label={t("home.openNamed", { name: r.name })}>
                    {t("files.openShort")}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  className="gap-1.5 text-muted-foreground"
                  onClick={() => void files.forgetRecent(r.path)}
                  aria-label={t("home.forgetNamed", { name: r.name })}
                >
                  <Trash2 aria-hidden className="size-3.5" />
                  {t("home.forget")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}
