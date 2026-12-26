// The panel under a run: what travels, the run in one line, play and pause, the latency line
// with the problem's limit, a scrubber with a mark for each thing that went wrong, the
// simulated clock and the speed. Seeking re-simulates from the nearest snapshot in Rust
// (deterministic) and pauses there.
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useReportError } from "@/app/dialogs";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Legend, travelsIn } from "@/flow/Legend";
import { percentileLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { diagramOf } from "@/solve/diagram";
import { useProblemMode } from "@/solve/problem/context";
import { chaosKind } from "@/solve/run/chaos";
import { RunChart } from "@/solve/run/RunChart";
import { chaosTime, isActive, SPEEDS, useRun } from "@/solve/run/runStore";
import { useStory } from "@/solve/run/useStory";
import { toDesign, useEditor } from "@/solve/store";

const TONE = { ok: "text-foreground", warn: "text-amber-ink", bad: "text-destructive" } as const;

export function RunDeck() {
  const { t, i18n } = useTranslation();
  const report = useReportError();
  const status = useRun((s) => s.status), tMs = useRun((s) => s.frame?.tMs ?? 0), info = useRun((s) => s.info), speed = useRun((s) => s.speed), series = useRun((s) => s.series);
  const edges = useEditor((s) => s.doc.edges), mode = useProblemMode(), told = useStory();
  const travels = useMemo(() => travelsIn(diagramOf(t, { nodes: [], edges }), true), [t, edges]);
  const run = useRun.getState();
  // While dragging, the thumb follows the pointer; the seek happens on release.
  const [drag, setDrag] = useState<number | null>(null);
  useEffect(() => {
    if (status === "idle") setDrag(null);
  }, [status]);
  if (!(isActive(status) || status === "finished") || !info) return null;
  // A replayed test has its own limit; a run while editing is held against the problem's.
  const judged = mode?.results?.result.judgement.tests.find((x) => x.id === mode.results?.playing);
  const limitMs = judged ? (judged.limits.p95_ms ?? null) : (mode?.brief.nfr.p95_ms ?? null);
  const duration = info.duration_s, now = drag ?? tMs / 1000;
  const commit = () => {
    if (drag !== null) run.seek(drag);
    setDrag(null);
  };
  const again = () => void run.start(toDesign(useEditor.getState())).catch(report);
  const big = "size-13 shrink-0 rounded-2xl [&_svg]:size-5 [@media(max-height:700px)]:size-10";
  const chartLabel = `${percentileLabel(t, "p95", mode?.brief.judged_on ?? "response")}. ${told?.line ?? ""}`;
  return (
    <section aria-label={t("run.timeline")} className="m-3 mt-0 rounded-2xl border border-card-line bg-card px-5 pt-3 pb-3.5 shadow-card [@media(max-height:700px)]:px-4 [@media(max-height:700px)]:pt-2 [@media(max-height:700px)]:pb-2" data-testid="timeline">
      <div className="mb-2 flex flex-wrap [@media(max-height:700px)]:mb-0.5 items-center justify-between gap-x-4 gap-y-1">
        <Legend show={travels} className="[@media(max-height:700px)]:hidden" />
        <p className={cn("text-sm font-bold", told && TONE[told.story.tone])} data-testid="run-line" data-tone={told?.story.tone}>
          {status === "starting" || !told ? t("run.starting") : told.line}
        </p>
      </div>
      <div className="flex items-center gap-4">
        {status === "playing" ? (
          <Button className={big} onClick={run.pause} aria-label={t("run.pause")}>
            <Pause aria-hidden />
          </Button>
        ) : status === "finished" ? (
          <Button className={big} onClick={again} aria-label={t("run.fromStart")}>
            <RotateCcw aria-hidden />
          </Button>
        ) : (
          <Button className={big} onClick={run.resume} disabled={status === "starting"} aria-label={t("run.resume")}>
            <Play aria-hidden />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <RunChart series={series} duration={duration} now={now} limitMs={limitMs} label={chartLabel} />
          <div className="relative">
            <input
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={now}
              aria-label={t("run.scrub")}
              className="kb-scrub block w-full"
              style={{ "--at": `${(now / duration) * 100}%` } as React.CSSProperties}
              onChange={(e) => setDrag(Number(e.target.value))}
              onPointerUp={commit}
              onKeyUp={commit}
              onBlur={commit}
            />
            {info.chaos.map((e, i) => {
              const at = chaosTime(e), label = t(`run.chaos.${chaosKind(e)}`, { at: at.toFixed(1) });
              return (
                <Tooltip key={i}>
                  <TooltipTrigger asChild>
                    <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] border-2 border-card bg-terracotta" style={{ left: `${(at / duration) * 100}%` }} role="img" aria-label={label} data-testid="chaos-marker" />
                  </TooltipTrigger>
                  <TooltipContent>{label}</TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-mono text-sm font-bold whitespace-nowrap tabular-nums" data-testid="run-clock">
            {status === "starting" ? t("run.starting") : t("run.clock", { t: new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(now), total: duration })}
          </span>
          <Select value={String(speed)} onValueChange={(v) => run.setSpeed(Number(v))}>
            <SelectTrigger size="sm" className="h-7 w-20" aria-label={t("run.speed")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SPEEDS.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {`${s}×`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </section>
  );
}
