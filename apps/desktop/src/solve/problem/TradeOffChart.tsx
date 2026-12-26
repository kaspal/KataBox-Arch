// N1: cost vs latency. Every judged run of a problem (monthly cost across, first-test p95 up),
// the budget and the p95 limit as dashed lines, the best run ringed, and once solved the
// reference (star) and naive (square) designs. Shapes, not colours alone, tell the marks apart
// (passed ●, failed ✕), every mark has a title, and the same numbers are in the table below.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DesignPoint, SubmissionSummary, TradeOff } from "@/bindings";

/** The chart lays out at its real width (text stays 11 px), between these bounds. */
const MIN_W = 260;
const MAX_W = 640;
const PAD = { l: 58, r: 18, t: 18, b: 38 };

type Mark = { x: number; y: number };

/** The best run: the cheapest accepted one (ties: the faster). */
export function bestRun(runs: SubmissionSummary[]): SubmissionSummary | null {
  return runs
    .filter((r) => r.verdict === "accepted")
    .reduce<SubmissionSummary | null>(
      (b, r) =>
        !b ||
        r.cost_usd < b.cost_usd ||
        (r.cost_usd === b.cost_usd && r.p95_ms < b.p95_ms)
          ? r
          : b,
      null,
    );
}

/** Round axis ticks over [lo, hi]: linear steps, or powers of ten on a log axis. */
export function ticks(lo: number, hi: number, log: boolean): number[] {
  if (log) {
    const out: number[] = [];
    for (
      let e = Math.floor(Math.log10(lo));
      e <= Math.ceil(Math.log10(hi));
      e++
    ) {
      for (const m of [1, 2, 5]) {
        const v = m * 10 ** e;
        if (v >= lo && v <= hi) out.push(v);
      }
    }
    return out.length > 6 ? out.filter((v) => /^1/.test(String(v))) : out;
  }
  const span = hi - lo || 1;
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step =
    [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step)
    out.push(Number(v.toFixed(6)));
  return out;
}

function starPath(cx: number, cy: number, r: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(
      `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`,
    );
  }
  return `M${pts.join("L")}Z`;
}

