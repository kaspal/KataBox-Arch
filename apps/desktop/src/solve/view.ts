// 2D and Iso (ADR 0038): two views of one design, both to edit in. The view a design opens in
// comes from Settings → "Systems open in": 2D ("edit"), Iso ("watch"), or the last one used,
// remembered here per screen in localStorage.
import { create } from "zustand";
import type { ViewName } from "@/flow/flow";

export type CanvasView = "edit" | "watch";

const KEY = "katabox-arch.view.";

export function rememberedView(screen: string): CanvasView | null {
  try {
    const v = localStorage.getItem(KEY + screen);
    return v === "edit" || v === "watch" ? v : null;
  } catch {
    return null;
  }
}

function remember(screen: string, v: CanvasView) {
  try {
    localStorage.setItem(KEY + screen, v);
  } catch {
    // Storage unavailable: the setting's default applies next time.
  }
}

export const useCanvasView = create<{ view: CanvasView; screen: string; open: (screen: string, pref: "edit" | "watch" | "remember") => void; set: (v: CanvasView) => void }>()(
  (set, get) => ({
    view: "edit",
    screen: "sandbox",
    open: (screen, pref) => set({ screen, view: pref === "remember" ? (rememberedView(screen) ?? "edit") : pref }),
    set: (view) => {
      remember(get().screen, view);
      set({ view });
    },
  }),
);

/** The view on screen, as the diagram names it: what a saved picture or video shows. */
export const shownView = (): ViewName => (useCanvasView.getState().view === "edit" ? "2d" : "iso");
