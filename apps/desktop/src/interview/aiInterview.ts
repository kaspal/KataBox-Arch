// A9.4: the AI interview under way, and its clock. The interview itself lives in user.db (Rust
// keeps the time, the pauses and the transcript); this store only says which one the problem
// page is running, so the bar and the chat show there.
import { useEffect, useState } from "react";
import { create } from "zustand";
import type { AiInterview, Phase } from "@/bindings";

export const PHASES: { id: Phase; minutes: number }[] = [
  { id: "requirements", minutes: 5 },
  { id: "estimates", minutes: 5 },
  { id: "design", minutes: 20 },
  { id: "deep_dive", minutes: 10 },
  { id: "wrap_up", minutes: 5 },
];
export const TOTAL_MS = PHASES.reduce((a, p) => a + p.minutes * 60_000, 0);

/** The phase at `elapsed` interview time, and the time left in it (as Rust works it out). */
export function phaseAt(elapsedMs: number): { phase: Phase; leftMs: number } {
  let end = 0;
  for (const p of PHASES) {
    end += p.minutes * 60_000;
    if (elapsedMs < end) return { phase: p.id, leftMs: end - elapsedMs };
  }
  return { phase: "wrap_up", leftMs: 0 };
}

type AiInterviewState = {
  problemId: string | null;
  session: number | null;
  run: (problemId: string, session: number) => void;
  stop: () => void;
};

export const useAiInterview = create<AiInterviewState>()((set) => ({
  problemId: null,
  session: null,
  run: (problemId, session) => set({ problemId, session }),
  stop: () => set({ problemId: null, session: null }),
}));

/** The interview time now: Rust's at the last answer, plus the wall time since unless paused. */
export function useInterviewElapsed(iv: AiInterview | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  const [at, setAt] = useState(() => Date.now());
  useEffect(() => setAt(Date.now()), [iv]);
  useEffect(() => {
    if (!iv || iv.paused || iv.ended_at !== null) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [iv]);
  if (!iv) return 0;
  if (iv.paused || iv.ended_at !== null) return iv.elapsed_ms;
  return Math.min(TOTAL_MS, iv.elapsed_ms + Math.max(0, now - at));
}
