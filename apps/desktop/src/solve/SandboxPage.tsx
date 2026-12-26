// The Sandbox and a problem's editor: the top bar (what the design is, undo, files, the AI's
// explanations, the run controls, Submit on a problem) over three panels: library, canvas,
// inspector.
import { InterviewBar } from "@/interview/InterviewBar";
import { useAiInterview } from "@/interview/aiInterview";
import { AiInterviewPanel } from "@/interview/AiInterviewPanel";
import { AiExplainButton } from "@/ai/AiExplainButton";
import { AiReviewButton } from "@/ai/AiReviewButton";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FileInput, FilePlus2, FolderOpen, Loader2, MoreHorizontal, Redo2, Save, SaveAll, Send, Undo2 } from "lucide-react";
import { useStore } from "zustand";
import { useReportError } from "@/app/dialogs";
import type { Registry } from "@/bindings";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRegistry } from "@/lib/queries";
import { parseLayout, useCanvasViewPref, useLessonRecorder, useRunLength, useSetting, useSnap, type SandboxLayout } from "@/lib/settings";
import { useCanvasView } from "@/solve/view";
import { Canvas } from "@/solve/Canvas";
import { isTyping } from "@/solve/canvas/shared";
import { ExportMenu } from "@/solve/export/ExportMenu";
import { displayName, useFileActions } from "@/solve/files";
import { InspectorPanel } from "@/solve/InspectorPanel";
import { LibraryPanel, LibraryStrip } from "@/solve/LibraryPanel";
import { useProblemMode } from "@/solve/problem/context";
import { ResultsHeader } from "@/solve/problem/ResultsHeader";
import { ResultsPanel } from "@/solve/problem/ResultsPanel";
import { useQuiet, useQuietCheck } from "@/solve/quiet/quietStore";
import { RunControls } from "@/solve/run/RunControls";
import { RunDeck } from "@/solve/run/RunDeck";
import { isActive, simKey, useRun } from "@/solve/run/runStore";
import { startTelemetry } from "@/solve/run/telemetry";
import { redo, toDesign, undo, useDirty, useEditor } from "@/solve/store";

function IconAction({ label, shortcut, onClick, disabled, children }: { label: string; shortcut?: string; onClick?: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button gets no pointer events: the span keeps its tooltip working. */}
        <span tabIndex={disabled ? 0 : -1} className="inline-flex outline-none">
          <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} disabled={disabled}>
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{shortcut ? `${label} (${shortcut})` : label}</TooltipContent>
    </Tooltip>
  );
}

/** On a problem, Submit is the main button; the Sandbox has nothing to submit, and an AI
 * interview has its own Submit, which also asks for the debrief. */
function SubmitButton() {
  const { t } = useTranslation();
  const problem = useProblemMode();
  const interviewed = useAiInterview((s) => s.session !== null && s.problemId === problem?.id);
  if (!problem || interviewed) return null;
  return (
    <>
      {problem.reopen && (
        <Button variant="secondary" onClick={problem.reopen}>
          {t("results.title")}
        </Button>
      )}
    <Button size="lg" onClick={problem.submit} disabled={problem.submitting}>
      {problem.submitting ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <Send aria-hidden className="size-4" />}
      {problem.submitting ? t("sandbox.judging") : t("sandbox.submit")}
    </Button>
    </>
  );
}

/** What the design is: saved or not, how many parts, and what it costs once that is measured. */
function DesignState() {
  const { t, i18n } = useTranslation();
  const name = useEditor((s) => s.doc.name), path = useEditor((s) => s.path), parts = useEditor((s) => s.doc.nodes.length);
  const dirty = useDirty(), onProblem = useProblemMode() !== null;
  const quiet = useQuiet((s) => s.check?.cost_month), live = useRun((s) => (isActive(s.status) || s.status === "finished" ? s.frame?.costMonth : undefined));
  const cost = live ?? quiet;
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-[13px] leading-none text-muted-foreground">
      <span className="truncate" data-testid="file-name">
        {path ? displayName(path, name) : t(onProblem ? "files.draftKept" : "files.notSaved")}
        {dirty && (path || !onProblem) && (
          <span className="ml-1 text-terracotta-ink" role="img" aria-label={t("files.unsavedChanges")} title={t("files.unsavedChanges")}>
            ●
          </span>
        )}
      </span>
      {parts > 0 && (
        <span className="shrink-0" data-testid="design-size">
          · {t("sandbox.parts", { count: parts })}
          {cost !== undefined && `, ${t("sandbox.cost", { cost: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 }).format(cost) })}`}
        </span>
      )}
    </p>
  );
}

