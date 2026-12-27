// The questions about a submitted design (ADR 0041): which ones there are, which one is on the
// canvas. Rust measures, orders and remembers; this asks once the results are open, and
// forgets when they close.
import { useEffect } from "react";
import { create } from "zustand";
import type { AskItem, AskList, Design, ReviewAnswer, Strict } from "@/bindings";
import { api } from "@/lib/api";
import { useOnYourOwn } from "@/solve/quiet/quietStore";
import { toDesign, useEditor } from "@/solve/store";

type Ask = {
  /** null: nothing is asked here, or the answer isn't here yet. */
  list: AskList | null;
  /** The key of the question the canvas shows. */
  chosen: string | null;
  choose: (key: string | null) => void;
  /** Strict mode takes the results' place: running, or what it found. */
  strict: Strict | "running" | null;
  /** The same as questions, so the canvas shows a loss one way. */
  losses: AskList | null;
  /** Remember an answer; `null` opens the question again. */
  answer: (design: Design, problemId: string, key: string, answer: ReviewAnswer | null) => Promise<void>;
};

export const useAsk = create<Ask>()((set, get) => ({
  list: null,
  chosen: null,
  strict: null,
  losses: null,
  choose: (chosen) => set({ chosen }),
  answer: async (design, problemId, key, answer) => {
    const put = (a: ReviewAnswer | null) => set((s) => (s.list ? { list: { ...s.list, items: s.list.items.map((x) => (x.key === key ? { ...x, answer: a } : x)) } } : s));
    const was = get().list?.items.find((x) => x.key === key)?.answer ?? null;
    put(answer);
    try {
      await api.answerAsk(design, problemId, key, answer);
    } catch (e) {
      put(was);
      throw e;
    }
  },
}));

/** The question on the canvas. */
export const useChosenAsk = (): AskItem | null => useAsk((s) => shown(s)?.items.find((x) => x.key === s.chosen) ?? null);
/** What the canvas picks from: strict mode's losses while it is open, else the questions. */
const shown = (s: Ask) => (s.strict ? s.losses : s.list);
export const useShownAsks = (): AskList | null => useAsk(shown);

/** A loss as a question about its part. */
export const lossKey = (part: string) => `off:${part}`;

/** Switch every part off, one at a time. Answers the part to look at first. */
export async function runStrict(problemId: string): Promise<Strict | null> {
  useAsk.setState({ strict: "running", losses: null, chosen: null });
  try {
    const s = await api.strictRun(toDesign(useEditor.getState()), problemId);
    // Closed while it ran.
    if (useAsk.getState().strict !== "running") return null;
    if (!s) {
      useAsk.setState({ strict: null });
      return null;
    }
    const items: AskItem[] = s.losses.map((l) => ({ key: lossKey(l.part), about: { about: "switched_off", part: l.part, loss: l }, answer: null }));
    useAsk.setState({ strict: s, losses: { solved: true, measured: true, at_s: s.at_s, items } });
    return s;
  } catch (e) {
    useAsk.setState({ strict: null });
    throw e;
  }
}
export function closeStrict() {
  if (useAsk.getState().strict === "running") void api.reviewAsksStop().catch(() => {});
  useAsk.setState({ strict: null, losses: null, chosen: null });
}

/** Ask about the design whose results are open: the quick questions at once, those that need
 * the parts switched off when that is measured. `false` where nobody may help. */
export function useAskAbout(problemId: string | null, submission: number): boolean {
  const allowed = useOnYourOwn(problemId);
  useEffect(() => {
    if (!allowed || !problemId) return;
    let gone = false, busy = true;
    const design = toDesign(useEditor.getState());
    const load = async (measure: boolean) => {
      const list = await api.reviewAsks(design, problemId, measure).catch(() => null);
      if (gone || !list) return false;
      useAsk.setState({ list });
      return true;
    };
    void load(false)
      .then((some) => some && load(true))
      .then((measured) => {
        busy = false;
        // The parts could not be tried: what is here is all there is.
        if (!gone && measured === false) useAsk.setState((s) => (s.list ? { list: { ...s.list, measured: true } } : s));
      });
    return () => {
      gone = true;
      if (busy) void api.reviewAsksStop().catch(() => {});
      closeStrict();
      useAsk.setState({ list: null });
    };
  }, [allowed, problemId, submission]);
  return allowed;
}
