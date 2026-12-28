// React Query hooks over `api`. Query keys live here so mutations can invalidate them.
import { useQuery, type QueryClient } from "@tanstack/react-query";
import type { ComponentKind } from "@/bindings";
import { api } from "@/lib/api";
import { localDay } from "@/lib/dates";

export const queryKeys = {
  appInfo: ["app-info"] as const,
  registry: ["registry"] as const,
  learning: ["learning"] as const,
  recentFiles: ["recent-files"] as const,
  problems: ["problems"] as const,
  brief: (id: string) => ["problem-brief", id] as const,
  progress: ["progress"] as const,
  submissions: (id: string) => ["submissions", id] as const,
  tradeOff: (id: string) => ["tradeOff", id] as const,
  problemPreview: (id: string) => ["problemPreview", id] as const,
  problemLoads: (id: string) => ["problemLoads", id] as const,
  numbersDeck: (today: string) => ["numbersDeck", today] as const,
  drafts: ["author-drafts"] as const,
  draft: (id: string) => ["author-draft", id] as const,
  assignments: (role: "student" | "teacher") => ["class-assignments", role] as const,
  classResults: (id: string) => ["class-results", id] as const,
  gameDays: ["game-days"] as const,
  story: ["story"] as const,
  gameDay: (id: string) => ["game-day", id] as const,
  gameDayResults: (id: string) => ["game-day-results", id] as const,
  samples: ["samples"] as const,
  guide: ["guide"] as const,
  guidePage: (kind: string) => ["guide", kind] as const,
  sample: (id: string) => ["sample", id] as const,
  estimateStatuses: ["estimate-statuses"] as const,
  flaws: ["flaws"] as const,
  flawWhich: (id: string) => ["flawWhich", id] as const,
  outages: ["outages"] as const,
  outageStory: (id: string) => ["outage-story", id] as const,
  paths: ["paths"] as const,
  reviewsDue: ["reviews-due"] as const,
  resolveQueue: ["resolve-queue"] as const,
  daily: ["daily-kata"] as const,
  quiz: (page: string) => ["quiz", page] as const,
  history: ["history"] as const,
  watched: ["samples-watched"] as const,
  aiConfig: ["ai-config"] as const,
  aiUsage: ["ai-usage"] as const,
  aiLatest: (feature: string, problemId: string | null, designKey: string) => ["ai-latest", feature, problemId, designKey] as const,
  aiThread: (id: number, q: number) => ["ai-thread", id, q] as const,
  aiInterview: (id: number) => ["ai-interview", id] as const,
  aiInterviews: ["ai-interviews"] as const,
};

export function useAppInfo() {
  return useQuery({ queryKey: queryKeys.appInfo, queryFn: api.appInfo, staleTime: Infinity });
}

/** The component registry from Rust: fetched once, never duplicated in TypeScript. */
export function useRegistry() {
  return useQuery({ queryKey: queryKeys.registry, queryFn: api.registry, staleTime: Infinity });
}

export function useProblems() {
  return useQuery({ queryKey: queryKeys.problems, queryFn: api.listProblems });
}

export function useProblemBrief(id: string) {
  return useQuery({ queryKey: queryKeys.brief(id), queryFn: () => api.problemBrief(id) });
}

export function useSubmissions(id: string) {
  return useQuery({ queryKey: queryKeys.submissions(id), queryFn: () => api.submissions(id) });
}

/** How busy its parts are on a normal day. It needs a run, so it comes after the picture. */
export function useProblemLoads(id: string | null) {
  return useQuery({ queryKey: queryKeys.problemLoads(id ?? ""), queryFn: () => api.problemLoads(id!), staleTime: 0, enabled: id !== null });
}
/** The design beside the problem list. It is asked for again every time: your draft may have changed. */
export function useProblemPreview(id: string | null) {
  return useQuery({ queryKey: queryKeys.problemPreview(id ?? ""), queryFn: () => api.problemPreview(id!), staleTime: 0, enabled: id !== null });
}

/** N1: a problem's cost vs latency chart (null id: nothing to load). */
export function useTradeOff(id: string | null) {
  return useQuery({ queryKey: queryKeys.tradeOff(id ?? ""), queryFn: () => api.tradeOff(id!), enabled: !!id });
}

export function useGuide() {
  return useQuery({ queryKey: queryKeys.guide, queryFn: api.listGuide });
}

export function useGuidePage(kind: ComponentKind) {
  return useQuery({ queryKey: queryKeys.guidePage(kind), queryFn: () => api.guidePage(kind) });
}

export function useDecideFlows() {
  return useQuery({ queryKey: ["decide"], queryFn: api.decideFlows, staleTime: Infinity });
}

/** Lessons and practice are content: once read, they stay. */
export function useLessonIndex() {
  return useQuery({ queryKey: ["lesson-index"], queryFn: api.lessonIndex, staleTime: Infinity });
}

export function useLessonCovers(list: string) {
  return useQuery({ queryKey: ["lesson-covers", list], queryFn: () => api.lessonCovers(list), staleTime: Infinity });
}

export function useLesson(id: string) {
  return useQuery({ queryKey: ["lesson", id], queryFn: () => api.lesson(id), staleTime: Infinity });
}

export function useLessonTask(id: string) {
  return useQuery({ queryKey: ["lesson-task", id], queryFn: () => api.lessonTask(id), staleTime: Infinity });
}

export function useBlueprint(id: string) {
  return useQuery({ queryKey: ["blueprint", id], queryFn: () => api.blueprint(id), staleTime: Infinity });
}

export function useLearning() {
  return useQuery({ queryKey: queryKeys.learning, queryFn: api.learning });
}

export function useGlossary() {
  return useQuery({ queryKey: ["glossary"], queryFn: api.glossary, staleTime: Infinity });
}

