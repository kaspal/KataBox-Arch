// I6: badges on Progress. Earned locally from what the user has done (Rust computes them from
// user.db; nothing is stored or sent). Each badge says its tier in words and with a mark, never
// by colour alone; a badge not earned yet shows how far along it is.
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { Award, Coins, GitBranch, History, ListChecks, Mic, Route, Ruler, ShieldCheck } from "lucide-react";
import type { Badge, BadgeGroup } from "@/bindings";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";

const ICON: Record<BadgeGroup, typeof Award> = {
  track: Route,
  challenges: Coins,
  replays: History,
  lessons: ListChecks,
  estimation: Ruler,
  interviews: Mic,
  twists: GitBranch,
  strict: ShieldCheck,
};

const TIER_FILL = ["", "bg-fam-orange", "bg-chip", "bg-fam-yellow"];

function useGroupName() {
  const { t } = useTranslation();
  return (b: Badge) => (b.group === "track" ? t("badges.track", { track: t(`problems.track.${b.track as "core" | "ai" | "de"}`) }) : t(`badges.group.${b.group}`));
}

function BadgeTile({ b }: { b: Badge }) {
  const { t } = useTranslation();
  const Icon = ICON[b.group];
  const group = useGroupName()(b);
  const tier = t(`badges.tier.${b.tier as 1 | 2 | 3}`);
  const label = b.earned
    ? t("badges.earned", { group, tier })
    : t("badges.locked", { group, tier, done: b.done, needed: b.needed });
  return (
    <li className={cn("flex items-center gap-3 rounded-2xl p-3", b.earned ? "bg-control" : "border border-dashed border-line")} aria-label={label} data-testid="badge" data-earned={b.earned || undefined}>
      <span
        aria-hidden
        className={cn(
          "relative flex size-11 shrink-0 items-center justify-center rounded-[13px]",
          b.earned ? TIER_FILL[b.tier] : "bg-control text-muted-foreground",
        )}
      >
        <Icon className="size-5" />
        <span className="absolute -bottom-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full border border-line bg-card font-mono text-foreground text-[10px] font-bold">
          {b.tier}
        </span>
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-semibold">{tier}</span>
        <span className="text-xs text-muted-foreground">
          {b.earned ? t("badges.done") : `${b.done} / ${b.needed}`}
        </span>
      </span>
    </li>
  );
}

type Family = { key: string; badges: Badge[] };

/** Badges by family (group, and track for track badges), tiers in order; families with the most earned first. */
export function families(all: Badge[]): Family[] {
  const by = new Map<string, Badge[]>();
  for (const b of all) {
    const key = b.group === "track" ? `track-${b.track}` : b.group;
    by.set(key, [...(by.get(key) ?? []), b]);
  }
  const out = [...by.entries()].map(([key, badges]) => {
    return {
      key,
      badges: [...badges].sort((a, b) => a.tier - b.tier),
      earned: badges.filter((b) => b.earned).length,
      progress: Math.max(...badges.map((b) => (b.earned ? 1 : b.done / b.needed))),
    };
  });
  out.sort((a, b) => b.earned - a.earned || b.progress - a.progress);
  return out.map(({ key, badges }) => ({ key, badges }));
}

export function BadgesSection() {
  const { t } = useTranslation();
  const badges = useQuery({ queryKey: ["badges"], queryFn: () => api.badges() });
  const groupName = useGroupName();
  if (!badges.data || badges.data.length === 0) return null;
  const earned = badges.data.filter((b) => b.earned).length;
  return (
    <section className="space-y-4" aria-labelledby="progress-badges" data-testid="progress-badges">
      <div className="flex items-baseline justify-between">
        <h2 id="progress-badges" className="flex items-center gap-2 text-lg font-bold">
          <Award aria-hidden className="size-4" />
          {t("badges.title")}
        </h2>
        <span className="text-sm text-muted-foreground" data-testid="badges-count">
          {t("badges.count", { earned, total: badges.data.length })}
        </span>
      </div>
      {/* F7: one row per family (a track, cost challenges, replays…), families with earned badges first. */}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {families(badges.data).map((f) => (
          <section key={f.key} aria-label={groupName(f.badges[0]!)} className="panel p-4" data-testid="badge-family">
            <h3 aria-hidden className="mb-3 px-1 text-[15px] font-bold">
              {groupName(f.badges[0]!)}
            </h3>
            <ul className="flex flex-col gap-2">
              {f.badges.map((b) => (
                <BadgeTile key={b.id} b={b} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{t("badges.local")}</p>
    </section>
  );
}
