// N2: today's numbers flashcards on Home. Up to five cards from the numbers cheat sheet: the
// ones you missed before (due for review) first, then new ones, in an order that changes once a
// day. Rust judges each answer and schedules misses through the review queue (ADR 0010); after
// answering, the card links to the estimation drills that use the number.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Hash } from "lucide-react";
import type { NumberCard, QuizResult } from "@/bindings";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { localDay } from "@/lib/dates";
import { queryKeys, useProblems } from "@/lib/queries";
import { useLocalized } from "@/pages/Problems";
import { QuizQuestionCard } from "@/practice/QuizBlock";

export function useNumbersDeck() {
  const today = localDay();
  return useQuery({ queryKey: queryKeys.numbersDeck(today), queryFn: () => api.numbersDeck(today), staleTime: Infinity });
}

/** The problems whose drills use a card's number, each once, linked to the trainer. */
function DrillLinks({ card }: { card: NumberCard }) {
  const { t } = useTranslation();
  const problems = useProblems();
  const loc = useLocalized();
  const ids = [...new Set(card.drills.map((d) => d.problem_id))];
  if (ids.length === 0) return null;
  return (
    <div className="space-y-1.5" data-testid="numbers-drills">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("numbers.deck.usedIn")}</p>
      <ul className="flex flex-wrap gap-2">
        {ids.slice(0, 4).map((id) => {
          const p = problems.data?.find((x) => x.id === id);
          return (
            <li key={id}>
              <Link to="/estimate" search={{ problem: id }} className="inline-flex rounded-full border bg-background px-3 py-1 text-sm hover:border-primary">
                {p ? loc.title(p) : id}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function NumbersDeck() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const deck = useNumbersDeck();
  // The deck stays as it was loaded while you go through it (answers reschedule cards).
  const [cards, setCards] = useState<NumberCard[] | null>(null);
  const [at, setAt] = useState(0);
  const [answered, setAnswered] = useState<QuizResult | null>(null);
  const [right, setRight] = useState(0);
  const list = cards ?? deck.data ?? [];
  if (!deck.data || deck.data.length === 0) return null;
  const card = list[at];
  const done = at >= list.length;
  const onAnswered = (r: QuizResult) => {
    if (!cards) setCards(deck.data ?? []);
    setAnswered(r);
    if (r.correct) setRight((n) => n + 1);
    void qc.invalidateQueries({ queryKey: queryKeys.reviewsDue });
  };
  const next = () => {
    setAnswered(null);
    setAt((i) => i + 1);
  };
  return (
    <section aria-labelledby="numbers-deck-title" className="space-y-3 rounded-xl border bg-card p-5" data-testid="numbers-deck">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="numbers-deck-title" className="flex items-center gap-2 font-display text-2xl font-semibold">
          <Hash aria-hidden className="size-5 text-primary" />
          {t("numbers.deck.title")}
        </h2>
        <span className="font-mono text-xs text-muted-foreground" data-testid="numbers-deck-count">
          {done ? t("numbers.deck.doneCount", { right, total: list.length }) : t("numbers.deck.count", { n: at + 1, total: list.length })}
        </span>
      </div>
      {done ? (
        <div className="space-y-2" data-testid="numbers-deck-done">
          <p>{t("numbers.deck.done", { right, total: list.length })}</p>
          <Link to="/numbers" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
            {t("numbers.deck.sheet")}
            <ArrowRight aria-hidden className="size-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {card.due && <p className="text-xs font-semibold text-terracotta-ink">{t("numbers.deck.again")}</p>}
          <QuizQuestionCard key={card.item.id} item={card.item} onAnswered={onAnswered} />
          {answered && (
            <div className="flex flex-wrap items-end justify-between gap-3">
              <DrillLinks card={card} />
              <Button size="sm" className="gap-1" onClick={next} data-testid="numbers-deck-next">
                {at + 1 < list.length ? t("numbers.deck.next") : t("numbers.deck.finish")}
                <ArrowRight aria-hidden className="size-4" />
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
