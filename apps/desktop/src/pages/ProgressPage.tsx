// Progress, in tabs so none needs a long scroll. Overview: the city (a building per solved
// problem), the sets with their difficulty split, the strongest and weakest tags, cost
// challenges as coins, the streak, estimations and what comes back. Badges. History: the newest runs, lessons and interviews. The tab is in the URL
// (`?tab=`), so a link can open it.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { BarChart3, CircleDollarSign, Flame, Ruler } from "lucide-react";
import type { LearnKind, ProblemSummary } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery } from "@tanstack/react-query";
import { markKey, useLessonText, useMarks } from "@/lessons/learning";
import { api } from "@/lib/api";
import { queryKeys, useDrills, useEstimateStatuses, useHistory, useLessonIndex, useProblems, useProgress, useResolveQueue, useSamples, useTradeOff } from "@/lib/queries";
import { TradeOffChart } from "@/solve/problem/TradeOffChart";
import { contentLang, pick } from "@/lib/lang";
import { VerdictChip } from "@/solve/problem/VerdictChip";
import type { HistoryItem, Verdict } from "@/bindings";
import { cn } from "@/lib/utils";
import { BadgesSection } from "@/pages/Badges";
import { CityMap, citySets } from "@/pages/CityMap";
import { DifficultyBadge } from "@/pages/Problems";
import { TASK_KINDS } from "@/practice/kinds";
import { ResolvePanel } from "@/practice/Resolve";

export const PROGRESS_TABS = ["overview", "badges", "history"] as const;
export type ProgressTab = (typeof PROGRESS_TABS)[number];

/** The route's search: `?tab=badges|history` (Overview has none). */
export function validProgressSearch(s: Record<string, unknown>): { tab?: ProgressTab } {
  return s.tab === "badges" || s.tab === "history" ? { tab: s.tab } : {};
}

/** I2: estimation drills done (answered within their band at least once). */
function EstimationsDone() {
  const { t } = useTranslation();
  const drills = useDrills();
  const statuses = useEstimateStatuses();
  if (!drills.data?.length) return null;
  const done = new Set((statuses.data ?? []).filter((s) => s.done).map((s) => `${s.problem_id}/${s.drill_id}`));
  const count = drills.data.filter((d) => done.has(`${d.problem_id}/${d.id}`)).length;
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="progress-estimates">
      <Ruler aria-hidden className="size-4" />
      {t("progress.estimates", { done: count, total: drills.data.length })}
    </p>
  );
}

/** Lessons and practice in plain figures. They never count for the score, the streak or the city. */
function LessonsDone() {
  const { t } = useTranslation();
  const index = useLessonIndex().data, marks = useMarks();
  if (!index?.lessons.length || !marks) return null;
  const of = (kind: LearnKind, ids: readonly { id: string }[]) => ({ done: ids.filter((x) => marks.get(markKey(kind, x.id))?.done_at).length, total: ids.length });
  const rows = [
    { key: "lessons", name: t("learn.lessons"), ...of("lesson", index.lessons), to: "/learn", hash: "learn-lessons" } as const,
    ...TASK_KINDS.map((kind) => ({ key: kind, name: t(`lesson.kind.${kind}`), ...of("task", index.tasks.filter((x) => x.kind === kind)), to: "/practice", search: { kind } }) as const),
    { key: "grow", name: t("lesson.kind.grow"), ...of("blueprint", index.blueprints), to: "/grow" } as const,
  ];
  return (
    <section className="panel flex flex-col gap-3.5 px-6 py-5" aria-labelledby="progress-lessons" data-testid="progress-lessons">
      <h2 id="progress-lessons" className={HEAD}>
        {t("data.kinds.learning")}
      </h2>
      {rows
        .filter((r) => r.total > 0)
        .map(({ key, name, done, total, ...to }) => (
          <div key={key}>
            <div className="flex items-baseline justify-between gap-3 text-sm font-semibold">
              <Link {...to} className="hover:underline">
                {name}
              </Link>
              <span className="font-mono">
                {done}/{total}
              </span>
            </div>
            <Bar share={done / total} className="bg-green" />
          </div>
        ))}
    </section>
  );
}

