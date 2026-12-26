import { useTranslation } from "react-i18next";
import { LayoutGrid } from "lucide-react";
import type { Measured } from "@/bindings";
import { Button } from "@/components/ui/button";
import type { Diagram } from "@/flow";
import { useOpenInSandbox } from "@/lessons/sandbox";

/** For a step that rests on a measured design: open that design. */
export function OpenInSandbox({ designs = [], run, page, picture, name }: { designs?: readonly Measured[]; run: string; page: string; picture: Diagram; name: string }) {
  const { t } = useTranslation();
  const open = useOpenInSandbox(), m = designs.find((d) => d.id === run);
  if (!m) return null;
  return (
    <div className="mt-4 space-y-1.5">
      <Button variant="secondary" size="sm" onClick={() => open(m, picture, t("samples.copyName", { title: name }), `${page}/${run}`)} data-testid="open-in-sandbox">
        <LayoutGrid aria-hidden />
        {t("lesson.sandbox")}
      </Button>
      <p className="text-[12.5px] leading-snug text-muted-foreground">{t("lesson.sandboxNote")}</p>
    </div>
  );
}