function FileMenu() {
  const { t } = useTranslation();
  const files = useFileActions();
  const [snap, setSnap] = useSnap();
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t("sandbox.more")} data-testid="toolbar-more">
              <MoreHorizontal aria-hidden className="size-4" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{t("sandbox.files")}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuItem onSelect={() => void files.newDesign()}>
          <FilePlus2 aria-hidden className="size-4" />
          {t("files.new")}
          <DropdownMenuShortcut>Ctrl+N</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void files.open()}>
          <FolderOpen aria-hidden className="size-4" />
          {t("files.open")}
          <DropdownMenuShortcut>Ctrl+O</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void files.importCompose()}>
          <FileInput aria-hidden className="size-4" />
          {t("compose.import")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void files.save()}>
          <Save aria-hidden className="size-4" />
          {t("files.save")}
          <DropdownMenuShortcut>Ctrl+S</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void files.saveAs()}>
          <SaveAll aria-hidden className="size-4" />
          {t("files.saveAs")}
          <DropdownMenuShortcut>Ctrl+Shift+S</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem checked={snap} onCheckedChange={(v) => setSnap(v === true)} title={t("canvas.snapHint")}>
          {t("canvas.snap")}
        </DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Toolbar() {
  const { t } = useTranslation();
  const files = useFileActions();
  const name = useEditor((s) => s.doc.name);
  const canUndo = useStore(useEditor.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useEditor.temporal, (s) => s.futureStates.length > 0);
  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-4">
      {/* R6: the name keeps at least 220 px, with the save state under it (not beside it). */}
      <div className="flex min-w-[220px] flex-1 flex-col justify-center gap-1.5" data-testid="design-title">
        <h1 className="truncate text-xl leading-tight" title={name} data-testid="design-name">
          {name}
        </h1>
        <DesignState />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center" role="toolbar" aria-label={t("sandbox.toolbar")}>
          <IconAction label={t("edit.undo")} shortcut="Ctrl+Z" onClick={undo} disabled={!canUndo}>
            <Undo2 aria-hidden className="size-4" />
          </IconAction>
          <IconAction label={t("edit.redo")} shortcut="Ctrl+Y" onClick={redo} disabled={!canRedo}>
            <Redo2 aria-hidden className="size-4" />
          </IconAction>
          <IconAction label={t("files.save")} shortcut="Ctrl+S" onClick={() => void files.save()}>
            <Save aria-hidden className="size-4" />
          </IconAction>
          <ExportMenu />
          <FileMenu />
        </div>
        <AiExplainButton />
        <AiReviewButton />
        <RunControls />
        <SubmitButton />
      </div>
    </header>
  );
}

/**
 * Editing the design during a run starts a fresh run of the edited design, with the same
 * seed and traffic (plan ★13); the old metrics stay until the new run's first frame.
 * Opening another design stops the run, and so does leaving the Sandbox.
 */
function useRunFollowsEdits() {
  const report = useReportError();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = useEditor.subscribe((s, prev) => {
      if (s.doc === prev.doc) return;
      const run = useRun.getState();
      if (!isActive(run.status)) return;
      if (s.doc.id !== prev.doc.id) {
        run.stop();
        return;
      }
      if (simKey(toDesign(s)) === run.startedKey) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const r = useRun.getState();
        if (!isActive(r.status)) return;
        const design = toDesign(useEditor.getState());
        if (simKey(design) === r.startedKey) return;
        r.start(design).catch(report);
      }, 300);
    });
    return () => {
      clearTimeout(timer);
      unsub();
      useRun.getState().stop();
    };
  }, [report]);
}

