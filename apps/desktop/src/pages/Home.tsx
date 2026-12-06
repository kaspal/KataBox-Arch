// Home (matches the Home mockup's frame): the hero, New / Open, the first-run tour offer,
// practice (continue, recommended, streak), the samples gallery and the recent designs.
import { contentLang, pick } from "@/lib/lang";
import { lazy, Suspense, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { ProblemSummary } from "@/bindings";
import { DifficultyBadge, useLocalized } from "@/pages/Problems";
import { CalendarCheck, FilePlus2, FileText, FolderOpen, PlayCircle, Ruler, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Page } from "@/components/Page";
import { SceneView, useLoop } from "@/scenes/SceneView";
import { chainScene, heroScene, kindGlyph } from "@/scenes/scenes";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useDailyKata, useDrills, useEstimateStatuses, usePaths, useProblems, useProgress, useRecentFiles, useReviewsDue, useSamples } from "@/lib/queries";
import { ItemLink, useActivePath, useItemLabel } from "@/practice/pathItems";
import { NumbersDeck } from "@/practice/NumbersDeck";
import { DueForResolve } from "@/practice/Resolve";
import { StoryMap } from "@/story/Story";
import { useFileActions } from "@/solve/files";

// The gallery draws designs with React Flow: load it apart from Home's own code.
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
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4" aria-labelledby="tour-offer-title" data-testid="tour-offer">
      <div className="space-y-1">
        <h2 id="tour-offer-title" className="font-semibold">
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

/** Missed quiz questions due today (M5.5): a short review session. */
function DueForReview() {
  const { t } = useTranslation();
  const due = useReviewsDue();
  const n = due.data?.length ?? 0;
  if (n === 0) return null;
  return (
    <Link
      to="/review"
      className="flex flex-col gap-1 rounded-xl border bg-card p-4 shadow-[0_1px_0_var(--desk)] hover:bg-accent/50"
      data-testid="home-review"
    >
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("home.dueForReview")}</span>
      <span className="font-semibold">{t("home.dueCount", { count: n })}</span>
      <span className="text-xs text-muted-foreground">{t("home.dueBody")}</span>
    </Link>
  );
}

/** The next unfinished item of the path the user follows (M5.4), if any. */
function PathNext() {
  const { t, i18n } = useTranslation();
  const active = useActivePath();
  const paths = usePaths();
  const label = useItemLabel();
  const problems = useProblems();
  const path = paths.data?.find((p) => p.id === active.id);
  const item = path?.items.find((i) => !i.done);
  if (!path || !item) return null;
  const es = i18n.language.startsWith("es");
  // Screen 9: a problem shows its system; a Guide or concept item, its kind's shape.
  const pieces = item.kind === "problem" ? problems.data?.find((p) => p.id === item.target)?.pieces : undefined;
  const kind = item.kind === "guide" || item.kind === "concept" ? item.target : null;
  return (
    <ItemLink
      item={item}
      className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-[0_1px_0_var(--desk)] hover:bg-accent/50"
      testId="home-path-next"
    >
      {pieces && pieces.length > 0 && <ProblemScene pieces={pieces} />}
      {kind && <KindScene kind={kind} />}
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("home.recommended")}</span>
        <span className="font-semibold">{label(item)}</span>
        <span className="text-xs text-muted-foreground">
          {t("home.onPath", { name: es ? path.title_es : path.title, done: path.items.filter((i) => i.done).length, total: path.items.length })}
        </span>
      </span>
    </ItemLink>
  );
}

/** Continue the last attempted problem, and the next thing to try: the followed path's next
 * item, else the next unsolved problem. Hidden without content. */
