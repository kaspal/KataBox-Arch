// The Run controls in the Sandbox toolbar: the traffic preset and Run when idle; Inject (chaos
// at the current moment) and Stop while a run is on. Play/pause, the clock, the scrubber and
// the speed live in the timeline under the canvas.
import { useTranslation } from "react-i18next";
import { ListOrdered, Play, RotateCcw, Square, Zap } from "lucide-react";
import type { ChaosEvent, SandboxPreset } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { flavourName } from "@/solve/registry";
import { chaos } from "@/solve/run/chaos";
import { useProblemMode } from "@/solve/problem/context";
import { isActive, useRun } from "@/solve/run/runStore";
import { openSequence } from "@/solve/run/SequenceDialog";
import { toDesign, useEditor } from "@/solve/store";
import { contentLang, pick } from "@/lib/lang";

export const PRESETS: SandboxPreset[] = ["normal", "spike", "kill_node"];

function InjectMenu() {
  const { t } = useTranslation();
  const report = useReportError();
  const status = useRun((s) => s.status);
  const selected = useEditor((s) => (s.selection.length === 1 ? s.doc.nodes.find((n) => n.id === s.selection[0]) : undefined));
  const name = selected ? selected.label.trim() || flavourName(t, selected.flavour) : "";
  const inject = (event: ChaosEvent) => {
    useRun.getState().inject(toDesign(useEditor.getState()), event).catch(report);
  };
  const cache = selected?.kind === "cache" || selected?.kind === "cdn";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" disabled={status === "starting"}>
          <Zap aria-hidden className="size-4" />
          {t("run.inject")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{selected ? t("run.injectOn", { name }) : t("run.injectSelect")}</DropdownMenuLabel>
        <DropdownMenuItem disabled={!selected} onSelect={() => selected && inject(chaos.kill(selected.id))}>
          {t("run.injectKill")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!selected} onSelect={() => selected && inject(chaos.latency(selected.id, 200, 10))}>
          {t("run.injectSlow")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!cache} onSelect={() => selected && inject(chaos.flush(selected.id))}>
          {t("run.injectFlush")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => inject(chaos.traffic(3, 10))}>{t("run.injectTraffic")}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Announces the run's state to screen readers (M7.1); silent while idle. */
function RunAnnouncer() {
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

  if (isActive(status)) {
    return (
      <div className="flex items-center gap-2" role="group" aria-label={t("run.controls")}>
        <InjectMenu />
        <Button variant="secondary" onClick={run.stop}>
          <Square aria-hidden className="size-4" />
          {t("run.stop")}
        </Button>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2" role="group" aria-label={t("run.controls")}>
      {problem ? (
        <Select
          value={testId ?? ""}
          onValueChange={(v) => run.setProblemTest({ problem_id: problem.id, test_id: v })}
        >
          <SelectTrigger className="w-44" aria-label={t("run.test")}>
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
        <Select value={preset} onValueChange={(v) => run.setPreset(v as SandboxPreset)}>
          <SelectTrigger className="w-40" aria-label={t("run.preset")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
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
              openSequence(problem && testId ? { type: "test", design, problem_id: problem.id, test_id: testId } : { type: "sandbox", design, preset });
            }}
          >
            <ListOrdered aria-hidden className="size-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t("run.sequenceLabel")}</TooltipContent>
      </Tooltip>
      {/* In the Sandbox, Run is the main button; on a problem that is Submit. */}
      <Button variant={problem ? "secondary" : "default"} size={problem ? "default" : "lg"} onClick={start}>
        {status === "finished" ? <RotateCcw aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
        {status === "finished" ? t("run.runAgain") : t("sandbox.run")}
      </Button>
    </div>
  );
}
