// The answers to choose from. After the choice the right one and a wrong pick are marked with an
// icon and in colour. Keys 1 to 4 choose too.
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, CircleX } from "lucide-react";
import { cn } from "@/lib/utils";
import { busyWith } from "@/lessons/SceneStage";

/** Calls `pick` with 0 to 3 for the keys 1 to 4 while `on`. */
export function useNumberKeys(on: boolean, count: number, pick: (i: number) => void) {
  const latest = useRef(pick);
  latest.current = pick;
  useEffect(() => {
    if (!on) return;
    const onKey = (e: KeyboardEvent) => {
      const i = Number(e.key) - 1;
      if (!Number.isInteger(i) || i < 0 || i >= count || busyWith(e)) return;
      e.preventDefault();
      latest.current(i);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on, count]);
}

export function Choices({ options, answer, picked, open, onPick }: { options: readonly string[]; answer: number; picked: number | null; open: boolean; onPick: (i: number) => void }) {
  const { t } = useTranslation();
  useNumberKeys(open, options.length, onPick);
  return (
    <div className="grid gap-2" data-testid="choices">
      {options.map((o, i) => {
        const right = !open && i === answer, wrong = !open && i === picked && i !== answer;
        return (
          <button
            key={i}
            type="button"
            disabled={!open}
            aria-pressed={picked === i}
            onClick={() => onPick(i)}
            className={cn(
              "flex min-h-12 items-center gap-3 rounded-[15px] border border-card-line bg-control px-4 py-2 text-left text-[15px] leading-snug font-semibold enabled:hover:bg-control-hover disabled:cursor-default",
              right && "border-green bg-green/10",
              wrong && "border-terracotta bg-terracotta/10",
              !open && !right && !wrong && "text-muted-foreground",
            )}
          >
            {right ? <CheckCircle2 aria-label={t("quiz.right")} className="size-5 shrink-0 text-green" /> : wrong ? <CircleX aria-label={t("quiz.wrong")} className="size-5 shrink-0 text-terracotta-ink" /> : <kbd aria-hidden className="grid size-5 shrink-0 place-items-center rounded-md border border-line font-mono text-[11px] text-muted-foreground">{i + 1}</kbd>}
            <span>{o}</span>
          </button>
        );
      })}
    </div>
  );
}
