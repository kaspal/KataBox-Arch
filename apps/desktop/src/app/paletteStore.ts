// Is the search (Ctrl K) open? The rail, the shortcut and Home's search box all open it.
import { create } from "zustand";

export const usePalette = create<{ open: boolean; set: (open: boolean) => void }>((set) => ({ open: false, set: (open) => set({ open }) }));
