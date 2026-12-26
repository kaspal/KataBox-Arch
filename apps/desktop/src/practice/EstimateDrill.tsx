// One estimation drill (M5.2): the question with its inputs, an answer box, and after a check
// the verdict, the computed answer and the worked solution. Answers are judged in Rust, which
// only then reveals the answer; a drill can be tried again.
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, RotateCcw, Timer } from "lucide-react";
import type { Drill, EstimateCheck } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { queryKeys, refreshDaily } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { clockNow, clockText } from "@/practice/dailyClock";

/** `{name}` → the input's value and `{answer}` → the answer, in the reader's number format. */
export function fillText(text: string, inputs: Partial<Record<string, number>>, lang: string, answer?: number): string {
  const fmt = (v: number) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 1 : 3 }).format(v);
  return text.replace(/\{([a-z0-9_]+)\}/gi, (whole, name: string) => {
    const v = name === "answer" ? answer : inputs[name];
    return v === undefined ? whole : fmt(v);
  });
}

/** I2: the log slider runs from 10^-1 to 10^12 in twentieths of a decade. */
export const LOG_MIN = -1;
export const LOG_MAX = 12;

/** A worked solution as steps (one sentence each), for revealing one at a time. */
export function solutionSteps(text: string): string[] {
  return text
    .split(/(?<=[.:])\s+(?=[A-Z0-9×÷{(¿¡ÁÉÍÓÚ])/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** How the estimate compares with the answer, as a factor ("×2.3" or "1/4"). */
export function ratioText(given: number, answer: number, lang: string): string {
  const r = given / answer;
  const fmt = (v: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: v >= 10 ? 0 : 1 }).format(v);
  return r >= 1 ? `×${fmt(r)}` : `1/${fmt(1 / r)}`;
}

/** The unit as shown after a number. */
export function unitLabel(t: (k: "units.rps") => string, unit: string): string {
  if (unit === "rps") return t("units.rps");
  if (unit === "count") return "";
  return unit === "us" ? "µs" : unit;
}

/** Two significant figures: what a slider position means as a number someone would say. */
export function roundNice(v: number): number {
  return v > 0 ? Number(v.toPrecision(2)) : 0;
}

/** I2: where the estimate landed, on a scale from 1/100 to ×100 of the answer. */
function MagnitudeBar({ given, answer }: { given: number; answer: number }) {
  const { t } = useTranslation();
  const orders = Math.log10(given / answer);
  const pos = 50 + Math.max(-2, Math.min(2, orders)) * 25;
  return (
    <div className="max-w-sm space-y-1" data-testid="estimate-magnitude">
      <div className="relative h-2 rounded-full bg-muted" aria-hidden>
        <div className="absolute inset-y-0 left-1/4 right-1/4 rounded-full bg-green/30" />
        <div className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded bg-foreground" style={{ left: `${pos}%` }} />
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted-foreground" aria-hidden>
        <span>1/100</span>
        <span>1/10</span>
        <span>{t("estimate.exact")}</span>
        <span>×10</span>
        <span>×100</span>
      </div>
    </div>
  );
}

/** I2: the worked answer, one step at a time. */
function Solution({ steps, shown, onMore }: { steps: string[]; shown: number; onMore: (n: number) => void }) {
  const { t } = useTranslation();
  const n = Math.min(shown, steps.length);
  return (
    <div className="space-y-2 well px-4 py-3 text-sm" data-testid="estimate-solution">
      <ol className="list-decimal space-y-1 pl-5 leading-relaxed" aria-live="polite">
        {steps.slice(0, n).map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {n < steps.length && (
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => onMore(n + 1)} data-testid="estimate-next-step">
            {t("estimate.nextStep", { n: n + 1, total: steps.length })}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => onMore(steps.length)}>
            {t("estimate.allSteps")}
          </Button>
        </div>
      )}
    </div>
  );
}

export function EstimateDrill({ drill, done, timeLimitS, className = "panel p-5" }: { drill: Drill; done?: boolean; /** Its own surface, or none on a card. */ className?: string; /** F3: a countdown, in seconds. */ timeLimitS?: number }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const report = useReportError();
  const qc = useQueryClient();
  const id = useId();
  const [value, setValue] = useState("");
  const [result, setResult] = useState<EstimateCheck | null>(null);
  const [busy, setBusy] = useState(false);
  const [shownSteps, setShownSteps] = useState(1);
  const [round, setRound] = useState(0);
  const left = useCountdown(timeLimitS, round, result != null);
  const timeUp = left === 0 && !result;
  const unit = unitLabel(t, drill.unit);
  const parsed = Number(value.replace(/[\s,_]/g, ""));
  const valid = value.trim() !== "" && Number.isFinite(parsed) && parsed > 0 && !timeUp;

  const check = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      setResult(await api.checkEstimate(drill.problem_id, drill.id, parsed));
      setShownSteps(1);
      refreshDaily(qc);
      await qc.invalidateQueries({ queryKey: queryKeys.estimateStatuses });
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  };

  const verdict = result && (
    <div className="space-y-2" role="status" aria-live="polite" data-testid="estimate-result">
      <p className={result.ok ? "flex items-center gap-1.5 font-semibold text-green" : "flex items-center gap-1.5 font-semibold text-amber-ink"}>
        {result.ok ? <CheckCircle2 aria-hidden className="size-4" /> : <CircleAlert aria-hidden className="size-4" />}
        {t(`estimate.closeness.${result.closeness}`)}
      </p>
      <p className="text-sm">
        {t("estimate.answerWas")}{" "}
        <span className="font-mono tabular-nums">
          {fillText("{answer}", {}, i18n.language, result.answer)}
          {unit && ` ${unit}`}
        </span>
      </p>
      <p className="text-sm" data-testid="estimate-ratio">
        {t("estimate.ratio", { ratio: ratioText(parsed, result.answer, i18n.language) })}
      </p>
      <MagnitudeBar given={parsed} answer={result.answer} />
      <Solution steps={solutionSteps(fillText(es ? result.solution_es : result.solution, result.inputs, i18n.language, result.answer))} shown={shownSteps} onMore={setShownSteps} />
    </div>
  );

  return (
    <div className={cn("flex min-w-0 flex-col gap-4", className)} data-testid="estimate-drill">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[15px] leading-relaxed">{fillText(es ? drill.prompt_es : drill.prompt, drill.inputs, i18n.language)}</p>
        {left != null && !result && (
          <span role="timer" className={left <= 10 ? "inline-flex shrink-0 items-center gap-1 font-mono text-xs font-semibold text-amber-ink" : "inline-flex shrink-0 items-center gap-1 font-mono text-xs"} data-testid="estimate-clock">
            <Timer aria-hidden className="size-3.5" />
            {t("estimate.timeLeft", { time: clockText(left) })}
          </span>
        )}
        {done && (
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-green" data-testid="estimate-done">
            <CheckCircle2 aria-hidden className="size-3.5" />
            {t("estimate.done")}
          </span>
        )}
      </div>
      <form
        noValidate
        className="mt-auto flex flex-wrap items-center gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
      >
        <label htmlFor={id} className="sr-only">
          {t("estimate.yourAnswer")}
        </label>
        <input
          type="range"
          min={LOG_MIN}
          max={LOG_MAX}
          step={0.05}
          // On the slider's own steps: an off-step value would make the form invalid.
          value={valid ? Math.round(Math.min(LOG_MAX, Math.max(LOG_MIN, Math.log10(parsed))) * 20) / 20 : 3}
          onChange={(e) => setValue(String(roundNice(10 ** Number(e.target.value))))}
          aria-label={t("estimate.slider")}
          aria-valuetext={valid ? `${fillText("{answer}", {}, i18n.language, parsed)}${unit ? ` ${unit}` : ""}` : t("estimate.sliderEmpty")}
          className="w-full accent-primary"
          data-testid="estimate-slider"
        />
        <Input id={id} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="w-40 min-w-0 flex-1 font-mono" placeholder={t("estimate.placeholder")} />
        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
        <Button type="submit" disabled={!valid || busy}>
          {t("estimate.check")}
        </Button>
        {(result || timeUp) && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="gap-1"
            onClick={() => {
              setResult(null);
              setValue("");
              setRound((r) => r + 1);
            }}
          >
            <RotateCcw aria-hidden className="size-3.5" />
            {t("estimate.again")}
          </Button>
        )}
      </form>
      {timeUp && (
        <p role="status" className="flex items-center gap-1.5 text-sm font-semibold text-amber-ink" data-testid="estimate-timeup">
          <Timer aria-hidden className="size-4" />
          {t("estimate.timeUp")}
        </p>
      )}
      {verdict}
    </div>
  );
}

/** F3: seconds left on a drill's clock (null without one); it stops once answered and restarts with `round`. */
function useCountdown(limit: number | undefined, round: number, stopped: boolean): number | null {
  const [left, setLeft] = useState<number | null>(limit ?? null);
  useEffect(() => {
    if (limit == null) {
      setLeft(null);
      return;
    }
    const start = clockNow.ms();
    setLeft(limit);
    if (stopped) return;
    const id = window.setInterval(() => {
      const l = Math.max(0, limit - Math.floor((clockNow.ms() - start) / 1000));
      setLeft(l);
      if (l === 0) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [limit, round, stopped]);
  return left;
}
