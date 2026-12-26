// The frame a lesson, a task and a growing system share: the living picture takes the width, a
// panel beside it holds the words. Only the panel scrolls; its buttons stay in view. In a window
// too narrow for both, the panel goes under the picture.
import { cn } from "@/lib/utils";

export function SplitPage({ stage, children, label, testId }: { stage: React.ReactNode; children: React.ReactNode; label: string; testId: string }) {
  return (
    <div className="flex h-full min-h-0 max-[859px]:flex-col" data-testid={testId}>
      {stage}
      <section
        aria-label={label}
        className="z-10 flex min-h-0 w-[332px] shrink-0 flex-col overflow-hidden rounded-l-[28px] bg-card shadow-float max-[859px]:h-[52%] max-[859px]:w-full max-[859px]:rounded-t-[24px] max-[859px]:rounded-b-none min-[1200px]:w-[384px] min-[1500px]:w-[430px] min-[2400px]:w-[500px] [.hc_&]:border-l [.hc_&]:border-card-line"
      >
        {children}
      </section>
    </div>
  );
}
export const STAGE = "min-h-0 min-w-0 flex-1";

/** What stays at the top, what scrolls, and what stays at the bottom. */
export function PanelBody({ children, foot, scrollKey }: { children: React.ReactNode; foot?: React.ReactNode; /** A new key starts at the top again. */ scrollKey?: string }) {
  return (
    <>
      <div key={scrollKey} className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4 min-[1200px]:px-8", !foot && "pb-7")}>
        {children}
      </div>
      {foot && <div className="flex shrink-0 gap-3 px-6 pt-3 pb-6 min-[1200px]:px-8 min-[1200px]:pb-7">{foot}</div>}
    </>
  );
}

export function Bars({ total, done }: { total: number; done: number }) {
  return (
    <div aria-hidden className="flex gap-1.5" data-testid="step-bars">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < done ? "bg-primary" : "bg-control [.hc_&]:border")} />
      ))}
    </div>
  );
}
