// The Questions tab of the results: what a reviewer would ask about this design (ADR 0041).
// Three at a time. Before the problem is solved only the questions are here. An answer is the
// user's own word, never a score.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Lightbulb, Loader2, Lock, Power, ShieldCheck } from "lucide-react";
import type { AskItem, ReviewAnswer } from "@/bindings";
import { useReportError } from "@/app/dialogs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAsk } from "@/solve/ask/askStore";
import { askWords } from "@/solve/ask/askWords";
import { useProblemMode, type Results } from "@/solve/problem/context";
import { usePulse } from "@/solve/problem/runHistory";
import { toDesign, useEditor } from "@/solve/store";

/** How many questions there are at once; the others wait behind a button. */
const AT_ONCE = 3;

const CHOICES = {
  switched_off: ["add", "hosting", "risk"],
  no_balancer: ["hosting", "add", "forgot"],
  problem: [],
} as const satisfies Record<AskItem["about"]["about"], readonly ReviewAnswer[]>;

/** The words of an answer: a load balancer is added where there is none, not a second one. */
const wordKey = (item: AskItem, a: ReviewAnswer) => (a === "add" && item.about.about === "no_balancer" ? "addFront" : (a as Exclude<ReviewAnswer, "read">));

export function AskPanel({ results }: { results: Results }) {
  const { t } = useTranslation();
  const list = useAsk((s) => s.list), mode = useProblemMode();
  const [all, setAll] = useState(false);
  if (!list) return null;
  const shown = all ? list.items : list.items.slice(0, AT_ONCE), rest = list.items.length - shown.length;
  return (
    <div className="space-y-2" data-testid="ask">
      <p className="px-2.5 pt-1 pb-1 leading-snug text-muted-foreground">{t(list.solved ? "ask.intro" : "ask.introLocked")}</p>
      <ul className="space-y-1.5">
        {shown.map((x) => (
          <AskRow key={x.key} item={x} results={results} />
        ))}
      </ul>
      {!list.measured ? (
        <p className="flex items-center gap-2 px-2.5 py-2 text-[13px] text-muted-foreground" role="status" data-testid="ask-trying">
          <Loader2 aria-hidden className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />
          {t("ask.trying")}
        </p>
      ) : (
        list.items.length === 0 && <p className="px-2.5 py-2">{t("ask.none")}</p>
      )}
      {rest > 0 && (
        <Button variant="link" className="px-2.5" onClick={() => setAll(true)} data-testid="ask-more">
          {t("ask.more", { count: rest })}
        </Button>
      )}
      {list.solved && list.measured && mode?.brief.summary.strict && (
        <div className="flex items-center justify-between gap-3 px-2.5 pt-3 pb-1.5" data-testid="strict-offer">
          <span className="flex items-center gap-2 text-muted-foreground">
            {mode.brief.summary.strict.passed && <ShieldCheck aria-hidden className="size-4 text-green" />}
            {t(mode.brief.summary.strict.passed ? "strict.badgeHad" : "strict.ready")}
          </span>
          <Button variant="secondary" size="lg" onClick={results.strict}>
            {t("strict.mode")}
          </Button>
        </div>
      )}
      {!list.solved && <p className="px-2.5 pt-2 pb-2 text-[13px] text-muted-foreground">{t("ask.again")}</p>}
    </div>
  );
}

const TILE = "grid size-8 shrink-0 place-items-center rounded-[10px]";

function AskRow({ item, results }: { item: AskItem; results: Results }) {
  const { t, i18n } = useTranslation();
  const report = useReportError();
  const mode = useProblemMode();
  const solved = useAsk((s) => s.list?.solved ?? false), at = useAsk((s) => s.list?.at_s ?? 0), open = useAsk((s) => s.chosen === item.key) && solved;
  const nodes = useEditor((s) => s.doc.nodes);
  const words = askWords(t, i18n.language, item, nodes);
  if (!solved) {
    return (
      <li className="flex gap-3 rounded-2xl px-3.5 py-3" data-testid="ask-item">
        <span className={cn(TILE, "bg-control text-muted-foreground")}>
          <Lock aria-hidden className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block leading-snug font-semibold">{words.ask}</span>
          <span className="mt-0.5 block text-[13px] text-muted-foreground">{t("ask.locked")}</span>
        </span>
      </li>
    );
  }
  const about = item.about, answered = item.answer !== null, own = about.about === "problem";
  const show = () => {
    useAsk.getState().choose(item.key);
    // The replay starts a moment before the part goes away, so both are there to see.
    if (about.about === "switched_off") {
      results.playLoss(about.part, Math.max(0, at - 1));
      usePulse.getState().pulse(about.part);
    } else results.playLoss(null, 0);
  };
  const say = (a: ReviewAnswer) => {
    if (!mode) return;
    const again = item.answer === a, design = toDesign(useEditor.getState());
    useAsk.getState().answer(design, mode.id, item.key, again ? null : a).catch(report);
    if (a !== "add" || again) return;
    // The design is the user's to change: we only show where.
    results.close();
    const parts = about.about === "switched_off" ? [about.part] : about.about === "no_balancer" ? about.servers : [];
    useEditor.getState().setSelection(parts);
    if (parts[0]) usePulse.getState().pulse(parts[0]);
  };
  const bad = words.bad && !answered;
  const Icon = answered ? Check : words.bad ? Power : Lightbulb;
  return (
    <li className={cn("rounded-2xl", open && "bg-control")} data-testid="ask-item" data-open={open}>
      <button type="button" aria-expanded={open} onClick={show} className="flex w-full gap-3 rounded-2xl px-3.5 py-3 text-left hover:bg-control">
        <span className={cn(TILE, answered ? "bg-[color-mix(in_srgb,var(--green)_16%,var(--card))] text-green" : bad ? "bg-[color-mix(in_srgb,var(--destructive)_16%,var(--card))] text-destructive" : "bg-[color-mix(in_srgb,var(--primary)_16%,var(--card))] text-primary")}>
          <Icon aria-hidden className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block leading-snug font-semibold">{words.ask}</span>
          <span className={cn("mt-0.5 block text-[13px] leading-snug", bad ? "text-destructive" : "text-muted-foreground")} data-testid="ask-found">
            {words.found}
          </span>
          {answered && !own && (
            <span className="mt-0.5 block text-[13px] leading-snug text-green" data-testid="ask-said">
              {t(`ask.said.${wordKey(item, item.answer!)}`)}
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="space-y-3 px-3.5 pt-1 pb-3.5 leading-relaxed" data-testid="ask-body">
          {own && !answered ? (
            <>
              <p className="text-muted-foreground">{t("ask.moment")}</p>
              <Button variant="outline" className="bg-card" onClick={() => say("read")}>
                {t("ask.show")}
              </Button>
            </>
          ) : (
            <div className="space-y-1.5 text-muted-foreground" role={own ? "status" : undefined}>
              <p>{words.body}</p>
              {/* The answers of a problem were written once, not measured on this design. */}
              {own && /\d/.test(words.body ?? "") && (
                <p className="text-[13px] leading-snug" data-testid="ask-numbers-from">
                  {t("ask.numbers")}
                </p>
              )}
            </div>
          )}
          {!own && (
            <div className="flex flex-wrap gap-2">
              {CHOICES[about.about].map((a) => (
                <Button key={a} variant="outline" className="h-auto min-h-10 bg-card py-2 whitespace-normal aria-pressed:border-green aria-pressed:text-green" aria-pressed={item.answer === a} onClick={() => say(a)}>
                  {item.answer === a && <Check aria-hidden className="size-4" />}
                  {t(`ask.act.${wordKey(item, a)}`)}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
