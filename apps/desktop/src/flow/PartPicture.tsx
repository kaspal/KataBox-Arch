// A part as the diagram draws it, standing still, always the same size (the library, pickers).
// Decoration: its name is written beside it.
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { glyphOf, usePageTheme } from "./FlowView";
import { partPicture } from "./still";

export function PartPicture({ kind, w = 96, h = 78, className }: { kind: string; w?: number; h?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), theme = usePageTheme();
  useEffect(() => {
    const cv = canvas.current, g = cv?.getContext("2d");
    if (!cv || !g) return; // No canvas (tests).
    return partPicture(kind, theme, w, h, Math.max(2, window.devicePixelRatio || 1), glyphOf, (pic) => {
      cv.width = pic.width;
      cv.height = pic.height;
      g.drawImage(pic, 0, 0);
    });
  }, [kind, theme, w, h]);
  return <canvas ref={canvas} aria-hidden className={cn("pointer-events-none max-w-full", className)} style={{ width: w, height: h }} data-part-picture={kind} />;
}
