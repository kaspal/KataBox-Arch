import { cn } from "@/lib/utils";

export function Bar({ done, total, label, className }: { done: number; total: number; label: string; className?: string }) {
  return (
    <span role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className={cn("block h-1.5 flex-1 overflow-hidden rounded-full bg-control [.hc_&]:border", className)}>
      <span className="block h-full rounded-full bg-green" style={{ width: `${total ? (100 * done) / total : 0}%` }} />
    </span>
  );
}
