// A way in: an icon in its colour, what it is, a line about it and a number. Home and Learn use it.
import { Link, type LinkProps } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "blue" | "orange" | "green" | "red" | "violet" | "sand";
const TONE: Record<Tone, string> = {
  blue: "bg-nav-on text-nav-on-ink",
  orange: "bg-terracotta/20 text-terracotta-ink",
  green: "bg-green/20 text-green",
  red: "bg-destructive/15 text-destructive",
  violet: "bg-[color-mix(in_oklab,var(--fam-violet-side)_22%,transparent)] text-foreground",
  sand: "bg-control text-foreground",
};

export function Mark({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone }) {
  return (
    <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-[13px]", TONE[tone])}>
      <Icon className="size-5" />
    </span>
  );
}

export function Entry({ icon, tone, title, note, value, testId, className, ...to }: { icon: LucideIcon; tone: Tone; title: string; note?: React.ReactNode; value?: string; testId?: string; className?: string } & Pick<LinkProps, "to" | "params" | "search" | "hash">) {
  return (
    <Link {...to} className={cn("flex items-center gap-3.5 rounded-2xl px-4 py-3 hover:bg-control", className)} data-testid={testId}>
      <Mark icon={icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-bold">{title}</span>
        {note && <span className="block text-[13px] leading-snug text-muted-foreground">{note}</span>}
      </span>
      {value && <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">{value}</span>}
    </Link>
  );
}
