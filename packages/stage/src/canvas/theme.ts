import { rgb, type RGB } from "./math";

export const FAMILIES = ["slab", "sand", "blue", "violet", "orange", "green", "yellow", "red", "slate"] as const;
export type Family = (typeof FAMILIES)[number];
export type Tone = "i" | "j" | "p" | "n";
export const THEME_NAMES = ["paper", "ink", "blueprint", "paper-hc", "ink-hc"] as const;
export type ThemeName = (typeof THEME_NAMES)[number];
/** Top, left side, right side, outline. */
export type Shades = [RGB, RGB, RGB, RGB];
export type StageTheme = {
  name: ThemeName;
  /** Light text on a dark floor. */
  dark: boolean;
  /** High contrast: full outlines, no floor lines, shadows or halos, and every state also has
   * its own line pattern (`MARKS`). */
  hc: boolean;
  bg: RGB;
  bg2: RGB;
  grid: RGB;
  gridAlpha: number;
  shadow: RGB;
  shadowAlpha: number;
  ink: RGB;
  muted: RGB;
  pill: RGB;
  rim: number;
  /** Dark and light text on a solid; the one that reads better is used. */
  label: RGB;
  light: RGB;
  /** Text on the dark slab. */
  onSlab: RGB;
  onTone: RGB;
  tone: Record<Tone, RGB>;
  fam: Record<Family, Shades>;
};

/** Lines on a solid that tell the state without its colour, for high contrast: a dash pattern
 * in px, and a second line inside for two of them. Sand (resting), slab and slate (walls, black
 * nodes) have none. */
export type Mark = { dash: readonly number[]; twice?: boolean };
export const MARKS: Partial<Record<Family, Mark>> = {
  blue: { dash: [] },
  green: { dash: [], twice: true },
  violet: { dash: [10, 4], twice: true },
  orange: { dash: [8, 4] },
  red: { dash: [3, 3] },
  yellow: { dash: [1.5, 5] },
};
export const MARK_W = 2.4;

const shades = (...h: string[]) => h.map(rgb) as Shades;

