// The walkthrough player, shared by the samples, the first-run tour and the outages. A story is a
// list of steps; each step shows one design as a living picture, plays its traffic, puts what it
// is about in the light, says what happens and may call out a number. The picture slides from one
// step's design to the next (a cut with reduced motion).
//
// - Traffic goes through the same live run as the editor (one at a time; see `useStepRun`).
// - Back / Next / the step bars move between steps; "Replay step" plays the step again;
//   "Try it yourself" hands the step's design to the caller (the Sandbox copies it).
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, LayoutGrid, ListOrdered, RotateCcw } from "lucide-react";
import type { Design, SandboxPreset, StoryStep } from "@/bindings";
import { GlossaryText } from "@/components/GlossaryText";
import { Button } from "@/components/ui/button";
import { ViewSwitch } from "@/components/ViewSwitch";
import type { ViewName } from "@/flow/flow";
import { Legend, travelsIn } from "@/flow/Legend";
import { contentLang, pick } from "@/lib/lang";
import { cn } from "@/lib/utils";
import { diagramOf } from "@/solve/diagram";
import { openSequence } from "@/solve/run/SequenceDialog";
import { StepNumbers, StepPicture, useStepRun, type Story } from "@/tour/story";

export type { Story } from "@/tour/story";

/** Room for the title and the numbers above the picture, and the step under it. */
export const PLAYER_PAD = [104, 40, 196, 40] as const;

/** "Sequence" of a step's run. */
export function showSequence(design: Design, step: StoryStep, problemId: string | null) {
  const r = step.run!;
  openSequence(r.test && problemId ? { type: "test", design, problem_id: problemId, test_id: r.test } : { type: "sandbox", design, preset: (r.preset ?? "normal") as SandboxPreset });
}

export function Player({
  story,
  onTry,
  header,
  onLastStep,
}: {
  story: Story;
  /** "Try it yourself" with the step's design. */
  onTry?: (design: Design) => void;
  /** The way back and the title, over the picture. */
  header?: React.ReactNode;
  /** Called once when the viewer reaches the last step. */
  onLastStep?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState(0);
  const [replays, setReplays] = useState(0);
  // Walkthroughs open in Iso; 2D is one click away.
  const [view, setView] = useState<ViewName>("iso");
  const step = story.steps[index]!;
  const design = story.snapshots[step.snapshot];
  const last = story.steps.length - 1;
  const lang = contentLang(i18n.language);
  const title = (s: StoryStep) => pick(lang, s.title, s.title_es, s.title_pt);
  const reachedEnd = useRef(false);
  useEffect(() => {
    if (index === last && !reachedEnd.current) {
      reachedEnd.current = true;
      onLastStep?.();
    }
  }, [index, last, onLastStep]);
  useStepRun(design, step, story.problemId, replays);

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(last, i))), [last]);
  // Arrow keys step through (unless typing, or choosing the view).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.closest('[role="group"],[role="dialog"]'))) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  const next = index < last ? story.steps[index + 1]! : null;
  return (
    <div className="@container relative h-full min-h-0 flex-1 overflow-hidden bg-canvas" data-testid="player">
      {design && <StepPicture design={design} step={step} label={title(step)} view={view} pad={PLAYER_PAD} className="absolute inset-0" />}
      <div className="pointer-events-none absolute inset-x-5 top-5 z-10 flex items-start justify-between gap-3">
        {header ? <header className="panel pointer-events-auto flex min-w-0 max-w-[55%] flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">{header}</header> : <span />}
        <div className="flex min-w-0 items-start justify-end gap-2.5">
          <div className="flex flex-wrap items-start justify-end gap-2.5">
            <StepNumbers step={step} design={design} />
          </div>
          <ViewSwitch view={view} onChange={setView} />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-5 bottom-5 z-10 space-y-3">
        {design && <Legend show={travelsIn(diagramOf(t, design), true)} className="hidden @5xl:flex" />}
        <section className="panel pointer-events-auto flex flex-wrap items-center justify-between gap-x-8 gap-y-3 px-6 py-4" aria-labelledby="player-step-title">
          <div className="min-w-0 flex-[1_1_24rem]">
            <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
              <span aria-live="polite" data-testid="step-counter">
                {t("player.stepOf", { n: index + 1, total: story.steps.length })}
              </span>
              <ol className="flex items-center gap-1" aria-label={t("player.steps")}>
                {story.steps.map((s, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      className="block py-2"
                      aria-label={t("player.goTo", { n: i + 1, title: title(s) })}
                      aria-current={i === index ? "step" : undefined}
                      title={title(s)}
                      onClick={() => go(i)}
                    >
                      <span aria-hidden className={cn("block h-1.5 w-8 rounded-full", i <= index ? "bg-primary" : "bg-control [.hc_&]:border")} />
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            <div data-testid="caption">
              <h2 id="player-step-title" className="text-xl leading-snug font-[750]">
                {title(step)}
              </h2>
              <p className="mt-1 max-w-[62rem] text-[15px] leading-relaxed">
                <GlossaryText text={pick(lang, step.caption, step.caption_es, step.caption_pt)} />
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="icon" disabled={index === 0} onClick={() => go(index - 1)} aria-label={t("player.previous")} title={t("player.previous")}>
              <ChevronLeft aria-hidden className="size-4" />
            </Button>
            <Button variant="secondary" size="icon" onClick={() => setReplays((n) => n + 1)} aria-label={t("player.replay")} title={t("player.replay")}>
              <RotateCcw aria-hidden className="size-4" />
            </Button>
            {design && step.run && (
              <Button variant="secondary" className="gap-2" title={t("player.sequenceLabel")} onClick={() => showSequence(design, step, story.problemId)}>
                <ListOrdered aria-hidden className="size-4" />
                {t("player.sequence")}
              </Button>
            )}
            {onTry && design && (
              <Button variant="secondary" className="gap-2" onClick={() => onTry(design)}>
                <LayoutGrid aria-hidden className="size-4" />
                {t("player.try")}
              </Button>
            )}
            {next ? (
              <Button className="max-w-72 gap-1.5" onClick={() => go(index + 1)}>
                <span className="truncate">{t("player.nextTo", { title: title(next) })}</span>
                <ChevronRight aria-hidden className="size-4 shrink-0" />
              </Button>
            ) : (
              <span className="px-2 text-sm font-semibold text-muted-foreground" data-testid="player-end">{t("player.end")}</span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
