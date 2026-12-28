// The UI's only door to the backend. Wraps the generated tauri-specta commands: unwraps
// `{status, data | error}` and throws the typed AppError. Components use the hooks in
// `queries.ts` (or call `api` for actions); tests mock this module (`test/mockApi.ts`).
import { Channel, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  commands,
  type AppError,
  type AppInfo,
  type Badge,
  type ResolveQueue,
  type DailyKata,
  type AppLink,
  type RequestSequence,
  type SequenceSource,
  type History,
  type CardCost,
  type InterviewAnswer,
  type KataboxKind,
  type InterviewAsk,
  type InterviewRubric,
  type LessonCheck,
  type LessonDraft,
  type LessonExport,
  type StepMeasure,
  type StepRun,
  type BreakingPoint,
  type ChaosEvent,
  type ProblemBrief,
  type AskList,
  type LossReplay,
  type ReviewAnswer,
  type Strict,
  type ProblemSummary,
  type ComponentKind,
  type GuidePage,
  type GuideSummary,
  type DecideFlow,
  type GlossaryTerm,
  type NumberFigure,
  type Drill,
  type EstimateCheck,
  type EstimateStatus,
  type FlawOff,
  type FlawSummary,
  type FlawWhich,
  type OutageStory,
  type OutageSummary,
  type PathView,
  type QuizItem,
  type QuizResult,
  type PatternPage,
  type PatternSummary,
  type Sample,
  type SampleSummary,
  type ProblemTest,
  type Progress,
  type SubmissionSummary,
  type NumberCard,
  type DesignDoc,
  type DocImage,
  type AuthorPack,
  type StoryView,
  type DrillAction,
  type DrillBriefing,
  type DrillResultRow,
  type AiConfig,
  type AiConfigInput,
  type AiConnection,
  type AiFollowupRequest,
  type AiOutcome,
  type AiPreview,
  type AiRequest,
  type AiTurn,
  type AiUsage,
  type AiInterview,
  type AiInterviewSummary,
  type DrillRun,
  type DrillSummary,
  type Assignment,
  type AssignmentDraft,
  type AssignmentView,
  type ClassResults,
  type HandInImport,
  type DraftSummary,
  type ProblemDraft,
  type VerifyReport,
  type ProblemPreview,
  type TradeOff,
  type SubmitResult,
  type Design,
  type DesignIssue,
  type JsonValue,
  type ComposeImport,
  type OpenedDesign,
  type RecentEntry,
  type Registry,
  type Result,
  type RunControl,
  type RunInfo,
  type RunResult,
  type SandboxPreset,
  Judgement,
  KataboxLink,
  PackInfo,
  PackPreview,
  AboutInfo,
  BackupStatus,
  ImportPreview,
  ImportResult,
  TransferCounts,
  QuietCheck,
  QuietLoad,
  Blueprint,
  Cover,
  Lesson,
  LearnKind,
  LearnMark,
  LessonIndex,
  Task,
} from "@/bindings";

/** What an export saves (`ka_app::ExportFormat`). */
export type ExportFormat = "svg" | "png" | "webm" | "gif" | "html";

/** Which run an animated export shows (`ka_app::frames::FramesSource`). */
export type FramesSource =
  | { type: "sandbox"; design: Design; preset: SandboxPreset }
  | { type: "test"; design: Design; problem_id: string; test_id: string }
  | { type: "submission"; submission_id: number; test_id: string };

export type FramesRequest = { source: FramesSource; from_s: number; seconds: number; fps: 15 | 30 };

export async function call<T>(p: Promise<Result<T, AppError>>): Promise<T> {
  const r = await p;
  if (r.status === "error") throw r.error;
  return r.data;
}

/** A frame arrives as an ArrayBuffer (raw IPC body); accept the other shapes defensively. */
function toArrayBuffer(data: unknown): ArrayBuffer {
  if (data instanceof ArrayBuffer) return data;
  if (ArrayBuffer.isView(data)) return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  if (Array.isArray(data)) return Uint8Array.from(data as number[]).buffer;
  throw new Error("unexpected frame payload");
}

