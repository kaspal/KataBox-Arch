// The limits a test broke, in words: what it measured and what was allowed.
import type { TFunction } from "i18next";
import type { TestResult } from "@/bindings";
import { formatMs } from "@/lib/format";

export function brokenLimits(t: TFunction, lang: string, x: TestResult): string[] {
  const out: string[] = [], l = x.limits, ms = (v: number) => formatMs(lang, v);
  const pct = (v: number) => new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 2 }).format(v);
  if (x.verdict === "accepted" || x.verdict === "invalid_design") return out;
  if (l.p95_ms != null && x.p95_ms > l.p95_ms) out.push(t("why.p95", { got: ms(x.p95_ms), limit: ms(l.p95_ms) }));
  if (l.p99_ms != null && x.p99_ms > l.p99_ms) out.push(t("why.p99", { got: ms(x.p99_ms), limit: ms(l.p99_ms) }));
  if (l.error_rate != null && x.error_rate > l.error_rate) out.push(t("why.errors", { got: pct(x.error_rate), limit: pct(l.error_rate) }));
  if (l.availability != null && x.availability < l.availability) out.push(t("why.availability", { got: pct(x.availability), limit: pct(l.availability) }));
  if (l.lost != null && x.lost > l.lost) out.push(t("why.lost", { got: Math.round(x.lost) }));
  return out;
}
