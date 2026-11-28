// A6: <Stage> in the app's theme and motion settings. Scenes follow the theme as it changes,
// show still frames in reduced motion (and with Motion: Off), and are decorative unless given
// a label (the page around them says the same in words).
import { useEffect, useState, useSyncExternalStore } from "react";
import { Stage, type SceneFn } from "@katabox/stage/react";
import type { ThemeId } from "@katabox/stage";
import { useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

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
}: {
  scene: SceneFn;
  className?: string;
  /** Accessible name; omitted = decorative (hidden from screen readers). */
  label?: string;
  view?: "2d" | "iso";
  step?: number;
  pad?: number;
  testId?: string;
}) {
  const theme = useStageTheme();
  const reduced = useReducedMotion();
  return (
    <div className={cn("relative", className)} aria-hidden={label ? undefined : true} data-testid={testId} data-scene>
      <Stage scene={scene} theme={theme} view={view} step={step} reducedMotion={reduced} pad={pad} className="h-full w-full" />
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