export const THEMES: Record<ThemeName, StageTheme> = {
  paper: {
    name: "paper", dark: false, hc: false,
    bg: rgb("#f5efe3"), bg2: rgb("#fbf7ee"), grid: rgb("#cdbf9f"), gridAlpha: 0.55,
    shadow: [84, 60, 24], shadowAlpha: 0.3, ink: rgb("#2b2721"), muted: rgb("#645d50"), pill: rgb("#fffdf8"), rim: 0.85,
    label: rgb("#2b2721"), light: rgb("#ffffff"), onSlab: rgb("#645d50"), onTone: rgb("#ffffff"),
    tone: { i: rgb("#176a61"), j: rgb("#a8481c"), p: rgb("#6a4bc4"), n: rgb("#2a64bd") },
    fam: {
      slab: shades("#fffdf8", "#ebe1cd", "#d8cab0", "#a69676"),
      sand: shades("#fffaf0", "#f1e7d5", "#d9cbb0", "#9d8d6d"),
      blue: shades("#dcebff", "#acd0f8", "#7fb1ea", "#4674ab"),
      violet: shades("#ece5ff", "#cabaff", "#a189ee", "#6a51b8"),
      orange: shades("#ffe3cc", "#ffbd8e", "#f0935a", "#ab5a24"),
      green: shades("#dbf5e0", "#a5e0b1", "#6fc486", "#35804b"),
      yellow: shades("#fff1c4", "#fbd878", "#e6b63f", "#96700f"),
      red: shades("#ffe0da", "#fcab9e", "#e5786a", "#a83f31"),
      slate: shades("#e6e8ee", "#bdc3d0", "#98a0b3", "#5d6579"),
    },
  },
  ink: {
    name: "ink", dark: true, hc: false,
    bg: rgb("#121317"), bg2: rgb("#1a1c21"), grid: rgb("#4a4f5a"), gridAlpha: 0.5,
    shadow: [0, 0, 0], shadowAlpha: 0.62, ink: rgb("#f3eee4"), muted: rgb("#aaa396"), pill: rgb("#26292f"), rim: 0.45,
    label: rgb("#1b1a18"), light: rgb("#f3eee4"), onSlab: rgb("#d5cec0"), onTone: rgb("#121317"),
    tone: { i: rgb("#5cc4b7"), j: rgb("#ffb066"), p: rgb("#b59cff"), n: rgb("#6aa8ff") },
    fam: {
      slab: shades("#363a43", "#282b32", "#1e2026", "#0c0d10"),
      sand: shades("#e9e2d4", "#bfb7a6", "#8c8474", "#39352d"),
      blue: shades("#b5d2ff", "#6da2f2", "#3f72c6", "#1b3763"),
      violet: shades("#d9ccff", "#a48bf7", "#6f55cb", "#33236e"),
      orange: shades("#ffcfab", "#f3965b", "#b9602b", "#5c2a0c"),
      green: shades("#aef0c4", "#52ca87", "#2a8f57", "#0f452a"),
      yellow: shades("#ffe9a3", "#f0c84c", "#b18d1c", "#574405"),
      red: shades("#ffbeb5", "#f27463", "#b53d2c", "#58170e"),
      slate: shades("#8d94a5", "#646b7c", "#474d5b", "#1c1f26"),
    },
  },
  // From the desktop's `tokens.css` (families, page, text and pointer labels); a test there
  // keeps both equal. A drawing on blue paper: dark bodies with light outlines.
  blueprint: {
    name: "blueprint", dark: true, hc: false,
    bg: rgb("#0b1730"), bg2: rgb("#0f1f3d"), grid: rgb("#34558c"), gridAlpha: 0.75,
    shadow: [2, 7, 18], shadowAlpha: 0.6, ink: rgb("#e4eeff"), muted: rgb("#8ea6cc"), pill: rgb("#13264a"), rim: 0.16,
    label: rgb("#04121f"), light: rgb("#eaf3ff"), onSlab: rgb("#e4eeff"), onTone: rgb("#04121f"),
    tone: { i: rgb("#6fe0d0"), j: rgb("#ffc27a"), p: rgb("#c2b0ff"), n: rgb("#8fd3ff") },
    fam: {
      slab: shades("#16294d", "#13264a", "#0d1b36", "#5d7fb5"),
      sand: shades("#2b4573", "#1e3358", "#13223d", "#9fb5d8"),
      blue: shades("#2a5fae", "#1c437f", "#112b55", "#7fb0f0"),
      violet: shades("#5b44b8", "#41308a", "#2a1f5c", "#ab97f5"),
      orange: shades("#a8562e", "#7a3c20", "#4f2614", "#f2a06a"),
      green: shades("#1f7a57", "#155a40", "#0d3a29", "#4fd69a"),
      yellow: shades("#866819", "#715812", "#4a390b", "#e6bf4d"),
      red: shades("#a83a45", "#7c2831", "#521a20", "#ff8a95"),
      slate: shades("#5f6e8c", "#48556f", "#2e394e", "#b9c9e4"),
    },
  },
  "paper-hc": {
    name: "paper-hc", dark: false, hc: true,
    bg: rgb("#fffcf5"), bg2: rgb("#fffcf5"), grid: rgb("#5c5446"), gridAlpha: 0,
    shadow: [0, 0, 0], shadowAlpha: 0, ink: rgb("#000000"), muted: rgb("#2e2a22"), pill: rgb("#ffffff"), rim: 0,
    label: rgb("#000000"), light: rgb("#ffffff"), onSlab: rgb("#000000"), onTone: rgb("#ffffff"),
    tone: { i: rgb("#0c4f48"), j: rgb("#7c2f0c"), p: rgb("#4b2ea3"), n: rgb("#1c4a8f") },
    fam: {
      slab: shades("#ffffff", "#f7f1e4", "#f4ede0", "#000000"),
      sand: shades("#fbf6ec", "#e9dfcc", "#b8ab92", "#000000"),
      blue: shades("#d7ebff", "#9ccaf7", "#5d97d6", "#000000"),
      violet: shades("#ebe3ff", "#c4b1ff", "#8a6fe0", "#000000"),
      orange: shades("#ffe0c7", "#ffb37d", "#e07f44", "#000000"),
      green: shades("#d6f5dc", "#97dfa6", "#4fb367", "#000000"),
      yellow: shades("#fff0b8", "#ffd66b", "#e0a92c", "#000000"),
      red: shades("#ffd9d3", "#ff9b8c", "#d9553f", "#000000"),
      slate: shades("#e6e8ee", "#bdc3d0", "#98a0b3", "#000000"),
    },
  },
  "ink-hc": {
    name: "ink-hc", dark: true, hc: true,
    bg: rgb("#000000"), bg2: rgb("#000000"), grid: rgb("#a49d90"), gridAlpha: 0,
    shadow: [0, 0, 0], shadowAlpha: 0, ink: rgb("#ffffff"), muted: rgb("#dcd6c9"), pill: rgb("#111214"), rim: 0,
    label: rgb("#000000"), light: rgb("#ffffff"), onSlab: rgb("#ffffff"), onTone: rgb("#000000"),
    tone: { i: rgb("#6fd0c4"), j: rgb("#ffc27a"), p: rgb("#c9b5ff"), n: rgb("#a9cbff") },
    fam: {
      slab: shades("#1f2024", "#16171a", "#0c0c0d", "#ffffff"),
      sand: shades("#ece5d6", "#c3bba9", "#7f7868", "#ffffff"),
      blue: shades("#a9cbff", "#5d97f0", "#2f5fb0", "#ffffff"),
      violet: shades("#d6c8ff", "#b9a4ff", "#5d42b8", "#ffffff"),
      orange: shades("#ffc49a", "#f08a4b", "#a8521f", "#ffffff"),
      green: shades("#9dedb8", "#3fc27a", "#1f7f4a", "#ffffff"),
      yellow: shades("#ffe58f", "#f0c43a", "#a2800f", "#ffffff"),
      red: shades("#ffb0a6", "#ff8d7c", "#a8301f", "#ffffff"),
      slate: shades("#b9bfcc", "#9aa2b3", "#474d5b", "#ffffff"),
    },
  },
};
