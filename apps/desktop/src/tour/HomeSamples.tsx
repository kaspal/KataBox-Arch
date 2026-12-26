// Home's "Watch how it works": at most five samples (U4: the tour first until watched, then the
// unwatched ones, then the rest, shuffled once a day). Their pictures take turns to move.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { localDay } from "@/lib/dates";
import { useSamples, useWatched } from "@/lib/queries";
import { pickHomeSamples } from "@/tour/homePick";
import { SampleCard } from "@/tour/SamplesPage";

export function HomeSamples() {
  const { t } = useTranslation();
  const samples = useSamples(), watched = useWatched(), day = localDay();
  const all = samples.data, seen = watched.data;
  const list = useMemo(() => pickHomeSamples(all ?? [], new Set(seen ?? []), day), [all, seen, day]);
  if (samples.error || (all && all.length === 0)) return null;
  return (
    <section aria-labelledby="samples-title" className="space-y-3" data-testid="home-samples">
      <div className="flex items-baseline justify-between">
        <h2 id="samples-title" className="text-lg font-bold">
          {t("home.watch")}
        </h2>
        <Link to="/samples" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" data-testid="home-all-samples">
          {t("home.allSamples")}
          <ArrowRight aria-hidden className="size-3.5" />
        </Link>
      </div>
      {!all || watched.isPending ? (
        <Skeleton className="h-56 w-full" />
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
          {list.map((s) => (
            <SampleCard key={s.id} s={s} watched={seen?.includes(s.id) ?? false} testId="home-sample" />
          ))}
        </ul>
      )}
    </section>
  );
}