function PracticeCards() {
  const { t } = useTranslation();
  const problems = useProblems();
  const progress = useProgress();
  const active = useActivePath();
  const paths = usePaths();
  const loc = useLocalized();
  const find = (id: string | null | undefined) => problems.data?.find((p) => p.id === id);
  const cont = find(progress.data?.continue_with);
  const following = paths.data?.find((p) => p.id === active.id)?.items.some((i) => !i.done) ?? false;
  const next = following ? undefined : find(progress.data?.recommended);
  const due = (useReviewsDue().data?.length ?? 0) > 0;
  const drills = useDrills();
  if (!cont && !next && !following && !due && !drills.data?.length) return null;
  const card = (p: ProblemSummary, label: string, testId: string, scene = false) => (
    <Link
      to="/problems/$id"
      params={{ id: p.id }}
      className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-[0_1px_0_var(--desk)] hover:bg-accent/50"
      data-testid={testId}
    >
      {scene && p.pieces.length > 0 && <ProblemScene pieces={p.pieces} />}
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
        <span className="font-semibold">
          #{p.number} {loc.title(p)}
        </span>
        <span className="text-xs text-muted-foreground">{loc.teaches(p)}</span>
        <DifficultyBadge d={p.difficulty} />
      </span>
    </Link>
  );
  return (
    <section aria-labelledby="practice-title" className="space-y-4">
      <h2 id="practice-title" className="font-display text-3xl font-semibold">
        {t("home.practice")}
      </h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
        <DailyCard />
        <DueForReview />
        {cont && card(cont, t("home.continue"), "home-continue")}
        {following && <PathNext />}
        {next && next.id !== cont?.id && card(next, t("home.recommended"), "home-recommended", true)}
        {progress.data && <StreakCard streak={progress.data.streak} />}
        <EstimateCard />
      </div>
    </section>
  );
}

/** F3: today's kata as a practice entry: how much of it is done, and the streak. */
function DailyCard() {
  const { t } = useTranslation();
  const kata = useDailyKata();
  const k = kata.data;
  if (!k) return null;
  const total = 1 + (k.twist ? 1 : 0) + (k.drill ? 1 : 0);
  const done = (k.problem.done ? 1 : 0) + (k.twist?.done ? 1 : 0) + (k.drill?.done ? 1 : 0);
  return (
    <Link to="/daily" className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-[0_1px_0_var(--desk)] hover:bg-accent/50" data-testid="home-daily">
      <CalendarCheck aria-hidden className="size-8 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("home.dailyTitle")}</span>
        <span className="font-semibold">{k.done ? t("home.dailyDone") : t("home.dailyBody", { done, total })}</span>
        <span className="text-xs text-muted-foreground">{t("daily.streak", { count: k.streak })}</span>
      </span>
    </Link>
  );
}

/** I2: the estimation trainer as a practice entry, with how many drills are done. */
function EstimateCard() {
  const { t } = useTranslation();
  const drills = useDrills();
  const statuses = useEstimateStatuses();
  if (!drills.data?.length) return null;
  const done = new Set((statuses.data ?? []).filter((s) => s.done).map((s) => `${s.problem_id}/${s.drill_id}`));
  const count = drills.data.filter((d) => done.has(`${d.problem_id}/${d.id}`)).length;
  return (
    <Link
      to="/estimate"
      search={{}}
      className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-[0_1px_0_var(--desk)] hover:bg-accent/50"
      data-testid="home-estimate"
    >
      <Ruler aria-hidden className="size-8 shrink-0 text-primary" />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("home.estimateTitle")}</span>
        <span className="font-semibold">{t("estimate.title")}</span>
        <span className="text-xs text-muted-foreground">{t("estimate.progress", { done: count, total: drills.data.length })}</span>
      </span>
    </Link>
  );
}

/** Screen 9: "Recommended next" shows the problem's system (its reference's key pieces) as a
 * tiny scene. Decorative: the card's words name the problem. */
export function ProblemScene({ pieces, className }: { pieces: string[]; className?: string }) {
  const key = pieces.join(",");
  const scene = useMemo(() => chainScene(key.split(","), ""), [key]);
  return <SceneView scene={scene} className={className ?? "h-[84px] w-[110px] shrink-0"} pad={6} testId="home-recommended-scene" />;
}

function KindScene({ kind }: { kind: string }) {
  const scene = useMemo(() => kindGlyph(kind), [kind]);
  return <SceneView scene={scene} className="h-[84px] w-[110px] shrink-0" pad={10} testId="home-recommended-scene" />;
}

/** Screen 9: the streak as a number and a week strip (one square per day, the last seven days;
 * filled while the streak covers them). The number says it in words for screen readers. */
