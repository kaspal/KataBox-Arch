// The left navigation (icons with words, D7). Settings sits at the bottom of the rail.
import { BookOpen, ChartColumn, CirclePlay, GraduationCap, House, LayoutGrid, List, SlidersHorizontal, type LucideIcon } from "lucide-react";

export type NavItem = {
  to: "/" | "/learn" | "/problems" | "/sandbox" | "/guide" | "/samples" | "/progress" | "/settings";
  labelKey:
    | "nav.home"
    | "nav.learn"
    | "nav.problems"
    | "nav.sandbox"
    | "nav.guide"
    | "nav.samples"
    | "nav.progress"
    | "nav.settings";
  icon: LucideIcon;
  /** Pages that belong to it but have their own address. */
  also?: readonly string[];
};

export const NAV: NavItem[] = [
  { to: "/", labelKey: "nav.home", icon: House },
  { to: "/learn", labelKey: "nav.learn", icon: GraduationCap, also: ["/practice", "/grow", "/story", "/paths", "/flaws", "/replays", "/gameday", "/estimate", "/daily", "/review"] },
  { to: "/problems", labelKey: "nav.problems", icon: List, also: ["/interview", "/author", "/classroom"] },
  { to: "/sandbox", labelKey: "nav.sandbox", icon: LayoutGrid },
  { to: "/guide", labelKey: "nav.guide", icon: BookOpen, also: ["/patterns", "/decide", "/numbers", "/glossary"] },
  { to: "/samples", labelKey: "nav.samples", icon: CirclePlay },
  { to: "/progress", labelKey: "nav.progress", icon: ChartColumn },
];

export const SETTINGS_NAV: NavItem = { to: "/settings", labelKey: "nav.settings", icon: SlidersHorizontal };
