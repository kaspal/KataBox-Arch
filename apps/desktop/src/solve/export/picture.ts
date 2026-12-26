// A design as a picture to keep: the living diagram, drawn once on its own canvas in the view and
// the theme on screen, cut to what is drawn. PNG, the design document, the printed
// Guide and the video use it. The SVG export keeps its own drawing (scene.ts): a canvas cannot make one.
import type { TFunction } from "i18next";
import type { Design } from "@/bindings";
import type { ThemeName } from "@katabox/stage/canvas";
import { Flow, type ViewName } from "@/flow/flow";
import { glyphOf, pageTheme } from "@/flow/FlowView";
import type { PartLoad } from "@/flow/types";
import { diagramOf, flowWords } from "@/solve/diagram";

export type PictureOptions = {
  view: ViewName;
  theme?: ThemeName;
  lang: string;
  /** The largest picture, px before `scale`. */
  maxW?: number;
  maxH?: number;
  /** At least this wide. */
  minW?: number;
  /** Device pixels per px. */
  scale?: number;
  loads?: Record<string, PartLoad> | null;
};

const EDGE = 28;
const even = (n: number) => Math.max(2, Math.ceil(n / 2) * 2);

/** The diagram of a design on its own canvas, sized to what is drawn. It moves only by `advance`. */
export function pictureOf(design: Design, t: TFunction, o: PictureOptions): Flow {
  const { maxW = 1600, maxH = 1200, minW = 0, scale = 2 } = o;
  const flow = new Flow(document.createElement("canvas"), { glyph: glyphOf, manual: true, grid: false, pad: [EDGE, EDGE, EDGE, EDGE], kmax: 54 });
  flow.setTheme(o.theme ?? pageTheme());
  flow.setWords(flowWords(t, o.lang));
  flow.setView(o.view, false);
  flow.setLoads(o.loads ?? null);
  flow.show(diagramOf(t, design));
  const frame = (w: number, h: number) => {
    flow.size(w, h, scale);
    flow.fit(false);
    flow.draw();
  };
  frame(maxW, maxH);
  const box = flow.extent();
  if (box) frame(even(Math.min(maxW, Math.max(minW, box.w + 2 * EDGE))), even(Math.min(maxH, box.h + 2 * EDGE)));
  return flow;
}

async function pngOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("PNG encoding failed");
  return new Uint8Array(await blob.arrayBuffer());
}

export async function designPng(design: Design, t: TFunction, o: PictureOptions): Promise<Uint8Array> {
  const flow = pictureOf(design, t, o);
  try {
    return await pngOf(flow.cv);
  } finally {
    flow.destroy();
  }
}

/** The design on paper (the design document, the printed Guide): an SVG file that holds the
 * picture, sharp enough to print. */
export function paperSvg(design: Design, t: TFunction, lang: string, view: ViewName): string {
  const flow = pictureOf(design, t, { view, theme: "paper", lang, scale: 3 });
  const { W: w, H: h } = flow, data = flow.cv.toDataURL("image/png");
  flow.destroy();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><image href="${data}" width="${w}" height="${h}"/></svg>`;
}
