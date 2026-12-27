// The quiet check in the editor (ADR 0039): about a second after the last edit the design runs
// once in the background on normal traffic. Rust measures and finds the tip; this only decides
// when to ask, and forgets the answer the moment the design changes.
import { useEffect } from "react";
import { create } from "zustand";
import type { QuietCheck } from "@/bindings";
import { api } from "@/lib/api";
import { useAssignments } from "@/lib/queries";
import { parseBool, useSetting } from "@/lib/settings";
import { useAiInterview } from "@/interview/aiInterview";
import { useInterview } from "@/interview/interviewStore";
import { useProblemMode } from "@/solve/problem/context";
import { isActive, simKey, useRun } from "@/solve/run/runStore";
import type { NodeHealth } from "@/solve/run/telemetry";
import { toDesign, useEditor } from "@/solve/store";

/** How long the design must rest before it is checked. */
export const REST_MS = 1000;

type Quiet = {
  loads: Record<string, NodeHealth> | null;
  check: QuietCheck | null;
  /** Tips the user put away, by rule and part, for as long as the app runs. */
  away: ReadonlySet<string>;
  putAway: (key: string) => void;
};
export const useQuiet = create<Quiet>()((set) => ({
  loads: null,
  check: null,
  away: new Set(),
  putAway: (key) => set((s) => ({ away: new Set(s.away).add(key) })),
}));
export const forgetQuiet = () => {
  const s = useQuiet.getState();
  if (s.check || s.loads) useQuiet.setState({ check: null, loads: null });
};

export function useQuietSetting() {
  return useSetting<boolean>("canvas.quiet", true, parseBool, { mirror: true });
}

/** Outside the places where nobody may help: interviews and what a class assigned. */
export function useOnYourOwn(problemId: string | null): boolean {
  const interview = useInterview((s) => s.problemId), ai = useAiInterview((s) => s.problemId);
  const classes = useAssignments("student");
  if (!problemId) return true;
  if (problemId === interview || problemId === ai) return false;
  // Until the list is here, stay silent: a check cannot be taken back.
  if (!classes.data) return false;
  return !classes.data.some((v) => v.assignment.problems.includes(problemId));
}

/** Where the check would be a hint nobody may have: those places, and the cost challenge. */
export function useQuietAllowed(): boolean {
  const problem = useProblemMode();
  const own = useOnYourOwn(problem?.id ?? null);
  const c = problem?.brief.summary.challenge;
  return own && !(c && problem.brief.summary.status === "solved" && !c.solved);
}

export function useQuietCheck(): void {
  const [on] = useQuietSetting();
  const allowed = useQuietAllowed();
  const problemId = useProblemMode()?.id ?? null;
  const active = on && allowed;
  useEffect(() => {
    if (!active) {
      forgetQuiet();
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined, turn = 0, asked: string | null = null, busy = false;
    const key = () => simKey(toDesign(useEditor.getState()));
    const cancel = () => {
      turn++;
      clearTimeout(timer);
      if (busy) void api.quietStop().catch(() => {});
      busy = false;
    };
    const later = () => {
      cancel();
      asked = key();
      // The tip goes at once. The loads stay until the new ones slide in: a second later.
      if (useQuiet.getState().check) useQuiet.setState({ check: null });
      if (useEditor.getState().doc.nodes.length < 2) return forgetQuiet();
      timer = setTimeout(ask, REST_MS);
    };
    const ask = async () => {
      // A live run shows its own numbers; the check waits until it is over.
      if (isActive(useRun.getState().status) || useEditor.getState().dragging) {
        timer = setTimeout(ask, REST_MS);
        return;
      }
      const mine = ++turn;
      busy = true;
      const check = await api.quietCheck(toDesign(useEditor.getState()), problemId).catch(() => null);
      if (mine !== turn) return;
      busy = false;
      if (!check) return forgetQuiet();
      const loads = Object.fromEntries(check.loads.map((l) => [l.id, { util: l.util, queue: 0, down: false, overloaded: l.overloaded }]));
      useQuiet.setState({ check, loads });
    };
    later();
    const off = useEditor.subscribe((s, prev) => {
      if (s.doc === prev.doc) return;
      if (s.doc.id !== prev.doc.id) forgetQuiet();
      // Moving a part or writing a note changes nothing the simulator reads.
      if (!s.dragging && key() !== asked) later();
    });
    return () => {
      off();
      cancel();
      forgetQuiet();
    };
  }, [active, problemId]);
}
