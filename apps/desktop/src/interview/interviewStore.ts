// I3 · Interview mode: the interview in progress (one at a time), held while the app runs.
// The clock is the UI's: interviews are practice, not judging (the rubric is computed in Rust).
import { create } from "zustand";
import type { InterviewAsk, InterviewRubric } from "@/bindings";

export const INTERVIEW_MINUTES = 45;

export type InterviewPhase = "requirements" | "design" | "debrief";

type InterviewState = {
  problemId: string | null;
  phase: InterviewPhase;
  /** When the interview started and ended (ms since the epoch). */
  startedAt: number;
  endedAt: number | null;
  asked: InterviewAsk[];
  rubric: InterviewRubric | null;
  start: (problemId: string, now: number) => void;
  ask: (q: InterviewAsk) => void;
  toDesign: () => void;
  finish: (rubric: InterviewRubric, now: number) => void;
  quit: () => void;
};

export const useInterview = create<InterviewState>()((set) => ({
  problemId: null,
  phase: "requirements",
  startedAt: 0,
  endedAt: null,
  asked: [],
  rubric: null,
  start: (problemId, now) => set({ problemId, phase: "requirements", startedAt: now, endedAt: null, asked: [], rubric: null }),
  ask: (q) => set((s) => (s.asked.includes(q) ? s : { asked: [...s.asked, q] })),
  toDesign: () => set({ phase: "design" }),
  finish: (rubric, now) => set({ phase: "debrief", rubric, endedAt: now }),
  quit: () => set({ problemId: null, phase: "requirements", startedAt: 0, endedAt: null, asked: [], rubric: null }),
}));

/** "mm:ss" for a number of seconds (negative: over time, shown with a minus). */
export function clock(seconds: number): string {
  const s = Math.abs(Math.round(seconds));
  const text = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return seconds < 0 ? `−${text}` : text;
}
