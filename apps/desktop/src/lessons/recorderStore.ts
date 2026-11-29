// L0 · Lesson recorder (a developer tool): the lesson being recorded, held in memory while
// the app runs. Each step keeps the design as it was on the canvas; Export hands the draft to
// Rust, which writes `content/samples/<id>/` (the UI never touches the file system).
import { create } from "zustand";
import type { Callout, CalloutMetric, Camera, Design, DraftStep, LessonDraft, Nfr, StepMeasure, StepRun } from "@/bindings";

export type RecorderStep = Omit<DraftStep, "focus" | "camera" | "run" | "callout"> & {
  focus: string[];
  camera: Camera | null;
  run: StepRun | null;
  callout: Callout | null;
  /** A stable key for the list (steps move). */
  key: string;
  /** This step's run measured on its design, and on the previous step's (for `before`). */
  measure: StepMeasure | null;
  measureBefore: StepMeasure | null;
};

export type LessonMeta = Omit<LessonDraft, "steps" | "problem"> & { problem: string | null };

type RecorderState = {
  meta: LessonMeta;
  steps: RecorderStep[];
  /** The step open in the editor (index), if any. */
  editing: number | null;
  setMeta: (patch: Partial<LessonMeta>) => void;
  addStep: (step: RecorderStep) => void;
  updateStep: (i: number, patch: Partial<RecorderStep>) => void;
  removeStep: (i: number) => void;
  moveStep: (i: number, by: -1 | 1) => void;
  setEditing: (i: number | null) => void;
  loadDraft: (d: LessonDraft) => void;
  reset: () => void;
};

export const EMPTY_META: LessonMeta = { id: "", number: 0, title: "", title_es: "", summary: "", summary_es: "", problem: null, quiz: [] };

let nextKey = 0;
export const stepKey = () => `rec-${++nextKey}`;

export const useRecorder = create<RecorderState>()((set) => ({
  meta: EMPTY_META,
  steps: [],
  editing: null,
  setMeta: (patch) => set((s) => ({ meta: { ...s.meta, ...patch } })),
  addStep: (step) => set((s) => ({ steps: [...s.steps, step], editing: s.steps.length })),
  updateStep: (i, patch) => set((s) => ({ steps: s.steps.map((x, j) => (j === i ? { ...x, ...patch } : x)) })),
  removeStep: (i) =>
    set((s) => ({
      steps: s.steps.filter((_, j) => j !== i),
      editing: s.editing === i ? null : s.editing !== null && s.editing > i ? s.editing - 1 : s.editing,
    })),
  moveStep: (i, by) =>
    set((s) => {
      const j = i + by;
      if (j < 0 || j >= s.steps.length) return s;
      const steps = [...s.steps];
      [steps[i], steps[j]] = [steps[j], steps[i]];
      const editing = s.editing === i ? j : s.editing === j ? i : s.editing;
      return { steps, editing };
    }),
  setEditing: (editing) => set({ editing }),
  loadDraft: (d) =>
    set({
      // The lesson check (I1) rides along unchanged: the recorder doesn't edit it.
      meta: { id: d.id, number: d.number, title: d.title, title_es: d.title_es, summary: d.summary, summary_es: d.summary_es, problem: d.problem ?? null, quiz: d.quiz ?? [] },
      steps: d.steps.map((st) => ({ ...st, focus: st.focus ?? [], camera: st.camera ?? null, run: st.run ?? null, callout: st.callout ?? null, key: stepKey(), measure: null, measureBefore: null })),
      editing: null,
    }),
  reset: () => set({ meta: EMPTY_META, steps: [], editing: null }),
}));

/** The draft Export sends: the header and each step without the recorder's own fields. */
export function toDraft(meta: LessonMeta, steps: RecorderStep[]): LessonDraft {
  return {
    ...meta,
    steps: steps.map(({ key: _key, measure: _m, measureBefore: _b, ...st }) => st),
  };
}

/** Three significant figures, the way the samples write numbers (349, 83.9, 0.0105). */
export function sig3(v: number): number {
  if (v === 0 || !Number.isFinite(v)) return 0;
  const digits = 3 - Math.ceil(Math.log10(Math.abs(v)));
  const f = 10 ** Math.max(0, digits);
  const r = Math.round(v * f) / f;
  return digits < 0 ? Math.round(v / 10 ** -digits) * 10 ** -digits : r;
}

/** Two designs are one snapshot when they differ only in where the view was (as in Rust). */
export function sameSnapshot(a: Design, b: Design): boolean {
  return JSON.stringify({ ...a, viewport: null }) === JSON.stringify({ ...b, viewport: null });
}

/** The snapshot name a new step gets: the previous step's when the design is unchanged, else
 * the first `step-N.kbarch` no step uses. */
export function snapshotNameFor(design: Design, steps: RecorderStep[]): string {
  const same = [...steps].reverse().find((s) => sameSnapshot(s.design, design));
  if (same) return same.snapshot;
  const used = new Set(steps.map((s) => s.snapshot));
  let n = steps.length + 1;
  while (used.has(`step-${n}.kbarch`)) n++;
  return `step-${n}.kbarch`;
}

/** The target a callout shows by default: the problem's limit for that metric. */
export function defaultTarget(metric: CalloutMetric, nfr: Nfr | null): number | null {
  if (!nfr) return null;
  switch (metric) {
    case "p95_ms":
      return nfr.p95_ms;
    case "error_rate":
      return sig3(1 - nfr.availability);
    case "cost_month":
      return nfr.budget_usd;
    default:
      return null;
  }
}

/** A step's run in words for the list ("read-storm from 16 s"). */
export function runLabel(run: StepRun | null): string {
  if (!run) return "—";
  const what = run.test ?? run.preset ?? "?";
  return run.start_s ? `${what} @ ${run.start_s}s` : what;
}
