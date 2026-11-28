// Step state for a stage: next, previous, go, and autoplay that waits in reduced motion.
// Keys: ← → step, R replays the step, Space pauses autoplay.

import { useCallback, useEffect, useRef, useState } from "react";
import { reducedMotion } from "../runtime/motion";

export interface UseStageOpts {
  steps: number;
  /** Autoplay: ms per step. */
  stepMs?: number;
  initial?: number;
  reducedMotion?: boolean;
}

export function useStage({ steps, stepMs = 1500, initial = 0, reducedMotion: force }: UseStageOpts) {
  const [step, setStep] = useState(Math.max(0, Math.min(steps - 1, initial)));
  const [playing, setPlaying] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const go = useCallback((i: number) => setStep(Math.max(0, Math.min(steps - 1, i))), [steps]);
  const next = useCallback(() => setStep((s) => Math.min(steps - 1, s + 1)), [steps]);
  const prev = useCallback(() => setStep((s) => Math.max(0, s - 1)), []);
  const replay = useCallback(() => setReplayKey((k) => k + 1), []);

  useEffect(() => {
    if (!playing || force || reducedMotion()) return;
    timer.current = setInterval(() => {
      setStep((s) => {
        if (s >= steps - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, stepMs);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [playing, force, steps, stepMs]);

  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (!p && step >= steps - 1) setStep(0);
      return !p;
    });
  }, [step, steps]);

  const onKeyDown = useCallback(
    (e: { key: string; preventDefault(): void; target: EventTarget | null }) => {
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("input,textarea,select,[contenteditable=true]")) return;
      if (e.key === "ArrowRight") (next(), e.preventDefault());
      else if (e.key === "ArrowLeft") (prev(), e.preventDefault());
      else if (e.key === "r" || e.key === "R") replay();
      else if (e.key === " ") (toggle(), e.preventDefault());
    },
    [next, prev, replay, toggle],
  );

  return { step, go, next, prev, playing, toggle, replay, replayKey, onKeyDown, steps };
}
