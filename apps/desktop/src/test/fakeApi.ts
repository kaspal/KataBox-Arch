// An in-memory backend with the same shape as `api`, for UI tests. The registry is the
// fixture Rust exports (`src/test/fixtures/registry.json`), so tests see the real data.
import { vi } from "vitest";
import type { AskList, Strict, ReviewAnswer, FlawOff, FlawSummary, FlawWhich, OutageSummary, PackInfo, PackPreview, PathView, AppError, ComposeImport, Design, JsonValue, LessonDraft, StepRun, InterviewAnswer, InterviewAsk, InterviewRubric, Badge, History, HistoryItem, AboutInfo, BackupStatus, ImportPreview, ImportResult, TransferCounts, OpenedDesign, ProblemBrief, RecentEntry, Registry, RunControl, SubmissionSummary, SubmitResult, TradeOff, ProblemPreview, NumberCard , DesignDoc, ProblemDraft, VerifyReport, Assignment, AssignmentDraft, AssignmentView, ClassResults, HandInImport, DrillAction, DrillBriefing, DrillResultRow, DrillRun, StoryView, ResolveQueue, RequestSequence, SequenceSource, DailyKata, AppLink, QuietCheck, LearnKind, LearnMark } from "@/bindings";
import { emptyDraft } from "@/test/fakeAuthor";
import { FAKE_BRIEF, FAKE_REFERENCE, fakeJudgement } from "@/test/fakeProblems";
import { fakeFrames } from "@/test/fakeFrames";
import { FAKE_SAMPLE, FAKE_SAMPLE_SUMMARY, ONE } from "@/test/fakeSamples";
import { FAKE_DRILLS, FAKE_QUIZ, FAKE_FLOW, FAKE_GUIDE, FAKE_NUMBERS, FAKE_PATTERN, FAKE_TEMPLATE, FAKE_TERMS } from "@/test/fakeGuide";
import { FAKE_INDEX, fakeBlueprint, fakeCovers, fakeLesson, fakeTask } from "@/test/fakeLessons";
import type { Api, FramesRequest, RunOptions } from "@/lib/api";
import fixture from "@/test/fixtures/registry.json";
import { createFakeAi, type FakeAiOptions } from "@/test/fakeAi";

export const REGISTRY = fixture.registry as unknown as Registry;

const UI_SETTINGS = ["theme", "ui_lang", "ui.contrast", "ui.motion", "sandbox.layout", "canvas.snap", "tour.offered", "paths.active", "packs.recommend", "dev.lessonRecorder", "sandbox.duration"];

const err = (code: AppError["code"], message: string = code): AppError => ({ code, message });

/** F3: a kata with nothing done yet: a problem, a twist and the first fake drill. */
export const FAKE_DAILY: DailyKata = {
  day: "2026-12-05",
  problem: { id: "url-shortener", number: 1, title: "URL Shortener", title_es: "Acortador de URLs", title_pt: null, base_title: null, base_title_es: null, base_title_pt: null, difficulty: "easy", done: false },
  twist: { id: "pastebin~viral", number: 2, title: "Ten times the traffic", title_es: "Diez veces el tráfico", title_pt: null, base_title: "Pastebin", base_title_es: "Pastebin", base_title_pt: null, difficulty: "easy", done: false },
  drill: { drill: FAKE_DRILLS[0]!, problem_title: "URL Shortener", problem_title_es: "Acortador de URLs", problem_title_pt: null, done: false },
  done: false,
  streak: 0,
  days_done: 0,
  seconds: null,
  best_seconds: null,
};

export type FakeOptions = {
  /** F6: the link the app started with. */
  launchLink?: AppLink | null;
  settings?: Record<string, JsonValue>;
  /** Quiz questions already due for review (ids). */
  due?: string[];
  /** Files "on disk", by path. */
  files?: Record<string, Design>;
  recent?: RecentEntry[];
  /** What the Open dialog picks (null = cancelled). */
  openPick?: string | null;
  /** What the docker-compose import returns (null = cancelled). */
  composeImport?: ComposeImport | null;
  /** What the PDF Save dialog returns (a token; null = cancelled), and what printing does. */
  pdfToken?: number | null;
  pdfError?: AppError;
  /** What the Save As dialog picks (null = cancelled). */
  savePick?: string | null;
  devData?: boolean;
  /** I5: KataBox isn't installed (opening a link fails). */
  kataboxMissing?: boolean;
  /** U4/U5: lessons played to the end. */
  watched?: string[];
  /** Lessons, practice and systems opened before. */
  learning?: LearnMark[];
  /** N2: today's numbers flashcards. */
  numbersDeck?: NumberCard[];
  /** N5: drafts in the problem editor. */
  drafts?: ProblemDraft[];
  /** N8: the story (absent: the content has none). */
  story?: StoryView;
  /** N6: classroom assignments by role. */
  assignments?: { student?: Assignment[]; teacher?: Assignment[] };
  /** U3: the user cancels the file or folder dialog. */
  dialogCancelled?: boolean;
  /** U3: Import fails with this error code. */
  importError?: AppError["code"];
  /** U1: lessons and interviews in History. */
  history?: { lessons?: HistoryItem[]; interviews?: HistoryItem[] };
  /** Make startRun fail with this error code. */
  runError?: AppError["code"];
  /** What submitting a design to the fake problem returns. */
  verdict?: SubmitResult["judgement"]["verdict"];
  /** What the pack dialog picks: a pack that passes, one that fails its checks, or nothing. */
  pack?: "ok" | "refused" | null;
  /** ADR 0041: what a reviewer would ask (absent: nothing). */
  asks?: AskList;
  /** ADR 0041: what strict mode finds. */
  strict?: Strict;
  /** F1: the re-solve queue (absent: nothing solved yet). */
  resolve?: ResolveQueue;
  /** F3: today's kata (default FAKE_DAILY). */
  daily?: DailyKata;
  /** A9: the AI review (off by default). */
  ai?: FakeAiOptions;
};

export const FAKE_PACK_PREVIEW: PackPreview = {
  token: 7,
  id: "drills",
  name: "Drills",
  author: "Ana",
  version: "1.0.0",
  licence: "CC-BY-SA-4.0",
  sha256: "c0ffee".padEnd(64, "0"),
  problems: [{ id: "drills--demo", title_en: "Demo drill", title_es: "Ejercicio demo", difficulty: "easy" }],
  change: { kind: "new" },
};

