// The Solve page is the Sandbox layout with a problem: the toolbar submits, Run plays the
// problem's tests, and the inspector gains a Brief tab. Pages without a problem (the Sandbox)
// provide nothing.
import { createContext, useContext } from "react";
import { useTranslation } from "react-i18next";
import type { ProblemBrief, SubmitResult, TestResult } from "@/bindings";
import { contentLang, pick } from "@/lib/lang";

/** The last submission, while its results are on screen. */
export type Results = {
  result: SubmitResult;
  /** The test the canvas is replaying. */
  playing: string | null;
  replay: (test: TestResult) => void;
  /** Play the calm day, without `part` when there is one (a question, ADR 0041). */
  playLoss: (part: string | null, startS: number) => void;
  close: () => void;
  /** Strict mode takes the results' place (ADR 0041). */
  strict: () => void;
};

export type ProblemMode = {
  id: string;
  brief: ProblemBrief;
  submitting: boolean;
  submit: () => void;
  results: Results | null;
  /** Bring the last results back, when there are some for the design as it is. */
  reopen: (() => void) | null;
};

export const ProblemContext = createContext<ProblemMode | null>(null);

export function useProblemMode(): ProblemMode | null {
  return useContext(ProblemContext);
}

/** A judged test's name in the content language. Results carry English and Spanish; the
 * Portuguese name comes from the brief's test of the same id (ADR 0026), else the English. */
export function useTestName(): (x: { id: string; name: string; name_es: string }) => string {
  const { i18n } = useTranslation();
  const brief = useProblemMode()?.brief;
  const lang = contentLang(i18n.language);
  return (x) => pick(lang, x.name, x.name_es, brief?.tests.find((b) => b.id === x.id)?.name_pt);
}