/** How to run a design live: a Sandbox preset or a problem's test. */
export type RunOptions = {
  preset: SandboxPreset;
  problem: ProblemTest | null;
  /** The traffic a lesson measured this design with (`caching/full`), instead of the preset. */
  lesson?: string | null;
  /** ADR 0041: the problem's calm test without one part, instead of the preset. */
  loss?: LossReplay | null;
  speed: number;
  chaos: ChaosEvent[];
  startS: number;
  /** A8.5: the Sandbox run's length in seconds (60, 120 or 300); problem tests ignore it. */
  durationS?: number | null;
};

/** The event Rust emits when a close was held back by unsaved changes. */
const CLOSE_REQUESTED = "close-requested";

/** F6: the event Rust emits with a `katabox-arch://` link opened while the app runs. */
const OPEN_LINK = "open-link";

export const api = {
  appInfo: (): Promise<AppInfo> => call(commands.appInfo()),
  registry: (): Promise<Registry> => call(commands.registry()),
  getSetting: (key: string): Promise<JsonValue | null> => call(commands.getSetting(key)),
  setSetting: (key: string, value: JsonValue): Promise<null> => call(commands.setSetting(key, value)),

  recentFiles: (): Promise<RecentEntry[]> => call(commands.recentFiles()),
  forgetRecent: (path: string): Promise<null> => call(commands.forgetRecent(path)),
  openDesignDialog: (): Promise<OpenedDesign | null> => call(commands.openDesignDialog()),
  openRecent: (path: string): Promise<OpenedDesign> => call(commands.openRecent(path)),
  importComposeDialog: (): Promise<ComposeImport | null> => call(commands.importComposeDialog()),
  // Printable Guide (M7b.3): Rust's Save dialog keeps the path behind a one-shot token; the
  // print page then asks Rust to print itself to it. null when cancelled.
  pickPdfPath: (suggestedName: string): Promise<number | null> => call(commands.pickPdfPath(suggestedName)),
  printPdf: (token: number): Promise<string> => call(commands.printPdf(token)),
  saveDesign: (path: string, design: Design): Promise<string> => call(commands.saveDesign(path, design)),
  saveDesignAs: (design: Design, suggestedName: string): Promise<string | null> =>
    call(commands.saveDesignAs(design, suggestedName)),
  validateDesign: (design: Design): Promise<DesignIssue[]> => call(commands.validateDesign(design)),

  /** Start a live Sandbox run; `onFrame` receives each binary frame (`solve/run/frames.ts`). */
  startRun: (design: Design, opts: RunOptions, onFrame: (frame: ArrayBuffer) => void): Promise<RunInfo> => {
    const channel = new Channel<unknown>();
    channel.onmessage = (data) => onFrame(toArrayBuffer(data));
    // The channel serializes to its id; the bindings type that field as a string.
    return call(
      commands.startRun({
        design,
        preset: opts.preset,
        problem: opts.problem,
        lesson: opts.lesson ?? null,
        loss: opts.loss ?? null,
        speed: opts.speed,
        chaos: opts.chaos,
        start_s: opts.startS,
        duration_s: opts.durationS ?? null,
        on_frame: channel as unknown as string,
      }),
    );
  },
  controlRun: (runId: number, control: RunControl): Promise<null> => call(commands.controlRun(runId, control)),
  runResult: (runId: number): Promise<RunResult | null> => call(commands.runResult(runId)),
  /** How much traffic the design holds before it fails (a few seconds of simulation). */
  findBreakingPoint: (design: Design): Promise<BreakingPoint> => call(commands.findBreakingPoint(design)),

  listProblems: (): Promise<ProblemSummary[]> => call(commands.listProblems()),
  /** A problem's brief: hidden tests by name only, hints up to the unlocked tier. */
  problemBrief: (id: string): Promise<ProblemBrief> => call(commands.problemBrief(id)),
  unlockHint: (id: string, tier: number): Promise<null> => call(commands.unlockHint(id, tier)),
  saveDraft: (id: string, design: Design): Promise<null> => call(commands.saveDraft(id, design)),
  /** Judge on every test and record the submission (`localDay`: the user's YYYY-MM-DD). */
  submitDesign: (id: string, design: Design, localDay: string): Promise<SubmitResult> =>
    call(commands.submitDesign(id, design, localDay)),
  /** M8.5: a "same SLO, half the cost" try; opens once the problem is solved. */
  submitChallenge: (id: string, design: Design): Promise<Judgement> => call(commands.submitChallenge(id, design)),
  submissions: (id: string): Promise<SubmissionSummary[]> => call(commands.submissions(id)),
  problemLoads: (id: string): Promise<QuietLoad[]> => call(commands.problemLoads(id)),
  problemPreview: (id: string): Promise<ProblemPreview> => call(commands.problemPreview(id)),
  tradeOff: (id: string): Promise<TradeOff> => call(commands.tradeOff(id)),
  numbersDeck: (today: string): Promise<NumberCard[]> => call(commands.numbersDeck(today)),
  designDoc: (design: Design, problemId: string | null): Promise<DesignDoc> => call(commands.designDoc(design, problemId)),
  saveDesignDoc: (markdown: string, images: DocImage[], suggestedName: string): Promise<string | null> => call(commands.saveDesignDoc(markdown, images, suggestedName)),
  // N5: the problem editor (drafts in the data folder; Verify and Export run ka-pack in Rust).
  authorList: (): Promise<DraftSummary[]> => call(commands.authorList()),
  authorGet: (id: string): Promise<ProblemDraft> => call(commands.authorGet(id)),
  authorNew: (id: string): Promise<ProblemDraft> => call(commands.authorNew(id)),
  authorSave: (draft: ProblemDraft): Promise<ProblemDraft> => call(commands.authorSave(draft)),
  authorDelete: (id: string): Promise<null> => call(commands.authorDelete(id)),
  authorImportDesign: (id: string, naive: boolean): Promise<ProblemDraft | null> => call(commands.authorImportDesign(id, naive)),
  authorVerify: (id: string): Promise<VerifyReport> => call(commands.authorVerify(id)),
  authorExport: (ids: string[], info: AuthorPack): Promise<[string, string] | null> => call(commands.authorExport(ids, info)),
  // N6: classroom mode (assignment and hand-in files; dialogs in Rust).
  classAssignments: (role: "student" | "teacher"): Promise<AssignmentView[]> => call(commands.classAssignments(role)),
  classCreate: (draft: AssignmentDraft): Promise<Assignment> => call(commands.classCreate(draft)),
  classDelete: (id: string, role: "student" | "teacher"): Promise<null> => call(commands.classDelete(id, role)),
  classSaveAssignment: (id: string): Promise<string | null> => call(commands.classSaveAssignment(id)),
  classImportAssignment: (): Promise<AssignmentView | null> => call(commands.classImportAssignment()),
  classSaveHandin: (assignmentId: string, student: string): Promise<[string, number] | null> => call(commands.classSaveHandin(assignmentId, student)),
  classImportHandins: (): Promise<HandInImport[] | null> => call(commands.classImportHandins()),
  classResults: (id: string): Promise<ClassResults> => call(commands.classResults(id)),
  // N7: game days (drills from content.db; runs judged in Rust, finished ones kept).
  gameDays: (): Promise<DrillSummary[]> => call(commands.gameDays()),
  gameDay: (id: string): Promise<DrillBriefing> => call(commands.gameDay(id)),
  gameDayRun: (id: string, seed: number, actions: DrillAction[]): Promise<DrillRun> => call(commands.gameDayRun(id, seed, actions)),
  gameDayFinish: (id: string, seed: number, actions: DrillAction[]): Promise<DrillRun> => call(commands.gameDayFinish(id, seed, actions)),
  gameDayResults: (id: string): Promise<DrillResultRow[]> => call(commands.gameDayResults(id)),
  // N8: story mode (chapters are problems `story--<chapter>`, built in Rust).
  story: (): Promise<StoryView | null> => call(commands.story()),
  progress: (today: string): Promise<Progress> => call(commands.progress(today)),
  /** The Component Guide index: one-liners and read marks, in registry order. */
  listGuide: (): Promise<GuideSummary[]> => call(commands.listGuide()),
  guidePage: (kind: ComponentKind): Promise<GuidePage> => call(commands.guidePage(kind)),
  setGuideRead: (kind: ComponentKind, read: boolean): Promise<null> => call(commands.setGuideRead(kind, read)),
  /** The "Which one do I need?" decision guides, in order. */
  decideFlows: (): Promise<DecideFlow[]> => call(commands.decideFlows()),
  // Lessons and practice (ADR 0040).
  lessonIndex: (): Promise<LessonIndex> => call(commands.lessonIndex()),
  /** The small pictures of a module's lessons, of `modules`, `fix`, `weak`, `finish` or `grow`. */
  lessonCovers: (list: string): Promise<Cover[]> => call(commands.lessonCovers(list)),
  lesson: (id: string): Promise<Lesson> => call(commands.lesson(id)),
  lessonTask: (id: string): Promise<Task> => call(commands.lessonTask(id)),
  blueprint: (id: string): Promise<Blueprint> => call(commands.blueprint(id)),
  /** How far every opened lesson, task and system is, the last one first. */
  learning: (): Promise<LearnMark[]> => call(commands.learning()),
  /** Remember its step (or size), whether it was finished, and the right answers of its questions. */
  markLearning: (kind: LearnKind, id: string, step: number, done: boolean, right: number | null = null): Promise<LearnMark> => call(commands.markLearning(kind, id, step, done, right)),
  glossary: (): Promise<GlossaryTerm[]> => call(commands.glossary()),
  /** The numbers cheat sheet, in sheet order. */
  numbers: (): Promise<NumberFigure[]> => call(commands.numbers()),
  /** Estimation drills (every problem's, or one problem's), without their answers. */
  drills: (problemId?: string): Promise<Drill[]> => call(commands.drills(problemId ?? null)),
  /** Judge an estimate (recorded) and reveal the answer with its worked solution. */
  checkEstimate: (problemId: string, drillId: string, answer: number): Promise<EstimateCheck> =>
    call(commands.checkEstimate(problemId, drillId, answer)),
  estimateStatuses: (): Promise<EstimateStatus[]> => call(commands.estimateStatuses()),
  /** The Find-the-flaw drills (each opens as the problem `flaw--<id>`). */
  flawWhich: (id: string): Promise<FlawWhich> => call(commands.flawWhich(id)),
  /** What happens without one part of a drill's design; with the right one, the repair too. */
  flawSwitchOff: (id: string, part: string): Promise<FlawOff> => call(commands.flawSwitchOff(id, part)),
  listFlaws: (): Promise<FlawSummary[]> => call(commands.listFlaws()),
  /** The outage replays (M10), each marked fixed or not. */
  listOutages: (): Promise<OutageSummary[]> => call(commands.listOutages()),
  /** A replay's story, lesson and walkthrough. */
  outageStory: (id: string): Promise<OutageStory> => call(commands.outageStory(id)),
  /** The learning paths, each item with its progress. */
  learningPaths: (): Promise<PathView[]> => call(commands.learningPaths()),
  /** A page's quiz (`guide:<kind>` / `pattern:<id>`), without answers. */
  quiz: (page: string): Promise<QuizItem[]> => call(commands.quiz(page)),
  /** Answer a question (the option's index); `today` is the local date, YYYY-MM-DD. */
  answerQuiz: (questionId: string, choice: number, today: string): Promise<QuizResult> => call(commands.answerQuiz(questionId, choice, today)),
  /** Today's review questions (at most 10), in review order. */
  reviewsDue: (today: string): Promise<QuizItem[]> => call(commands.reviewsDue(today)),
  // F1: re-solve reminders (ADR 0027).
  resolveQueue: (today: string): Promise<ResolveQueue> => call(commands.resolveQueue(today, new Date().getTimezoneOffset())),
  resolveDesign: (problemId: string): Promise<Design | null> => call(commands.resolveDesign(problemId)),
  // F3 (ADR 0029): today's kata with the UI's time zone (Rust picks it and checks what is done).
  dailyKata: (today: string): Promise<DailyKata> => call(commands.dailyKata(today, new Date().getTimezoneOffset())),
  dailyTime: (today: string, seconds: number): Promise<null> => call(commands.dailyTime(today, seconds)),
  // F4 (ADR 0030): a dropped .kbarch by its name and text; Rust reads it like a file from disk.
  openDropped: (name: string, text: string): Promise<Design> => call(commands.openDropped(name, text)),
  // F2 (ADR 0028): each request type's path in the run the editor would play, with hop latency.
  requestSequence: (source: SequenceSource): Promise<RequestSequence> => call(commands.requestSequence(source)),
  // KataBox practice related to an Arch page (M6.7): `guide:<kind>`, `pattern:<id>`, `problem:<id>`.
  kataboxLinks: (target: string): Promise<KataboxLink[]> => call(commands.kataboxLinks(target)),
  // Mermaid export (M6.6): names are kind, protocol and group names in the user's language.
  mermaidText: (design: Design, names: Record<string, string>): Promise<string> => commands.mermaidText(design, names),
  /** M13: the design as canonical .kbarch JSON for a share link (checked like Save). */
  sharePayload: (design: Design): Promise<string> => call(commands.sharePayload(design)),
  saveMermaid: (design: Design, names: Record<string, string>, suggestedName: string): Promise<string | null> =>
    call(commands.saveMermaid(design, names, suggestedName)),
  // Export (M7.3, M7b.2/3): the bytes the UI rendered go as a raw body, the format and name in
  // headers; Rust opens the Save dialog. null when cancelled. Not a specta command (raw body).
  saveExport: (format: ExportFormat, data: Uint8Array, suggestedName: string): Promise<string | null> =>
    invoke<string | null>("save_export", data, {
      headers: { "ka-format": format, "ka-name": encodeURIComponent(suggestedName) },
    }),
  // Animated export (M7b.2): a run's frames, stepped headless in Rust, as raw bytes
  // (`unpackFrames`). Not a specta command (raw response).
  runFrames: async (request: FramesRequest): Promise<ArrayBuffer> =>
    toArrayBuffer(await invoke<unknown>("run_frames", { request })),
  // Problem packs (M6.4): Rust opens the file dialog; null when cancelled.
  previewPack: (): Promise<PackPreview | null> => call(commands.previewPack()),
  applyPack: (token: number): Promise<PackInfo> => call(commands.applyPack(token)),
  cancelPack: (token: number): Promise<null> => call(commands.cancelPack(token)),
  listPacks: (): Promise<PackInfo[]> => call(commands.listPacks()),
  uninstallPack: (id: string): Promise<null> => call(commands.uninstallPack(id)),
  /** A concept card was played to its end. */
  setConceptPlayed: (kind: ComponentKind): Promise<void> => call(commands.setConceptPlayed(kind)).then(() => undefined),
  /** A lesson played to its last step (learning paths and lesson progress). */
  setSamplePlayed: (id: string): Promise<void> => call(commands.setSamplePlayed(id)).then(() => undefined),
  /** A8.3: each card's monthly cost on the problem's first test (the cost waterfall). */
  designCosts: (id: string, design: Design): Promise<CardCost[]> => call(commands.designCosts(id, design)),
  /** I6: badges, earned from progress (computed in Rust, never stored or sent). */
  badges: (): Promise<Badge[]> => call(commands.badges()),
  /** U1: the newest runs, lessons and interviews (Progress → History). */
  history: (): Promise<History> => call(commands.history()),
  /** U4/U5: the lessons played to their last step. */
  watchedSamples: (): Promise<string[]> => call(commands.watchedSamples()),
  // U3: Settings → Data (dialogs open in Rust; the UI never names a path) and About.
  exportProgress: (): Promise<TransferCounts | null> => call(commands.exportProgress()),
  importPreview: (): Promise<ImportPreview | null> => call(commands.importPreview()),
  importApply: (id: number): Promise<ImportResult> => call(commands.importApply(id)),
  importCancel: (id: number): Promise<null> => call(commands.importCancel(id)),
  backupStatus: (): Promise<BackupStatus> => call(commands.backupStatus()),
  setBackupOptions: (everyDays: number, keep: number): Promise<BackupStatus> => call(commands.setBackupOptions(everyDays, keep)),
  backupNow: (): Promise<BackupStatus> => call(commands.backupNow()),
  chooseBackupFolder: (): Promise<BackupStatus | null> => call(commands.chooseBackupFolder()),
  clearBackupFolder: (): Promise<BackupStatus> => call(commands.clearBackupFolder()),
  aboutInfo: (): Promise<AboutInfo> => call(commands.aboutInfo()),
  diagnostics: (): Promise<string> => call(commands.diagnostics()),
  thirdPartyNotices: (): Promise<string | null> => call(commands.thirdPartyNotices()),
  /** I5: open one of a page's KataBox links in KataBox (`katabox_missing` if it isn't installed). */
  openInKatabox: (target: string, kind: KataboxKind, id: string): Promise<void> =>
    call(commands.openInKatabox(target, kind, id)).then(() => undefined),
  // I3 interview mode: the brief's answers, and the debrief (judged in Rust, not a submission).
  interviewAnswers: (id: string): Promise<InterviewAnswer[]> => call(commands.interviewAnswers(id)),
  interviewDebrief: (id: string, design: Design, asked: InterviewAsk[]): Promise<InterviewRubric> =>
    call(commands.interviewDebrief(id, design, asked)),
  /** The pattern library, in order, each with its template. */
  listPatterns: (): Promise<PatternSummary[]> => call(commands.listPatterns()),
  pattern: (id: string): Promise<PatternPage> => call(commands.pattern(id)),
  setPatternRead: (id: string, read: boolean): Promise<null> => call(commands.setPatternRead(id, read)),
  /** A kind's concept card (null until it has one). */
  concept: (kind: ComponentKind): Promise<Sample | null> => call(commands.concept(kind)),
  /** The sample gallery, in order, each with its first step's design. */
  listSamples: (): Promise<SampleSummary[]> => call(commands.listSamples()),
  /** One sample for the player: steps and design snapshots. */
  sample: (id: string): Promise<Sample> => call(commands.sample(id)),
  // The quiet check while editing (ADR 0039): null when there is nothing to say, or it was stopped.
  quietCheck: (design: Design, problemId: string | null): Promise<QuietCheck | null> => call(commands.quietCheck(design, problemId)),
  quietStop: (): Promise<unknown> => commands.quietStop(),
  /** ADR 0041: what a reviewer would ask about a design. With `measure` its parts are switched off
   * one by one first; null: nothing is asked here, or it was stopped. */
  reviewAsks: (design: Design, problemId: string, measure: boolean): Promise<AskList | null> => call(commands.reviewAsks(design, problemId, measure)),
  reviewAsksStop: (): Promise<unknown> => commands.reviewAsksStop(),
  /** Strict mode: every part lost once, and the ordinary tests; null when it was stopped. */
  strictRun: (design: Design, problemId: string): Promise<Strict | null> => call(commands.strictRun(design, problemId)),
  answerAsk: (design: Design, problemId: string, key: string, answer: ReviewAnswer | null): Promise<null> => call(commands.answerAsk(design, problemId, key, answer)),
  // L0 lesson recorder (debug builds only; release answers `dev_only`).
  lessonMeasure: (design: Design, run: StepRun, problem: string | null): Promise<StepMeasure> =>
    call(commands.lessonMeasure(design, run, problem)),
  lessonExport: (draft: LessonDraft): Promise<LessonExport> => call(commands.lessonExport(draft)),
  lessonVerify: (id: string): Promise<LessonCheck> => call(commands.lessonVerify(id)),
  lessonLoad: (id: string): Promise<LessonDraft> => call(commands.lessonLoad(id)),

  // A9 AI review (ADRs 0033-0035). Nothing connects except aiRun, aiFollowup and testAiConnection, each
  // started by the user. The key goes in through setAiKey and never comes back (only `has_key`).
  aiConfig: (): Promise<AiConfig> => call(commands.aiConfig()),
  setAiConfig: (input: AiConfigInput): Promise<AiConfig> => call(commands.setAiConfig(input)),
  setAiFake: (scenario: string | null): Promise<AiConfig> => call(commands.setAiFake(scenario)),
  setAiKey: (key: string): Promise<AiConfig> => call(commands.setAiKey(key)),
  removeAiKey: (): Promise<AiConfig> => call(commands.removeAiKey()),
  resetAiPreviews: (): Promise<AiConfig> => call(commands.resetAiPreviews()),
  testAiConnection: (): Promise<AiConnection> => call(commands.testAiConnection()),
  aiPreview: (request: AiRequest): Promise<AiPreview> => call(commands.aiPreview(request)),
  aiRun: (request: AiRequest, requestId: number, force: boolean): Promise<AiOutcome> =>
    call(commands.aiRun(request, requestId, force)),
  aiCancel: (requestId: number): Promise<null> => call(commands.aiCancel(requestId)),
  aiLatest: (feature: string, problemId: string | null, design: Design): Promise<AiOutcome | null> =>
    call(commands.aiLatest(feature, problemId, design)),
  aiThread: (responseId: number, question: number): Promise<AiTurn[]> => call(commands.aiThread(responseId, question)),
  aiFollowup: (request: AiFollowupRequest, requestId: number): Promise<AiTurn> => call(commands.aiFollowup(request, requestId)),
  aiUsage: (): Promise<AiUsage[]> => call(commands.aiUsage()),
  clearAiHistory: (): Promise<null> => call(commands.clearAiHistory()),
  // A9.4 the AI interviewer: each turn and the debrief are sent only when the user asks.
  aiInterviewStart: (problemId: string, lang: string): Promise<AiInterview> => call(commands.aiInterviewStart(problemId, lang)),
  aiInterview: (id: number): Promise<AiInterview> => call(commands.aiInterview(id)),
  aiInterviews: (): Promise<AiInterviewSummary[]> => call(commands.aiInterviews()),
  aiInterviewPause: (id: number, paused: boolean): Promise<AiInterview> => call(commands.aiInterviewPause(id, paused)),
  aiInterviewMoveOn: (id: number): Promise<AiInterview> => call(commands.aiInterviewMoveOn(id)),
  aiInterviewTurn: (id: number, answer: string, design: Design, requestId: number): Promise<AiInterview> =>
    call(commands.aiInterviewTurn(id, answer, design, requestId)),
  aiInterviewDebrief: (id: number, submissionId: number, requestId: number): Promise<AiInterview> =>
    call(commands.aiInterviewDebrief(id, submissionId, requestId)),

  setWindowTitle: (title: string): Promise<null> => call(commands.setWindowTitle(title)),
  setDirty: (dirty: boolean): Promise<null> => call(commands.setDirty(dirty)),
  confirmClose: (): Promise<null> => call(commands.confirmClose()),
  /** Calls `cb` when the user tries to close the window with unsaved changes. */
  onCloseRequested: async (cb: () => void): Promise<() => void> => listen(CLOSE_REQUESTED, () => cb()),
  // F6 (ADR 0032): `katabox-arch://` links, read and checked in Rust: the one the app started with, and those
  // opened while it runs.
  takeLaunchLink: (): Promise<AppLink | null> => call(commands.takeLaunchLink()),
  onLink: async (cb: (link: AppLink) => void): Promise<() => void> => listen<AppLink>(OPEN_LINK, (e) => cb(e.payload)),
};

export type Api = typeof api;