export const FAKE_ASSIGNMENT: Assignment = {
  format: "katabox-arch-assignment",
  version: 1,
  id: "caching-week-1",
  title: "Caching week",
  note: "Read the brief twice.",
  due: "2026-12-07",
  problems: [FAKE_BRIEF.summary.id, "drills--missing"],
  lessons: [],
};

export const FAKE_DRILL: DrillBriefing = {
  id: "bad-deploy",
  number: 1,
  title: "Something just shipped",
  title_es: "Algo se acaba de desplegar",
  title_pt: null,
  brief: "You're on call for checkout.",
  brief_es: "Estás de guardia para el pago.",
  brief_pt: null,
  runbook: "1. Look at the errors.",
  runbook_es: "1. Mira los errores.",
  runbook_pt: null,
  duration_s: 60,
  alerts: [{ id: "errors", name: "Error rate above 5%", name_es: "Tasa de errores por encima del 5 %", metric: "error_rate", above: 0.05, for_s: 2 }],
  mitigations: [
    { id: "rollback", name: "Roll back the last release", name_es: "Revertir la última versión", do: "end", incident: 0, delay_s: 5 },
    { id: "scale-app", name: "Double the App Servers", name_es: "Duplicar los App Servers", do: "scale", kind: "app", x: 2, delay_s: 30 },
  ],
  design: FAKE_REFERENCE,
  next_seed: 1,
};

/** The fake drill's run: errors of 30% from 20 s, ending 5 s after a rollback. */
/** The drill "One front door": its answer is `lb`. */
const three = (en: string) => ({ en, es: `${en} (es)`, pt: `${en} (pt)` });
export const FAKE_WHICH: FlawWhich = {
  title: { en: "One front door", es: "Una sola puerta de entrada", pt: "Uma única porta de entrada" },
  headline: three("A booking site learned its lesson"),
  story: three("One part still can."),
  tip: three("Follow one request from the left."),
  design: {
    schema_version: 4,
    id: "flaw",
    name: "Booking site",
    problem_id: "flaw--one-front-door",
    nodes: [
      { id: "client", kind: "client", flavour: "web", label: "Guests", position: { x: 0, y: 0 }, props: {}, group_id: null },
      { id: "lb", kind: "lb", flavour: "nginx", label: "", position: { x: 0, y: 170 }, props: {}, group_id: null },
      { id: "app-1", kind: "app", flavour: "go", label: "Server 1", position: { x: 0, y: 340 }, props: {}, group_id: null },
      { id: "app-2", kind: "app", flavour: "go", label: "Server 2", position: { x: 260, y: 340 }, props: {}, group_id: null },
    ],
    edges: [
      { id: "e0", from: "client", to: "lb", protocol: "http" },
      { id: "e1", from: "lb", to: "app-1", protocol: "http" },
      { id: "e2", from: "lb", to: "app-2", protocol: "http" },
    ],
    groups: [],
    notes: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  },
  parts: [
    { ids: ["lb"], name: three("Load balancer") },
    { ids: ["app-1", "app-2"], name: three("Server 1 or 2") },
  ],
  calm_failed: 0,
  busiest: 0.106,
  cost: 825,
  at_s: 20,
};

export function fakeDrillRun(seed: number, actions: DrillAction[]): DrillRun {
  const rollback = actions.find((a) => a.mitigation === "rollback");
  const end = rollback ? rollback.at_s + 5 : Infinity;
  const series = Array.from({ length: 60 }, (_, t) => ({ t, requests: 100, errors: t >= 20 && t < end ? 30 : 0, p95_ms: 40, busy: [["app", 0.4]] as [string, number][], down: [] as string[] })) as DrillRun["series"];
  const first = actions.length ? Math.min(...actions.map((a) => a.at_s)) : null;
  const recovered = rollback ? end - 20 : null;
  return {
    seed,
    duration_s: 60,
    series,
    alerts: [{ id: "errors", at_s: 21 }],
    score: { onset_s: 20, notice_s: first != null ? first - 20 : null, mitigate_s: recovered, error_share: rollback ? 0.1 : 0.3, cost_month: 700, points: rollback ? 90 : 10 },
  };
}

const FAKE_HINTS = { en: ["Look at the reads.", "Cache them.", "Redis in front of the database."], es: ["Mira las lecturas.", "Cachéalas.", "Redis delante de la base de datos."] };

