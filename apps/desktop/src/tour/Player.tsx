// The walkthrough player (plan M3.2), shared by the samples, the first-run tour and (M3.5)
// the concept cards. A story is a list of steps; each step shows one design snapshot,
// moves the camera to it (eased; a cut with reduced motion), dims what isn't in focus,
// shows a caption card in the hand-written face, and may play traffic and call out a number.
//
// - Traffic goes through the same live run as the editor (one run at a time; the player owns
//   it while open and stops it on the way out).
// - Back / Next / the step dots move between steps; "Replay step" plays the step again;
//   "Try it yourself" hands the step's design to the caller (the Sandbox forks it).
import { contentLang, pick } from "@/lib/lang";
import { GlossaryText } from "@/components/GlossaryText";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Viewport } from "@xyflow/react";
import { ChevronLeft, ChevronRight, LayoutGrid, ListOrdered, RotateCcw } from "lucide-react";
import type { CalloutMetric, Design, Registry, SandboxPreset, StoryStep } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Button } from "@/components/ui/button";
import { useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { DesignView, designBounds, fitBox, type Box } from "@/solve/compare/DesignView";
import { PacketLayer } from "@/solve/run/PacketLayer";
import { isActive, useRun } from "@/solve/run/runStore";
import { openSequence } from "@/solve/run/SequenceDialog";
import { startTelemetry, useTelemetry } from "@/solve/run/telemetry";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { SceneView } from "@/scenes/SceneView";
import { isoScene } from "@/solve/IsoView";
import { sceneName } from "@/solve/registry";
import { CARD_H, CARD_W } from "@/solve/store";

export type Story = {
  title: string;
  /** The problem whose tests `run.test` names, if any. */
  problemId: string | null;
  steps: StoryStep[];
  snapshots: Partial<Record<string, Design>>;
};

/** How long a camera move takes (ms). */
export const PAN_MS = 700;

/** The app's out easing (cubic-bezier(.23,1,.32,1)), close enough as an out-quint. */
const ease = (t: number) => 1 - Math.pow(1 - t, 5);

function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** The caption card's band along the bottom of the player. */
export const CAPTION_H = 160;
/** Space kept between the focused cards and the edge of the view. */
export const FRAME_MARGIN = 48;
/** H6: the camera never zooms out past this: card text stays readable. A design (or a focus)
 * too wide for the view at this zoom is centred on its focus instead; the viewer pans. */
export const MIN_READABLE_ZOOM = 0.8;
/** The metric tile's column on the right (w-56 plus its 16 px inset on both sides). */
export const CALLOUT_W = 256;

/**
 * The part of the player's canvas nothing covers (review F6): above the step card's band,
 * and left of the metric tile when the step has one. The header sits above the canvas.
 */
export function visibleArea(size: { w: number; h: number }, callout: boolean): { w: number; h: number } {
  return { w: Math.max(1, size.w - (callout ? CALLOUT_W : 0)), h: Math.max(1, size.h - CAPTION_H) };
}

/** The box a step must show: its focused cards, else the whole design. */
export function focusBox(step: StoryStep, design: Design): Box | null {
  const focus = step.focus ?? [];
  const lit = design.nodes.filter((n) => focus.includes(n.id));
  if (lit.length === 0) return designBounds(design);
  const x0 = Math.min(...lit.map((n) => n.position.x));
  const y0 = Math.min(...lit.map((n) => n.position.y));
  const x1 = Math.max(...lit.map((n) => n.position.x + CARD_W));
  const y1 = Math.max(...lit.map((n) => n.position.y + CARD_H));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

type Area = { w: number; h: number };
/** Breathing room every visible card keeps from the view's edge: the full margin, so an
 * unfocused card is never left hard against the edge either (review F6). */
const EDGE = FRAME_MARGIN;

/** Cards the view cuts through: partly inside, partly outside. */
function cutCards(design: Design, v: Viewport, area: Area) {
  return design.nodes.filter((n) => {
    const x0 = n.position.x * v.zoom + v.x;
    const y0 = n.position.y * v.zoom + v.y;
    const x1 = x0 + CARD_W * v.zoom;
    const y1 = y0 + CARD_H * v.zoom;
    const inside = x0 >= EDGE && y0 >= EDGE && x1 <= area.w - EDGE && y1 <= area.h - EDGE;
    const outside = x1 <= 0 || y1 <= 0 || x0 >= area.w || y0 >= area.h;
    return !inside && !outside;
  });
}

/**
 * Slide `v` (keeping `box` inside the margins) so no card is cut by the view's edge, with
 * the smallest move. None if no slide does it.
 */
function slideClear(design: Design, box: Box, v: Viewport, area: Area): Viewport | null {
  const z = v.zoom;
  // How far the view may move while the box stays inside the margins.
  const range = (lo: number, hi: number, room: number): [number, number] => [FRAME_MARGIN - lo, room - FRAME_MARGIN - hi];
  const [dxMin, dxMax] = range(box.x * z + v.x, (box.x + box.w) * z + v.x, area.w);
  const [dyMin, dyMax] = range(box.y * z + v.y, (box.y + box.h) * z + v.y, area.h);
  // Candidate moves: none, or one that puts some card's edge exactly on a view edge.
  const xs = new Set<number>([0]);
  const ys = new Set<number>([0]);
  for (const n of design.nodes) {
    const x0 = n.position.x * z + v.x;
    const y0 = n.position.y * z + v.y;
    const x1 = x0 + CARD_W * z;
    const y1 = y0 + CARD_H * z;
    for (const d of [EDGE - x0, area.w - EDGE - x1, -x1, area.w - x0]) xs.add(d);
    for (const d of [EDGE - y0, area.h - EDGE - y1, -y1, area.h - y0]) ys.add(d);
  }
  const ok = (d: number, lo: number, hi: number) => d >= lo - 1e-6 && d <= hi + 1e-6;
  let best: { v: Viewport; cost: number } | null = null;
  for (const dx of xs) {
    if (!ok(dx, Math.min(0, dxMin), Math.max(0, dxMax))) continue;
    for (const dy of ys) {
      if (!ok(dy, Math.min(0, dyMin), Math.max(0, dyMax))) continue;
      const cost = Math.abs(dx) + Math.abs(dy);
      if (best && cost >= best.cost) continue;
      const moved = { x: v.x + dx, y: v.y + dy, zoom: z };
      if (cutCards(design, moved, area).length === 0) best = { v: moved, cost };
    }
  }
  return best?.v ?? null;
}

function union(a: Box, cards: Design["nodes"]): Box {
  const x0 = Math.min(a.x, ...cards.map((n) => n.position.x));
  const y0 = Math.min(a.y, ...cards.map((n) => n.position.y));
  const x1 = Math.max(a.x + a.w, ...cards.map((n) => n.position.x + CARD_W));
  const y1 = Math.max(a.y + a.h, ...cards.map((n) => n.position.y + CARD_H));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Where a step's camera looks, above the caption band (M1–M3 review F2):
 * - the focused cards (else the design) always fit, with a margin;
 * - a step's own camera keeps its centre and zoom only as far as they still show every
 *   focused card;
 * - no card is left cut off by the view's edge: the view slides as little as it can, and
 *   if no slide clears every card, the framed box grows to take in the cut ones;
 * - but the zoom never goes below `MIN_READABLE_ZOOM` (H6): cards outside the focus don't
 *   shrink the view past it (they may run off the edge), and a focus too wide for it is
 *   centred at that zoom.
 */
export function stepViewport(step: StoryStep, design: Design, size: { w: number; h: number }): Viewport {
  const area = visibleArea(size, !!step.callout);
  let box = focusBox(step, design);
  if (!box) return fitBox(null, area);
  const focus = box;
  const centred = (z: number): Viewport => ({
    x: area.w / 2 - (focus.x + focus.w / 2) * z,
    y: area.h / 2 - (focus.y + focus.h / 2) * z,
    zoom: z,
  });
  const frame = (b: Box, camera: boolean): Viewport => {
    const fit = fitBox(b, area, FRAME_MARGIN, 0.05);
    const zoom = Math.min(fit.zoom, 1.2);
    if (!camera || !step.camera) return { ...fit, zoom };
    // The step's own camera, held to the fitting zoom and slid to keep the box in view.
    const z = Math.min(step.camera.zoom, zoom);
    const clamp = (pos: number, lo: number, hi: number, room: number) => {
      if (lo + pos < FRAME_MARGIN) return FRAME_MARGIN - lo;
      if (hi + pos > room - FRAME_MARGIN) return room - FRAME_MARGIN - hi;
      return pos;
    };
    return {
      x: clamp(area.w / 2 - step.camera.x * z, b.x * z, (b.x + b.w) * z, area.w),
      y: clamp(area.h / 2 - step.camera.y * z, b.y * z, (b.y + b.h) * z, area.h),
      zoom: z,
    };
  };
  let v = frame(box, true);
  if (v.zoom < MIN_READABLE_ZOOM) return centred(MIN_READABLE_ZOOM);
  for (let round = 0; round < 8; round++) {
    const cut = cutCards(design, v, area);
    if (cut.length === 0) return v;
    const slid = slideClear(design, box, v, area);
    if (slid) return slid;
    const grown = frame(union(box, cut), false);
    // Taking in the cut cards would make every card too small: keep the focus readable.
    if (grown.zoom < Math.min(MIN_READABLE_ZOOM, v.zoom)) return v;
    box = union(box, cut);
    v = grown;
  }
  return frame(designBounds(design) ?? box, false);
}

/** The player's design on the stage, its spotlight dimming everything else (A6). */
function PlayerIso({ design, focus }: { design: Design; focus?: string[] | null }) {
  const { t } = useTranslation();
  const status = useRun((s) => s.status);
  const health = useTelemetry((s) => s.byId);
  const running = isActive(status) || status === "finished";
  const lit = useMemo(() => (focus && focus.length > 0 ? new Set(focus) : null), [focus]);
  const scene = useMemo(() => {
    const s = isoScene(design.nodes, design.edges, health, running, (n) => sceneName(t, n), lit);
    return (a: { theme: import("@katabox/stage").Theme }) => ({ ...s(a), alt: t("canvas.isoAlt", { count: design.nodes.length }) });
  }, [design, health, running, lit, t]);
  return <SceneView scene={scene} label={t("canvas.isoAlt", { count: design.nodes.length })} className="h-full w-full" pad={48} testId="player-iso" />;
}

function Callout({ step }: { step: StoryStep }) {
  const { t, i18n } = useTranslation();
  const c = step.callout;
  if (!c) return null;
  const fmt = (m: CalloutMetric, v: number) => {
    const n = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat(i18n.language, o).format(v);
    switch (m) {
      case "p95_ms":
        return t("player.ms", { v: n({ maximumFractionDigits: v < 10 ? 1 : 0 }) });
      case "error_rate":
        return n({ style: "percent", maximumFractionDigits: 1 });
      case "throughput_rps":
        return t("player.rps", { v: n({ maximumFractionDigits: 0 }) });
      case "cost_month":
        return n({ style: "currency", currency: "USD", maximumFractionDigits: 0 });
      case "lost":
        return n({ maximumFractionDigits: 0 });
    }
  };
  return (
    <aside className="absolute right-4 top-4 w-56 rounded-xl border bg-card p-4 shadow-sm" data-testid="callout">
      <div className="text-sm text-muted-foreground">{t(`player.metric.${c.metric}`)}</div>
      {c.before !== null && c.before !== undefined && (
        <div className="font-mono text-sm text-muted-foreground line-through" aria-label={t("player.before", { v: fmt(c.metric, c.before) })}>
          {fmt(c.metric, c.before)}
        </div>
      )}
      <div className="font-mono text-3xl tabular-nums">{fmt(c.metric, c.after)}</div>
      {c.target !== null && c.target !== undefined && (
        <div className="mt-1 text-xs text-muted-foreground">{t("player.target", { v: fmt(c.metric, c.target) })}</div>
      )}
    </aside>
  );
}

/** Screen 17: a second metric card while traffic plays: the busiest card, dimmed ones included (F6). */
function LoadCard({ step, design }: { step: StoryStep; design: Design | undefined }) {
  const { t } = useTranslation();
  const health = useTelemetry((s) => s.byId);
  if (!design || !step.run) return null;
  const ids = design.nodes.map((n) => n.id);
  let best: { id: string; util: number } | null = null;
  for (const id of ids) {
    const h = health[id];
    if (h && !h.down && (!best || h.util > best.util)) best = { id, util: h.util };
  }
  if (!best) return null;
  const node = design.nodes.find((n) => n.id === best!.id);
  const name = node ? sceneName(t, node) : best.id;
  return (
    <aside
      className={cn("absolute right-4 w-56 rounded-xl border bg-card p-4 shadow-sm", step.callout ? "top-44" : "top-4")}
      data-testid="load-card"
      aria-live="off"
    >
      <div className="text-sm text-muted-foreground">{t("player.busiest", { name })}</div>
      <div className="font-mono text-3xl tabular-nums">{best.util}%</div>
    </aside>
  );
}

export function Player({
  story,
  registry,
  onTry,
  header,
  onLastStep,
}: {
  story: Story;
  registry: Registry;
  /** "Try it yourself" with the step's design. */
  onTry?: (design: Design) => void;
  /** Left of the step counter (a back link and the title). */
  header?: React.ReactNode;
  /** Called once when the viewer reaches the last step (a concept card counts as played). */
  onLastStep?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const report = useReportError();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [replays, setReplays] = useState(0);
  const step = story.steps[index];
  const design = story.snapshots[step.snapshot];
  const pane = useRef<HTMLDivElement>(null);
  // A6: players (samples, concept cards, replays) open in Watch · Iso; 2D is one click away.
  const [iso, setIso] = useState(true);
  const size = useSize(pane);
  const [vp, setVp] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const vpRef = useRef(vp);
  const setView = useCallback((v: Viewport) => {
    vpRef.current = v;
    setVp(v);
  }, []);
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

  // Live telemetry for the cards while the player is open. On the way out the run stops and
  // the run settings the steps changed (preset, test, speed) go back to what they were.
  useEffect(() => {
    const { preset, problemTest, speed } = useRun.getState();
    const stopTelemetry = startTelemetry();
    return () => {
      stopTelemetry();
      useRun.getState().stop();
      useRun.setState({ preset, problemTest, speed });
    };
  }, []);

  // The camera: ease from where it is to the step's view (a cut with reduced motion).
  useEffect(() => {
    if (!design || size.w === 0) return;
    const to = stepViewport(step, design, size);
    if (reduced) {
      setView(to);
      return;
    }
    const from = vpRef.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = ease(Math.min(1, (now - t0) / PAN_MS));
      setView({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, zoom: from.zoom + (to.zoom - from.zoom) * k });
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // `replays` moves the camera back too.
  }, [step, design, size, reduced, replays, setView]);

  // Traffic: each step (or replay) starts its own run, or stops the last one.
  useEffect(() => {
    const run = useRun.getState();
    if (!design || !step.run) {
      run.stop();
      return;
    }
    const r = step.run;
    useRun.setState({
      preset: (r.preset ?? "normal") as SandboxPreset,
      problemTest: r.test && story.problemId ? { problem_id: story.problemId, test_id: r.test } : null,
      speed: r.speed,
    });
    run.start(design, { startS: r.start_s }).catch(report);
  }, [step, design, story.problemId, replays, report]);

  const go = useCallback((i: number) => setIndex(Math.max(0, Math.min(last, i))), [last]);

  // Arrow keys step through (unless typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  const caption = pick(lang, step.caption, step.caption_es, step.caption_pt);
  const next = index < last ? story.steps[index + 1] : null;
  const dots = story.steps.map((s, i) => ({ i, label: t("player.goTo", { n: i + 1, title: title(s) }) }));

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="player">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">{header}</div>
        <ToggleGroup type="single" variant="outline" size="sm" value={iso ? "iso" : "2d"} onValueChange={(v) => v && setIso(v === "iso")} aria-label={t("player.view")} className="ml-auto">
          <ToggleGroupItem value="2d" className="px-2.5 text-xs">
            {t("player.view2d")}
          </ToggleGroupItem>
          <ToggleGroupItem value="iso" className="px-2.5 text-xs">
            {t("player.viewIso")}
          </ToggleGroupItem>
        </ToggleGroup>
        <div className="shrink-0 font-mono text-xs text-muted-foreground" aria-live="polite" data-testid="step-counter">
          {t("player.stepOf", { n: index + 1, total: story.steps.length })}
        </div>
      </header>
      <div ref={pane} className="relative min-h-0 flex-1 bg-canvas">
        {design && !iso && (
          <DesignView design={design} registry={registry} viewport={vp} onViewportChange={setView} focus={step.focus} label={title(step)} testId="player-canvas">
            <PacketLayer />
          </DesignView>
        )}
        {design && iso && <PlayerIso design={design} focus={step.focus} />}
        <Callout step={step} />
        <LoadCard step={step} design={design} />
        <section
          className="absolute bottom-4 left-4 max-w-lg rounded-xl border bg-card p-4 shadow-sm"
          aria-labelledby="player-step-title"
          data-testid="caption"
        >
          <h2 id="player-step-title" className="font-display text-xl leading-snug">
            {t("player.stepTitle", { n: index + 1, title: title(step) })}
          </h2>
          <p className="mt-1 font-hand text-base leading-relaxed">
            <GlossaryText text={caption} />
          </p>
        </section>
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
        <div className="flex gap-2">
          <Button variant="outline" className="gap-1" disabled={index === 0} onClick={() => go(index - 1)}>
            <ChevronLeft aria-hidden className="size-4" />
            {t("player.previous")}
          </Button>
          <Button className="gap-1" disabled={!next} onClick={() => go(index + 1)}>
            <ChevronRight aria-hidden className="size-4" />
            {next ? t("player.nextTo", { title: title(next) }) : t("player.end")}
          </Button>
        </div>
        <ol className="flex items-center gap-1.5" aria-label={t("player.steps")}>
          {dots.map((d) => (
            <li key={d.i}>
              <button
                type="button"
                className={cn("block h-2 rounded-full bg-muted-foreground/40 transition-all", d.i === index ? "w-5 bg-primary" : "w-2")}
                aria-label={d.label}
                aria-current={d.i === index ? "step" : undefined}
                onClick={() => go(d.i)}
              />
            </li>
          ))}
        </ol>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2" onClick={() => setReplays((n) => n + 1)}>
            <RotateCcw aria-hidden className="size-4" />
            {t("player.replay")}
          </Button>
          {design && step.run && (
            <Button
              variant="outline"
              className="gap-2"
              title={t("player.sequenceLabel")}
              onClick={() => {
                const r = step.run!;
                openSequence(
                  r.test && story.problemId
                    ? { type: "test", design, problem_id: story.problemId, test_id: r.test }
                    : { type: "sandbox", design, preset: (r.preset ?? "normal") as SandboxPreset },
                );
              }}
            >
              <ListOrdered aria-hidden className="size-4" />
              {t("player.sequence")}
            </Button>
          )}
          {onTry && design && (
            <Button variant="outline" className="gap-2" onClick={() => onTry(design)}>
              <LayoutGrid aria-hidden className="size-4" />
              {t("player.try")}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
