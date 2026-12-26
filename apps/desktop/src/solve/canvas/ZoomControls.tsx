import { useTranslation } from "react-i18next";
import { Maximize, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Hands } from "@/solve/canvas/shared";

const STEP = 1.25;
/** Zoom, and the whole design in view: the pointer's wheel for anyone without one. */
export function ZoomControls({ zoom, hands }: { zoom: number; hands: Pick<Hands, "zoomBy" | "fit"> | null }) {
  const { t } = useTranslation();
  const one = (label: string, icon: React.ReactNode, act: () => void) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} onClick={act}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl bg-card p-1 shadow-card" data-testid="zoom-controls">
      {one(t("canvas.zoomOut"), <Minus aria-hidden className="size-4" />, () => hands?.zoomBy(1 / STEP))}
      <span className="min-w-12 text-center font-mono text-xs" aria-live="off">
        {Math.round(zoom * 100)}%
      </span>
      {one(t("canvas.zoomIn"), <Plus aria-hidden className="size-4" />, () => hands?.zoomBy(STEP))}
      {one(t("canvas.fit"), <Maximize aria-hidden className="size-4" />, () => hands?.fit())}
    </div>
  );
}
