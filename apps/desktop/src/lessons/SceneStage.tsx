// The living picture of a lesson, a task or a growing system: numbers on it, Iso or 2D, what the
// marks mean, and pause. Real buttons lie over its parts: pointing at one says what it is, a
// click opens a small card about it (or, in a task, answers with it).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { BookOpen, Check, Pause, Play, X } from "lucide-react";
import type { Card, ComponentKind, Tone } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ViewSwitch } from "@/components/ViewSwitch";
import { baseOf, coloursIn, FlowView, Legend, SLOT, travelsIn, type Diagram, type Flow, type FlowPart, type ViewName } from "@/flow";
import { STAGE_KMAX, stagePad } from "@/flow/stage";
import { contentLang, pick } from "@/lib/lang";
import { useReducedMotion } from "@/lib/motion";
import { useGuide } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useLessonText } from "@/lessons/learning";
import { partWords, sceneWords, spokenName } from "@/lessons/sceneWords";
import { flowWords } from "@/solve/diagram";
import { kindName } from "@/solve/registry";

const TONE: Record<Tone, string> = { ok: "text-green", warn: "text-terracotta-ink", bad: "text-destructive", note: "" };

export function NumberCards({ cards }: { cards: readonly Card[] }) {
  const { say } = useLessonText();
  if (!cards.length) return null;
  return (
    <dl className="flex min-w-0 flex-wrap gap-2 @3xl:gap-2.5" data-testid="number-cards">
      {cards.map((c) => (
        <div key={c.label.en} className="pointer-events-auto max-w-44 min-w-24 rounded-xl border border-card-line bg-card px-3 py-1.5 shadow-card @3xl:min-w-32 @3xl:rounded-2xl @3xl:px-[18px] @3xl:py-2.5">
          <dt className="truncate text-xs text-muted-foreground @3xl:text-[13px]" title={say(c.label)}>
            {say(c.label)}
          </dt>
          <dd className={cn("font-mono text-[17px] leading-tight font-semibold whitespace-nowrap tabular-nums @3xl:text-[22px]", TONE[c.tone])}>{say(c.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What a part is, in one line from the Guide. */
function useAbout() {
  const { t, i18n } = useTranslation();
  const guide = useGuide().data, lang = contentLang(i18n.language);
  return useCallback(
    (kind: string): { name: string; line: string } => {
      const g = guide?.find((x) => x.kind === kind);
      return { name: kindName(t, kind as ComponentKind), line: g ? pick(lang, g.one_liner, g.one_liner_es) : "" };
    },
    [guide, lang, t],
  );
}

export type StageMark = "right" | "wrong";
export type StageProps = {
  diagram: Diagram;
  /** What the picture shows, in a few words. */
  label: string;
  cards?: readonly Card[];
  /** In a task: a click on a part is an answer, not a question about it. */
  onPick?: (id: string) => void;
  marks?: Readonly<Record<string, StageMark>>;
  /** Give the space bar to pause. */
  keys?: boolean;
  className?: string;
};

export function SceneStage({ diagram, label, cards = [], onPick, marks, keys = true, className }: StageProps) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState<ViewName>("iso"), [playing, setPlaying] = useState(true), [flow, setFlow] = useState<Flow | null>(null);
  const reduced = useReducedMotion(), words = useMemo(() => flowWords(t, i18n.language), [t, i18n.language]), travels = useMemo(() => travelsIn(diagram), [diagram]), colours = useMemo(() => coloursIn(diagram), [diagram]), told = useMemo(() => sceneWords(diagram, t), [diagram, t]);
  useEffect(() => {
    if (!keys || reduced) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || busyWith(e)) return;
      e.preventDefault();
      setPlaying((p) => !p);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keys, reduced]);
  const still = reduced || !playing;
  return (
    <section aria-label={t("lesson.picture")} className={cn("@container relative overflow-hidden bg-canvas", className)} data-testid="scene-stage" data-state={still ? "still" : "moving"}>
      <FlowView diagram={diagram} view={view} words={words} source="story" playing={playing} ms={650} label={label} pad={stagePad} kmax={STAGE_KMAX} className="absolute inset-0" onFlow={setFlow} />
      <Parts diagram={diagram} flow={flow} onPick={onPick} marks={marks} />
      <div className="sr-only" role="group" aria-label={t("lesson.words.title")} data-testid="scene-words">
        {told.map((x, i) => (
          <p key={i}>{x}</p>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2 @3xl:inset-x-6 @3xl:top-6">
        <NumberCards cards={cards} />
        <ViewSwitch view={view} onChange={setView} className="ml-auto shrink-0" />
      </div>
      <div className="pointer-events-none absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-3 @3xl:inset-x-6 @3xl:bottom-5">
        <Legend show={travels} colours={colours} />
        {!reduced && (
          <Button variant="secondary" size="sm" className="pointer-events-auto ml-auto bg-card shadow-card @3xl:h-11 @3xl:px-4" onClick={() => setPlaying(!playing)} title={t("lesson.pauseKey")}>
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
            {t(playing ? "lesson.pause" : "lesson.play")}
          </Button>
        )}
      </div>
    </section>
  );
}

/** The key belongs to something else: a text, a list of choices, an open card. */
export function busyWith(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return true;
  const el = e.target;
  if (!(el instanceof HTMLElement)) return false;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.closest('[role="dialog"],[role="radiogroup"],[role="menu"],[role="slider"]')) return true;
  if (e.key === " " || e.key === "Enter") return el.closest("button,a,summary") !== null;
  return e.key.startsWith("Arrow") && el.closest('[role="group"],[role="tablist"]') !== null;
}

/** Buttons over the parts. They follow the picture without React: it may move every frame. */
function Parts({ diagram, flow, onPick, marks }: { diagram: Diagram; flow: Flow | null; onPick?: (id: string) => void; marks?: Readonly<Record<string, StageMark>> }) {
  const { t } = useTranslation();
  const about = useAbout(), els = useRef(new Map<string, HTMLElement>()), placed = useRef(new Map<string, string>()), [open, setOpen] = useState<string | null>(null);
  const place = useCallback(() => {
    if (!flow) return;
    for (const [id, el] of els.current) {
      const b = flow.boxOf(id), at = b ? `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}` : "";
      if (placed.current.get(id) === at) continue;
      placed.current.set(id, at);
      el.style.display = b ? "" : "none";
      if (b) Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
    }
  }, [flow]);
  useEffect(() => {
    if (!flow) return;
    flow.onDrawn = place;
    placed.current.clear();
    place();
    return () => {
      flow.onDrawn = null;
    };
  }, [flow, place, diagram]);
  useEffect(() => setOpen(null), [diagram]);
  const hover = (id: string | null) => flow?.setHover(id ? { type: "part", id } : null);
  const button = (p: FlowPart, kind: string) => {
    const mark = marks?.[p.id];
    return (
      <button
        type="button"
        ref={(el) => {
          if (el) els.current.set(p.id, el);
          else {
            els.current.delete(p.id);
            placed.current.delete(p.id);
          }
        }}
        className="absolute rounded-2xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        aria-label={partWords(p, diagram, t) + (mark ? `. ${t(`lesson.words.${mark}`)}` : "")}
        disabled={kind === SLOT || (!!onPick && !!mark)}
        onPointerEnter={() => hover(p.id)}
        onPointerLeave={() => hover(null)}
        onFocus={() => hover(p.id)}
        onBlur={() => hover(null)}
        onClick={onPick ? () => onPick(p.id) : undefined}
        data-testid="scene-part"
        data-part={p.id}
        data-mark={mark}
      >
        {mark && (
          <span aria-hidden className={cn("absolute -top-1 -right-1 grid size-7 place-items-center rounded-full border-2 border-current bg-card shadow-card", mark === "right" ? "text-green" : "text-destructive")}>
            {mark === "right" ? <Check className="size-4" /> : <X className="size-4" />}
          </span>
        )}
      </button>
    );
  };
  return (
    <div className="absolute inset-0" role="group" aria-label={t(onPick ? "lesson.pickPart" : "lesson.parts")}>
      {diagram.parts.map((p) => {
        const kind = baseOf(p.kind);
        if (kind === SLOT) return <span key={p.id}>{button(p, kind)}</span>;
        const what = about(kind), name = spokenName(p, t), told = name === what.name ? what.line : `${what.name}. ${what.line}`;
        const tip = (child: React.ReactElement) => (
          <Tooltip>
            <TooltipTrigger asChild>{child}</TooltipTrigger>
            <TooltipContent side="right" className="max-w-72">
              <span className="block font-bold">{name}</span>
              {told}
            </TooltipContent>
          </Tooltip>
        );
        if (onPick) return <span key={p.id}>{tip(button(p, kind))}</span>;
        return (
          <Popover key={p.id} open={open === p.id} onOpenChange={(on) => setOpen(on ? p.id : null)}>
            {tip(<PopoverTrigger asChild>{button(p, kind)}</PopoverTrigger>)}
            <PopoverContent side="right" align="center" data-testid="part-card">
              <h3 className="text-base font-bold">{name}</h3>
              {name !== what.name && <p className="text-sm font-semibold text-muted-foreground">{what.name}</p>}
              <p className="mt-1.5 text-sm leading-relaxed">{what.line}</p>
              <Link to="/guide/$kind" params={{ kind }} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                <BookOpen aria-hidden className="size-4" />
                {t("lesson.openGuide", { name: what.name })}
              </Link>
            </PopoverContent>
          </Popover>
        );
      })}
    </div>
  );
}