function StreakCard({ streak }: { streak: number }) {
  const { t } = useTranslation();
  const lit = Math.min(7, Math.max(0, streak));
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border bg-card p-4 text-center shadow-[0_1px_0_var(--desk)]" data-testid="home-streak">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("home.streakTitle")}</span>
      <span className="sr-only">{t("home.streak", { count: streak })}</span>
      <span aria-hidden className="font-mono text-[34px] font-extrabold leading-none tabular-nums">
        {streak}
      </span>
      <span aria-hidden className="flex gap-1.5" data-testid="streak-week">
        {Array.from({ length: 7 }, (_, i) => (
          <span
            key={i}
            data-on={i >= 7 - lit}
            className="size-4 rounded-[5px] border-[1.5px] border-ol bg-muted data-[on=true]:bg-terracotta"
          />
        ))}
      </span>
    </div>
  );
}

/** Screen 9: traffic, a failure, autoscaling: a 9 s loop on the stage (still in reduced motion). */
function HeroScene() {
  const { t } = useTranslation();
  const step = useLoop(3, 3000);
  const alts = useMemo(() => [t("home.hero.normal"), t("home.hero.failure"), t("home.hero.scaled")] as const, [t]);
  const scene = useMemo(() => heroScene(step, alts), [step, alts]);
  return (
    <div className="relative hidden aspect-[16/10] overflow-hidden rounded-2xl border bg-card lg:block" data-testid="home-hero-scene">
      <span className="absolute left-4 top-3 z-10 rounded-full border-[1.5px] border-ol bg-chip px-2.5 py-0.5 font-mono text-xs" aria-live="polite">
        {alts[step]}
      </span>
      <SceneView scene={scene} className="h-full w-full" pad={24} />
    </div>
  );
}

export function Home() {
  const { t, i18n } = useTranslation();
  const files = useFileActions();
  const recents = useRecentFiles();
  return (
    <Page className="pt-8">
      {/* Screen 9: the hero. The scene on the right arrives in A6 (a live loop on the stage). */}
      <header className="grid items-center gap-8 lg:grid-cols-[1fr_1.05fr]" data-testid="home-hero">
        <div className="flex flex-col gap-5">
          <p className="font-display text-base text-terracotta-ink">{t("home.eyebrow")}</p>
          <h1 className="font-display text-[52px] font-extrabold leading-[1.05] tracking-tight text-foreground">
            {t("home.title")
              .split(/(?<=\.)\s+/)
              .map((line) => (
                <span key={line} className="block">
                  {line}{" "}
                </span>
              ))}
          </h1>
          <p className="max-w-md text-[15px] text-muted-foreground">{t("home.lede")}</p>
          <div className="flex flex-wrap gap-3">
            <Button className="gap-2" onClick={() => void files.newDesign()}>
              <FilePlus2 aria-hidden className="size-4" />
              {t("home.newDesign")}
            </Button>
            <Button variant="outline" className="gap-2" onClick={() => void files.open()}>
              <FolderOpen aria-hidden className="size-4" />
              {t("files.openEllipsis")}
            </Button>
          </div>
        </div>
        <HeroScene />
      </header>
      <TourOffer />
      <PracticeCards />
      <DueForResolve />
      <StoryMap />
      <NumbersDeck />
      <Suspense fallback={<Skeleton className="h-56 w-full" />}>
        <HomeSamples />
      </Suspense>
      <section aria-labelledby="recent-title" className="space-y-4">
        <h2 id="recent-title" className="font-display text-3xl font-semibold">
          {t("home.recent")}
        </h2>
        {recents.isLoading && <Skeleton className="h-28 w-full" />}
        {recents.data?.length === 0 && (
          <div className="rounded-xl border border-dashed bg-card px-6 py-10 text-center text-muted-foreground">
            {t("home.noRecent")}
          </div>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
          {(recents.data ?? []).map((r) => (
            <li
              key={r.path}
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-[0_1px_0_var(--desk)] data-[missing=true]:opacity-70"
              data-missing={!r.exists}
              data-testid="recent-file"
            >
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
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
                  <Button size="sm" onClick={() => void files.openRecent(r.path)} aria-label={t("home.openNamed", { name: r.name })}>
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
