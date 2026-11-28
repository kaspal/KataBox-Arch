// Edit · 2D / Watch · Iso (A5, D5): two views of one design. Editing happens in 2D (React
// Flow); Watch · Iso draws the same design on the stage from the run's frames. The view a
// design opens in comes from Settings → "Systems open in" (edit, watch, or the last one per
// screen, remembered here per screen in localStorage).
import { create } from "zustand";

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
