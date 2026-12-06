// A9: which cards an AI answer points at. Kept apart from the editor store, so a highlight is
// never part of the design or its undo history. The highlight clears on the next edit, on
// Escape and when the panel closes.
import { create } from "zustand";
import { useEditor } from "@/solve/store";

type AiFocus = {
  /** Cards marked with the AI outline. */
  highlight: string[];
  /** Bumped to ask the canvas to bring `ids` into view. */
  focus: { ids: string[]; n: number };
  /** Mark cards and bring them into view. Ids not on the canvas are dropped. */
  focusNodes: (ids: string[]) => void;
  clear: () => void;
};

export const useAiFocus = create<AiFocus>()((set, get) => ({
  highlight: [],
  focus: { ids: [], n: 0 },
  focusNodes: (ids) => {
    const present = new Set(useEditor.getState().doc.nodes.map((n) => n.id));
    const keep = ids.filter((id) => present.has(id));
    set({ highlight: keep, focus: { ids: keep, n: get().focus.n + 1 } });
  },
  clear: () => {
    if (get().highlight.length > 0) set({ highlight: [] });
  },
}));

// The next edit clears the highlight: the answer was about the design as it was.
useEditor.subscribe((s, prev) => {
  if (s.doc !== prev.doc) useAiFocus.getState().clear();
});
