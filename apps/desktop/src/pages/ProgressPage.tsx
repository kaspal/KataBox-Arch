// Progress (M8.6; A4 restyle, screen 11): one card per track with its count and difficulty
// split (A6 draws the track's platform where the placeholder sits), cost challenges as coins,
// the strongest and weakest tags, and the streak.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { SceneView } from "@/scenes/SceneView";
import { platformScene } from "@/scenes/scenes";
import { BarChart3, CircleDollarSign, Flame, Ruler } from "lucide-react";
import type { ProblemSummary } from "@/bindings";
import { EmptyState, Page } from "@/components/Page";
import { Skeleton } from "@/components/ui/skeleton";
import { useDrills, useEstimateStatuses, useProblems, useProgress } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { BadgesSection } from "@/pages/Badges";
import { DifficultyBadge, TRACKS } from "@/pages/Problems";

/** Tags with at least `min` problems, by the share solved: the best three and the worst two. */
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

export function Progress() {
  const { t } = useTranslation();
  const problems = useProblems();
  const progress = useProgress();
  if (problems.isLoading || progress.isLoading) {
    return (
      <Page title={t("nav.progress")}>
        <Skeleton className="h-40 w-full" />
      </Page>
    );
  }
  const all = problems.data ?? [];
  const p = progress.data;
  if (all.length === 0 || !p) {
    return (
      <Page title={t("nav.progress")}>
        <EmptyState icon={BarChart3} title={t("progress.empty")} body={t("progress.emptyBody")} />
      </Page>
    );
  }
  const builtIn = all.filter((x) => x.pack === null);
  const tags = tagStrengths(builtIn);
  return (
    <Page title={t("nav.progress")}>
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
      <BadgesSection />
    </Page>
  );
}
