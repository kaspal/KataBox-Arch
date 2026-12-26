// A9: the small pieces every AI panel shares: the setup notice, an error with its next step, the
// rubric bars ("AI opinion", never the score) and the node chips that bring cards into view.
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Crosshair, Gauge, Layers, RefreshCw, Settings2, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import type { AiOutcome, Rubric } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/Markdown";
import { useAiFocus } from "@/ai/focus";
import { flavourName } from "@/solve/registry";
import { useEditor } from "@/solve/store";

/** AI text: Markdown as an imported pack's (no raw HTML, inert links, images as their alt text). */
export function AiMarkdown({ children, className }: { children: string; className?: string }) {
  return (
    <Markdown trust="pack" glossary={false} className={className}>
      {children}
    </Markdown>
  );
}

/** AI is off: what it is, that it's optional, and where to turn it on. */
export function AiSetupNotice() {
  const { t } = useTranslation();
  return (
    <section className="flex items-start gap-3 rounded-md border border-dashed p-3 text-sm" data-testid="ai-setup">
      <Sparkles aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="space-y-2">
        <p>{t("ai.setup.text")}</p>
        <Button asChild variant="outline" size="sm" className="gap-2">
          <Link to="/settings" search={{ section: "ai" }}>
            <Settings2 aria-hidden className="size-4" />
            {t("ai.setup.open")}
          </Link>
        </Button>
      </div>
    </section>
  );
}

const SETTINGS_CODES = new Set(["ai_not_configured", "ai_no_key", "ai_bad_key", "ai_bad_request", "ai_url_not_allowed", "ai_keychain"]);

/** A failed request: the message, the next step and the button that takes it. */
export function AiError({ code, message, onRetry }: { code: string; message: string; onRetry?: () => void }) {
  const { t, i18n } = useTranslation();
  const key = `errors.${code}`;
  const text = i18n.exists(key) ? t(key as "errors.generic") : message;
  const seconds = code === "ai_rate_limited" && /^\d+$/.test(message) ? Number(message) : null;
  return (
    <section role="alert" className="space-y-2 rounded-md border border-destructive/40 p-3 text-sm" data-testid="ai-error" data-code={code}>
      <p className="flex items-start gap-2">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
        <span>{text}</span>
      </p>
      {seconds !== null && <p className="text-muted-foreground">{t("ai.retryIn", { count: seconds })}</p>}
      {code === "ai_invalid_output" && <p className="text-muted-foreground">{t("ai.strongerModel")}</p>}
      <div className="flex flex-wrap gap-2">
        {SETTINGS_CODES.has(code) && (
          <Button asChild variant="outline" size="sm" className="gap-2">
            <Link to="/settings" search={{ section: "ai" }}>
              <Settings2 aria-hidden className="size-4" />
              {t("ai.openSettings")}
            </Link>
          </Button>
        )}
        {onRetry && !SETTINGS_CODES.has(code) && (
          <Button variant="outline" size="sm" className="gap-2" onClick={onRetry}>
            <RefreshCw aria-hidden className="size-4" />
            {t("ai.retry")}
          </Button>
        )}
      </div>
    </section>
  );
}

const AREAS = [
  { key: "scalability", icon: Layers },
  { key: "reliability", icon: ShieldCheck },
  { key: "cost", icon: Wallet },
  { key: "simplicity", icon: Gauge },
] as const;

/** The four-area rubric: labelled "AI opinion", kept apart from the judge's score. */
export function RubricBars({ rubric }: { rubric: Rubric }) {
  const { t } = useTranslation();
  return (
    <section className="space-y-2" data-testid="ai-rubric" aria-labelledby="ai-rubric-h">
      <h4 id="ai-rubric-h" className="text-sm font-semibold">
        {t("ai.review.rubric")}
      </h4>
      <ul className="space-y-2">
        {AREAS.map(({ key, icon: Icon }) => {
          const s = rubric[key];
          return (
            <li key={key} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-1.5">
                  <Icon aria-hidden className="size-3.5" />
                  {t(`ai.area.${key}`)}
                </span>
                <span className="font-mono tabular-nums">{t("ai.review.outOf", { n: s.score })}</span>
              </div>
              <div className="h-1.5 rounded bg-muted" aria-hidden>
                <div className="h-full rounded" style={{ width: `${(s.score / 5) * 100}%`, background: "var(--stage-accent)" }} />
              </div>
              <p className="text-xs text-muted-foreground">{s.why}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Chips for the cards an answer names: a click marks them and brings them into view. */
export function NodeChips({ ids }: { ids: string[] }) {
  const { t } = useTranslation();
  const nodes = useEditor((s) => s.doc.nodes);
  const focus = useAiFocus((s) => s.focusNodes);
  if (ids.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="ai-node-chips">
      {ids.map((id) => {
        const n = nodes.find((x) => x.id === id);
        // A card removed since the answer: its chip stays, disabled, without the raw id.
        const name = n ? n.label.trim() || flavourName(t, n.flavour) : t("ai.removedCard");
        return (
          <button
            key={id}
            type="button"
            onClick={() => focus([id])}
            disabled={!n}
            className="inline-flex items-center gap-1 rounded-lg border border-card-line bg-control px-2.5 py-1 text-xs font-medium hover:bg-control-hover disabled:opacity-50"
            aria-label={t("ai.showCard", { name })}
          >
            <Crosshair aria-hidden className="size-3" />
            {name}
          </button>
        );
      })}
      {ids.length > 1 && (
        <button type="button" onClick={() => focus(ids)} className="text-xs text-primary underline underline-offset-2">
          {t("ai.showAll")}
        </button>
      )}
    </div>
  );
}

/** The foot of an AI answer: never the score, the model and tokens it took, and "again". */
export function AiFooter({ outcome, againLabel, onAgain }: { outcome: AiOutcome; againLabel: string; onAgain: () => void }) {
  const { t, i18n } = useTranslation();
  const n = new Intl.NumberFormat(i18n.language);
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  return (
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-xs text-muted-foreground" data-testid="ai-footer">
      <span>
        <strong className="font-semibold text-foreground">{t("ai.review.notScore")}</strong>{" "}
        {t("ai.review.usage", { model: outcome.model, input: n.format(outcome.input_tokens), output: n.format(outcome.output_tokens) })}
        {outcome.cost_usd !== null && ` · ${usd.format(outcome.cost_usd)}`}
        {outcome.cached && ` · ${t("ai.review.cached")}`}
      </span>
      <Button variant="outline" size="sm" className="gap-1.5" onClick={onAgain}>
        <RefreshCw aria-hidden className="size-3.5" />
        {againLabel}
      </Button>
    </footer>
  );
}
