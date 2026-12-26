// The slowest-one-in-twenty line of a run, second by second, over the whole length of the run,
// with the problem's limit as a dashed line. Above the limit the line turns red.
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { formatMs } from "@/lib/format";
import type { SeriesPoint } from "@/solve/run/runStore";

const W = 1000, H = 100;

export function RunChart({ series, duration, now, limitMs, label }: { series: readonly SeriesPoint[]; duration: number; now: number; limitMs: number | null; label: string }) {
  const { t, i18n } = useTranslation();
  const clip = useId();
  const top = Math.max(1, ...series.map((p) => p.p95Ms), (limitMs ?? 0) * 1.35) * 1.12;
  const x = (s: number) => (Math.min(s, duration) / duration) * W, y = (ms: number) => H - 3 - (ms / top) * (H - 6);
  // A point covers the second that ended at t + 1.
  const line = series.map((p) => `${x(p.t + 1).toFixed(1)},${y(p.p95Ms).toFixed(1)}`).join(" "), last = series.at(-1), limitY = limitMs === null ? 0 : y(limitMs);
  const over = !!last && limitMs !== null && last.p95Ms > limitMs;
  return (
    <div className="relative h-12 w-full" role="img" aria-label={label} data-testid="run-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
        <defs>
          <clipPath id={`${clip}a`}>
            <rect x="0" y="-10" width={W} height={limitY + 10} />
          </clipPath>
          <clipPath id={`${clip}b`}>
            <rect x="0" y={limitY} width={W} height={H} />
          </clipPath>
        </defs>
        {limitMs !== null && <line x1="0" x2={W} y1={limitY} y2={limitY} stroke="var(--muted-foreground)" strokeWidth="1.5" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" opacity="0.7" />}
        <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={limitMs === null ? undefined : `url(#${clip}b)`} />
        {limitMs !== null && <polyline points={line} fill="none" stroke="var(--destructive)" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" clipPath={`url(#${clip}a)`} />}
      </svg>
      {limitMs !== null && (
        <span className="absolute right-0 -translate-y-full bg-card/80 pl-1 text-xs leading-tight font-semibold text-muted-foreground" style={{ top: `${limitY}%` }}>
          {t("run.goal", { ms: formatMs(i18n.language, limitMs) })}
        </span>
      )}
      {last && last.t + 1 <= now + 1.5 && <span aria-hidden className={`absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${over ? "bg-destructive" : "bg-primary"}`} style={{ left: `${x(last.t + 1) / 10}%`, top: `${y(last.p95Ms)}%` }} />}
    </div>
  );
}
