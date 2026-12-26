// The canvas stage: rounded solids on one Canvas 2D, one camera for Iso and 2D, and moves
// that start from whatever is on screen. A second renderer beside the SVG one; the two share
// no code. Scene builders make a `Shot` and one `Pose` per step; `Stage` draws them.
export { Stage, planOf, type StageOptions, type View } from "./stage";
export { problemsOf, ZOOMED } from "./verify";
export { boxesOf, fit, MIN_PX, padsFor, STILL, type Camera, type UserView, type Viewport } from "./camera";
export { Motion, MOVE_MS, solidOf, swapMs, type Solid } from "./motion";
export { contrast, DIM, faceColour, labelColour } from "./draw";
export { MONO } from "./shape";
export { css, type Rect, type RGB, type Vec2 } from "./math";
export { FAMILIES, MARK_W, MARKS, THEME_NAMES, THEMES, type Family, type Mark, type Shades, type StageTheme, type ThemeName, type Tone } from "./theme";
export type { Placed } from "./arrange";
export type { Box, Callout, Edge, Line, Piece, Pin, Pose, Shot, Tag } from "./types";
