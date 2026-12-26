// A pose is one still picture of a scene, described by things with stable ids. The stage
// moves from whatever is on screen to the next pose; scenes never animate anything.
import type { Family, Tone } from "./theme";

/** Everything is in world units: x to the right, y towards the reader, z up. */
export type Piece = {
  /** Centre on the floor plane, and the height of the underside. */
  x: number;
  y: number;
  z?: number;
  w?: number;
  d?: number;
  h?: number;
  /** Corner radius; half the width makes a disc. */
  r?: number;
  f?: Family;
  /** 0 to 1: faded towards the background (out of the range, ruled out). */
  dim?: number;
  /** 0 to 1: a halo (the pivot, the answer). */
  glow?: number;
  /** Text on the solid; "\n" splits lines. */
  t?: string;
  /** Font size in world units. */
  fs?: number;
  /** "front": on the front face, moving to the top seen from above. "top": on the top. */
  lt?: "front" | "top";
  /** Text starts at the left edge instead of the middle (table cells, outline lines). */
  left?: boolean;
  /** Distance of the text from the top edge of the front face (tall bars). */
  lh?: number;
  /** The text is regular weight and quiet (an empty slot's mark, a faint weight). */
  quiet?: boolean;
  /** Drawn below everything else (trays, floors). */
  flat?: boolean;
  /** An empty place: outline only. */
  ghost?: boolean;
  /** No shadow. */
  ns?: boolean;
  /** The height the shadow falls on. */
  fl?: number;
  // How it gets here, when it moves:
  /** Arc height over the row, and sideways swing in front of it. */
  hop?: number;
  lane?: number;
  /** Delay and duration in ms. */
  dl?: number;
  du?: number;
  /** How far above its place a new piece starts. */
  in?: number;
};

/** A named pointer under (or beside) a place: i, j, head… */
export type Pin = { id: string; x: number; y: number; z?: number; t: string; c: Tone; /** Points at this piece from above instead. */ above?: boolean };
/** The label that says what is happening, tied to a piece. */
export type Callout = { at: string; t: string; c?: Tone; /** Only names a role the colour already shows: left out where it would cover a value. */ weak?: boolean };
/** Quiet text next to things: index numbers, row names, notes. Always upright, in px. */
export type Tag = {
  id: string;
  x: number;
  y: number;
  z?: number;
  t: string;
  /** Which side of the point the text goes, first choice first. */
  /** "edge" is a tray's front edge: on it in the isometric view, under it from above.
   * "over" starts at the point and sits above it (a row's name), "under" below it. */
  side?: "below" | "above" | "left" | "right" | "center" | "start" | "edge" | "over" | "under";
  /** Extra distance in px. */
  gap?: number;
  size?: number;
  tone?: "muted" | "ink" | Tone;
  bold?: boolean;
  /** A small plate behind the text. */
  chip?: boolean;
  /** May be dropped when there is no room (index numbers next to a pin). */
  weak?: boolean;
  /** May be nudged to free space. */
  loose?: boolean;
  /** Never moved, not even to keep it on screen (it scrolls with its table). */
  fixed?: boolean;
  /** Half the width of the round solid it lies under (world units): it may also go beside it. */
  beside?: number;
};
export type Edge = {
  id: string;
  a: string;
  b: string;
  f?: Family;
  /** Arrow at b. */
  arrow?: boolean;
  dash?: boolean;
  /** Sideways bulge in world units (two edges between the same nodes, links). */
  bend?: number;
  t?: string;
  strong?: boolean;
  dim?: boolean;
};
/** A line through points (a path over a grid, a segment, a hull). */
export type Line = {
  id: string;
  pts: [number, number, number][];
  c: Tone | "muted" | "ink";
  w?: number;
  dash?: boolean;
  arrow?: boolean;
  closed?: boolean;
  fill?: boolean;
  /** Under the solids instead of over them. */
  under?: boolean;
};
export type Box = [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number];

export type Pose = {
  pieces: Record<string, Piece>;
  pins?: Pin[];
  call?: Callout | null;
  tags?: Tag[];
  edges?: Edge[];
  lines?: Line[];
  /** The part that matters now: kept in view when the whole does not fit legibly. */
  focus?: Box;
  /** How long the move takes (ms). */
  mv?: number;
};

/** How a scene is filmed; the same for every pose of one run, so the camera stays calm. */
export type Shot = {
  box: Box;
  /** What `box` really holds, when much of it is empty (a short strip in front of a long
   * row): the picture is fitted to these instead. */
  parts?: Box[];
  /** The view from above, or from the front (bars, towers). */
  flat: "top" | "front";
  /** Isometric turn in degrees: 45, or 0 for trees and graphs. */
  yaw: number;
  /** How steeply the isometric view looks down, in degrees (35 unless a scene needs more). */
  pitch?: number;
  /** Room for labels around the box, in px, at each side: top, right, bottom, left. */
  room: [number, number, number, number];
  /** Labels that always lie right above and below the box, in px: the controls in the
   * corners keep clear of them too. */
  clear?: [top: number, bottom: number, /** The labels above reach past the box at the sides. */ wide?: boolean];
  /** The smallest text on a solid, in world units, and where it sits. */
  text: { fs: number; at: "front" | "top" } | null;
  /** Always seen from above (decision, plane, relations). */
  only2d?: boolean;
  floor?: number;
  /** Largest pixels per world unit. */
  kmax?: number;
};
