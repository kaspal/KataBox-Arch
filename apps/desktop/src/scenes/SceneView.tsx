// A6: <Stage> in the app's theme and motion settings. Scenes follow the theme as it changes,
// show still frames in reduced motion (and with Motion: Off), and are decorative unless given
// a label (the page around them says the same in words).
import { useEffect, useState, useSyncExternalStore } from "react";
import { Stage, type SceneFn } from "@katabox/stage/react";
import type { ThemeId } from "@katabox/stage";
import { useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { watchTags } from "@/scenes/containTags";

function readTheme(): ThemeId {
  const v = typeof document === "undefined" ? undefined : document.documentElement.dataset.theme;
  return v === "ink" || v === "blueprint" ? v : "paper";
}

function subscribe(cb: () => void) {
  const o = new MutationObserver(cb);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  return () => o.disconnect();
}

export function useStageTheme(): ThemeId {
  return useSyncExternalStore(subscribe, readTheme, () => "paper");
}

export function SceneView({
  scene,
  className,
  label,
  view = "iso",
  step = 0,
  pad,
  testId,
  containTags,
}: {
  scene: SceneFn;
  className?: string;
  /** Accessible name; omitted = decorative (hidden from screen readers). */
  label?: string;
  view?: "2d" | "iso";
  step?: number;
  pad?: number;
  testId?: string;
  /** C0: widen the fit so grown name tags stay inside the frame (thumbnails). */
  containTags?: boolean;
}) {
  const theme = useStageTheme();
  const reduced = useReducedMotion();
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  useEffect(() => (containTags && svg ? watchTags(svg) : undefined), [containTags, svg]);
  return (
    <div className={cn("relative", className)} aria-hidden={label ? undefined : true} data-testid={testId} data-scene>
      <Stage scene={scene} theme={theme} view={view} step={step} reducedMotion={reduced} pad={pad} onSvg={containTags ? setSvg : undefined} className="h-full w-full" />
    </div>
  );
}

/** A looping step counter (the Home hero): advances every `ms`, still in reduced motion. */
export function useLoop(steps: number, ms: number): number {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced) return;
    const id = setInterval(() => setStep((s) => (s + 1) % steps), ms);
    return () => clearInterval(id);
  }, [reduced, steps, ms]);
  return reduced ? 0 : step;
}
