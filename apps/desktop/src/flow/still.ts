// One part as a still picture, for lists of many. One engine draws them all, one per frame, and
// every picture is kept: a list of forty parts costs forty copies, not forty moving canvases.
import type { ThemeName } from "@katabox/stage/canvas";
import { Flow, type FlowOptions } from "./flow";

const PAD = [8, 6, 8, 6] as const;
const drawn = new Map<string, HTMLCanvasElement>();
const waiting: { key: string; kind: string; theme: ThemeName; w: number; h: number; dpr: number; done: (pic: HTMLCanvasElement) => void }[] = [];
let engine: Flow | null = null, raf = 0;

function draw(glyph: FlowOptions["glyph"]) {
  raf = 0;
  const until = performance.now() + 5;
  while (waiting.length && performance.now() < until) {
    const job = waiting.shift()!;
    let pic = drawn.get(job.key);
    if (!pic) {
      engine ??= new Flow(document.createElement("canvas"), { glyph, pad: PAD, kmax: 34, names: false, loads: false, tags: false, grid: false, bare: true });
      engine.hold(true);
      engine.setReduced(true);
      engine.setView("iso", false);
      engine.setTheme(job.theme);
      engine.show({ parts: [{ id: job.kind, kind: job.kind, x: 0, y: 0, name: "" }], wires: [] });
      engine.size(job.w, job.h, job.dpr);
      engine.fit(false);
      engine.draw();
      pic = document.createElement("canvas");
      pic.width = engine.cv.width;
      pic.height = engine.cv.height;
      pic.getContext("2d")?.drawImage(engine.cv, 0, 0);
      drawn.set(job.key, pic);
    }
    job.done(pic);
  }
  if (waiting.length) raf = requestAnimationFrame(() => draw(glyph));
}

/** Ask for a picture of `kind`; `done` is called with it, at once when it is there already. */
export function partPicture(kind: string, theme: ThemeName, w: number, h: number, dpr: number, glyph: FlowOptions["glyph"], done: (pic: HTMLCanvasElement) => void): () => void {
  const key = `${kind}|${theme}|${w}x${h}|${dpr}`, have = drawn.get(key);
  if (have) {
    done(have);
    return () => {};
  }
  const job = { key, kind, theme, w, h, dpr, done };
  waiting.push(job);
  raf ||= requestAnimationFrame(() => draw(glyph));
  return () => {
    const i = waiting.indexOf(job);
    if (i >= 0) waiting.splice(i, 1);
  };
}