function Workspace({ registry }: { registry: Registry }) {
  const { t } = useTranslation();
  useRunFollowsEdits();
  useQuietCheck();
  useEffect(() => startTelemetry(), []);
  // A8.5: Sandbox runs last as long as Settings says.
  const [runLength] = useRunLength();
  useEffect(() => useRun.getState().setDurationS(Number(runLength)), [runLength]);
  // Only a width the user pulled is kept, and it stays that wide in any window.
  const [layout, setLayout] = useSetting<SandboxLayout>("sandbox.layout", {}, parseLayout, { mirror: true });
  const row = useRef<HTMLDivElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), pulled = useRef(false);
  const saveLayout = useCallback(
    (l: SandboxLayout) => {
      if (!pulled.current) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setLayout({ ...l, [OF]: (row.current?.clientWidth ?? 0) / 100 }), 400);
    },
    [setLayout],
  );
  const pull = () => (pulled.current = true);
  const wide = (id: "library" | "inspector", or: number) => (layout[OF] && layout[id] ? Math.round(layout[id] * layout[OF]) : or);

  // Undo / redo anywhere in the Sandbox except while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (k === "y" || (k === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The view this screen opens in, as Settings asks.
  const problemMode = useProblemMode();
  const [viewPref] = useCanvasViewPref();
  useEffect(() => {
    useCanvasView.getState().open(problemMode ? "problem" : "sandbox", viewPref);
  }, [problemMode, viewPref]);
  // A narrow window gives the room to the design: with one open the library folds to a strip of
  // tiles. It opens (and folds) on request, and by itself on an empty canvas that has the room.
  const hasCards = useEditor((s) => s.doc.nodes.length > 0);
  const [wanted, setWanted] = useState<boolean | null>(null);
  const roomy = useRoomy();
  // Beside results there is nothing to add: the canvas and the results have the window.
  const results = problemMode?.results ?? null;
  const folded = !!results || !(wanted ?? (hasCards ? roomy : window.innerWidth >= SMALL));
  // The canvas has another size with and without them: show the whole design again.
  const showing = !!results;
  useEffect(() => {
    if (showing) useEditor.getState().requestFit();
  }, [showing]);
  return (
    <div ref={row} className="flex min-h-0 flex-1 px-6 pb-6">
      {folded && !results && <LibraryStrip registry={registry} onOpen={() => setWanted(true)} />}
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1" style={OPEN} onLayoutChanged={folded ? undefined : saveLayout} key={results ? "results" : folded ? "folded" : "open"}>
        {!folded && (
          <>
            <ResizablePanel id="library" style={OPEN} defaultSize={wide("library", 268)} minSize={190} maxSize="35" groupResizeBehavior="preserve-pixel-size">
              <LibraryPanel registry={registry} onFold={() => setWanted(false)} />
            </ResizablePanel>
            <ResizableHandle className={GAP} onPointerDown={pull} onKeyDown={pull} />
          </>
        )}
        <ResizablePanel id="canvas" minSize="30">
          <section aria-label={t("canvas.label")} className="flex h-full flex-col overflow-hidden rounded-3xl bg-background [.hc_&]:border [.hc_&]:border-card-line">
            <div className="min-h-0 flex-1">
              <Canvas registry={registry} />
            </div>
            <RunDeck />
          </section>
        </ResizablePanel>
        <ResizableHandle className={GAP} onPointerDown={pull} onKeyDown={pull} />
        {results ? (
          <ResizablePanel id="results" style={OPEN} defaultSize={window.innerWidth < 1100 ? 320 : 392} minSize={300} maxSize="50" groupResizeBehavior="preserve-pixel-size">
            <ResultsPanel results={results} />
          </ResizablePanel>
        ) : (
          <ResizablePanel id="inspector" style={OPEN} defaultSize={wide("inspector", window.innerWidth < 1100 ? 256 : 312)} minSize={230} maxSize="40" groupResizeBehavior="preserve-pixel-size">
            <InspectorPanel registry={registry} />
          </ResizablePanel>
        )}
      </ResizablePanelGroup>
    </div>
  );
}
function useRoomy(): boolean {
  const [roomy, set] = useState(() => window.innerWidth >= ROOMY);
  useEffect(() => {
    const read = () => set(window.innerWidth >= ROOMY);
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return roomy;
}
/** From this width on, the open library and a design fit side by side. */
const ROOMY = 1280;
/** Below this, even an empty canvas needs the room more. */
const SMALL = 1000;
/** The gap between two panels is what resizes them; a line shows under the pointer. */
/** The width the saved shares are of, in hundreds of pixels (the setting holds shares up to 100). */
const OF = "of";
/** A panel's shadow may fall outside it. */
const OPEN = { overflow: "visible" } as const;
const GAP = "w-4 bg-transparent after:my-auto after:h-16 after:rounded-full hover:after:bg-control-hover focus-visible:after:bg-ring";

// L0: the lesson recorder, a developer tool. The dynamic import sits behind
// `import.meta.env.DEV`, so release bundles leave it out.
const RecorderPanel = import.meta.env.DEV ? lazy(() => import("@/lessons/RecorderPanel").then((m) => ({ default: m.RecorderPanel }))) : null;

function Recorder() {
  const [on] = useLessonRecorder();
  if (!RecorderPanel || !on) return null;
  return (
    <Suspense fallback={null}>
      <RecorderPanel />
    </Suspense>
  );
}

export function SandboxPage() {
  const registry = useRegistry();
  const mode = useProblemMode(), problemId = mode?.id ?? null, results = mode?.results;
  return (
    <div className="relative flex h-full min-h-0 flex-col" data-testid="sandbox">
      <Recorder />
      {results ? <ResultsHeader results={results} /> : <Toolbar />}
      {problemId && <InterviewBar problemId={problemId} />}
      {problemId && <AiInterviewPanel problemId={problemId} />}
      {registry.data ? (
        <Workspace registry={registry.data} />
      ) : (
        <div className="flex flex-1 gap-4 px-6 pb-6">
          <Skeleton className="h-full w-64 rounded-3xl" />
          <Skeleton className="h-full flex-1 rounded-3xl" />
        </div>
      )}
    </div>
  );
}
