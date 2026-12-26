// The one place where the living diagram meets React: it owns the canvas, its size, the theme,
// the fonts and whether the picture may move. What to draw comes in as plain data.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ThemeName } from "@katabox/stage/canvas";
import { useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { GLYPHS } from "@/solve/glyphs";
import { Flow, type FlowOptions, type Source, type ViewName } from "./flow";
import { glyphPath } from "./glyph";
import { STORY_GLYPHS } from "./glyphs";
import { baseOf, SLOT, variantOf } from "./kinds";
import { addMover } from "./moving";
import type { Diagram, PartLoad, Words } from "./types";

const paths = new Map<string, Path2D | null>();
export const glyphOf = (kind: string): Path2D | null => {
  if (!paths.has(kind)) {
    const own = STORY_GLYPHS[kind === SLOT ? "ask" : (variantOf(kind)?.glyph ?? "")], base = GLYPHS[baseOf(kind)];
    paths.set(kind, own ? (typeof Path2D === "undefined" ? null : new Path2D(own)) : base ? glyphPath(base) : null);
  }
  return paths.get(kind)!;
};

/** The canvas theme of the page: its palette, or that palette's high-contrast form. */
export function pageTheme(): ThemeName {
  const root = document.documentElement, name = root.dataset.theme, dark = root.classList.contains("dark");
  if (root.classList.contains("hc")) return dark ? "ink-hc" : "paper-hc";
  return name === "blueprint" ? "blueprint" : dark || name === "ink" ? "ink" : "paper";
}
export function usePageTheme(): ThemeName {
  const [theme, set] = useState(pageTheme);
  useEffect(() => {
    const read = () => set(pageTheme());
    const o = new MutationObserver(read);
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] });
    read();
    return () => o.disconnect();
  }, []);
  return theme;
}

export type FlowViewProps = Omit<FlowOptions, "glyph"> & {
  diagram: Diagram;
  view?: ViewName;
  /** What a run measured; leave out for a picture that claims nothing. */
  measured?: Record<string, PartLoad> | null;
  source?: Source;
  /** The wires in the order a run's frames count them. */
  edges?: readonly string[];
  playing?: boolean;
  /** Slide to a new design over this many ms. */
  ms?: number;
  words?: Words;
  /** What the picture shows, for someone who does not see it. Empty: decoration. */
  label: string;
  /** A small picture among others: it takes turns. */
  small?: boolean;
  theme?: ThemeName;
  className?: string;
  testId?: string;
  onFlow?: (flow: Flow | null) => void;
  /** It is (or is no longer) this picture's turn to move. */
  onTurn?: (moving: boolean) => void;
  children?: ReactNode;
};

export function FlowView(props: FlowViewProps) {
  const { diagram, view = "iso", measured = null, source = "calm", edges, playing = true, ms = 0, words, label, small = false, theme, className, testId, onFlow, onTurn, children } = props;
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [flow, setFlow] = useState<Flow | null>(null);
  const reduced = useReducedMotion(), page = usePageTheme(), first = useRef(true);
  const { pad, kmax, names, tags, grid, bare, exact, notes, fps } = props;
  const opts = useRef<Omit<FlowOptions, "glyph">>({});
  opts.current = Object.fromEntries(Object.entries({ pad, kmax, names, tags, grid, bare, exact, notes, fps: fps ?? (small ? 30 : 0), loads: props.loads }).filter(([, v]) => v !== undefined));

  useLayoutEffect(() => {
    const cv = canvas.current, el = host.current;
    if (!cv || !el) return;
    let f: Flow;
    try {
      f = new Flow(cv, { ...opts.current, glyph: glyphOf });
    } catch {
      return; // No canvas (tests): the page still says what the picture shows.
    }
    f.setTheme(theme ?? pageTheme());
    f.setReduced(reduced);
    f.setView(view, false);
    f.setSource(source, edges);
    if (words) f.setWords(words);
    f.setLoads(measured);
    f.show(diagram);
    const size = () => f.size(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
    size();
    const ro = new ResizeObserver(size);
    ro.observe(el);
    const done = addMover(el, small, (on) => {
      f.hold(on);
      onTurn?.(!on);
    });
    let gone = false;
    document.fonts?.ready.then(() => !gone && f.fontsReady()).catch(() => {});
    first.current = true;
    setFlow(f);
    onFlow?.(f);
    return () => {
      gone = true;
      done();
      ro.disconnect();
      f.destroy();
      setFlow(null);
      onFlow?.(null);
    };
    // The engine lives as long as the canvas; everything else is handed to it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const optKey = JSON.stringify(opts.current), optWas = useRef(optKey);
  useLayoutEffect(() => {
    if (!flow || optWas.current === optKey) return;
    optWas.current = optKey;
    flow.setOptions(opts.current);
  }, [flow, optKey]);
  useLayoutEffect(() => flow?.setTheme(theme ?? page), [flow, theme, page]);
  useLayoutEffect(() => flow?.setReduced(reduced), [flow, reduced]);
  useLayoutEffect(() => {
    if (words) flow?.setWords(words);
  }, [flow, words]);
  useLayoutEffect(() => {
    if (flow && !first.current) flow.show(diagram, ms);
    first.current = false;
    // A new speed alone is not a new design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, diagram]);
  useLayoutEffect(() => flow?.setLoads(measured), [flow, measured]);
  useLayoutEffect(() => flow?.setSource(source, edges), [flow, source, edges]);
  useLayoutEffect(() => flow?.setPlaying(playing), [flow, playing]);
  useLayoutEffect(() => flow?.setView(view), [flow, view]);

  return (
    <div ref={host} className={cn("relative overflow-hidden", className)} data-testid={testId} data-view={view} data-parts={diagram.parts.length}>
      <canvas ref={canvas} className="absolute inset-0 size-full" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })} />
      {children}
    </div>
  );
}
