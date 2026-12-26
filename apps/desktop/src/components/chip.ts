// Pills that choose what a page shows: filters and tabs.
import { cn } from "@/lib/utils";

export const chip = (on: boolean, className?: string) =>
  cn(
    "inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors",
    on ? "bg-foreground text-background [&_.text-muted-foreground]:text-background" : "bg-card hover:bg-control [.hc_&]:border",
    className,
  );