/** Tags with at least `min` problems, by the share solved: the best three and the worst two. */
export function tagStrengths(problems: ProblemSummary[], min = 3): { tag: string; share: number }[] {
  const by = new Map<string, { solved: number; total: number }>();
  for (const p of problems) {
    for (const tag of p.tags) {
      const e = by.get(tag) ?? { solved: 0, total: 0 };
      e.total++;
      if (p.status === "solved") e.solved++;
      by.set(tag, e);
    }
  }
  const ranked = [...by.entries()]
    .filter(([, e]) => e.total >= min)
    .map(([tag, e]) => ({ tag, share: e.solved / e.total }))
    .sort((a, b) => b.share - a.share || a.tag.localeCompare(b.tag));
  if (ranked.length <= 5) return ranked;
  return [...ranked.slice(0, 3), ...ranked.slice(-2)];
}

function Overview() {
  const { t } = useTranslation();
  const problems = useProblems();
  const progress = useProgress();
  const resolve = useResolveQueue();
  const all = useMemo(() => problems.data ?? [], [problems.data]);
  const sets = useMemo(() => citySets(all, (tr) => t(`problems.track.${tr}`)), [all, t]);
  const due = useMemo(() => new Set((resolve.data?.due ?? []).map((x) => x.problem_id)), [resolve.data]);
  if (problems.isLoading || progress.isLoading) return <Skeleton className="h-[33rem] w-full" />;
  const p = progress.data;
  if (all.length === 0 || !p) {
    return <EmptyState icon={BarChart3} title={t("progress.empty")} body={t("progress.emptyBody")} />;
  }
  const tags = tagStrengths(all.filter((x) => x.pack === null));
  return (
    <>
      <CityMap sets={sets} due={due} next={p.recommended} />
      <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(19rem,1fr))]">
        <section className="panel flex flex-col gap-4 px-6 py-5" aria-labelledby="progress-sets" data-testid="progress-tracks">
          <h2 id="progress-sets" className={HEAD}>
            {t("progress.sets")}
          </h2>
          {sets.map((s) => {
            const solved = s.problems.filter((x) => x.status === "solved").length;
            return (
              <div key={s.id}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <h3 className="font-semibold">{s.name}</h3>
                  <span className="font-mono font-semibold" aria-label={t("progress.trackCount", { solved, total: s.problems.length })}>
                    {solved}/{s.problems.length}
                  </span>
                </div>
                <Bar share={solved / s.problems.length} className="bg-green" />
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  {(["easy", "medium", "hard"] as const).map((d) => {
                    const ds = s.problems.filter((x) => x.difficulty === d);
                    return (
                      <li key={d} className="inline-flex items-center gap-1.5">
                        <DifficultyBadge d={d} />
                        <span className="font-mono">
                          {ds.filter((x) => x.status === "solved").length}/{ds.length}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </section>
        <div className="flex flex-col gap-5">
          <section className="panel flex flex-col gap-3.5 px-6 py-5" aria-labelledby="progress-tags" data-testid="progress-tags">
            <h2 id="progress-tags" className={HEAD}>
              {t("progress.tags")}
            </h2>
            {tags.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("progress.tagsEmpty")}</p>
            ) : (
              tags.map(({ tag, share }) => (
                <div key={tag}>
                  <div className="flex justify-between text-sm font-semibold">
                    <span>#{tag}</span>
                    <span className="font-mono">{Math.round(share * 100)}%</span>
                  </div>
                  <Bar share={share} className={share >= 0.6 ? "bg-green" : share >= 0.3 ? "bg-amber" : "bg-terracotta"} />
                </div>
              ))
            )}
          </section>
          <LessonsDone />
        </div>
        <div className="flex flex-col gap-5">
          <section className="panel flex flex-col gap-3.5 px-6 py-5" aria-labelledby="progress-coins">
            <div className="flex items-baseline justify-between">
              <h2 id="progress-coins" className={HEAD}>
                {t("progress.challengesTitle")}
              </h2>
              <span className="font-mono text-sm font-semibold" data-testid="progress-challenges" aria-label={t("progress.challenges", { solved: p.challenges_solved, total: p.challenges_total })}>
                {t("progress.coinCount", { solved: p.challenges_solved, total: p.challenges_total })}
              </span>
            </div>
            <ul className="flex flex-wrap gap-1.5" aria-hidden>
              {Array.from({ length: p.challenges_total }, (_, i) => (
                <li key={i} className={cn("flex size-6 items-center justify-center rounded-full", i < p.challenges_solved ? "bg-fam-yellow text-[#26231f]" : "border border-line bg-control")}>
                  {i < p.challenges_solved && <CircleDollarSign className="size-3.5" />}
                </li>
              ))}
            </ul>
            <div className="space-y-2 border-t border-line pt-3.5">
              <p className="flex items-center gap-2 text-sm font-medium" data-testid="progress-streak">
                <Flame aria-hidden className="size-4 text-terracotta" />
                {t("progress.streak", { count: p.streak })}
              </p>
              <EstimationsDone />
            </div>
          </section>
        </div>
        <ResolvePanel />
      </div>
    </>
  );
}

const HEAD = "text-[17px] font-bold";
function Bar({ share, className }: { share: number; className: string }) {
  return (
    <div className="mt-1.5 h-[7px] overflow-hidden rounded-full bg-control [.hc_&]:border" aria-hidden>
      <div className={cn("h-full rounded-full", className)} style={{ width: `${share > 0 ? Math.max(2, share * 100) : 0}%` }} />
    </div>
  );
}

function when(ms: number, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}

function HistoryList({ id, title, empty, count, children }: { id: string; title: string; empty: string; count: number; children: React.ReactNode }) {
  return (
    <section className="panel flex flex-col gap-3 px-6 py-5" aria-labelledby={`history-${id}`} data-testid={`history-${id}`}>
      <h2 id={`history-${id}`} className={HEAD}>
        {title}
      </h2>
      {count === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <ul className="divide-y divide-line">{children}</ul>}
    </section>
  );
}

const ROW = "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-sm";
const LINK = "font-medium underline-offset-4 hover:underline focus-visible:underline";

function When({ ms }: { ms: number }) {
  const { i18n } = useTranslation();
  return (
    <time dateTime={new Date(ms).toISOString()} className="min-w-40 text-right font-mono text-xs text-muted-foreground">
      {when(ms, i18n.language)}
    </time>
  );
}

/** N1: the cost vs latency chart of one problem you ran, picked from those in your history
 * (the newest first). */
function HistoryChart({ problemIds, title }: { problemIds: string[]; title: (id: string) => string }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<string | null>(null);
  const id = picked && problemIds.includes(picked) ? picked : (problemIds[0] ?? null);
  const chart = useTradeOff(id);
  if (!id) return null;
  return (
    <section className="panel flex flex-col gap-3 px-6 py-5" aria-labelledby="history-chart" data-testid="history-chart">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="history-chart" className={HEAD}>
          {t("tradeoff.historyTitle")}
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("tradeoff.pick")}</span>
          <select className="h-9 rounded-xl bg-control px-3 text-sm" value={id} onChange={(e) => setPicked(e.target.value)} data-testid="history-chart-pick">
            {problemIds.map((p) => (
              <option key={p} value={p}>
                {title(p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {chart.data ? <TradeOffChart data={chart.data} /> : <Skeleton className="h-48 w-full" />}
    </section>
  );
}

/** A9.4: AI interviews, shown once there is one; each opens its result (or resumes it). */
function AiInterviewHistory({ title }: { title: (id: string) => string }) {
  const { t } = useTranslation();
  const list = useQuery({ queryKey: queryKeys.aiInterviews, queryFn: api.aiInterviews });
  const rows = list.data ?? [];
  if (rows.length === 0) return null;
  return (
    <HistoryList id="ai-interviews" title={t("interview.ai.history")} empty={t("interview.ai.historyEmpty")} count={rows.length}>
      {rows.map((x) => (
        <li key={x.id} className={ROW}>
          <Link to="/interview/$id/ai" params={{ id: x.problem_id }} search={{ session: x.id }} className={LINK}>
            {title(x.problem_id)}
          </Link>
          <span className="flex items-center gap-3">
            {x.ended_at === null && <span className="text-xs font-semibold">{t("interview.ai.inProgress")}</span>}
            <When ms={x.started_at} />
          </span>
        </li>
      ))}
    </HistoryList>
  );
}

/** U1: History, newest first in each list. */
function HistoryTab() {
  const { t, i18n } = useTranslation();
  const history = useHistory();
  const problems = useProblems();
  const samples = useSamples();
  const lang = contentLang(i18n.language), index = useLessonIndex().data, marks = useMarks(), { say } = useLessonText();
  const read = (index?.lessons ?? []).flatMap((lesson) => {
    const at = marks?.get(markKey("lesson", lesson.id))?.done_at;
    return at ? [{ lesson, at }] : [];
  });
  read.sort((a, b) => b.at - a.at);
  if (history.isLoading) return <Skeleton className="h-40 w-full" />;
  const h = history.data ?? { runs: [], lessons: [], interviews: [] };
  const problemTitle = (id: string) => {
    const p = problems.data?.find((x) => x.id === id);
    return p ? pick(lang, p.title_en, p.title_es, p.title_pt) : id;
  };
  const sampleTitle = (id: string) => {
    const s = samples.data?.find((x) => x.id === id);
    return s ? pick(lang, s.title, s.title_es, s.title_pt) : id;
  };
  const item = (x: HistoryItem, link: React.ReactNode) => (
    <li key={x.id} className={ROW}>
      {link}
      <When ms={x.at} />
    </li>
  );
  return (
    <div className="grid gap-4">
      <HistoryList id="runs" title={t("progress.history.runs")} empty={t("progress.history.runsEmpty")} count={h.runs.length}>
        {h.runs.map((r) => (
          <li key={r.id} className={ROW} data-testid="history-run">
            <Link to="/problems/$id" params={{ id: r.problem_id }} className={LINK}>
              {problemTitle(r.problem_id)}
            </Link>
            <span className="flex items-center gap-4">
              <span className="min-w-28">
                <VerdictChip v={r.verdict as Verdict} />
              </span>
              <span className="min-w-16 text-right font-mono text-xs">{t("progress.history.score", { score: r.score })}</span>
              <When ms={r.created_at} />
            </span>
          </li>
        ))}
      </HistoryList>
      <HistoryChart problemIds={[...new Set(h.runs.map((r) => r.problem_id))]} title={problemTitle} />
      <div className="grid gap-4 lg:grid-cols-2">
        <HistoryList id="read" title={t("learn.lessons")} empty={t("progress.history.readEmpty")} count={read.length}>
          {read.map(({ lesson, at }) => (
            <li key={lesson.id} className={ROW}>
              <Link to="/learn/$id" params={{ id: lesson.id }} className={LINK}>
                {say(lesson.title)}
              </Link>
              <When ms={at} />
            </li>
          ))}
        </HistoryList>
        <HistoryList id="lessons" title={t("progress.history.lessons")} empty={t("progress.history.lessonsEmpty")} count={h.lessons.length}>
          {h.lessons.map((l) =>
            item(
              l,
              <Link to="/samples/$id" params={{ id: l.id }} className={LINK}>
                {sampleTitle(l.id)}
              </Link>,
            ),
          )}
        </HistoryList>
        <AiInterviewHistory title={problemTitle} />
        <HistoryList id="interviews" title={t("progress.history.interviews")} empty={t("progress.history.interviewsEmpty")} count={h.interviews.length}>
          {h.interviews.map((x) =>
            item(
              x,
              <Link to="/interview/$id" params={{ id: x.id }} className={LINK}>
                {problemTitle(x.id)}
              </Link>,
            ),
          )}
        </HistoryList>
      </div>
    </div>
  );
}

export function Progress() {
  const { t } = useTranslation();
  const search = useSearch({ from: "/progress" });
  const navigate = useNavigate({ from: "/progress" });
  const tab: ProgressTab = validProgressSearch(search).tab ?? "overview";
  return (
    <Tabs value={tab} onValueChange={(v) => void navigate({ search: v === "overview" ? {} : { tab: v as ProgressTab }, replace: true })}>
      <Page
        title={t("progress.title")}
        actions={
          <TabsList aria-label={t("progress.tabs.label")} data-testid="progress-tabs">
            {PROGRESS_TABS.map((id) => (
              <TabsTrigger key={id} value={id} className="px-4" data-testid={`progress-tab-${id}`}>
                {t(`progress.tabs.${id}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        }
      >
        <TabsContent value="overview" className="flex flex-col gap-5">
          <Overview />
        </TabsContent>
        <TabsContent value="badges">
          <BadgesSection />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab />
        </TabsContent>
      </Page>
    </Tabs>
  );
}
