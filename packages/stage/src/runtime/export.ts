// Export a still frame: standalone SVG markup (fonts named, no external resources), and PNG
// through an offscreen canvas in the browser.

import { toSvgString, type VNode, SVG_NS } from "../core/vnode";

export interface ExportOpts {
  viewBox: string;
  width: number;
  height: number;
  background?: string;
  title?: string;
}

export function svgMarkup(layers: readonly VNode[], o: ExportOpts): string {
  const bg = o.background
    ? `<rect x="${o.viewBox.split(" ")[0]}" y="${o.viewBox.split(" ")[1]}" width="100%" height="100%" fill="${o.background}"/>`
    : "";
  const title = o.title ? `<title>${o.title.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!)}</title>` : "";
  return `<svg xmlns="${SVG_NS}" viewBox="${o.viewBox}" width="${o.width}" height="${o.height}">${title}${bg}${layers.map(toSvgString).join("")}</svg>`;
}

/** Render SVG markup to a PNG blob (browser only). */
export async function pngBlob(markup: string, width: number, height: number, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2D canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("PNG encoding failed"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}