export function TradeOffChart({ data }: { data: TradeOff }) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  const usd = useMemo(
    () =>
      new Intl.NumberFormat(i18n.language, {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }),
    [i18n.language],
  );
  const num = useMemo(
    () => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }),
    [i18n.language],
  );
  const pct = useMemo(
    () =>
      new Intl.NumberFormat(i18n.language, {
        style: "percent",
        maximumFractionDigits: 2,
      }),
    [i18n.language],
  );
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const w = el.clientWidth;
      if (w > 0) setW(Math.max(MIN_W, Math.min(MAX_W, Math.round(w))));
    };
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const H = W < 420 ? 220 : 250;
  const runs = data.runs;
  const plotted = useMemo(() => runs.filter((r) => r.p95_ms > 0), [runs]);
  const best = bestRun(plotted);
  const pts = data.points;

  const scale = useMemo(() => {
    const xs = [
      ...plotted.map((r) => r.cost_usd),
      data.budget_usd,
      ...(pts ? [pts.reference.cost_usd, pts.naive.cost_usd] : []),
    ];
    const ys = [
      ...plotted.map((r) => r.p95_ms),
      ...(data.p95_ms != null ? [data.p95_ms] : []),
      ...(pts ? [pts.reference.p95_ms, pts.naive.p95_ms] : []),
    ].map((y) => Math.max(y, 0.1));
    const xHi = Math.max(...xs, 1) * 1.12;
    const yLo = Math.min(...ys);
    const yHi = Math.max(...ys);
    const log = yHi / yLo > 20;
    const [y0, y1] = log
      ? [
          10 ** Math.floor(Math.log10(yLo)),
          10 ** Math.ceil(Math.log10(yHi * 1.1)),
        ]
      : [0, yHi * 1.15];
    const px = (x: number) => PAD.l + (x / xHi) * (W - PAD.l - PAD.r);
    const py = (y: number) => {
      const f = log
        ? (Math.log10(Math.max(y, y0)) - Math.log10(y0)) /
          (Math.log10(y1) - Math.log10(y0))
        : (y - y0) / (y1 - y0);
      return H - PAD.b - f * (H - PAD.t - PAD.b);
    };
    const xTicks = ticks(0, xHi, false);
    return {
      px,
      py,
      xTicks: W < 420 ? xTicks.filter((_, i) => i % 2 === 0) : xTicks,
      yTicks: ticks(y0, y1, log),
      log,
    };
  }, [plotted, pts, data.budget_usd, data.p95_ms, W, H]);

  if (runs.length === 0 && !pts) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="tradeoff-empty">
        {t("tradeoff.empty")}
      </p>
    );
  }

  const at = (x: number, y: number): Mark => ({
    x: scale.px(x),
    y: scale.py(y),
  });
  const describe = (p: {
    cost_usd: number;
    p95_ms: number;
    p99_ms?: number | null;
    error_rate?: number | null;
  }) =>
    [
      usd.format(p.cost_usd),
      `p95 ${num.format(p.p95_ms)} ms`,
      p.p99_ms != null ? `p99 ${num.format(p.p99_ms)} ms` : null,
      p.error_rate != null
        ? t("tradeoff.errors", { pct: pct.format(p.error_rate) })
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const point = (label: string, p: DesignPoint) => `${label}: ${describe(p)}`;
  const n = runs.length;

  return (
    <figure className="space-y-2" data-testid="tradeoff">
      <div
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs"
        data-testid="tradeoff-legend"
      >
        <span className="flex items-center gap-1.5">
          <svg aria-hidden width="12" height="12">
            <circle
              cx="6"
              cy="6"
              r="4.5"
              className="fill-[var(--ok)] stroke-[var(--foreground)]"
              strokeWidth="1.2"
            />
          </svg>
          {t("tradeoff.passed")}
        </span>
        <span className="flex items-center gap-1.5">
          <svg aria-hidden width="12" height="12">
            <path
              d="M2 2L10 10M10 2L2 10"
              className="stroke-[var(--bad)]"
              strokeWidth="2.2"
            />
          </svg>
          {t("tradeoff.failed")}
        </span>
        {best && (
          <span className="flex items-center gap-1.5">
            <svg aria-hidden width="14" height="14">
              <circle
                cx="7"
                cy="7"
                r="6"
                fill="none"
                className="stroke-[var(--primary)]"
                strokeWidth="2"
              />
            </svg>
            {t("tradeoff.best")}
          </span>
        )}
        {pts && (
          <>
            <span className="flex items-center gap-1.5">
              <svg aria-hidden width="14" height="14">
                <path
                  d={starPath(7, 7, 6.5)}
                  fill="none"
                  className="stroke-[var(--terracotta)]"
                  strokeWidth="1.6"
                />
              </svg>
              {t("tradeoff.reference")}
            </span>
            <span className="flex items-center gap-1.5">
              <svg aria-hidden width="12" height="12">
                <rect
                  x="1.5"
                  y="1.5"
                  width="9"
                  height="9"
                  fill="none"
                  className="stroke-[var(--muted-foreground)]"
                  strokeWidth="1.6"
                />
              </svg>
              {t("tradeoff.naive")}
            </span>
          </>
        )}
      </div>
      <div ref={box} className="w-full max-w-[640px]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          className="max-w-full text-[11px]"
          role="img"
          aria-labelledby={titleId}
          data-testid="tradeoff-svg"
        >
          <title id={titleId}>{t("tradeoff.label", { n })}</title>
          {/* Grid and axes */}
          {scale.xTicks.map((v) => (
            <g key={`x${v}`}>
              <line
                x1={scale.px(v)}
                x2={scale.px(v)}
                y1={PAD.t}
                y2={H - PAD.b}
                className="stroke-[var(--border)]"
              />
              <text
                x={scale.px(v)}
                y={H - PAD.b + 14}
                textAnchor="middle"
                className="fill-[var(--muted-foreground)]"
              >
                {usd.format(v)}
              </text>
            </g>
          ))}
          {scale.yTicks.map((v) => (
            <g key={`y${v}`}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={scale.py(v)}
                y2={scale.py(v)}
                className="stroke-[var(--border)]"
              />
              <text
                x={PAD.l - 6}
                y={scale.py(v) + 4}
                textAnchor="end"
                className="fill-[var(--muted-foreground)]"
              >
                {num.format(v)}
              </text>
            </g>
          ))}
          <text
            x={(PAD.l + W - PAD.r) / 2}
            y={H - 4}
            textAnchor="middle"
            className="fill-[var(--muted-foreground)]"
          >
            {t("tradeoff.xAxis")}
          </text>
          <text
            x={12}
            y={(PAD.t + H - PAD.b) / 2}
            textAnchor="middle"
            transform={`rotate(-90 12 ${(PAD.t + H - PAD.b) / 2})`}
            className="fill-[var(--muted-foreground)]"
          >
            {t(scale.log ? "tradeoff.yAxisLog" : "tradeoff.yAxis")}
          </text>
          {/* Budget and SLO */}
          <g data-testid="tradeoff-budget">
            <line
              x1={scale.px(data.budget_usd)}
              x2={scale.px(data.budget_usd)}
              y1={PAD.t}
              y2={H - PAD.b}
              className="stroke-[var(--foreground)]"
              strokeDasharray="5 4"
              strokeWidth="1.4"
            />
            <text
              x={scale.px(data.budget_usd) - 4}
              y={PAD.t + 10}
              textAnchor="end"
              className="fill-[var(--foreground)] font-semibold"
            >
              {t("tradeoff.budgetLine", { cost: usd.format(data.budget_usd) })}
            </text>
          </g>
          {data.p95_ms != null && (
            <g data-testid="tradeoff-slo">
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={scale.py(data.p95_ms)}
                y2={scale.py(data.p95_ms)}
                className="stroke-[var(--foreground)]"
                strokeDasharray="5 4"
                strokeWidth="1.4"
              />
              <text
                x={PAD.l + 4}
                y={scale.py(data.p95_ms) - 5}
                textAnchor="start"
                className="fill-[var(--foreground)] font-semibold"
              >
                {t("tradeoff.sloLine", { ms: num.format(data.p95_ms) })}
              </text>
            </g>
          )}
          {/* The designs */}
          {pts && (
            <>
              <path
                d={starPath(
                  at(pts.reference.cost_usd, pts.reference.p95_ms).x,
                  at(pts.reference.cost_usd, pts.reference.p95_ms).y,
                  10,
                )}
                fill="none"
                className="stroke-[var(--terracotta)]"
                strokeWidth="2"
                data-testid="tradeoff-reference"
              >
                <title>{point(t("tradeoff.reference"), pts.reference)}</title>
              </path>
              <rect
                x={at(pts.naive.cost_usd, pts.naive.p95_ms).x - 6}
                y={at(pts.naive.cost_usd, pts.naive.p95_ms).y - 6}
                width="12"
                height="12"
                fill="none"
                className="stroke-[var(--muted-foreground)]"
                strokeWidth="2"
                data-testid="tradeoff-naive"
              >
                <title>{point(t("tradeoff.naive"), pts.naive)}</title>
              </rect>
            </>
          )}
          {/* Your runs, oldest first so the newest is on top */}
          {[...plotted].reverse().map((r, i) => {
            const m = at(r.cost_usd, r.p95_ms);
            const label = `${t("tradeoff.run", { n: i + 1 })}, ${t(r.verdict === "accepted" ? "tradeoff.passed" : "tradeoff.failed")}: ${describe(r)}`;
            return r.verdict === "accepted" ? (
              <circle
                key={r.id}
                cx={m.x}
                cy={m.y}
                r="5"
                className="fill-[var(--ok)] stroke-[var(--foreground)]"
                strokeWidth="1.2"
                data-testid="tradeoff-run"
                data-passed="true"
              >
                <title>{label}</title>
              </circle>
            ) : (
              <path
                key={r.id}
                d={`M${m.x - 4.5} ${m.y - 4.5}L${m.x + 4.5} ${m.y + 4.5}M${m.x + 4.5} ${m.y - 4.5}L${m.x - 4.5} ${m.y + 4.5}`}
                className="stroke-[var(--bad)]"
                strokeWidth="2.4"
                data-testid="tradeoff-run"
                data-passed="false"
              >
                <title>{label}</title>
              </path>
            );
          })}
          {best && (
            <g data-testid="tradeoff-best">
              <circle
                cx={at(best.cost_usd, best.p95_ms).x}
                cy={at(best.cost_usd, best.p95_ms).y}
                r="10"
                fill="none"
                className="stroke-[var(--primary)]"
                strokeWidth="2.2"
              />
              <text
                x={at(best.cost_usd, best.p95_ms).x + (at(best.cost_usd, best.p95_ms).x > W - PAD.r - 48 ? -13 : 13)}
                y={at(best.cost_usd, best.p95_ms).y + 4}
                textAnchor={at(best.cost_usd, best.p95_ms).x > W - PAD.r - 48 ? "end" : "start"}
                className="fill-[var(--primary-ink)] font-semibold"
              >
                {t("tradeoff.best")}
              </text>
            </g>
          )}
        </svg>
      </div>
      <figcaption className="space-y-0.5 text-xs text-muted-foreground">
        <div>{t("tradeoff.axes")}</div>
        {best && (
          <div data-testid="tradeoff-best-text">
            {t("tradeoff.bestAt", { what: describe(best) })}
          </div>
        )}
        {pts && <div>{point(t("tradeoff.reference"), pts.reference)}</div>}
        {pts && <div>{point(t("tradeoff.naive"), pts.naive)}</div>}
      </figcaption>
      {n > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            {t("tradeoff.table", { n })}
          </summary>
          <div className="overflow-x-auto"><table
            className="mt-2 w-full border-collapse font-mono tabular-nums"
            data-testid="tradeoff-table"
          >
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="py-1 pr-3 font-sans font-medium">
                  {t("tradeoff.col.run")}
                </th>
                <th className="py-1 pr-3 font-sans font-medium">
                  {t("tradeoff.col.result")}
                </th>
                <th className="py-1 pr-3 font-sans font-medium">
                  {t("tradeoff.col.cost")}
                </th>
                <th className="py-1 pr-3 font-sans font-medium">p95</th>
                <th className="py-1 pr-3 font-sans font-medium">p99</th>
                <th className="py-1 font-sans font-medium">
                  {t("tradeoff.col.errors")}
                </th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r, i) => (
                <tr key={r.id} className="border-t">
                  <td className="py-1 pr-3">
                    {n - i}
                    {best?.id === r.id ? ` · ${t("tradeoff.best")}` : ""}
                  </td>
                  <td className="py-1 pr-3 font-sans">
                    {r.verdict === "accepted"
                      ? `● ${t("tradeoff.passed")}`
                      : `✕ ${t("tradeoff.failed")}`}
                  </td>
                  <td className="py-1 pr-3">{usd.format(r.cost_usd)}</td>
                  <td className="py-1 pr-3">{num.format(r.p95_ms)} ms</td>
                  <td className="py-1 pr-3">
                    {r.p99_ms != null ? `${num.format(r.p99_ms)} ms` : "–"}
                  </td>
                  <td className="py-1">
                    {r.error_rate != null ? pct.format(r.error_rate) : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </details>
      )}
    </figure>
  );
}
