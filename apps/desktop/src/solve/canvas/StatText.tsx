// What a part measures, in words: the picture shows it as a bar and a number, a screen reader
// hears it here.
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import type { NodeHealth } from "@/solve/run/telemetry";
import { useLoadOf } from "@/solve/canvas/loads";

export const statOf = (t: TFunction, h: NodeHealth): string =>
  h.down ? t("canvas.statDown") : h.queue > 0 ? t("canvas.statQueued", { util: h.util, queue: h.queue }) : t("canvas.statBusy", { util: h.util });

export function StatText({ id }: { id: string }) {
  const { t } = useTranslation();
  const health = useLoadOf(id);
  if (!health) return <span className="sr-only">, {t("canvas.statPending")}</span>;
  return (
    <span className="sr-only" data-testid="card-stat">
      {statOf(t, health)}
    </span>
  );
}
