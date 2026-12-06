// Progress (M8.6; A4 restyle, screen 11), in tabs like KataBox's (U1) so none needs a long
// scroll. Overview: one card per track with its count and difficulty split and the track's
// platform, cost challenges as coins, the streak, estimations and the strongest and weakest
// tags. Badges. History: the newest runs, lessons and interviews. The tab is in the URL
// (`?tab=`), so a link can open it.
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { SceneView } from "@/scenes/SceneView";
import { platformScene } from "@/scenes/scenes";
import { BarChart3, CircleDollarSign, Flame, Ruler } from "lucide-react";
import type { ProblemSummary } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { queryKeys, useDrills, useEstimateStatuses, useHistory, useProblems, useProgress, useSamples, useTradeOff } from "@/lib/queries";
import { TradeOffChart } from "@/solve/problem/TradeOffChart";
import { contentLang, pick } from "@/lib/lang";
import { VerdictChip } from "@/solve/problem/ResultsDialog";
import type { HistoryItem, Verdict } from "@/bindings";
import { cn } from "@/lib/utils";
import { BadgesSection } from "@/pages/Badges";
import { DifficultyBadge, TRACKS } from "@/pages/Problems";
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

function TrackPlatform({ problems }: { problems: ProblemSummary[] }) {
  const key = problems.map((p) => `${p.difficulty[0]}${p.status === "solved" ? 1 : 0}`).join("");
  const scene = useMemo(
    () => platformScene(problems.map((p) => ({ solved: p.status === "solved", difficulty: p.difficulty })), ""),
    // The platform only changes when a problem's solved state does (key).
    [key],
  );
  return <SceneView scene={scene} className="aspect-[16/9] rounded-lg bg-muted" pad={10} testId="track-platform" />;
}

function Overview() {
  const { t } = useTranslation();
  const problems = useProblems();
  const progress = useProgress();
  if (problems.isLoading || progress.isLoading) return <Skeleton className="h-40 w-full" />;
  const all = problems.data ?? [];
  const p = progress.data;
  if (all.length === 0 || !p) {
    return <EmptyState icon={BarChart3} title={t("progress.empty")} body={t("progress.emptyBody")} />;
  }
  const builtIn = all.filter((x) => x.pack === null);
  const tags = tagStrengths(builtIn);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3" data-testid="progress-tracks">
        {TRACKS.map((tr) => {
          const inTrack = builtIn.filter((x) => (x.track || "core") === tr);
          if (inTrack.length === 0) return null;
          const solved = inTrack.filter((x) => x.status === "solved").length;
          return (
            <section key={tr} className="flex flex-col gap-3 rounded-xl border bg-card p-5" aria-labelledby={`progress-${tr}`}>
              <div className="flex items-baseline justify-between">
                <h2 id={`progress-${tr}`} className="font-semibold">
                  {t(`problems.track.${tr}`)}
                </h2>
                <span className="font-mono text-sm" aria-label={t("progress.trackCount", { solved, total: inTrack.length })}>
                  {solved} / {inTrack.length}
                </span>
              </div>
              {/* Screen 11: the track's platform, a block per solved problem. */}
              <TrackPlatform problems={inTrack} />
              <ul className="flex justify-between text-xs">
                {(["easy", "medium", "hard"] as const).map((d) => {
                  const ds = inTrack.filter((x) => x.difficulty === d);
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
            </section>
          );
        })}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="progress-coins">
          <div className="flex items-baseline justify-between">
            <h2 id="progress-coins" className="font-semibold">
              {t("progress.challengesTitle")}
            </h2>
            <span className="font-mono text-sm" data-testid="progress-challenges" aria-label={t("progress.challenges", { solved: p.challenges_solved, total: p.challenges_total })}>
              {t("progress.coinCount", { solved: p.challenges_solved, total: p.challenges_total })}
            </span>
          </div>
          <ul className="flex flex-wrap gap-1.5" aria-hidden>
            {Array.from({ length: p.challenges_total }, (_, i) => (
              <li
                key={i}
                className={cn(
                  "flex size-6 items-center justify-center rounded-full border-[1.5px]",
                  i < p.challenges_solved ? "border-ol bg-fam-yellow text-foreground" : "border-line",
                )}
              >
                {i < p.challenges_solved && <CircleDollarSign className="size-3.5" />}
              </li>
            ))}
          </ul>
          {/* F7: the streak and the estimates as two items, one per line. */}
          <div className="space-y-1.5 pt-1">
            <p className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="progress-streak">
              <Flame aria-hidden className="size-4" />
              {t("progress.streak", { count: p.streak })}
            </p>
            <EstimationsDone />
          </div>
        </section>
        <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="progress-tags" data-testid="progress-tags">
          <h2 id="progress-tags" className="font-semibold">
            {t("progress.tags")}
          </h2>
          {tags.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("progress.tagsEmpty")}</p>
          ) : (
            <ul className="space-y-2">
              {tags.map(({ tag, share }) => (
                <li key={tag} className="space-y-1">
                  <div className="flex justify-between font-mono text-xs">
                    <span>#{tag}</span>
                    <span>{Math.round(share * 100)}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
                    <div className={cn("h-full rounded-full", share >= 0.6 ? "bg-green" : share >= 0.3 ? "bg-amber" : "bg-terracotta")} style={{ width: `${Math.max(2, share * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

function when(ms: number, lang: string): string {
  return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}

function HistoryList({ id, title, empty, count, children }: { id: string; title: string; empty: string; count: number; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby={`history-${id}`} data-testid={`history-${id}`}>
      <h2 id={`history-${id}`} className="font-semibold">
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
    <time dateTime={new Date(ms).toISOString()} className="font-mono text-xs text-muted-foreground">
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
    <section className="space-y-3 rounded-xl border bg-card p-5" aria-labelledby="history-chart" data-testid="history-chart">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="history-chart" className="font-semibold">
          {t("tradeoff.historyTitle")}
        </h2>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("tradeoff.pick")}</span>
          <select className="h-8 rounded-md border bg-background px-2 text-sm" value={id} onChange={(e) => setPicked(e.target.value)} data-testid="history-chart-pick">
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
  const lang = contentLang(i18n.language);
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
              <VerdictChip v={r.verdict as Verdict} />
              <span className="font-mono text-xs">{t("progress.history.score", { score: r.score })}</span>
              <When ms={r.created_at} />
            </span>
          </li>
        ))}
      </HistoryList>
      <HistoryChart problemIds={[...new Set(h.runs.map((r) => r.problem_id))]} title={problemTitle} />
      <div className="grid gap-4 lg:grid-cols-2">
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
    <Page title={t("nav.progress")}>
      <Tabs
        value={tab}
        onValueChange={(v) => void navigate({ search: v === "overview" ? {} : { tab: v as ProgressTab }, replace: true })}
        className="gap-6"
      >
        <TabsList aria-label={t("progress.tabs.label")} data-testid="progress-tabs">
          {PROGRESS_TABS.map((id) => (
            <TabsTrigger key={id} value={id} className="px-3" data-testid={`progress-tab-${id}`}>
              {t(`progress.tabs.${id}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="flex flex-col gap-4">
          <Overview />
          <ResolvePanel />
        </TabsContent>
        <TabsContent value="badges">
          <BadgesSection />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab />
        </TabsContent>
      </Tabs>
    </Page>
  );
}
