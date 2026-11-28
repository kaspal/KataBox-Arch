// The three palettes (D1): Paper (light, default), Ink (dark, default dark), Blueprint (dark,
// optional). Family colours come as [top, base, side]: the lit top, the body, the shaded side.
// Roles (D3): edge orange, compute blue, data violet, cache/work yellow, messaging green,
// ops/neutral sand. Red is for status only, always with an icon or a word.

export const FAMILIES = ["blue", "orange", "yellow", "green", "violet", "sand", "red"] as const;
export type Family = (typeof FAMILIES)[number];

export const THEME_IDS = ["paper", "ink", "blueprint"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export type Triple = readonly [top: string, base: string, side: string];

export interface PacketColours {
  req: string;
  res: string;
  trace: string;
  bad: string;
  info: string;
}

export interface Theme {
  id: ThemeId;
  dark: boolean;
  /** Outlines and wires. */
  ink: string;
  floor: string;
  grid: string;
  /** The contact shadow's centre colour (fades to transparent). */
  shadow: string;
  /** Text and icons drawn on family fills (top faces, 2D nodes). */
  text: string;
  /** Inner highlight on round tops. */
  hi: string;
  /** Flat card fill (2D cards, panels drawn on the stage). */
  card: string;
  /** Load-bar colour between ok and bad. */
  warn: string;
  fam: Record<Family, Triple>;
  pkt: PacketColours;
}

export const PAPER: Theme = {
  id: "paper",
  dark: false,
  ink: "#26231f",
  floor: "#ece3d2",
  grid: "#e0d5bf",
  shadow: "rgba(60,40,10,.18)",
  text: "#26231f",
  hi: "rgba(255,255,255,.55)",
  card: "#fffdf8",
  warn: "#d98a0b",
  fam: {
    blue: ["#d7ebff", "#9ccaf7", "#5d97d6"],
    orange: ["#ffe0c7", "#ffb37d", "#e07f44"],
    yellow: ["#fff0b8", "#ffd66b", "#e0a92c"],
    green: ["#d6f5dc", "#97dfa6", "#4fb367"],
    violet: ["#ebe3ff", "#c4b1ff", "#8a6fe0"],
    sand: ["#fbf6ec", "#e9dfcc", "#b8ab92"],
    red: ["#ffd9d3", "#ff9b8c", "#d9553f"],
  },
  pkt: { req: "#ff9a52", res: "#3fbf6a", trace: "#8a6fe0", bad: "#e5533d", info: "#3b7ddd" },
};

export const INK: Theme = {
  id: "ink",
  dark: true,
  ink: "#efe9dc",
  floor: "#1d1f23",
  grid: "#2c2f35",
  shadow: "rgba(0,0,0,.55)",
  text: "#16171a",
  hi: "rgba(255,255,255,.5)",
  card: "#24272c",
  warn: "#ffb547",
  fam: {
    blue: ["#a9cbff", "#5d97f0", "#2f5fb0"],
    orange: ["#ffc49a", "#f08a4b", "#a8521f"],
    yellow: ["#ffe58f", "#f0c43a", "#a2800f"],
    green: ["#9dedb8", "#3fc27a", "#1f7f4a"],
    violet: ["#d6c8ff", "#9a7ff5", "#5d42b8"],
    sand: ["#ece5d6", "#c3bba9", "#7f7868"],
    red: ["#ffb0a6", "#f0624c", "#a8301f"],
  },
  pkt: { req: "#ffa25c", res: "#4fe08a", trace: "#b59cff", bad: "#ff6b5e", info: "#6aa8ff" },
};

export const BLUEPRINT: Theme = {
  id: "blueprint",
  dark: true,
  ink: "#8fd3ff",
  floor: "#0d1d3b",
  grid: "#18315c",
  shadow: "rgba(0,0,0,.45)",
  text: "#eaf3ff",
  hi: "rgba(160,220,255,.35)",
  card: "#13264a",
  warn: "#ffc24b",
  fam: {
    blue: ["#2a5fae", "#1c437f", "#112b55"],
    orange: ["#a8562e", "#7a3c20", "#4f2614"],
    yellow: ["#866819", "#715812", "#4a390b"],
    green: ["#1f7a57", "#155a40", "#0d3a29"],
    violet: ["#5b44b8", "#41308a", "#2a1f5c"],
    sand: ["#2b4573", "#1e3358", "#13223d"],
    red: ["#a83a45", "#7c2831", "#521a20"],
  },
  pkt: { req: "#ffb15c", res: "#3ee6a0", trace: "#c2b0ff", bad: "#ff6b7a", info: "#4cc9ff" },
};

export const THEMES: Record<ThemeId, Theme> = { paper: PAPER, ink: INK, blueprint: BLUEPRINT };

export function themeOf(id: string | null | undefined): Theme {
  return (id && (THEMES as Record<string, Theme>)[id]) || PAPER;
}

/** Gradient ids are suffixed per theme (D4), so two themes on one page never share one. */
export const gradId = (t: Theme, f: Family): string => `stg-${t.id}-${f}`;
export const shadowId = (t: Theme): string => `stg-${t.id}-shadow`;

/** The colour of a load level: ok up to 60%, warn up to 85%, bad above. */
export function loadColour(t: Theme, load: number): string {
  return load > 0.85 ? t.pkt.bad : load > 0.6 ? t.warn : t.pkt.res;
}
