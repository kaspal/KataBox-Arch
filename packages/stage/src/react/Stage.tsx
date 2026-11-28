// <Stage>: draws a scene's display list for (theme, view, step), fits it once visible (D8),
// animates its packets from a pool while on screen, and shows still frames in reduced motion.
// The scene function is pure: it reads the app's data and returns layers, packet streams and
// a text alternative (D7).

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { mount, type VNode } from "../core/vnode";
import { themeOf, type Theme, type ThemeId } from "../core/theme";
import { PacketField, SvgPackets, type Stream } from "../runtime/packets";
import { browserFitDeps, fitWhenVisible, viewBoxFor, type FitDeps } from "../runtime/fit";
import { reducedMotion } from "../runtime/motion";

export type StageView = "2d" | "iso";

export interface SceneOutput {
  layers: VNode[];
  streams?: Stream[];
  /** Text alternative for this frame (screen readers, exported titles). */
  alt: string;
}

export type SceneFn = (args: { theme: Theme; view: StageView; step: number }) => SceneOutput;

export interface StageProps {
  scene: SceneFn;
  theme: ThemeId;
  view?: StageView;
  step?: number;
  /** Force still frames (the app's motion setting); the system preference always applies. */
  reducedMotion?: boolean;
  /** Pause packets (e.g. while the page is hidden behind a dialog). */
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Padding around the fitted drawing (px in scene units). */
  pad?: number;
  /** A fixed viewBox instead of fitting (thumbnails in a grid keep one scale). */
  viewBox?: string;
  /** Test seam: visibility and frame scheduling. */
  fitDeps?: FitDeps;
  /** Called with the stage's SVG element (export). */
  onSvg?: (svg: SVGSVGElement | null) => void;
}

export function Stage({ scene, theme, view = "iso", step = 0, reducedMotion: forceStill, paused, className, style, pad = 16, viewBox, fitDeps, onSvg }: StageProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  // One packet pool for the stage's lifetime: a new scene (every frame of a run) reuses it.
  const poolRef = useRef<SvgPackets | null>(null);
  const bodyRef = useRef<SVGGElement>(null);
  const pktRef = useRef<SVGGElement>(null);
  const [visible, setVisible] = useState(false);
  const t = themeOf(theme);
  const out = useMemo(() => scene({ theme: t, view, step }), [scene, t, view, step]);
  const still = !!forceStill || reducedMotion();

  // One DOM write per (scene, theme, view, step): D4.
  useLayoutEffect(() => {
    if (bodyRef.current) mount(bodyRef.current, out.layers);
  }, [out]);

  useEffect(() => {
    onSvg?.(svgRef.current);
    return () => onSvg?.(null);
  }, [onSvg]);

  // D8: fit when visible, retry until a valid size; again when the drawing changes.
  useEffect(() => {
    const svg = svgRef.current,
      body = bodyRef.current;
    if (!svg || !body || viewBox) return;
    const deps = fitDeps ?? browserFitDeps();
    return fitWhenVisible(
      svg,
      () => {
        const r = svg.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return null;
        const b = (body as unknown as SVGGraphicsElement).getBBox?.();
        return b && b.width > 0 && b.height > 0 ? { width: b.width, height: b.height } : null;
      },
      () => {
        const b = (body as unknown as SVGGraphicsElement).getBBox();
        svg.setAttribute("viewBox", viewBoxFor(b, pad));
      },
      deps,
    );
  }, [out, viewBox, pad, fitDeps]);

  // Off-screen scenes pause: only a visible stage runs its frame loop.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    return (fitDeps ?? browserFitDeps()).observe(svg, setVisible);
  }, [fitDeps]);

  useEffect(() => {
    const layer = pktRef.current;
    if (!layer) return;
    const backend = (poolRef.current ??= new SvgPackets(layer));
    const field = new PacketField();
    field.set(out.streams ?? []);
    if (still || paused || !visible || !out.streams?.length) {
      backend.clear();
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const n = field.at((now - t0) / 1000);
      backend.draw(field.out, n, t.ink);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      backend.clear();
    };
  }, [out, still, paused, visible, t]);

  return (
    <svg
      ref={svgRef}
      className={className}
      style={style}
      role="img"
      aria-label={out.alt}
      viewBox={viewBox}
      data-theme={theme}
      data-stage-view={view}
      data-still={still ? "true" : undefined}
    >
      <title>{out.alt}</title>
      <g ref={bodyRef} />
      <g ref={pktRef} />
    </svg>
  );
}