export function useNumbers() {
  return useQuery({ queryKey: ["numbers"], queryFn: api.numbers, staleTime: Infinity });
}

/** Every estimation drill (content: never changes while the app runs). */
export function useDrills() {
  return useQuery({ queryKey: ["drills"], queryFn: () => api.drills(), staleTime: Infinity });
}

export function useQuiz(page: string) {
  return useQuery({ queryKey: queryKeys.quiz(page), queryFn: () => api.quiz(page), staleTime: Infinity });
}

/** Today's due questions (the local date is read when the query runs). */
export function useReviewsDue() {
  return useQuery({ queryKey: queryKeys.reviewsDue, queryFn: () => api.reviewsDue(localDay()) });
}

/** F1: the re-solve queue (ADR 0027). */
/** F3: today's kata (local date), with what is done. */
export function useDailyKata() {
  // Asked again each time a page shows it: a part can turn done anywhere, and the call is local.
  return useQuery({ queryKey: queryKeys.daily, queryFn: () => api.dailyKata(localDay()), refetchOnMount: "always" });
}

/** F3: ask for today's kata again after a submission or an estimate, even with no page showing it:
 * Rust keeps a kata that turned done, for the streak. */
export function refreshDaily(qc: QueryClient): void {
  qc.fetchQuery({ queryKey: queryKeys.daily, queryFn: () => api.dailyKata(localDay()), staleTime: 0 }).catch(() => undefined);
}

export function useResolveQueue() {
  return useQuery({ queryKey: queryKeys.resolveQueue, queryFn: () => api.resolveQueue(localDay()) });
}

export function usePaths() {
  return useQuery({ queryKey: queryKeys.paths, queryFn: api.learningPaths });
}

/** A drill's "Which one?": its story, its design and what can be picked. */
export function useFlawWhich(id: string) {
  return useQuery({ queryKey: queryKeys.flawWhich(id), queryFn: () => api.flawWhich(id) });
}
export function useFlaws() {
  return useQuery({ queryKey: queryKeys.flaws, queryFn: api.listFlaws });
}

export function useOutages() {
  return useQuery({ queryKey: queryKeys.outages, queryFn: api.listOutages });
}

export function useOutageStory(id: string) {
  return useQuery({ queryKey: queryKeys.outageStory(id), queryFn: () => api.outageStory(id) });
}

export function useEstimateStatuses() {
  return useQuery({ queryKey: queryKeys.estimateStatuses, queryFn: api.estimateStatuses });
}

export function usePatterns() {
  return useQuery({ queryKey: ["patterns"], queryFn: api.listPatterns });
}

export function usePattern(id: string) {
  return useQuery({ queryKey: ["patterns", id], queryFn: () => api.pattern(id) });
}

export function useConcept(kind: ComponentKind) {
  return useQuery({ queryKey: ["concept", kind], queryFn: () => api.concept(kind), staleTime: Infinity });
}

export function useSamples() {
  return useQuery({ queryKey: queryKeys.samples, queryFn: api.listSamples, staleTime: Infinity });
}

export function useSample(id: string) {
  return useQuery({ queryKey: queryKeys.sample(id), queryFn: () => api.sample(id), staleTime: Infinity });
}

export function useProgress() {
  return useQuery({ queryKey: queryKeys.progress, queryFn: () => api.progress(localDay()) });
}

/** U4/U5: the ids of the lessons played to their last step. */
export function useWatched() {
  return useQuery({ queryKey: queryKeys.watched, queryFn: api.watchedSamples });
}

/** U1: Progress → History (refetched whenever the tab opens). */
export function useHistory() {
  return useQuery({ queryKey: queryKeys.history, queryFn: api.history, staleTime: 0 });
}

export function useRecentFiles() {
  return useQuery({ queryKey: queryKeys.recentFiles, queryFn: api.recentFiles });
}

/** N5: the problem editor's drafts (newest first). */
export function useDrafts() {
  return useQuery({ queryKey: queryKeys.drafts, queryFn: api.authorList });
}

/** N5: one draft, as saved. */
export function useDraft(id: string) {
  return useQuery({ queryKey: queryKeys.draft(id), queryFn: () => api.authorGet(id) });
}

/** N6: a role's assignments (newest first). */
export function useAssignments(role: "student" | "teacher") {
  return useQuery({ queryKey: queryKeys.assignments(role), queryFn: () => api.classAssignments(role) });
}

/** N6: the teacher's results table for an assignment. */
export function useClassResults(id: string) {
  return useQuery({ queryKey: queryKeys.classResults(id), queryFn: () => api.classResults(id) });
}

/** N7: the game-day drills with the player's best scores. */
export function useGameDays() {
  return useQuery({ queryKey: queryKeys.gameDays, queryFn: api.gameDays });
}

/** N7: one drill's briefing (never its hidden failures). */
export function useGameDay(id: string) {
  return useQuery({ queryKey: queryKeys.gameDay(id), queryFn: () => api.gameDay(id) });
}

/** N7: a drill's finished plays, newest first. */
export function useGameDayResults(id: string) {
  return useQuery({ queryKey: queryKeys.gameDayResults(id), queryFn: () => api.gameDayResults(id) });
}

/** N8: the story's chapters and their state (null when the content has none). */
export function useStory() {
  return useQuery({ queryKey: queryKeys.story, queryFn: api.story });
}

/** A9: Settings › AI (never the key: only whether one is stored). */
export function useAiConfig() {
  return useQuery({ queryKey: queryKeys.aiConfig, queryFn: api.aiConfig });
}

/** A9: tokens spent per provider and model. */
export function useAiUsage() {
  return useQuery({ queryKey: queryKeys.aiUsage, queryFn: api.aiUsage, staleTime: 0 });
}
