// A Guide page's living picture: the part in a small real design, with one switch for its states
// (the steps of its concept card: without it, with it, when it dies…). The traffic and the numbers
// are the simulator's.
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { LayoutGrid, ListOrdered } from "lucide-react";
import type { Design, StoryStep } from "@/bindings";
import { GlossaryText } from "@/components/GlossaryText";
import { Button } from "@/components/ui/button";
import { ViewSwitch } from "@/components/ViewSwitch";
import type { ViewName } from "@/flow/flow";
import { contentLang, pick } from "@/lib/lang";
import { cn } from "@/lib/utils";
import { showSequence } from "@/tour/Player";
import { StepNumbers, StepPicture, useStepRun, type Story } from "@/tour/story";

export const STAGE_PAD = [92, 40, 128, 40] as const;

export function ConceptStage({ story, label, onTry, onSeen }: { story: Story; label: string; onTry: (design: Design) => void; /** Every state was looked at. */ onSeen: () => void }) {
  const { t, i18n } = useTranslation();
  const [index, setIndex] = useState(0), [view, setView] = useState<ViewName>("iso");
  const seen = useRef(new Set([0])), done = useRef(false);
  const step = story.steps[index]!, design = story.snapshots[step.snapshot], lang = contentLang(i18n.language);
  const title = (s: StoryStep) => pick(lang, s.title, s.title_es, s.title_pt);
  useStepRun(design, step, story.problemId, 0, true);
  useEffect(() => {
    seen.current.add(index);
    if (done.current || seen.current.size < story.steps.length) return;
    done.current = true;
    onSeen();
  }, [index, story.steps.length, onSeen]);
  // Left and right go through the states, as in a lesson.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key], el = e.target as HTMLElement | null;
      if (!by || e.ctrlKey || e.metaKey || e.altKey || el?.closest?.("input, textarea, select, [role=dialog], [role=menu], [role=tablist]")) return;
      setIndex((i) => Math.min(story.steps.length - 1, Math.max(0, i + by)));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [story.steps.length]);
  return (
    <section className="panel @container relative h-[31.25rem] min-[2200px]:h-[42rem] overflow-hidden bg-canvas [@media(max-height:760px)]:h-[27rem]" aria-label={label} data-testid="concept-player">
      {design && <StepPicture design={design} step={step} label={title(step)} view={view} pad={STAGE_PAD} className="absolute inset-0" />}
      <div className="pointer-events-none absolute inset-x-5 top-5 z-10 flex items-start justify-between gap-3">
        <div role="group" aria-label={t("guide.states")} className="pointer-events-auto flex min-w-0 flex-wrap gap-1 rounded-[15px] border border-card-line bg-card p-1 shadow-card">
          {story.steps.map((s, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={cn("min-h-10 rounded-xl px-4 py-1.5 text-left text-sm font-bold", i === index ? "bg-foreground text-background" : "text-foreground hover:bg-control")}
              data-testid="concept-state"
            >
              {title(s)}
            </button>
          ))}
        </div>
        <ViewSwitch view={view} onChange={setView} className="shrink-0" />
      </div>
      <div className="pointer-events-none absolute inset-x-5 bottom-5 z-10 flex items-end justify-between gap-4">
        <div className="pointer-events-auto max-w-[34rem] min-w-0 rounded-[18px] border border-card-line bg-card px-5 py-3 shadow-card" data-testid="caption">
          <p className="max-h-32 overflow-y-auto text-[15px] leading-normal">
            <GlossaryText text={pick(lang, step.caption, step.caption_es, step.caption_pt)} />
          </p>
          <div className="mt-2 flex flex-wrap gap-4 text-[13px] font-semibold text-primary">
            {design && (
              <Button variant="link" className="h-auto gap-1.5 p-0 text-[13px]" onClick={() => onTry(design)}>
                <LayoutGrid aria-hidden className="size-3.5" />
                {t("player.try")}
              </Button>
            )}
            {design && step.run && (
              <Button variant="link" className="h-auto gap-1.5 p-0 text-[13px]" title={t("player.sequenceLabel")} onClick={() => showSequence(design, step, story.problemId)}>
                <ListOrdered aria-hidden className="size-3.5" />
                {t("player.sequence")}
              </Button>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-end justify-end gap-2.5 @max-3xl:flex-col">
          <StepNumbers step={step} design={design} />
        </div>
      </div>
    </section>
  );
}
