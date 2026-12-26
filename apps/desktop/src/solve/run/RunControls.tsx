// The Run controls in the toolbar: the traffic (or the problem's test) and Run; Stop while a run
// is on. "What if" lies over the canvas (WhatIf.tsx); play, pause, the clock, the scrubber and
// the speed are in the run's panel under it (RunDeck.tsx).
import { useTranslation } from "react-i18next";
import { ListOrdered, Play, RotateCcw, Square } from "lucide-react";
import type { SandboxPreset } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useProblemMode } from "@/solve/problem/context";
import { isActive, useRun } from "@/solve/run/runStore";
import { openSequence } from "@/solve/run/SequenceDialog";
import { toDesign, useEditor } from "@/solve/store";
import { contentLang, pick } from "@/lib/lang";

export const PRESETS: SandboxPreset[] = ["normal", "spike", "kill_node"];

/** Announces the run's state to screen readers (M7.1); silent while idle. */
export function RunAnnouncer() {
  const { t } = useTranslation();
  const status = useRun((s) => s.status);
  return (
    <span className="sr-only" role="status" aria-live="polite" data-testid="run-announcer">
      {status === "idle" ? "" : t(`run.announce.${status}`)}
    </span>
  );
}

export function RunControls() {
  return (
    <>
      <RunAnnouncer />
      <RunControlsInner />
    </>
  );
}

function RunControlsInner() {
  const { t } = useTranslation();
  const report = useReportError();
  const status = useRun((s) => s.status);
  const preset = useRun((s) => s.preset);
  const problemTest = useRun((s) => s.problemTest);
  const lesson = useRun((s) => s.lesson), docId = useEditor((s) => s.doc.id), fromLesson = lesson?.design === docId ? lesson : null;
  const problem = useProblemMode();
  const { i18n } = useTranslation();
  const run = useRun.getState();

  // F5: never an empty picker, and never a Sandbox preset inside a problem: with no test of
  // this problem chosen, the first visible one is shown and run.
  const fallback = problem ? (problem.brief.tests.find((x) => !x.hidden) ?? problem.brief.tests[0]) : undefined;
  const testId = problem && problemTest?.problem_id === problem.id ? problemTest.test_id : fallback?.id;

  const start = () => {
    if (problem && testId && (problemTest?.problem_id !== problem.id || problemTest.test_id !== testId)) {
      run.setProblemTest({ problem_id: problem.id, test_id: testId });
    }
    run.start(toDesign(useEditor.getState())).catch(report);
  };

  const active = isActive(status);
  // Another test or another traffic during a run: that one starts from the beginning.
  const restart = () => active && run.start(toDesign(useEditor.getState())).catch(report);
  return (
    <div className="flex items-center gap-2" role="group" aria-label={t("run.controls")}>
      {problem ? (
        <Select
          value={testId ?? ""}
          onValueChange={(v) => {
            run.setProblemTest({ problem_id: problem.id, test_id: v });
            void restart();
          }}
        >
          <SelectTrigger className="w-fit min-w-36 max-w-60" aria-label={t("run.test")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {problem.brief.tests
              .filter((x) => !x.hidden || x.id === testId)
              .map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {pick(contentLang(i18n.language), x.name, x.name_es, x.name_pt)}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      ) : (
        <Select value={fromLesson?.on ? "lesson" : preset} onValueChange={(v) => {
            if (fromLesson) run.setLesson({ ...fromLesson, on: v === "lesson" });
            if (v !== "lesson") run.setPreset(v as SandboxPreset);
            void restart();
          }}>
          <SelectTrigger className="w-fit min-w-36 max-w-60" aria-label={t("run.preset")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {fromLesson && <SelectItem value="lesson">{t("lesson.traffic")}</SelectItem>}
            {PRESETS.map((p) => (
              <SelectItem key={p} value={p}>
                {t(`run.presets.${p}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("run.sequence")}
            disabled={problem ? !testId : false}
            onClick={() => {
              const design = toDesign(useEditor.getState());
              openSequence(problem && testId ? { type: "test", design, problem_id: problem.id, test_id: testId } : fromLesson?.on ? { type: "lesson", design, run: fromLesson.run } : { type: "sandbox", design, preset });
            }}
          >
            <ListOrdered aria-hidden className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t("run.sequenceLabel")}</TooltipContent>
      </Tooltip>
      {/* In the Sandbox, Run is the main button; on a problem that is Submit. */}
      {active ? (
        <Button variant="secondary" size={problem ? "default" : "lg"} onClick={run.stop}>
          <Square aria-hidden className="size-4" />
          {t("run.stop")}
        </Button>
      ) : (
        <Button variant={problem ? "secondary" : "default"} size={problem ? "default" : "lg"} onClick={start}>
          {status === "finished" ? <RotateCcw aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
          {status === "finished" ? t("run.runAgain") : t("sandbox.run")}
        </Button>
      )}
    </div>
  );
}
