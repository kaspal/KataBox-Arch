// The Sandbox (matches the Solve mockup, without a brief): library | canvas | inspector,
// with the file and edit actions on top, the live Run controls, Review my design (A9.2) and
// Submit.
import { InterviewBar } from "@/interview/InterviewBar";
import { AiInterviewPanel } from "@/interview/AiInterviewPanel";
import { AiExplainButton } from "@/ai/AiExplainButton";
import { AiReviewButton } from "@/ai/AiReviewButton";
import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  FileInput,
  FilePlus2,
  FolderOpen,
  Grid3x3,
  Loader2,
  MoreHorizontal,
  Redo2,
  Save,
  SaveAll,
  Send,
  Undo2,
} from "lucide-react";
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
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRegistry } from "@/lib/queries";
import { parseLayout, useCanvasViewPref, useLessonRecorder, useRunLength, useSetting, useSnap, type SandboxLayout } from "@/lib/settings";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { IsoView } from "@/solve/IsoView";
import { LiveStrip } from "@/solve/run/LiveStrip";
import { useCanvasView, type CanvasView } from "@/solve/view";
import { Canvas } from "@/solve/Canvas";
import { ExportMenu } from "@/solve/export/ExportMenu";
import { displayName, useFileActions } from "@/solve/files";
import { InspectorPanel } from "@/solve/InspectorPanel";
import { LibraryPanel, LibraryStrip } from "@/solve/LibraryPanel";
import { useProblemMode } from "@/solve/problem/context";
import { RunControls } from "@/solve/run/RunControls";
import { Timeline } from "@/solve/run/Timeline";
import { isActive, simKey, useRun } from "@/solve/run/runStore";
import { startTelemetry } from "@/solve/run/telemetry";
import { redo, toDesign, undo, useDirty, useEditor } from "@/solve/store";

function IconAction({
  label,
  shortcut,
  onClick,
  disabled,
  children,
}: {
  label: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button gets no pointer events: the span keeps its tooltip working. */}
        <span tabIndex={disabled ? 0 : -1} className="inline-flex outline-none">
          <Button variant="ghost" size="icon" className="size-8" aria-label={label} onClick={onClick} disabled={disabled}>
            {children}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{shortcut ? `${label} (${shortcut})` : label}</TooltipContent>
    </Tooltip>
  );
}

