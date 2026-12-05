// The web viewer's `@/lib/api` (M13.3): the subset of the desktop API the viewer needs, served
// by the simulator compiled to wasm (ka-web). Live runs step the wasm Viewer on animation frames
// and hand the desktop's own KAF1 frames to the desktop's run store. Settings live in this
// browser's localStorage. Everything else (problems, files, user data) isn't in the viewer: it
// throws `unavailable_web`, which the UI shows by its code.
import type { AppError, AppInfo, Design, JsonValue, Registry, RunControl, RunInfo, RunResult } from "@/bindings";
import { Viewer, kbarch_bytes, parse_design, registry_json } from "@web/wasm/ka_web";

// The desktop API's types (a type-only import: erased from the bundle, no Tauri code comes along).
import type { Api as DesktopApi, RunOptions } from "../../desktop/src/lib/api";
export type { ExportFormat, FramesRequest, FramesSource, RunOptions } from "../../desktop/src/lib/api";

const unavailable = (what: string): AppError => ({ code: "unavailable_web" as AppError["code"], message: `${what} isn't in the web viewer` });

const SETTINGS_PREFIX = "katabox-arch-web.";

type Live = { id: number; viewer: Viewer; playing: boolean; speed: number; raf: number; last: number; onFrame: (f: ArrayBuffer) => void };
let live: Live | null = null;
let nextRun = 1;

function emit(l: Live, dt: number) {
  const bytes = l.viewer.step(dt, l.playing, l.speed);
  l.onFrame(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}

function loop(now: number) {
  const l = live;
  if (!l) return;
  // Wall time × speed, capped so a background tab doesn't jump the run forward.
  const dt = l.playing ? Math.min(200, Math.max(0, now - l.last)) * 1000 * l.speed : 0;
  l.last = now;
  emit(l, dt);
  if (l.viewer.finished()) {
    l.playing = false;
    l.raf = 0;
    return;
  }
  l.raf = l.playing ? requestAnimationFrame(loop) : 0;
}

function stopLive() {
  if (live?.raf) cancelAnimationFrame(live.raf);
  live?.viewer.free();
  live = null;
}

function startLoop(l: Live) {
  l.last = performance.now();
  if (!l.raf) l.raf = requestAnimationFrame(loop);
}

/** The design as the viewer reads it: the simulator's strict parser (it throws its code). */
export function readDesignJson(text: string): Design {
  return JSON.parse(parse_design(new TextEncoder().encode(text))) as Design;
}

const supported = {
  appInfo: async (): Promise<AppInfo> => ({ version: "web", dev_data: false }),
  registry: async (): Promise<Registry> => JSON.parse(registry_json()) as Registry,
  getSetting: async (key: string): Promise<JsonValue | null> => {
    try {
      const v = localStorage.getItem(SETTINGS_PREFIX + key);
      return v === null ? null : (JSON.parse(v) as JsonValue);
    } catch {
      return null;
    }
  },
  setSetting: async (key: string, value: JsonValue): Promise<null> => {
    try {
      localStorage.setItem(SETTINGS_PREFIX + key, JSON.stringify(value));
    } catch {
      // A private window: the setting lasts for this page only.
    }
    return null;
  },
  // Content the viewer doesn't carry: empty, so shared components render without it.
  glossary: async () => [],
  kataboxLinks: async () => [],
  recentFiles: async () => [],
  // F5: the payload of a share link, as on the desktop: the canonical `.kbarch` JSON (the same checks and
  // serializer as Save, from the simulator compiled to wasm).
  sharePayload: async (design: Design): Promise<string> => {
    try {
      return new TextDecoder().decode(kbarch_bytes(JSON.stringify(design)));
    } catch (e) {
      throw { code: "invalid_design", message: String(e) } satisfies AppError;
    }
  },
  startRun: async (design: Design, opts: RunOptions, onFrame: (frame: ArrayBuffer) => void): Promise<RunInfo> => {
    stopLive();
    const json = parse_design(new TextEncoder().encode(JSON.stringify(design)));
    let viewer: Viewer;
    try {
      viewer = new Viewer(json, opts.preset);
    } catch (e) {
      throw { code: "invalid_design", message: String(e) } satisfies AppError;
    }
    const startS = Math.max(0, opts.startS || 0);
    if (startS > 0) viewer.seek(startS * 1e6);
    const l: Live = { id: nextRun++, viewer, playing: true, speed: opts.speed || 1, raf: 0, last: 0, onFrame };
    live = l;
    startLoop(l);
    return {
      run_id: l.id,
      duration_s: viewer.duration_us() / 1e6,
      sample_factor: viewer.sample_factor(),
      nodes: JSON.parse(viewer.nodes_json()) as string[],
      edges: JSON.parse(viewer.edges_json()) as string[],
      request_types: JSON.parse(viewer.request_types_json()) as string[],
      chaos: JSON.parse(viewer.chaos_json()),
      start_s: startS,
    } as RunInfo;
  },
  controlRun: async (runId: number, control: RunControl): Promise<null> => {
    const l = live;
    if (!l || l.id !== runId) return null;
    if (control === "pause") {
      l.playing = false;
      emit(l, 0);
    } else if (control === "resume") {
      if (!l.viewer.finished()) {
        l.playing = true;
        startLoop(l);
      }
    } else if (control === "stop") {
      stopLive();
    } else if (typeof control === "object" && "seek" in control) {
      l.viewer.seek(Math.max(0, control.seek) * 1e6);
      l.playing = false;
      emit(l, 0);
    } else if (typeof control === "object" && "speed" in control) {
      l.speed = control.speed;
    }
    return null;
  },
  runResult: async (runId: number): Promise<RunResult | null> =>
    live && live.id === runId ? (JSON.parse(live.viewer.result_json()) as RunResult) : null,
};

/** Any other call: not in the viewer. Typed as the desktop API, which the shared UI expects. */
export const api = new Proxy(supported, {
  get(target, key: string) {
    if (key in target) return target[key as keyof typeof target];
    return async () => {
      throw unavailable(key);
    };
  },
}) as unknown as DesktopApi;

export type Api = DesktopApi;

export async function call<T>(p: Promise<T>): Promise<T> {
  return p;
}
