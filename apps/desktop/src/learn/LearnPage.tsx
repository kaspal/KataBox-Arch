// /learn (D8): everything that teaches, in one place: what to do next, today's practice, the
// story, incidents, the learning paths and what to look things up in. Each keeps its own page.
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "@tanstack/react-router";
import { BookOpen, Bug, CalendarCheck, Calculator, ChartNoAxesColumnIncreasing, CircleQuestionMark, Clapperboard, Hash, History, LayoutGrid, ListChecks, Play, RotateCcw, ScanSearch, SearchCheck, Shapes, Siren, Split, SpellCheck, TrendingUp, TriangleAlert } from "lucide-react";
import type { TaskKind } from "@/bindings";
import { Page } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Bar } from "@/learn/Bar";
import { LessonPicture } from "@/learn/ContinueLesson";
import { useNextLesson } from "@/learn/nextLesson";
import { Entry, Mark } from "@/learn/Entry";
import { markKey, useLessonText, useMarks } from "@/lessons/learning";
import { lessonDone, ModuleCards } from "@/lessons/ModuleCards";
import { ItemPicture, ProblemPicture, usePathDesigns } from "@/learn/pictures";
import { contentLang, pick } from "@/lib/lang";
import { useDailyKata, useDecideFlows, useDrills, useEstimateStatuses, useFlaws, useGameDays, useGlossary, useLessonIndex, useNumbers, useOutages, usePaths, usePatterns, useProblems, useProgress, useResolveQueue, useReviewsDue, useStory } from "@/lib/queries";
import { useLocalized } from "@/pages/Problems";
import { ItemLink, useActivePath, useItemLabel } from "@/practice/pathItems";
import { DesignPicture } from "@/solve/DesignPicture";
import { nextChapter } from "@/story/Story";
import { WORKS } from "@/guide/atWork";

const CARD = "panel rounded-[18px] px-[18px] py-4";
const GRID = "grid grid-cols-[repeat(auto-fit,minmax(15.5rem,1fr))] gap-4";

/** One thing to continue with: the lesson to go on with; once all are read, the followed path's
 * next step, else the story, else a problem. */
function Continue() {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language), es = i18n.language.startsWith("es");
  const paths = usePaths(), active = useActivePath(), story = useStory(), problems = useProblems(), progress = useProgress();
  const label = useItemLabel(), loc = useLocalized(), lesson = useNextLesson(), { say } = useLessonText();
  if (lesson === undefined || paths.isPending || story.isPending || active.loading) return <Skeleton className="h-72 w-full" />;
  const path = paths.data?.find((p) => p.id === active.id), item = path?.items.find((i) => !i.done);
  const chapter = story.data ? nextChapter(story.data.chapters) : undefined;
  const problem = problems.data?.find((p) => p.id === (progress.data?.continue_with ?? progress.data?.recommended));
  const frame = (picture: React.ReactNode, over: string, title: string, body: string | null, action: React.ReactNode) => (
    <section className="panel grid overflow-hidden lg:grid-cols-[minmax(0,1fr)_24rem]" aria-labelledby="learn-next" data-testid="learn-continue">
      <div className="min-h-52 bg-canvas lg:min-h-72 min-[2200px]:min-h-[26rem]">{picture}</div>
      <div className="flex flex-col items-start justify-center gap-2 px-9 py-7">
        <p className="text-sm text-muted-foreground">{over}</p>
        <h2 id="learn-next" className="text-[26px] leading-tight font-[750]">
          {title}
        </h2>
        {body && <p className="text-[15px] leading-relaxed text-muted-foreground">{body}</p>}
        <div className="mt-3">{action}</div>
      </div>
    </section>
  );
  const big = "h-full min-h-52 w-full lg:min-h-72 min-[2200px]:min-h-[26rem]", button = "inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary/90";
  const words = (
    <>
      <Play aria-hidden className="size-4" />
      {t("learn.continue")}
    </>
  );
  if (lesson)
    return frame(
      <LessonPicture next={lesson} className={big} />,
      lesson.over,
      say(lesson.lesson.title),
      say(lesson.lesson.line),
      <Link to="/learn/$id" params={{ id: lesson.lesson.id }} className={button} data-testid="learn-go">
        <Play aria-hidden className="size-4" />
        {lesson.go}
      </Link>,
    );
  if (path && item)
    return frame(
      <ItemPicture item={item} className={big} />,
      t("learn.onPath", { name: es ? path.title_es : path.title, n: path.items.indexOf(item) + 1, total: path.items.length }),
      label(item),
      es ? path.blurb_es : path.blurb,
      <ItemLink item={item} className={button} testId="learn-go">
        {words}
      </ItemLink>,
    );
  if (chapter && story.data)
    return frame(
      <ProblemPicture id={chapter.problem_id} className={big} />,
      t("learn.onStory", { name: pick(lang, story.data.title, story.data.title_es, story.data.title_pt), n: chapter.number, total: story.data.chapters.length }),
      pick(lang, chapter.title, chapter.title_es, chapter.title_pt),
      pick(lang, chapter.headline, chapter.headline_es, chapter.headline_pt),
      <Link to="/story" className={button} data-testid="learn-go">
        {words}
      </Link>,
    );
  if (problem)
    return frame(
      <ProblemPicture id={problem.id} className={big} />,
      t("home.recommended"),
      loc.title(problem),
      loc.teaches(problem),
      <Link to="/problems/$id" params={{ id: problem.id }} className={button} data-testid="learn-go">
        {words}
      </Link>,
    );
  return null;
}