function Later({ label, tip, icon: Icon, primary }: { label: string; tip: string; icon: typeof Send; primary?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex rounded-md" aria-label={`${label}: ${tip}`}>
          <Button variant={primary ? "default" : "outline"} size="sm" className="gap-2" disabled tabIndex={-1}>
            <Icon aria-hidden className="size-4" />
            {label}
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

function SubmitButton() {
  const { t } = useTranslation();
  const problem = useProblemMode();
  if (!problem) return <Later label={t("sandbox.submit")} tip={t("sandbox.submitProblem")} icon={Send} primary />;
  return (
    <Button size="sm" className="gap-2" onClick={problem.submit} disabled={problem.submitting}>
      {problem.submitting ? <Loader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" /> : <Send aria-hidden className="size-4" />}
      {problem.submitting ? t("sandbox.judging") : t("sandbox.submit")}
    </Button>
  );
}

/** Edit · 2D / Watch · Iso (D5): two views of the same design. */
function ViewToggle() {
  const { t } = useTranslation();
  const view = useCanvasView((s) => s.view);
  return (
    <ToggleGroup type="single" variant="outline" size="sm" value={view} onValueChange={(v) => v && useCanvasView.getState().set(v as CanvasView)} aria-label={t("canvas.viewToggle")} data-testid="view-toggle">
      <ToggleGroupItem value="edit" className="px-2.5 text-xs">
        {t("settings.viewValue.edit")}
      </ToggleGroupItem>
      <ToggleGroupItem value="watch" className="px-2.5 text-xs">
        {t("settings.viewValue.watch")}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function Toolbar() {
  const { t } = useTranslation();
  const files = useFileActions();
  const name = useEditor((s) => s.doc.name);
  const path = useEditor((s) => s.path);
  const dirty = useDirty();
  const canUndo = useStore(useEditor.temporal, (s) => s.pastStates.length > 0);
  const canRedo = useStore(useEditor.temporal, (s) => s.futureStates.length > 0);
  const [snap, setSnap] = useSnap();
  return (
    <header className="flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-background px-4 py-2.5">
      {/* R6: the name keeps at least 220 px, with the save state under it (not beside it). */}
      <div className="flex min-w-[220px] flex-1 flex-col justify-center gap-1" data-testid="design-title">
        <h1 className="truncate font-display text-xl font-semibold leading-none" title={name} data-testid="design-name">
          {name}
        </h1>
        <span className="truncate font-mono text-xs leading-none text-muted-foreground" data-testid="file-name">
          {path ? displayName(path, name) : t("files.notSaved")}
          {dirty && (
            <span className="ml-1 text-terracotta-ink" aria-label={t("files.unsavedChanges")}>
              ●
            </span>
          )}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-1" role="toolbar" aria-label={t("sandbox.toolbar")}>
        {/* A8.1: below 1600 px the file and edit icons fold into one menu, so Submit always fits. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8 min-[1600px]:hidden" aria-label={t("sandbox.more")} data-testid="toolbar-more">
              <MoreHorizontal aria-hidden className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-60">
            <DropdownMenuItem onSelect={() => void files.newDesign()} className="gap-2">
              <FilePlus2 aria-hidden className="size-4" />
              {t("files.new")}
              <DropdownMenuShortcut>Ctrl+N</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void files.open()} className="gap-2">
              <FolderOpen aria-hidden className="size-4" />
              {t("files.open")}
              <DropdownMenuShortcut>Ctrl+O</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void files.importCompose()} className="gap-2">
              <FileInput aria-hidden className="size-4" />
              {t("compose.import")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void files.save()} className="gap-2">
              <Save aria-hidden className="size-4" />
              {t("files.save")}
              <DropdownMenuShortcut>Ctrl+S</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void files.saveAs()} className="gap-2">
              <SaveAll aria-hidden className="size-4" />
              {t("files.saveAs")}
              <DropdownMenuShortcut>Ctrl+Shift+S</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={undo} disabled={!canUndo} className="gap-2">
              <Undo2 aria-hidden className="size-4" />
              {t("edit.undo")}
              <DropdownMenuShortcut>Ctrl+Z</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={redo} disabled={!canRedo} className="gap-2">
              <Redo2 aria-hidden className="size-4" />
              {t("edit.redo")}
              <DropdownMenuShortcut>Ctrl+Y</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuCheckboxItem checked={snap} onCheckedChange={(v) => setSnap(v === true)}>
              {t("canvas.snap")}
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="hidden items-center gap-1 min-[1600px]:flex" data-testid="toolbar-icons">
        <IconAction label={t("files.new")} shortcut="Ctrl+N" onClick={() => void files.newDesign()}>
          <FilePlus2 aria-hidden className="size-4" />
        </IconAction>
        <IconAction label={t("files.open")} shortcut="Ctrl+O" onClick={() => void files.open()}>
          <FolderOpen aria-hidden className="size-4" />
        </IconAction>
        <IconAction label={t("compose.import")} onClick={() => void files.importCompose()}>
          <FileInput aria-hidden className="size-4" />
        </IconAction>
        <IconAction label={t("files.save")} shortcut="Ctrl+S" onClick={() => void files.save()}>
          <Save aria-hidden className="size-4" />
        </IconAction>
        <IconAction label={t("files.saveAs")} shortcut="Ctrl+Shift+S" onClick={() => void files.saveAs()}>
          <SaveAll aria-hidden className="size-4" />
        </IconAction>
        </div>
        <ExportMenu />
        <div className="hidden items-center gap-1 min-[1600px]:flex">
        <span className="mx-1 h-5 w-px bg-border" aria-hidden />
        <IconAction label={t("edit.undo")} shortcut="Ctrl+Z" onClick={undo} disabled={!canUndo}>
          <Undo2 aria-hidden className="size-4" />
        </IconAction>
        <IconAction label={t("edit.redo")} shortcut="Ctrl+Y" onClick={redo} disabled={!canRedo}>
          <Redo2 aria-hidden className="size-4" />
        </IconAction>
        <Tooltip>
          <TooltipTrigger asChild>
            <Toggle size="sm" pressed={snap} onPressedChange={(v) => setSnap(v)} aria-label={t("canvas.snap")} className="gap-1.5">
              <Grid3x3 aria-hidden className="size-4" />
            </Toggle>
          </TooltipTrigger>
          <TooltipContent>{t("canvas.snapHint")}</TooltipContent>
        </Tooltip>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ViewToggle />
        <RunControls />
        <AiExplainButton />
        <AiReviewButton />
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

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

function Workspace({ registry }: { registry: Registry }) {
  const { t } = useTranslation();
  useRunFollowsEdits();
  useEffect(() => startTelemetry(), []);
  // A8.5: Sandbox runs last as long as Settings says.
  const [runLength] = useRunLength();
  useEffect(() => useRun.getState().setDurationS(Number(runLength)), [runLength]);
  const [layout, setLayout] = useSetting<SandboxLayout>("sandbox.layout", {}, parseLayout, { mirror: true });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const saveLayout = useCallback(
    (l: SandboxLayout) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setLayout(l), 400);
    },
    [setLayout],
  );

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

  // Screen 21: while a design is open the library folds to a strip of icon tiles; it opens
  // again on request (and stays open), or by itself on an empty canvas.
  const hasCards = useEditor((s) => s.doc.nodes.length > 0);
  // Edit · 2D / Watch · Iso: open in the view Settings asks for, per screen.
  const problemMode = useProblemMode();
  const [viewPref] = useCanvasViewPref();
  const view = useCanvasView((s) => s.view);
  useEffect(() => {
    useCanvasView.getState().open(problemMode ? "problem" : "sandbox", viewPref);
  }, [problemMode, viewPref]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const folded = hasCards && !libraryOpen;
  return (
    <div className="flex min-h-0 flex-1">
      {folded && <LibraryStrip registry={registry} onOpen={() => setLibraryOpen(true)} />}
    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1" defaultLayout={folded ? undefined : layout} onLayoutChanged={folded ? undefined : saveLayout} key={folded ? "folded" : "open"}>
      {!folded && (
        <>
          <ResizablePanel id="library" defaultSize="20" minSize="14" maxSize="35">
            <LibraryPanel registry={registry} />
          </ResizablePanel>
          <ResizableHandle />
        </>
      )}
      <ResizablePanel id="canvas" defaultSize="58" minSize="30">
        <section aria-label={t("canvas.label")} className="flex h-full flex-col">
          <div className="min-h-0 flex-1">{view === "watch" ? <IsoView /> : <Canvas registry={registry} />}</div>
          <LiveStrip />
          <Timeline />
        </section>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel id="inspector" defaultSize="22" minSize="16" maxSize="40">
        <InspectorPanel registry={registry} />
      </ResizablePanel>
    </ResizablePanelGroup>
    </div>
  );
}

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
  const problemId = useProblemMode()?.id ?? null;
  return (
    <div className="relative flex h-full min-h-0 flex-col" data-testid="sandbox">
      <Recorder />
      <Toolbar />
      {problemId && <InterviewBar problemId={problemId} />}
      {problemId && <AiInterviewPanel problemId={problemId} />}
      {registry.data ? (
        <Workspace registry={registry.data} />
      ) : (
        <div className="flex flex-1 gap-4 p-4">
          <Skeleton className="h-full w-64" />
          <Skeleton className="h-full flex-1" />
        </div>
      )}
    </div>
  );
}
