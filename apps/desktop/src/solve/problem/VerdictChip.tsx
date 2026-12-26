// A verdict in one line: an icon, its words and its colour.
import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2, Timer, Wallet, XCircle } from "lucide-react";
import type { Verdict } from "@/bindings";
import { cn } from "@/lib/utils";

const VERDICT: Record<Verdict, { icon: typeof CheckCircle2; tone: string }> = {
  accepted: { icon: CheckCircle2, tone: "text-green" },
  dropped_requests: { icon: XCircle, tone: "text-destructive" },
  slo_breach: { icon: Timer, tone: "text-amber-ink" },
  over_budget: { icon: Wallet, tone: "text-amber-ink" },
  invalid_design: { icon: AlertTriangle, tone: "text-destructive" },
};

export function VerdictChip({ v, className }: { v: Verdict; className?: string }) {
  const { t } = useTranslation();
  const { icon: Icon, tone } = VERDICT[v];
  return (
    <span className={cn("inline-flex items-center gap-1 text-sm font-semibold", tone, className)} data-testid="verdict">
      <Icon aria-hidden className="size-4" />
      {t(`results.verdict.${v}`)}
    </span>
  );
}
