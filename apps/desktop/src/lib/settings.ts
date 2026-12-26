// Typed user settings: user.db through get/set_setting is the source of truth (the keys
// are allow-listed in Rust, `ka-app/src/settings.rs`); `mirror` keeps a localStorage copy
// so layout-like settings apply on first paint.
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { JsonValue } from "@/bindings";
import { api } from "@/lib/api";

const MIRROR_PREFIX = "katabox-arch.setting.";

function readMirror(key: string): JsonValue | undefined {
  try {
    const raw = localStorage.getItem(MIRROR_PREFIX + key);
    return raw === null ? undefined : (JSON.parse(raw) as JsonValue);
  } catch {
    return undefined;
  }
}

function writeMirror(key: string, value: JsonValue) {
  try {
    localStorage.setItem(MIRROR_PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage unavailable: user.db still has it.
  }
}

export const settingKey = (key: string) => ["setting", key] as const;

/**
 * A setting parsed by `parse` (which returns undefined for invalid values, so the
 * fallback applies). Returns the value and a setter that saves it.
 */
export function useSetting<T>(
  key: string,
  fallback: T,
  parse: (v: JsonValue | null) => T | undefined,
  opts: { mirror?: boolean } = {},
): [T, (value: T & JsonValue) => void] {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: settingKey(key),
    queryFn: () => api.getSetting(key),
    staleTime: Infinity,
    placeholderData: opts.mirror ? (readMirror(key) ?? undefined) : undefined,
  });
  const parsed = query.data === undefined ? undefined : parse(query.data);
  const value = parsed ?? fallback;
  const set = useCallback(
    (next: T & JsonValue) => {
      queryClient.setQueryData(settingKey(key), next);
      if (opts.mirror) writeMirror(key, next);
      void api.setSetting(key, next).catch(() => {});
    },
    [key, opts.mirror, queryClient],
  );
  return [value, set];
}

// --- Sandbox ----------------------------------------------------------------------------

/** Panel sizes (percent) of the Sandbox: library | canvas | inspector, and `of`: the width they
 * are shares of, in hundreds of pixels (a panel keeps its width in another window). */
export type SandboxLayout = { [id: string]: number };

export const parseLayout = (v: JsonValue | null): SandboxLayout | undefined => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
  const entries = Object.entries(v);
  return entries.every(([, n]) => typeof n === "number" && n >= 0 && n <= 100)
    ? (Object.fromEntries(entries) as SandboxLayout)
    : undefined;
};

export const parseBool = (v: JsonValue | null): boolean | undefined => (typeof v === "boolean" ? v : undefined);

/** Snap cards to the 8 px grid (hold Alt while dragging to place freely). */
export function useSnap() {
  return useSetting<boolean>("canvas.snap", true, parseBool, { mirror: true });
}

const oneOf =
  <T extends string>(values: readonly T[]) =>
  (v: JsonValue | null): T | undefined =>
    typeof v === "string" && (values as readonly string[]).includes(v) ? (v as T) : undefined;

// --- A4: Settings (screen 20) ------------------------------------------------------------

/** Which view a design opens in: 2D ("edit"), Iso ("watch"), or the last one used per screen. */
export const CANVAS_VIEWS = ["edit", "watch", "remember"] as const;
export type CanvasViewPref = (typeof CANVAS_VIEWS)[number];
export function useCanvasViewPref() {
  return useSetting<CanvasViewPref>("canvas.view", "remember", oneOf(CANVAS_VIEWS), { mirror: true });
}

/** Protocol chips on connections: always, only when the pointer is over the connection, never. */
export const EDGE_LABELS = ["always", "hover", "never"] as const;
export type EdgeLabelsPref = (typeof EDGE_LABELS)[number];
export function useEdgeLabels() {
  return useSetting<EdgeLabelsPref>("canvas.labels", "always", oneOf(EDGE_LABELS), { mirror: true });
}

/** Load bars and utilisation on cards while a run plays. */
export function useCardLoad() {
  return useSetting<boolean>("canvas.load", true, parseBool, { mirror: true });
}

/** How many packets the canvas draws: their spacing on a connection. */
export const PACKET_DENSITIES = ["few", "normal", "many"] as const;
export type PacketDensity = (typeof PACKET_DENSITIES)[number];
export function usePacketDensity() {
  return useSetting<PacketDensity>("canvas.packets", "normal", oneOf(PACKET_DENSITIES), { mirror: true });
}

/** The Sandbox's traffic preset when it opens (one of the run presets). */
export function useDefaultPreset<T extends string>(presets: readonly T[]) {
  return useSetting<T>("sandbox.preset", presets[0]!, oneOf(presets), { mirror: true });
}

/** A8.5: the Sandbox run length, in seconds. */
export const RUN_LENGTHS = ["60", "120", "300"] as const;
export type RunLength = (typeof RUN_LENGTHS)[number];

export function useRunLength() {
  return useSetting<RunLength>("sandbox.duration", "60", oneOf(RUN_LENGTHS), { mirror: true });
}

// --- L0: developer tools ----------------------------------------------------------------

/** The lesson recorder on the Sandbox and problem pages (debug builds only; off by default). */
export function useLessonRecorder() {
  return useSetting<boolean>("dev.lessonRecorder", false, parseBool, { mirror: true });
}