export function createFakeApi(opts: FakeOptions = {}) {
  const settings = new Map(Object.entries(opts.settings ?? {}));
  const classes: Record<"student" | "teacher", Assignment[]> = { student: [...(opts.assignments?.student ?? [])], teacher: [...(opts.assignments?.teacher ?? [])] };
  const handins: ClassResults["rows"] = [];
  const view = (a: Assignment): AssignmentView => ({
    assignment: a,
    items: a.problems.map((id) => ({ problem_id: id, title: id === FAKE_BRIEF.summary.id ? FAKE_BRIEF.summary.title_en : null, title_es: id === FAKE_BRIEF.summary.id ? FAKE_BRIEF.summary.title_es : null, status: "new", best_score: 0 })),
    added_at: 1,
    handins: handins.length,
  });
  const drillPlays: DrillResultRow[] = [];
  const drafts = new Map((opts.drafts ?? []).map((d) => [d.id, d] as const));
  const files = new Map(Object.entries(opts.files ?? {}).map(([p, d]) => [p, structuredClone(d)]));
  let recent: RecentEntry[] = opts.recent ?? [];
  const known = new Set<string>();
  let dirty = false;
  let title = "";
  let closeListener: (() => void) | null = null;
  let linkListener: ((link: AppLink) => void) | null = null;
  let runs = 0;
  let frameSink: ((f: ArrayBuffer) => void) | null = null;
  let runControls: RunControl[] = [];
  let backup: BackupStatus = { folder: null, every_days: 7, keep: 5, last: null, next_due: null, error: null };
  let problemState: { status: string | null; best_score: number | null; best_cost: number | null } = { status: null, best_score: null, best_cost: null };
  let hints = 0;
  let draft: Design | null = null;
  let submissionsCount = 0;
  const submitted: SubmissionSummary[] = [];
  const read = new Set<string>();
  const marks: LearnMark[] = structuredClone(opts.learning ?? []);
  const estimates = new Map<string, { tries: number; done: boolean }>();
  const due = new Set<string>(opts.due ?? []);
  let packs: PackInfo[] = [];

  const touch = (path: string, name: string) => {
    recent = [{ path, name, opened_at: 1_700_000_000_000 + recent.length, exists: true }, ...recent.filter((r) => r.path !== path)];
    known.add(path);
  };
  const opened = (path: string): OpenedDesign => {
    const d = files.get(path);
    if (!d) throw err("not_found");
    touch(path, d.name);
    return { path, design: structuredClone(d) };
  };

  const api: Api = {
    ...createFakeAi(opts.ai, opts.devData ?? true),
    appInfo: vi.fn(async () => ({ version: "0.1.0", dev_data: opts.devData ?? true })),
    registry: vi.fn(async () => REGISTRY),
    getSetting: vi.fn(async (key: string) => {
      if (!UI_SETTINGS.includes(key)) throw err("setting_not_allowed");
      return settings.get(key) ?? null;
    }),
    setSetting: vi.fn(async (key: string, value: JsonValue) => {
      if (!UI_SETTINGS.includes(key)) throw err("setting_not_allowed");
      settings.set(key, value);
      return null;
    }),
    recentFiles: vi.fn(async () => recent.map((r) => ({ ...r, exists: files.has(r.path) }))),
    forgetRecent: vi.fn(async (path: string) => {
      recent = recent.filter((r) => r.path !== path);
      return null;
    }),
    openDesignDialog: vi.fn(async () => (opts.openPick ? opened(opts.openPick) : null)),
    importComposeDialog: vi.fn(async () => opts.composeImport ?? null),
    pickPdfPath: vi.fn(async () => (opts.pdfToken === undefined ? 7 : opts.pdfToken)),
    printPdf: vi.fn(async () => {
      if (opts.pdfError) throw opts.pdfError;
      return "C:/out/guide.pdf";
    }),
    runFrames: vi.fn(async (req: FramesRequest) =>
      fakeFrames(req.source.type === "submission" ? FAKE_REFERENCE : req.source.design, Math.round(req.seconds * req.fps), req.from_s),
    ),
    openRecent: vi.fn(async (path: string) => {
      if (!recent.some((r) => r.path === path)) throw err("path_not_allowed");
      return opened(path);
    }),
    saveDesign: vi.fn(async (path: string, design: Design) => {
      if (!known.has(path)) throw err("path_not_allowed");
      files.set(path, structuredClone(design));
      touch(path, design.name);
      return path;
    }),
    saveDesignAs: vi.fn(async (design: Design) => {
      if (!opts.savePick) return null;
      const path = opts.savePick.endsWith(".kbarch") ? opts.savePick : `${opts.savePick}.kbarch`;
      files.set(path, structuredClone(design));
      touch(path, design.name);
      return path;
    }),
    validateDesign: vi.fn(async () => []),
    startRun: vi.fn(async (design: Design, run: RunOptions, onFrame: (f: ArrayBuffer) => void) => {
      const { chaos, startS } = run;
      if (opts.runError) throw err(opts.runError);
      runs += 1;
      frameSink = onFrame;
      runControls = [];
      return {
        run_id: runs,
        duration_s: 60,
        sample_factor: 1,
        nodes: design.nodes.map((n) => n.id),
        edges: design.edges.map((e) => e.id),
        request_types: ["read", "write"],
        chaos,
        start_s: startS,
      };
    }),
    controlRun: vi.fn(async (_id: number, control: RunControl) => {
      runControls.push(control);
      return null;
    }),
    runResult: vi.fn(async () => null),
    listProblems: vi.fn(async () => [
      { ...FAKE_BRIEF.summary, ...problemState },
      ...packs
        .filter((p) => !p.removed)
        .map((p) => ({ ...FAKE_BRIEF.summary, id: `${p.id}--demo`, number: 1, title_en: "Demo drill", title_es: "Ejercicio demo", status: null, best_score: null, best_cost: null, pack: p.name })),
    ]),
    problemBrief: vi.fn(async (id: string): Promise<ProblemBrief> => {
      if (id !== FAKE_BRIEF.summary.id) throw err("not_found");
      return {
        ...FAKE_BRIEF,
        summary: { ...FAKE_BRIEF.summary, ...problemState },
        hints_unlocked: hints,
        hints_en: FAKE_HINTS.en.slice(0, hints),
        hints_es: FAKE_HINTS.es.slice(0, hints),
        solved: problemState.status === "solved",
        editorial_en: problemState.status === "solved" ? "## Editorial" : null,
        editorial_es: problemState.status === "solved" ? "## Editorial" : null,
        reference: problemState.status === "solved" ? FAKE_REFERENCE : null,
        reference_point: problemState.status === "solved" ? { cost_usd: 1600, p95_ms: 24.5 } : null,
        draft,
      };
    }),
    unlockHint: vi.fn(async (_id: string, tier: number) => {
      hints = Math.max(hints, tier);
      return null;
    }),
    saveDraft: vi.fn(async (_id: string, d: Design) => {
      draft = structuredClone(d);
      return null;
    }),
    submitChallenge: vi.fn(async (id: string) => fakeJudgement(id, opts.verdict ?? "accepted")),
    submitDesign: vi.fn(async (id: string): Promise<SubmitResult> => {
      const judgement = fakeJudgement(id, opts.verdict ?? "accepted");
      const solved = judgement.verdict === "accepted";
      const first = solved && problemState.status !== "solved";
      problemState = { status: solved || problemState.status === "solved" ? "solved" : "attempted", best_score: Math.max(problemState.best_score ?? 0, judgement.score.total), best_cost: null };
      submitted.unshift({
        id: ++submissionsCount,
        problem_id: id,
        created_at: submissionsCount,
        verdict: judgement.verdict,
        score: judgement.score.total,
        correctness: judgement.score.correctness,
        cost_score: judgement.score.cost,
        latency_score: judgement.score.latency,
        cost_usd: judgement.cost_month,
        p95_ms: judgement.tests[0].p95_ms,
        p99_ms: judgement.tests[0].p99_ms,
        error_rate: judgement.tests[0].error_rate,
      });
      return { submission_id: submissionsCount, judgement, first_solve: first, best_score: problemState.best_score ?? 0 };
    }),
    submissions: vi.fn(async () => [...submitted]),
    // N3: the design document's data, and saving it (the path, as Rust would return).
    designDoc: vi.fn(async (): Promise<DesignDoc> => ({ name: "Design", problem: null, measured_on: "Normal traffic (Sandbox)", measured_on_es: "Tráfico normal (Sandbox)", cards: [], cost_month: 0, tests: [], risks: [], trade_off: null })),
    saveDesignDoc: vi.fn(async (_md: string, _images: unknown[], name: string): Promise<string | null> => (opts.dialogCancelled ? null : `C:\\docs\\${name}`)),
    // N8: story mode (opts.story, else none).
    story: vi.fn(async (): Promise<StoryView | null> => opts.story ?? null),
    // N7: one drill. Its run: errors of 30% from 20 s, stopping 5 s after a rollback.
    gameDays: vi.fn(async () => [{ id: "bad-deploy", number: 1, title: "Something just shipped", title_es: "Algo se acaba de desplegar", title_pt: null, outage: "bad-deploy", plays: drillPlays.length, best: drillPlays.length ? Math.max(...drillPlays.map((r) => r.points)) : null, design: FAKE_DRILL.design }]),
    gameDay: vi.fn(async (id: string): Promise<DrillBriefing> => {
      if (id !== "bad-deploy") throw err("not_found", id);
      return { ...FAKE_DRILL, next_seed: drillPlays.length + 1 };
    }),
    gameDayRun: vi.fn(async (_id: string, seed: number, actions: DrillAction[]) => fakeDrillRun(seed, actions)),
    gameDayFinish: vi.fn(async (id: string, seed: number, actions: DrillAction[]) => {
      const r = fakeDrillRun(seed, actions);
      drillPlays.unshift({ id: drillPlays.length + 1, drill_id: id, seed, actions: JSON.stringify(actions), points: r.score.points, notice_s: r.score.notice_s, mitigate_s: r.score.mitigate_s, error_share: r.score.error_share, cost_month: r.score.cost_month, finished_at: 1_700_000_000_000 });
      return r;
    }),
    gameDayResults: vi.fn(async () => drillPlays),
    // N6: classroom, in memory. Importing an assignment gives FAKE_ASSIGNMENT; importing
    // hand-ins adds one verified and one mismatched student.
    classAssignments: vi.fn(async (role: "student" | "teacher") => classes[role].map(view)),
    classCreate: vi.fn(async (d: AssignmentDraft): Promise<Assignment> => {
      const a: Assignment = { format: "katabox-arch-assignment", version: 1, id: `week-${classes.teacher.length + 1}`, title: d.title, note: d.note, due: d.due, problems: d.problems, lessons: d.lessons };
      classes.teacher.unshift(a);
      return a;
    }),
    classDelete: vi.fn(async (id: string, role: "student" | "teacher"): Promise<null> => {
      classes[role] = classes[role].filter((a) => a.id !== id);
      return null;
    }),
    classSaveAssignment: vi.fn(async (id: string) => (opts.dialogCancelled ? null : `C:\\class\\${id}.kbclass`)),
    classImportAssignment: vi.fn(async (): Promise<AssignmentView | null> => {
      if (opts.dialogCancelled) return null;
      classes.student.unshift(FAKE_ASSIGNMENT);
      return view(FAKE_ASSIGNMENT);
    }),
    classSaveHandin: vi.fn(async (id: string, student: string): Promise<[string, number] | null> => (opts.dialogCancelled ? null : [`C:\\class\\${id} - ${student}.kbhandin`, 1])),
    classImportHandins: vi.fn(async (): Promise<HandInImport[] | null> => {
      if (opts.dialogCancelled) return null;
      const found = { verdict: "accepted", score: 88, p95_ms: 41, error_rate: 0, cost_month: 1320 };
      handins.splice(0, handins.length,
        { student: "Ana", verified: true, written_at: 1, cells: [{ problem_id: FAKE_BRIEF.summary.id, found, matches: true }], solved: 1, total_score: 88 },
        { student: "Bo", verified: false, written_at: 2, cells: [{ problem_id: FAKE_BRIEF.summary.id, found, matches: false }], solved: 1, total_score: 88 },
      );
      return [
        { file: "ana.kbhandin", student: "Ana", verified: true, error: null },
        { file: "bo.kbhandin", student: "Bo", verified: false, error: null },
        { file: "old.kbhandin", student: null, verified: false, error: "newer_file_schema" },
      ];
    }),
    classResults: vi.fn(async (id: string): Promise<ClassResults> => {
      const a = classes.teacher.find((x) => x.id === id);
      if (!a) throw err("not_found", id);
      return { assignment: a, items: view(a).items, rows: handins };
    }),
    // N5: the problem editor, drafts kept in memory.
    authorList: vi.fn(async () => [...drafts.values()].map((d) => ({ id: d.id, title: d.title, title_es: d.title_es, updated_at: d.updated_at ?? 0, has_reference: d.reference !== null, has_naive: d.naive !== null }))),
    authorGet: vi.fn(async (id: string): Promise<ProblemDraft> => {
      const d = drafts.get(id);
      if (!d) throw err("not_found", id);
      return d;
    }),
    authorNew: vi.fn(async (id: string): Promise<ProblemDraft> => {
      if (drafts.has(id)) throw err("invalid_input", id);
      const d = emptyDraft(id);
      drafts.set(id, d);
      return d;
    }),
    authorSave: vi.fn(async (d: ProblemDraft): Promise<ProblemDraft> => {
      const saved = { ...d, updated_at: (d.updated_at ?? 0) + 1 };
      drafts.set(d.id, saved);
      return saved;
    }),
    authorDelete: vi.fn(async (id: string): Promise<null> => {
      drafts.delete(id);
      return null;
    }),
    authorImportDesign: vi.fn(async (id: string, naive: boolean): Promise<ProblemDraft | null> => {
      const d = drafts.get(id);
      if (!d || opts.dialogCancelled) return null;
      const next = naive ? { ...d, naive: FAKE_REFERENCE } : { ...d, reference: FAKE_REFERENCE };
      drafts.set(id, next);
      return next;
    }),
    authorVerify: vi.fn(async (): Promise<VerifyReport> => ({ issues: [], reference: [{ id: "normal", hidden: false, verdict: "accepted", p95_ms: 80, error_rate: 0, cost_month: 1200 }], naive: [], reference_cost: 1200, reference_seeds: 20, naive_seeds: 20, seeds_total: 20, challenge_ratio: null })),
    authorExport: vi.fn(async (_ids: string[], info: { id: string }): Promise<[string, string] | null> => (opts.dialogCancelled ? null : [`C:\\packs\\${info.id}.kbpack`, "ab".repeat(32)])),
    // N2: today's numbers flashcards (opts.numbersDeck, else two new cards).
    numbersDeck: vi.fn(async (): Promise<NumberCard[]> =>
      opts.numbersDeck ?? [
        {
          item: { id: "number:seconds-per-day:1", q: "Roughly how much: Seconds in a day?", q_es: "¿Cuánto, más o menos: Segundos en un día?", q_pt: null, options: ["864", "8,640", "86,400", "864,000"], options_es: ["864", "8640", "86\u202f400", "864\u202f000"], options_pt: [] },
          figure: "seconds-per-day",
          due: true,
          drills: [{ problem_id: "url-shortener", drill_id: "redirect-qps" }],
        },
        {
          item: { id: "number:uuid:1", q: "Roughly how much: A UUID?", q_es: "¿Cuánto, más o menos: Un UUID?", q_pt: null, options: ["16 B", "160 B", "1,600 B", "16,000 B"], options_es: ["16 B", "160 B", "1600 B", "16\u202f000 B"], options_pt: [] },
          figure: "uuid",
          due: false,
          drills: [],
        },
      ],
    ),
    // N1: the cost vs latency chart; the designs' points once solved.
    problemPreview: vi.fn(async (): Promise<ProblemPreview> => ({ design: ONE, own: false })),
    problemLoads: vi.fn(async () => [{ id: "app", util: 64, overloaded: false }]),
    tradeOff: vi.fn(async (id: string): Promise<TradeOff> => ({
      problem_id: id,
      title: FAKE_BRIEF.summary.title_en,
      title_es: FAKE_BRIEF.summary.title_es,
      title_pt: null,
      budget_usd: FAKE_BRIEF.nfr.budget_usd,
      p95_ms: FAKE_BRIEF.nfr.p95_ms,
      p99_ms: null,
      error_rate: 0.01,
      runs: submitted.filter((x) => x.problem_id === id),
      points:
        problemState.status === "solved"
          ? { reference: { cost_usd: 1600, p95_ms: 24.5, p99_ms: 51, error_rate: 0 }, naive: { cost_usd: 700, p95_ms: 2400, p99_ms: 4900, error_rate: 0.12 } }
          : null,
    })),
    listGuide: vi.fn(async () =>
      FAKE_GUIDE.map((e) => ({ kind: e.kind, one_liner: e.one_liner, one_liner_es: e.one_liner_es, read: read.has(e.kind) })),
    ),
    guidePage: vi.fn(async (kind: string) => {
      const entry = FAKE_GUIDE.find((e) => e.kind === kind);
      if (!entry) throw err("not_found");
      return { entry: structuredClone(entry), md_en: "A cache keeps **hot** data in memory.", md_es: "Una caché guarda datos **calientes** en memoria.", read: read.has(kind) };
    }),
    lessonIndex: vi.fn(async () => structuredClone(FAKE_INDEX)),
    lessonCovers: vi.fn(fakeCovers),
    lesson: vi.fn(fakeLesson),
    lessonTask: vi.fn(fakeTask),
    blueprint: vi.fn(fakeBlueprint),
    learning: vi.fn(async (): Promise<LearnMark[]> => structuredClone(marks)),
    markLearning: vi.fn(async (kind: LearnKind, id: string, step: number, done: boolean, right: number | null = null): Promise<LearnMark> => {
      const was = marks.find((m) => m.kind === kind && m.id === id), now = Date.now();
      const m: LearnMark = { kind, id, step, reached: Math.max(step, was?.reached ?? 0), done_at: was?.done_at ?? (done ? now : null), best: right === null ? (was?.best ?? null) : Math.max(right, was?.best ?? 0), updated_at: now };
      marks.splice(0, marks.length, m, ...marks.filter((x) => x !== was));
      return structuredClone(m);
    }),
    decideFlows: vi.fn(async () => [structuredClone(FAKE_FLOW)]),
    glossary: vi.fn(async () => structuredClone(FAKE_TERMS)),
    numbers: vi.fn(async () => structuredClone(FAKE_NUMBERS)),
    drills: vi.fn(async (problemId?: string) => structuredClone(FAKE_DRILLS.filter((d) => !problemId || d.problem_id === problemId))),
    checkEstimate: vi.fn(async (problemId: string, drillId: string, given: number) => {
      const d = FAKE_DRILLS.find((x) => x.problem_id === problemId && x.id === drillId);
      if (!d) throw err("not_found");
      // The fake's answer is the first input over 86,400 (its drills are QPS drills).
      const answer = Object.values(d.inputs)[0]! / 86_400;
      const ratio = given / answer;
      const ok = ratio <= 1.5 && ratio >= 1 / 1.5;
      const closeness = ok ? "close" : ratio > 10 || ratio < 0.1 ? "way_off" : ratio > 1 ? "too_high" : "too_low";
      const key = `${problemId}/${drillId}`;
      const s = estimates.get(key) ?? { tries: 0, done: false };
      estimates.set(key, { tries: s.tries + 1, done: s.done || ok });
      return { ok, closeness, answer, solution: "{daily} ÷ 86,400 = {answer}", solution_es: "{daily} ÷ 86 400 = {answer}", inputs: d.inputs } as const;
    }),
    learningPaths: vi.fn(async (): Promise<PathView[]> => [
      {
        id: "foundations",
        number: 1,
        title: "Foundations",
        title_es: "Fundamentos",
        blurb: "The pieces almost every design uses.",
        blurb_es: "Las piezas que usa casi cualquier diseño.",
        items: [
          { kind: "guide", target: "cache", title: null, title_es: null, done: read.has("cache") },
          { kind: "problem", target: "url-shortener", title: "URL Shortener", title_es: "Acortador de URLs", done: false },
          { kind: "flaw", target: "cache-no-ttl", title: "A cache that never forgets", title_es: "Una caché que nunca olvida", done: false },
        ],
      },
      { id: "async-systems", number: 2, title: "Async systems", title_es: "Sistemas asíncronos", blurb: "Queues.", blurb_es: "Colas.", items: [
          { kind: "guide", target: "queue", title: null, title_es: null, done: false },
          { kind: "sample", target: "hello-traffic", title: "Hello, Traffic", title_es: "Hola, tráfico", done: true },
        ] },
    ]),
    setConceptPlayed: vi.fn(async () => {}),
    setSamplePlayed: vi.fn(async () => {}),
    // A8.3: $100 a month per instance of each card.
    designCosts: vi.fn(async (_id: string, design: Design) =>
      design.nodes.map((n) => ({ id: n.id, kind: n.kind, cost_month: 100 * (typeof n.props.instances === "number" ? n.props.instances : 1) })),
    ),
    badges: vi.fn(async (): Promise<Badge[]> => [
      { id: "track-core-1", group: "track", track: "core", tier: 1, done: 1, needed: 1, earned: true },
      { id: "track-core-2", group: "track", track: "core", tier: 2, done: 1, needed: 30, earned: false },
      { id: "lessons-1", group: "lessons", track: null, tier: 1, done: 0, needed: 1, earned: false },
      { id: "interviews-1", group: "interviews", track: null, tier: 1, done: 1, needed: 1, earned: true },
    ]),
    // U3: Settings → Data and About.
    exportProgress: vi.fn(async (): Promise<TransferCounts | null> =>
      opts.dialogCancelled ? null : { submissions: 2, problems: 1, drafts: 0, hints: 0, runs: 3, days: 1, reads: 4, estimates: 0, quiz: 0, reviews: 0, review_answers: 0, strict: 0, challenges: 0, ai_reviews: 0, ai_interviews: 0, learning: 0, settings: 2 },
    ),
    importPreview: vi.fn(async (): Promise<ImportPreview | null> => {
      if (opts.importError) throw err(opts.importError);
      return opts.dialogCancelled
        ? null
        : { id: 3, counts: { submissions: 2, problems: 1, drafts: 0, hints: 0, runs: 0, days: 1, reads: 0, estimates: 0, quiz: 0, reviews: 0, review_answers: 0, strict: 0, challenges: 0, ai_reviews: 0, ai_interviews: 0, learning: 0, settings: 1 }, conflicts: 1, exported_at: Date.UTC(2026, 10, 28), app_version: "0.2.1" };
    }),
    importApply: vi.fn(async (): Promise<ImportResult> => ({ added: 3, updated: 1, unchanged: 1 })),
    importCancel: vi.fn(async () => null),
    backupStatus: vi.fn(async (): Promise<BackupStatus> => backup),
    setBackupOptions: vi.fn(async (every: number, keep: number): Promise<BackupStatus> => (backup = { ...backup, every_days: every, keep })),
    backupNow: vi.fn(async (): Promise<BackupStatus> => {
      if (!backup.folder) throw err("backup_folder");
      return (backup = { ...backup, last: Date.UTC(2026, 10, 29, 10), next_due: Date.UTC(2026, 11, 6, 10), error: null });
    }),
    chooseBackupFolder: vi.fn(async (): Promise<BackupStatus | null> =>
      opts.dialogCancelled ? null : (backup = { ...backup, folder: "D:/Backups/Arch", next_due: Date.UTC(2026, 10, 29) }),
    ),
    clearBackupFolder: vi.fn(async (): Promise<BackupStatus> => (backup = { ...backup, folder: null, next_due: null })),
    aboutInfo: vi.fn(async (): Promise<AboutInfo> => ({ version: "0.2.1", dev_data: false, problems: 85, lessons: 37, replays: 20, data_folder: "C:/Users/me/AppData/Roaming/katabox-arch" })),
    diagnostics: vi.fn(async () => "KataBox Arch 0.2.1\nOS: windows x86_64\n"),
    thirdPartyNotices: vi.fn(async (): Promise<string | null> => (opts.devData ? null : "serde: MIT OR Apache-2.0")),
    watchedSamples: vi.fn(async (): Promise<string[]> => opts.watched ?? []),
    // U1: Progress → History.
    history: vi.fn(async (): Promise<History> => ({
      runs: problemState.status
        ? [{ id: 7, problem_id: FAKE_BRIEF.summary.id, created_at: Date.UTC(2026, 10, 29, 15), verdict: problemState.status === "solved" ? "accepted" : "slo_breach", score: problemState.status === "solved" ? 92 : 40, correctness: 0, cost_score: 0, latency_score: 0, cost_usd: 0, p95_ms: 0, p99_ms: null, error_rate: null }]
        : [],
      lessons: opts.history?.lessons ?? [],
      interviews: opts.history?.interviews ?? [],
    })),
    openInKatabox: vi.fn(async (): Promise<void> => {
      if (opts.kataboxMissing) throw err("katabox_missing");
    }),
    interviewAnswers: vi.fn(async (): Promise<InterviewAnswer[]> => [
      { ask: "peak_rps", value: 12000, unit: "rps", items: [] },
      { ask: "language", value: null, unit: null, items: [] },
      { ask: "request_types", value: null, unit: null, items: [{ name: "Redirect", name_es: "Redirección", value: 0.95 }] },
    ]),
    interviewDebrief: vi.fn(async (_id: string, _design: Design, asked: InterviewAsk[]): Promise<InterviewRubric> => ({
      total: 70,
      requirements: { points: asked.length * 3, max: 25 },
      slos: { points: 35, max: 35 },
      cost: { points: 10, max: 20 },
      pieces: { points: 10, max: 20 },
      missed: ["budget"],
      off_topic: asked.filter((a) => a === "language"),
      failed_tests: [],
      tests_total: 3,
      cost_month: 1400,
      budget: 1000,
      missing_pieces: ["cache"],
    })),
    quiz: vi.fn(async (page: string) =>
      FAKE_QUIZ.map((q, i) => ({ id: `${page}:${i + 1}`, q: q.q, q_es: q.q_es, options: q.options, options_es: q.options_es, q_pt: null, options_pt: [] })),
    ),
    answerQuiz: vi.fn(async (questionId: string, choice: number) => {
      const [kind, page, n] = questionId.split(":"), own = kind === "lesson" ? (await fakeLesson(page!)).quiz : kind === "check" ? (await fakeTask(page!)).questions : null, l = own?.[Number(n) - 1];
      const q = l ? { answer: l.answer, why: l.why.en, why_es: l.why.es } : FAKE_QUIZ[Number(n) - 1];
      if (!q) throw err("not_found");
      const correct = choice === q.answer;
      if (!correct) due.add(questionId);
      return { correct, answer: q.answer, why: q.why, why_es: q.why_es, why_pt: null, due_on: correct ? null : "2026-11-23" };
    }),
    resolveQueue: vi.fn(async (): Promise<ResolveQueue> => opts.resolve ?? { due: [], upcoming: [], retired: 0 }),
    resolveDesign: vi.fn(async (): Promise<Design | null> => FAKE_REFERENCE),
    dailyKata: vi.fn(async (): Promise<DailyKata> => structuredClone(opts.daily ?? FAKE_DAILY)),
    dailyTime: vi.fn(async () => null),
    openDropped: vi.fn(async (): Promise<Design> => structuredClone(ONE)),
    // F2: one "read" type whose path follows the design's edges in order.
    requestSequence: vi.fn(
      async (source: SequenceSource): Promise<RequestSequence> => ({
        types: [
          {
            id: "read",
            hops: source.design.edges.map((e, i) => ({ from: e.from, to: e.to, is_async: false, net_ms: 0.5 + i, at_ms: i === 0 ? 2.25 : null })),
          },
        ],
      }),
    ),
    reviewsDue: vi.fn(async () =>
      [...due].map((id) => {
        const q = FAKE_QUIZ[Number(id.split(":").pop()) - 1]!;
        return { id, q: q.q, q_es: q.q_es, options: q.options, options_es: q.options_es, q_pt: null, options_pt: [] };
      }),
    ),
    listFlaws: vi.fn(async (): Promise<FlawSummary[]> => [
      { id: "cache-no-ttl", number: 1, title: "A cache that never forgets", title_es: "Una caché que nunca olvida", title_pt: null, kinds: ["cache"], which: false, solved: false },
      { id: "single-primary", number: 2, title: "One database, no plan B", title_es: "Una base de datos, sin plan B", title_pt: null, kinds: ["sql"], which: false, solved: true },
      { id: "one-front-door", number: 11, title: "One front door", title_es: "Una sola puerta de entrada", title_pt: "Uma única porta de entrada", kinds: ["lb"], which: true, solved: false },
    ]),
    flawWhich: vi.fn(async (id: string): Promise<FlawWhich> => {
      if (id !== "one-front-door") throw err("not_found");
      return structuredClone(FAKE_WHICH);
    }),
    flawSwitchOff: vi.fn(async (_id: string, part: string): Promise<FlawOff> => {
      const found = part === "lb", said = (en: string) => ({ en, es: `${en} (es)`, pt: `${en} (pt)` });
      return {
        failed: found ? 0.6662 : 0.0087,
        seen: said(found ? "No way in." : "The site keeps going."),
        say: said(found ? "Everyone comes in through this one part." : "The other server takes everyone."),
        found,
        mend: found ? { label: said("Add a second one"), seen: said("Guests come in through the second one."), design: { ...structuredClone(FAKE_WHICH.design), id: "mended" }, failed: 0.0169, cost: 850 } : null,
      };
    }),
    listOutages: vi.fn(async (): Promise<OutageSummary[]> => [
      { id: "retry-storm", number: 2, difficulty: "easy", title: "Retry storm", title_es: "Tormenta de reintentos", summary: "Instant retries triple the load.", summary_es: "Los reintentos inmediatos triplican la carga.", kinds: ["client"], solved: false },
    ]),
    outageStory: vi.fn(async (id: string) => {
      if (id !== "retry-storm") throw err("not_found");
      const sample = structuredClone(FAKE_SAMPLE);
      return {
        summary: { id, number: 2, difficulty: "easy" as const, title: "Retry storm", title_es: "Tormenta de reintentos", summary: "Instant retries triple the load.", summary_es: "Los reintentos inmediatos triplican la carga.", kinds: ["client" as const], solved: false },
        story: "A dependency slowed down and every client retried at once.",
        story_es: "Una dependencia se volvió lenta y todos los clientes reintentaron a la vez.",
        lesson: "Back off with jitter.",
        lesson_es: "Espera con jitter.",
        real_world: [],
        walkthrough: { ...sample, def: { ...sample.def, id, problem: `outage--${id}` } },
      };
    }),
    sharePayload: vi.fn(async (design: Design) => JSON.stringify(design)),
    estimateStatuses: vi.fn(async () =>
      [...estimates].map(([key, s]) => {
        const [problem_id, drill_id] = key.split("/");
        return { problem_id: problem_id!, drill_id: drill_id!, tries: s.tries, done: s.done };
      }),
    ),
    listPatterns: vi.fn(async () => [
      { id: FAKE_PATTERN.id, number: 1, title: FAKE_PATTERN.title, title_es: FAKE_PATTERN.title_es, one_liner: FAKE_PATTERN.one_liner, one_liner_es: FAKE_PATTERN.one_liner_es, kinds: FAKE_PATTERN.kinds, template: structuredClone(FAKE_TEMPLATE), read: read.has(`pattern:${FAKE_PATTERN.id}`) },
    ]),
    pattern: vi.fn(async (id: string) => {
      if (id !== FAKE_PATTERN.id) throw err("not_found");
      return { entry: structuredClone(FAKE_PATTERN), md_en: "Read the **cache** first.", md_es: "Lee primero la **caché**.", template: structuredClone(FAKE_TEMPLATE), read: read.has(`pattern:${id}`) };
    }),
    setPatternRead: vi.fn(async (id: string, r: boolean) => {
      if (r) read.add(`pattern:${id}`);
      else read.delete(`pattern:${id}`);
      return null;
    }),
    concept: vi.fn(async (kind: string) =>
      kind === "cache" ? { ...structuredClone(FAKE_SAMPLE), def: { ...structuredClone(FAKE_SAMPLE.def), id: "cache", problem: null, steps: FAKE_SAMPLE.def.steps.slice(0, 1) } } : null,
    ),
    setGuideRead: vi.fn(async (kind: string, r: boolean) => {
      if (r) read.add(kind);
      else read.delete(kind);
      return null;
    }),
    listSamples: vi.fn(async () => [structuredClone(FAKE_SAMPLE_SUMMARY)]),
    sample: vi.fn(async (id: string) => {
      // A one-step lesson, to move between lessons in tests.
      if (id === "hello-short") {
        const s = structuredClone(FAKE_SAMPLE);
        return { ...s, def: { ...s.def, id, title: "Hello, short", steps: s.def.steps.slice(0, 1) } };
      }
      if (id !== FAKE_SAMPLE.def.id) throw err("not_found");
      return structuredClone(FAKE_SAMPLE);
    }),
    quietCheck: vi.fn(async (): Promise<QuietCheck | null> => null),
    quietStop: vi.fn(async () => null),
    // ADR 0041: nothing to ask unless a test says so.
    reviewAsks: vi.fn(async (_design: Design, _id: string, measure: boolean): Promise<AskList | null> => (opts.asks ? { ...opts.asks, measured: measure, items: opts.asks.items.filter((x) => measure || x.about.about !== "switched_off") } : null)),
    reviewAsksStop: vi.fn(async () => null),
    strictRun: vi.fn(async (_design: Design, _id: string): Promise<Strict | null> => opts.strict ?? null),
    answerAsk: vi.fn(async (_design: Design, _id: string, _key: string, _answer: ReviewAnswer | null) => null),
    // L0 lesson recorder: measures scale with the design's size so tests can tell steps apart.
    lessonMeasure: vi.fn(async (design: Design, run: StepRun) => ({
      p95_ms: 20 + 10 * design.nodes.length + (run.test === "spike" || run.preset === "spike" ? 300 : 0),
      error_rate: 0.0012,
      throughput_rps: 1000,
      cost_month: 420,
      lost: 0,
    })),
    lessonExport: vi.fn(async (draft: LessonDraft) => {
      if (!draft.id) throw err("lesson_invalid");
      const snaps = [...new Set(draft.steps.map((s) => s.snapshot))];
      return { dir: `samples/${draft.id}`, files: [...snaps.map((n) => `samples/${draft.id}/${n}`), `samples/${draft.id}/sample.toml`] };
    }),
    lessonVerify: vi.fn(async (id: string) => ({
      issues: [],
      callouts: [{ step: 1, which: "after", metric: "p95_ms" as const, written: 30, measured: 30.2, ok: true }],
      ...(id === "bad" ? { issues: ["samples/bad/sample.toml: step 1: `title` is empty"] } : {}),
    })),
    lessonLoad: vi.fn(async (id: string) => {
      if (id !== FAKE_SAMPLE.def.id) throw err("lesson_invalid");
      const s = structuredClone(FAKE_SAMPLE);
      return { ...s.def, problem: s.def.problem ?? null, steps: s.def.steps.map((st) => ({ ...st, design: s.snapshots[st.snapshot] })) } as LessonDraft;
    }),
    progress: vi.fn(async () => ({
      easy: { total: 1, attempted: problemState.status === "attempted" ? 1 : 0, solved: problemState.status === "solved" ? 1 : 0 },
      medium: { total: 0, attempted: 0, solved: 0 },
      hard: { total: 0, attempted: 0, solved: 0 },
      streak: problemState.status ? 1 : 0,
      recommended: problemState.status === "solved" ? null : FAKE_BRIEF.summary.id,
      continue_with: problemState.status === "attempted" ? FAKE_BRIEF.summary.id : null,
      challenges_solved: 0,
      challenges_total: 0,
    })),
    findBreakingPoint: vi.fn(async (design: Design) => {
      if (opts.runError) throw err(opts.runError);
      return {
        limit_rps: 31_250,
        multiplier: 31.25,
        base_rps: 1000,
        beyond_ceiling: false,
        first_failure: { node: design.nodes[design.nodes.length - 1]?.id ?? "x", reason: "saturated" as const, at_s: 4, utilisation: 0.97 },
        failing_p95_ms: 480,
        failing_error_rate: 0.02,
        stale_rate: 0.012,
        runs: 14,
      };
    }),
    setWindowTitle: vi.fn(async (t: string) => {
      title = t;
      return null;
    }),
    setDirty: vi.fn(async (d: boolean) => {
      dirty = d;
      return null;
    }),
    confirmClose: vi.fn(async () => null),
    kataboxLinks: vi.fn(async (target: string) =>
      target === "guide:cache" || target === "problem:url-shortener"
        ? [{ kind: "learn" as const, id: "linear/lru-cache", title: "LRU cache", title_es: "Caché LRU" }, { kind: "problem" as const, id: "league-rank", title: "League Rank", title_es: "Clasificación de la liga" }]
        : [],
    ),
    saveExport: vi.fn(async (_f: string, _d: Uint8Array, name: string) => `C:/exports/${name}`),
    mermaidText: vi.fn(async () => "flowchart LR\n"),
    saveMermaid: vi.fn(async (_d: Design, _n: Record<string, string>, name: string) => `C:/exports/${name}`),
    previewPack: vi.fn(async () => {
      if (opts.pack === "refused") throw err("pack_refused", "problems/demo/statement.md: a <script> tag is not allowed in pack text");
      return opts.pack === "ok" ? structuredClone(FAKE_PACK_PREVIEW) : null;
    }),
    applyPack: vi.fn(async (): Promise<PackInfo> => {
      const p = FAKE_PACK_PREVIEW;
      const info = { id: p.id, name: p.name, author: p.author, version: p.version, licence: p.licence, sha256: p.sha256, installed_at: 1, removed: false, problems: 1 };
      packs = [...packs.filter((x) => x.id !== p.id), info];
      return info;
    }),
    cancelPack: vi.fn(async () => null),
    listPacks: vi.fn(async () => structuredClone(packs)),
    uninstallPack: vi.fn(async (id: string) => {
      packs = packs.map((p) => (p.id === id ? { ...p, removed: true, problems: 0 } : p));
      return null;
    }),
    takeLaunchLink: vi.fn(async (): Promise<AppLink | null> => opts.launchLink ?? null),
    onLink: vi.fn(async (cb: (link: AppLink) => void) => {
      linkListener = cb;
      return () => {
        linkListener = null;
      };
    }),
    onCloseRequested: vi.fn(async (cb: () => void) => {
      closeListener = cb;
      return () => {
        closeListener = null;
      };
    }),
  };

  return {
    api,
    files,
    settings,
    get title() {
      return title;
    },
    get dirty() {
      return dirty;
    },
    /** Push a frame to the live run's channel, as Rust would. */
    pushFrame: (frame: ArrayBuffer) => frameSink?.(frame),
    get runs() {
      return runs;
    },
    get runControls() {
      return runControls;
    },
    /** Simulate the user closing the window (Rust held it back). */
    requestClose: () => closeListener?.(),
    /** F6: a link opened while the app runs, as Rust emits it. */
    openLink: (link: AppLink) => linkListener?.(link),
  };
}
