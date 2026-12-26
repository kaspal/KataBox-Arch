// Compare with reference (once solved): your design and the reference side by side, with
// linked zoom and pan, or overlaid, the reference drawn faintly behind yours and aligned by
// the centres of the two designs.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Viewport } from "@xyflow/react";
import { Columns2, Layers } from "lucide-react";
import type { Design } from "@/bindings";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { DesignFlow } from "@/solve/DesignFlow";
import { designBounds, fitBox, type Box } from "@/solve/geometry/bounds";

type Mode = "split" | "overlay";

function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

const centre = (b: Box | null) => (b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: 0, y: 0 });

function union(a: Box | null, b: Box | null): Box | null {
  if (!a || !b) return a ?? b;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export function CompareDialog({
  open,
  onClose,
  mine,
  reference,
}: {
  open: boolean;
  onClose: () => void;
  mine: Design;
  reference: Design;
}) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>("split");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[85vh] max-w-[95vw] flex-col gap-3 sm:max-w-[95vw]" data-testid="compare">
        <DialogHeader className="flex-row items-center justify-between gap-4 pr-8">
          <div className="space-y-1">
            <DialogTitle>{t("compare.title")}</DialogTitle>
            <DialogDescription>{mode === "split" ? t("compare.splitHint") : t("compare.overlayHint")}</DialogDescription>
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            value={mode}
            onValueChange={(v) => v && setMode(v as Mode)}
            aria-label={t("compare.mode")}
          >
            <ToggleGroupItem value="split" className="gap-2 px-3">
              <Columns2 aria-hidden className="size-4" />
              {t("compare.split")}
            </ToggleGroupItem>
            <ToggleGroupItem value="overlay" className="gap-2 px-3">
              <Layers aria-hidden className="size-4" />
              {t("compare.overlay")}
            </ToggleGroupItem>
          </ToggleGroup>
        </DialogHeader>
        {open && (mode === "split" ? <Split mine={mine} reference={reference} /> : <Overlay mine={mine} reference={reference} />)}
      </DialogContent>
    </Dialog>
  );
}

function Pane({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-card-line bg-canvas">{children}</div>
    </div>
  );
}

type ViewsProps = { mine: Design; reference: Design };

/** Both boxes, and how far the reference moves so the two designs share a centre. */
function useShared({ mine, reference }: ViewsProps) {
  return useMemo(() => {
    const a = designBounds(mine), b = designBounds(reference), p = centre(a), q = centre(b), shift = { x: p.x - q.x, y: p.y - q.y };
    return { shift, both: union(a, b && { ...b, x: b.x + shift.x, y: b.y + shift.y }) };
  }, [mine, reference]);
}
const moved = (v: Viewport, by: { x: number; y: number }): Viewport => ({ x: v.x + by.x * v.zoom, y: v.y + by.y * v.zoom, zoom: v.zoom });

/** Two views with one viewport: zooming or panning either moves both. */
function Split({ mine, reference }: ViewsProps) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const size = useSize(box);
  const { shift, both } = useShared({ mine, reference });
  const [vp, setVp] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || size.w === 0) return;
    fitted.current = true;
    // Each pane is half the width, less the gap.
    setVp(fitBox(both, { w: (size.w - 12) / 2, h: size.h - 24 }));
  }, [both, size]);
  return (
    <div ref={box} className="grid min-h-0 flex-1 grid-cols-2 gap-3">
      <Pane title={t("compare.yours")}>
        <DesignFlow design={mine} viewport={vp} onViewport={setVp} label={t("compare.yours")} view="2d" className="size-full" testId="compare-mine" />
      </Pane>
      <Pane title={t("compare.reference")}>
        <DesignFlow design={reference} viewport={moved(vp, shift)} onViewport={(v) => setVp(moved(v, { x: -shift.x, y: -shift.y }))} label={t("compare.reference")} view="2d" className="size-full" testId="compare-reference" />
      </Pane>
    </div>
  );
}

/** Yours on top; the reference at 35% behind it, shifted so the two designs share a centre. */
function Overlay({ mine, reference }: ViewsProps) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const size = useSize(box);
  const { shift, both } = useShared({ mine, reference });
  const [vp, setVp] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || size.w === 0) return;
    fitted.current = true;
    setVp(fitBox(both, size));
  }, [both, size]);
  const ghost = moved(vp, shift);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <p className="flex gap-4 text-sm">
        <span className="font-semibold">{t("compare.yoursSolid")}</span>
        <span className="text-muted-foreground">{t("compare.referenceFaint")}</span>
      </p>
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-card-line bg-canvas">
        <div className="pointer-events-none absolute inset-0 opacity-35" aria-hidden data-testid="compare-ghost">
          <DesignFlow design={reference} viewport={ghost} label={t("compare.reference")} hands={false} view="2d" className="size-full" />
        </div>
        <div className="absolute inset-0">
          <DesignFlow design={mine} viewport={vp} onViewport={setVp} label={t("compare.yours")} view="2d" className="size-full" bare testId="compare-mine" />
        </div>
      </div>
    </div>
  );
}
