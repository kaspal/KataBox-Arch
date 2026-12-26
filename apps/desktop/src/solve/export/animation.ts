// Animated export (M7b.2): Rust steps the run headless and returns its frames
// (`ka_app::frames::pack`); the UI moves the living diagram on by one frame at a time on its
// own canvas, in the view on screen, and records it as WebM.
//
// - `MediaRecorder` stamps frames by the wall clock, so frames are painted in real time:
//   each frame is scheduled from the start time (`start + i / fps`), not chained after the
//   last, so lateness never adds up over a long clip (review B5). A 60 s clip takes ~60 s.
// - The recording stops if the window is hidden (timers are throttled there), and on Cancel.
import type { Design } from "@/bindings";
import type { TFunction } from "i18next";
import type { ViewName } from "@/flow/flow";
import type { PartLoad } from "@/flow/types";
import { pictureOf } from "@/solve/export/picture";
import { decodeFrame, NODE_DOWN, NODE_OVERLOADED, type Frame } from "@/solve/run/frames";

/** WebM is capped at 60 s, GIF at 20 s (review A7). */
export const WEBM_MAX_S = 60;
export const GIF_MAX_S = 20;
/** The video's size: at most 1280 × 720, with a line of words at the bottom; at least MIN_W wide. */
export const MAX_W = 1280;
export const MAX_H = 720;
export const MIN_W = 640;
export const HUD_H = 40;

export type FramesInfo = {
  duration_s: number;
  sample_factor: number;
  nodes: string[];
  edges: string[];
  fps: number;
  from_s: number;
  design: Design;
};

export class AnimationError extends Error {}

/** Unpack `u32 info_len | info JSON | u32 n | (u32 len | frame)*` (little-endian). */
export function unpackFrames(buf: ArrayBuffer): { info: FramesInfo; frames: Frame[] } {
  const v = new DataView(buf);
  if (buf.byteLength < 8) throw new AnimationError("frames: too short");
  const infoLen = v.getUint32(0, true);
  let at = 4 + infoLen;
  if (at + 4 > buf.byteLength) throw new AnimationError("frames: bad info length");
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, infoLen))) as FramesInfo;
  const n = v.getUint32(at, true);
  at += 4;
  const frames: Frame[] = [];
  for (let i = 0; i < n; i++) {
    if (at + 4 > buf.byteLength) throw new AnimationError("frames: truncated");
    const len = v.getUint32(at, true);
    at += 4;
    if (at + len > buf.byteLength) throw new AnimationError("frames: truncated");
    frames.push(decodeFrame(buf.slice(at, at + len)));
    at += len;
  }
  if (at !== buf.byteLength) throw new AnimationError("frames: trailing bytes");
  return { info, frames };
}

/** The WebM type this web view can record, or null (WebKitGTK has no MediaRecorder). */
export function webmType(): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined") return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  for (const t of ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

export type Clock = { now: () => number; sleep: (ms: number) => Promise<void> };

export const realClock: Clock = {
  now: () => performance.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms))),
};

/**
 * Call `paint(i)` for every frame at `start + i × 1000 / fps` on `clock` (B5: scheduled from
 * the start, so lateness doesn't add up). Stops early when `stop()` says so; returns the
 * number of frames painted.
 */
export async function paced(n: number, fps: number, paint: (i: number) => void, clock: Clock, stop: () => boolean): Promise<number> {
  const start = clock.now();
  let i = 0;
  for (; i < n; i++) {
    if (stop()) break;
    await clock.sleep(start + (i * 1000) / fps - clock.now());
    if (stop()) break;
    paint(i);
  }
  return i;
}

/** A video being made: its canvas, and how to paint frame `i` on it. */
export type Renderer = { canvas: HTMLCanvasElement; paint: (i: number) => void; done: () => void };

/** The line under the picture says what is running and its numbers. */
export type Caption = (f: Frame) => string;

/** How often the loads beside the names change, in frames (as on the canvas: 10 a second). */
const LOADS_EVERY = 3;

export function renderer(frames: readonly Frame[], info: FramesInfo, caption: Caption, t: TFunction, o: { lang: string; view: ViewName }): Renderer {
  // The people using the system are not a part that can be busy.
  const people = new Set(info.design.nodes.filter((n) => n.kind === "client").map((n) => n.id));
  const loads = (f: Frame): Record<string, PartLoad> =>
    Object.fromEntries(info.nodes.flatMap((id, i) => people.has(id) ? [] : [[id, { util: f.util[i] ?? 0, queue: f.queue[i] ?? 0, down: ((f.nodeFlags[i] ?? 0) & NODE_DOWN) !== 0, overloaded: ((f.nodeFlags[i] ?? 0) & NODE_OVERLOADED) !== 0 }]]));
  const flow = pictureOf(info.design, t, { ...o, maxW: MAX_W, maxH: MAX_H - HUD_H, minW: MIN_W, scale: 1, loads: frames[0] ? loads(frames[0]) : null });
  flow.setSource("live", info.edges);
  flow.setPlaying(true);
  const canvas = document.createElement("canvas"), css = getComputedStyle(document.documentElement);
  canvas.width = flow.cv.width;
  canvas.height = flow.cv.height + HUD_H;
  const g = canvas.getContext("2d");
  if (!g) throw new AnimationError("no 2D canvas");
  const colour = (name: string, or: string) => css.getPropertyValue(name).trim() || or, band = colour("--card", "#ffffff"), ink = colour("--foreground", "#26231f");
  const frameMs = 1000 / info.fps;
  return {
    canvas,
    paint: (i) => {
      const f = frames[i];
      if (!f) return;
      if (i % LOADS_EVERY === 0) flow.setLoads(loads(f));
      flow.push(f, frameMs);
      flow.advance(frameMs);
      g.drawImage(flow.cv, 0, 0);
      g.fillStyle = band;
      g.fillRect(0, canvas.height - HUD_H, canvas.width, HUD_H);
      g.fillStyle = ink;
      g.font = "600 14px 'Inter Variable', 'Segoe UI', system-ui, sans-serif";
      g.fillText(caption(f), 18, canvas.height - HUD_H / 2 + 5);
    },
    done: () => flow.destroy(),
  };
}

/** Record the frames as WebM bytes, in real time. `onProgress(i, n)` after each frame. */
export async function recordWebm(
  r: Renderer,
  n: number,
  fps: number,
  opts: { type: string; clock?: Clock; stop: () => boolean; onProgress?: (i: number, n: number) => void },
): Promise<Uint8Array | null> {
  const stream = r.canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  const recorder = new MediaRecorder(stream, { mimeType: opts.type, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const done = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
  recorder.start(1000);
  const painted = await paced(
    n,
    fps,
    (i) => {
      r.paint(i);
      track?.requestFrame();
      opts.onProgress?.(i + 1, n);
    },
    opts.clock ?? realClock,
    opts.stop,
  );
  recorder.stop();
  await done;
  for (const t of stream.getTracks()) t.stop();
  if (painted < n) return null;
  return new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
}
