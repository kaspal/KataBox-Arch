// F3: while the daily kata's clock runs, a chip in the corner shows it on every page (you solve
// on the problem page) and leads back to the kata.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { Timer } from "lucide-react";
import { clockText, useClockSeconds, useDailyClock } from "@/practice/dailyClock";

export function DailyClockChip() {
  const { t } = useTranslation();
  const running = useDailyClock((s) => s.startedAt != null);
  const seconds = useClockSeconds();
  if (!running) return null;
  const time = clockText(seconds);
  return (
    <Link
      to="/daily"
      className="fixed bottom-4 right-4 z-40 inline-flex items-center gap-1.5 rounded-xl border border-card-line bg-card px-4 py-2.5 font-mono text-sm font-semibold tabular-nums shadow-card hover:bg-control"
      data-testid="daily-clock-chip"
    >
      <Timer aria-hidden className="size-4" />
      {t("daily.chip", { time })}
    </Link>
  );
}