function Section({ id, title, children, more }: { id: string; title: string; children: React.ReactNode; more?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3.5" data-testid={id}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        {more}
      </div>
      {children}
    </section>
  );
}

function Paths() {
  const { t, i18n } = useTranslation();
  const paths = usePaths(), active = useActivePath(), designs = usePathDesigns(paths.data);
  const es = i18n.language.startsWith("es");
  if (!paths.data) return paths.isPending ? <Skeleton className="h-56 w-full" /> : null;
  return (
    <Section
      id="learn-paths"
      title={t("paths.title")}
      more={
        <Link to="/paths" className="text-sm font-semibold text-primary hover:underline">
          {t("learn.allPaths")}
        </Link>
      }
    >
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(15.5rem,1fr))] gap-4">
        {paths.data.map((p) => {
          const done = p.items.filter((i) => i.done).length, design = designs.get(p.id), name = es ? p.title_es : p.title;
          return (
            <li key={p.id} data-live>
              <Link to="/paths" hash={`path-${p.id}`} className="panel flex h-full flex-col overflow-hidden rounded-[18px] hover:bg-control" data-testid="learn-path">
                {design ? <DesignPicture design={design} className="h-32 shrink-0 bg-canvas" /> : <span className="h-32 shrink-0 bg-canvas" />}
                <span className="flex flex-1 flex-col gap-1 px-[18px] pt-3 pb-4">
                  <span className="font-bold">{name}</span>
                  <span className="line-clamp-3 text-[13px] leading-snug text-muted-foreground">{es ? p.blurb_es : p.blurb}</span>
                  <span className="mt-auto flex items-center gap-3 pt-2.5">
                    <Bar done={done} total={p.items.length} label={t("paths.progressLabel", { name })} />
                    <span className="font-mono text-[13px] font-semibold tabular-nums">
                      {done}/{p.items.length}
                    </span>
                  </span>
                  {active.id === p.id && <span className="text-xs font-semibold text-green">{t("paths.following")}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const TASKS = [
  { kind: "fix", icon: TriangleAlert, tone: "red" },
  { kind: "weak", icon: SearchCheck, tone: "orange" },
  { kind: "finish", icon: LayoutGrid, tone: "green" },
  { kind: "check", icon: CircleQuestionMark, tone: "violet" },
] as const;

export function LearnPage() {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const kata = useDailyKata().data, due = useReviewsDue().data, again = useResolveQueue().data, story = useStory().data;
  const flaws = useFlaws().data, outages = useOutages().data, days = useGameDays().data, drills = useDrills().data, statuses = useEstimateStatuses().data;
  const flows = useDecideFlows().data, patterns = usePatterns().data, numbers = useNumbers().data, glossary = useGlossary().data, paths = usePaths().data;
  const index = useLessonIndex().data, marks = useMarks(), active = useActivePath(), label = useItemLabel();
  const read = index && marks ? index.lessons.filter((l) => lessonDone(marks, l.id)).length : 0;
  const tasks = (kind: TaskKind) => index?.tasks.filter((x) => x.kind === kind) ?? [], solved = (kind: TaskKind) => (marks ? tasks(kind).filter((x) => marks.get(markKey("task", x.id))?.done_at).length : 0);
  // The followed path's next step stays in sight.
  const path = paths?.find((p) => p.id === active.id), item = path?.items.find((i) => !i.done);
  const kataParts = kata ? [kata.problem.done, ...(kata.twist ? [kata.twist.done] : []), ...(kata.drill ? [kata.drill.done] : [])] : [];
  const sums = new Set((statuses ?? []).filter((s) => s.done).map((s) => `${s.problem_id}/${s.drill_id}`));
  const of = (n: number, total: number) => `${n}/${total}`;
  // "All lessons" leads here by name, once the cards are on the page.
  const hash = useLocation({ select: (l) => l.hash }), ready = !!index && !!marks;
  useEffect(() => {
    if (ready && hash === "learn-lessons") document.getElementById(hash)?.scrollIntoView?.({ block: "start" });
  }, [ready, hash]);
  return (
    <Page
      title={t("learn.title")}
      intro={t("learn.intro")}
      testId="learn"
      actions={
        !!index?.lessons.length &&
        marks && (
          <div className="flex items-center gap-3.5 text-sm text-muted-foreground" data-testid="learn-progress">
            {t("learn.lessonsDone", { done: read, total: index.lessons.length })}
            <span className="flex w-44">
              <Bar done={read} total={index.lessons.length} label={t("learn.lessonsDone", { done: read, total: index.lessons.length })} />
            </span>
          </div>
        )
      }
    >
      <Continue />
      <Section id="learn-today" title={t("learn.today")}>
        <div className={GRID}>
          {kata && <Entry to="/daily" icon={CalendarCheck} tone="blue" title={t("daily.title")} note={kata.done ? t("home.dailyDone") : t("learn.dailyNote")} value={of(kataParts.filter(Boolean).length, kataParts.length)} className={CARD} />}
          <Entry to="/review" icon={RotateCcw} tone="orange" title={t("quiz.reviewTitle")} note={due?.length ? t("home.dueBody") : t("quiz.nothingDue")} value={due ? String(due.length) : undefined} className={CARD} />
          <Entry to="/progress" icon={History} tone="violet" title={t("resolve.dueTitle")} note={t("learn.againNote")} value={again ? String(again.due.length) : undefined} className={CARD} />
          {path && item && (
            <ItemLink item={item} className={`${CARD} flex items-center gap-3.5 hover:bg-control`} testId="learn-path-next">
              <Mark icon={ListChecks} tone="green" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-snug font-bold">{label(item)}</span>
                <span className="block text-[13px] leading-snug text-muted-foreground">{t("learn.onPath", { name: es ? path.title_es : path.title, n: path.items.indexOf(item) + 1, total: path.items.length })}</span>
              </span>
            </ItemLink>
          )}
        </div>
      </Section>
      <Section id="learn-work" title={t("learn.work")}>
        <div className={GRID}>
          {TASKS.map(({ kind, icon, tone }) => tasks(kind).length > 0 && <Entry key={kind} to="/practice" search={{ kind }} icon={icon} tone={tone} title={t(`lesson.kind.${kind}`)} note={t(`learn.taskNote.${kind}`)} value={of(solved(kind), tasks(kind).length)} className={CARD} />)}
          {!!index?.blueprints.length && <Entry to="/grow" icon={TrendingUp} tone="blue" title={t("lesson.kind.grow")} note={t("learn.growNote")} value={of(index.blueprints.filter((b) => marks?.get(markKey("blueprint", b.id))?.done_at).length, index.blueprints.length)} className={CARD} />}
          {story && <Entry to="/story" icon={ChartNoAxesColumnIncreasing} tone="blue" title={t("learn.story")} note={t("learn.storyNote")} value={of(story.solved, story.chapters.length)} className={CARD} />}
          {flaws && <Entry to="/flaws" icon={Bug} tone="orange" title={t("flaws.title")} note={t("learn.flawsNote")} value={of(flaws.filter((f) => f.solved).length, flaws.length)} className={CARD} />}
          {outages && <Entry to="/replays" icon={Clapperboard} tone="red" title={t("replays.title")} note={t("learn.replaysNote")} value={of(outages.filter((o) => o.solved).length, outages.length)} className={CARD} />}
          {days && <Entry to="/gameday" icon={Siren} tone="red" title={t("gameday.title")} note={t("learn.gamedayNote")} value={of(days.filter((d) => d.plays > 0).length, days.length)} className={CARD} />}
          {drills && <Entry to="/estimate" search={{}} icon={Calculator} tone="green" title={t("estimate.title")} note={t("learn.estimateNote")} value={of(drills.filter((d) => sums.has(`${d.problem_id}/${d.id}`)).length, drills.length)} className={CARD} />}
        </div>
      </Section>
      {!!index?.modules.length && marks && (
        <Section id="learn-lessons" title={t("learn.lessons")}>
          <ModuleCards index={index} marks={marks} />
        </Section>
      )}
      <Paths />
      {flows && flows.length > 0 && <Decide />}
      <Section id="learn-look" title={t("learn.lookUp")}>
        <div className={GRID}>
          <Entry to="/guide" icon={BookOpen} tone="blue" title={t("guide.title")} note={t("learn.guideNote")} className={CARD} />
          <Entry to="/guide/parts-at-work" icon={ScanSearch} tone="green" title={t("atWork.title")} note={t("learn.atWorkNote")} value={String(WORKS.length)} className={CARD} />
          {patterns && <Entry to="/patterns" icon={Shapes} tone="violet" title={t("patterns.title")} note={t("learn.patternsNote")} value={of(patterns.filter((p) => p.read).length, patterns.length)} className={CARD} />}
          <Entry to="/numbers" icon={Hash} tone="orange" title={t("numbers.title")} note={t("learn.numbersNote")} value={numbers ? String(numbers.length) : undefined} className={CARD} />
          <Entry to="/glossary" icon={SpellCheck} tone="sand" title={t("glossary.title")} note={t("learn.glossaryNote")} value={glossary ? String(glossary.length) : undefined} className={CARD} />
        </div>
      </Section>
    </Page>
  );
}

/** The decision guides, each a question to click through. */
function Decide() {
  const { t, i18n } = useTranslation();
  const lang = contentLang(i18n.language), flows = useDecideFlows().data ?? [];
  return (
    <Section id="learn-decide" title={t("decide.title")}>
      <ul className="flex flex-wrap gap-2.5">
        {flows.map((f) => (
          <li key={f.id}>
            <Button variant="secondary" asChild className="gap-2 bg-card shadow-card">
              <Link to="/decide/$id" params={{ id: f.id }}>
                <Split aria-hidden className="size-4 text-muted-foreground" />
                {pick(lang, f.title, f.title_es, f.title_pt)}
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </Section>
  );
}
