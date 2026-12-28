// Routes: code-based TanStack Router with hash history, so a reload under Tauri's asset
// protocol always lands on index.html. The Sandbox (React Flow) loads lazily.
import { validWhat } from "@/print/printing";
import type { PrintSearch } from "@/print/PrintPage";
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  type RouterHistory,
} from "@tanstack/react-router";
import { Shell } from "@/app/Shell";
import { Home } from "@/pages/Home";
import { Broken, NotFound } from "@/pages/Lost";
import { Progress, validProgressSearch } from "@/pages/ProgressPage";
import type { TaskKind } from "@/bindings";
import { ProblemsPage, validProblemsSearch } from "@/pages/Problems";
import { Settings, validSettingsSearch } from "@/pages/Settings";
import { validSamplesSearch } from "@/tour/samplesSearch";

const rootRoute = createRootRoute({ component: Shell });

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: "/", component: Home }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/learn",
    component: lazyRouteComponent(() => import("@/learn/LearnPage"), "LearnPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/learn/$id",
    component: lazyRouteComponent(() => import("@/lessons/LessonPage"), "LessonPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/learn/module/$id",
    component: lazyRouteComponent(() => import("@/lessons/ModulePage"), "ModulePage"),
  }),
  // Practice of the lessons: `?kind=fix|weak|finish|check`, and one task.
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/practice",
    validateSearch: (s: Record<string, unknown>): { kind?: TaskKind } => (["fix", "weak", "finish", "check"].includes(s.kind as string) ? { kind: s.kind as TaskKind } : {}),
    component: lazyRouteComponent(() => import("@/practice/PracticePage"), "PracticePage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/practice/$id",
    component: lazyRouteComponent(() => import("@/practice/TaskPage"), "TaskPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/grow",
    component: lazyRouteComponent(() => import("@/grow/GrowPage"), "GrowPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/grow/$id",
    component: lazyRouteComponent(() => import("@/grow/SystemPage"), "SystemPage"),
  }),
  // U6: `?tags=a,b` filters by topic.
  createRoute({ getParentRoute: () => rootRoute, path: "/problems", validateSearch: validProblemsSearch, component: ProblemsPage }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/problems/$id",
    // F1: `?start=fresh` opens an empty canvas, `?start=mine` a twist with your best design.
    validateSearch: (s: Record<string, unknown>): { start?: "fresh" | "mine" } =>
      s.start === "fresh" || s.start === "mine" ? { start: s.start } : {},
    component: lazyRouteComponent(() => import("@/solve/ProblemPage"), "ProblemPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/sandbox",
    component: lazyRouteComponent(() => import("@/solve/SandboxPage"), "SandboxPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/guide",
    component: lazyRouteComponent(() => import("@/guide/GuideIndex"), "GuideIndex"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/guide/parts-at-work",
    component: lazyRouteComponent(() => import("@/guide/PartsAtWork"), "PartsAtWork"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/guide/$kind",
    // `?section=sim` opens the entry at "In the simulator" (the Inspector's Learn more).
    validateSearch: (s: Record<string, unknown>): { section?: "sim" } => (s.section === "sim" ? { section: "sim" } : {}),
    component: lazyRouteComponent(() => import("@/guide/GuideEntryPage"), "GuideEntryPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/decide/$id",
    component: lazyRouteComponent(() => import("@/guide/Decide"), "DecidePage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/glossary",
    // `?term=<id>`: a glossary link from content prose lands on that term.
    validateSearch: (s: Record<string, unknown>): { term?: string } =>
      typeof s.term === "string" && /^[a-z0-9-]{1,64}$/.test(s.term) ? { term: s.term } : {},
    component: lazyRouteComponent(() => import("@/guide/Decide"), "GlossaryPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/numbers",
    component: lazyRouteComponent(() => import("@/practice/NumbersPage"), "NumbersPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/author",
    component: lazyRouteComponent(() => import("@/author/AuthorPage"), "AuthorPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/author/$id",
    component: lazyRouteComponent(() => import("@/author/AuthorEditor"), "AuthorEditor"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/classroom",
    component: lazyRouteComponent(() => import("@/classroom/ClassroomPage"), "ClassroomPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/gameday",
    component: lazyRouteComponent(() => import("@/gameday/GameDay"), "GameDaysPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/gameday/$id",
    component: lazyRouteComponent(() => import("@/gameday/GameDay"), "DrillPlayer"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/story",
    component: lazyRouteComponent(() => import("@/story/Story"), "StoryPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/review",
    component: lazyRouteComponent(() => import("@/practice/ReviewPage"), "ReviewPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/paths",
    component: lazyRouteComponent(() => import("@/practice/PathsPage"), "PathsPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/flaws",
    component: lazyRouteComponent(() => import("@/practice/FlawsPage"), "FlawsPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/flaws/$id",
    component: lazyRouteComponent(() => import("@/practice/FlawPage"), "FlawPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/replays",
    component: lazyRouteComponent(() => import("@/practice/ReplaysPage"), "ReplaysPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/replays/$id",
    component: lazyRouteComponent(() => import("@/practice/ReplaysPage"), "ReplayPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/interview/$id",
    component: lazyRouteComponent(() => import("@/interview/InterviewPage"), "InterviewPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/interview/$id/ai",
    validateSearch: (s: Record<string, unknown>): { session?: number } => {
      const n = Number(s.session);
      return Number.isInteger(n) && n > 0 ? { session: n } : {};
    },
    component: lazyRouteComponent(() => import("@/interview/AiInterviewPage"), "AiInterviewPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/daily",
    component: lazyRouteComponent(() => import("@/practice/DailyPage"), "DailyPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/estimate",
    validateSearch: (s: Record<string, unknown>): { problem?: string } =>
      typeof s.problem === "string" && /^[a-z0-9-]{1,64}$/.test(s.problem) ? { problem: s.problem } : {},
    component: lazyRouteComponent(() => import("@/practice/EstimatePage"), "EstimatePage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/patterns",
    component: lazyRouteComponent(() => import("@/guide/Patterns"), "PatternsIndex"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/patterns/$id",
    component: lazyRouteComponent(() => import("@/guide/Patterns"), "PatternPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/samples",
    // U5: `?path=<learning path>&q=<search>&unwatched=1`.
    validateSearch: (s: Record<string, unknown>) => validSamplesSearch(s),
    component: lazyRouteComponent(() => import("@/tour/SamplesPage"), "SamplesPage"),
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/samples/$id",
    component: lazyRouteComponent(() => import("@/tour/SamplePage"), "SamplePage"),
  }),
  // The print layout (M7b.3): no app chrome; validated search only.
  createRoute({
    getParentRoute: () => rootRoute,
    path: "/print",
    validateSearch: (s: Record<string, unknown>): PrintSearch => ({
      what: validWhat(s.what) ? s.what : "guide",
      ...(typeof s.pdf === "number" && Number.isInteger(s.pdf) && s.pdf > 0 ? { pdf: s.pdf } : {}),
      ...(s.html === 1 ? { html: 1 as const } : {}),
      ...(typeof s.back === "string" && s.back.startsWith("/") && s.back.length < 512 ? { back: s.back } : {}),
      ...(typeof s.name === "string" ? { name: s.name.slice(0, 120) } : {}),
    }),
    component: lazyRouteComponent(() => import("@/print/PrintRoute"), "PrintRoute"),
  }),
  // U1: `?tab=badges|history` opens that tab.
  createRoute({ getParentRoute: () => rootRoute, path: "/progress", validateSearch: validProgressSearch, component: Progress }),
  // U3: `?section=<id>` opens that section.
  createRoute({ getParentRoute: () => rootRoute, path: "/settings", validateSearch: validSettingsSearch, component: Settings }),
  // Development builds only: the living diagram on its own, and the speed check. A build made
  // with VITE_PERF=1 has them too, to measure the optimised bundle; releases never do.
  ...(import.meta.env.DEV || import.meta.env.VITE_PERF === "1"
    ? [
        createRoute({
          getParentRoute: () => rootRoute,
          path: "/dev/perf",
          component: lazyRouteComponent(() => import("@/pages/DevPerf"), "DevPerf"),
        }),
        createRoute({
          getParentRoute: () => rootRoute,
          path: "/dev/flow",
          component: lazyRouteComponent(() => import("@/pages/DevFlow"), "DevFlow"),
        }),
      ]
    : []),
]);

export function createAppRouter(history: RouterHistory = createHashHistory()) {
  return createRouter({ routeTree, history, defaultPreload: "intent", defaultNotFoundComponent: NotFound, defaultErrorComponent: Broken });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
