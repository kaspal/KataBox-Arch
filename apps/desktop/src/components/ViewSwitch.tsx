// Iso or 2D: the switch every page with a living diagram has.
import { useTranslation } from "react-i18next";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ViewName } from "@/flow/flow";
import { cn } from "@/lib/utils";

export function ViewSwitch({ view, onChange, className }: { view: ViewName; onChange: (v: ViewName) => void; className?: string }) {
  const { t } = useTranslation();
  return (
    <ToggleGroup type="single" variant="outline" size="lg" value={view} onValueChange={(v) => v && onChange(v as ViewName)} aria-label={t("player.view")} className={cn("pointer-events-auto border-card-line bg-card shadow-card", className)}>
      <ToggleGroupItem value="iso" className="px-4">
        {t("player.viewIso")}
      </ToggleGroupItem>
      <ToggleGroupItem value="2d" className="px-4">
        {t("player.view2d")}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
