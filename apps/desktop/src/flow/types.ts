// The living diagram's input (ADR 0037). Positions are the design's own px (a part's centre);
// nothing here knows about React, the store or the simulator.

import type { FlowStream, FlowTrip } from "./story";

/** What a wire carries: a request and its answer, a message, or a copy of data. */
export type WireKind = "request" | "message" | "copy";

/** Lines drawn on the floor around a part. Each has its own pattern, not only its own colour. */
export type RingState = "select" | "hover" | "source" | "ok" | "blocked" | "mark";

export type PartState = "ok" | "hot" | "dead";

export type FlowPart = {
  id: string;
  /** A component kind of the registry, or a drawing of one (`variant`). */
  kind: string;
  /** The part's centre, in design px. */
  x: number;
  y: number;
  /** What it is called, and the product under it. */
  name: string;
  sub?: string;
  /** How many copies run (1 when absent). Up to four are drawn; from five a number says it. */
  copies?: number;
  /** Not part of the current step: faded. */
  dim?: boolean;
  ring?: RingState;
  /** A calm picture may hold a state still (a dead server in the Guide). */
  state?: PartState;
  /** Draw at the cache: nothing in it yet. */
  empty?: boolean;
  /** Letters in the line of a queue in a calm picture (a run measures its own). */
  waiting?: number;
  /** People on a client (0 to 9); absent: a small crowd. */
  people?: number;
  /** Dark, but nothing is wrong with it (it is closed): no word says that it is down. */
  closed?: boolean;
  /** It has just come: a soft ring lies round it. */
  fresh?: boolean;
};

export type FlowWire = {
  id: string;
  from: string;
  to: string;
  kind: WireKind;
  /** Its corners from centre to centre, when a scene lays its own wires; absent: the router finds the way. */
  path?: readonly (readonly [number, number])[];
  /** Line pattern of the protocol, so the kind never rests on colour alone. */
  dash?: "solid" | "dashed" | "dotted";
  /** A short name on the wire ("HTTP"). */
  label?: string;
  /** Always, or (absent) while it is pointed at or selected; false: never. */
  labelShown?: boolean;
  dim?: boolean;
  /** Its arrow points back to `from`: everything on it travels that way. */
  flip?: boolean;
  ring?: "select" | "hover" | "mark";
  /** How busy a calm loop looks here (1 = a few balls). Never a measurement. */
  rate?: number;
  /** The share (0 to 1) a calm picture turns away at the far end, as a rate limiter does. */
  refused?: number;
  /** A measured rate, written on the wire when the picture stands still. */
  rateText?: string;
};

export type FlowZone = { id: string; kind: string; label: string; x: number; y: number; w: number; h: number; dim?: boolean; ring?: "select" };
export type FlowNote = { id: string; text: string; x: number; y: number; w: number; h: number; ring?: "select" };
export type TagTone = "info" | "note" | "bad" | "good";
export type FlowTag = { at: string; text: string; tone: TagTone };

export type Diagram = {
  parts: readonly FlowPart[];
  wires: readonly FlowWire[];
  zones?: readonly FlowZone[];
  notes?: readonly FlowNote[];
  tags?: readonly FlowTag[];
  /** What travels in a lesson, in words instead of measurements (source "story"). */
  streams?: readonly FlowStream[];
  trips?: readonly FlowTrip[];
  /** Requests in line on a wire, in front of the part it leads to. */
  lines?: readonly { wire: string; n: number }[];
  /** The scene this is one state of: the camera frames all of its states and stands still. */
  scene?: SceneFrame;
};
export type SceneFrame = { id: string; states: readonly Diagram[] };

/** What a run measured for one part. */
export type PartLoad = { util: number; queue: number; down: boolean; overloaded: boolean };

/** Words the picture writes itself, in the reader's language. */
export type Words = { down: string; overloaded: string; waiting: (n: number) => string; load: (percent: number, hot: boolean) => string; zone: (kind: string) => string };
export const WORDS: Words = { down: "down", overloaded: "overloaded", waiting: (n) => `${n} waiting`, load: (p, hot) => `${p}%${hot ? " hot" : ""}`, zone: (k) => k };

export const EMPTY: Diagram = { parts: [], wires: [] };
