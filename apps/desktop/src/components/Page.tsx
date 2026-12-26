// A page: full width, a title, its actions, and the content.
import { PartPicture } from "@/flow/PartPicture";
import { cn } from "@/lib/utils";

export function Page({
  eyebrow,
  title,
  actions,
  children,
  className,
}: {
  eyebrow?: string;
  /** Omitted when the page draws its own header (Home's hero). */
  title?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col gap-5 px-7 pt-[22px] pb-8", className)}>
      {title && <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          {eyebrow && <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>}
          <h1 className="text-[28px] font-[750] leading-tight text-foreground">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </header>}
      {children}
    </div>
  );
}

/** Nothing here yet, or something went wrong: said kindly, with a few drawn parts or an icon. */
export function EmptyState({ icon: Icon, kinds, title, body }: { icon: React.ComponentType<{ className?: string }>; kinds?: readonly string[]; title: string; body: string }) {
  return (
    <section className="panel flex flex-col items-center gap-3 px-8 py-16 text-center" data-testid="empty-state">
      {kinds ? (
        <div className="flex gap-2">
          {kinds.map((k) => (
            <PartPicture key={k} kind={k} />
          ))}
        </div>
      ) : (
        <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground" aria-hidden>
          <Icon className="size-6" />
        </span>
      )}
      <h2 className="text-2xl font-[750]">{title}</h2>
      <p className="max-w-md text-muted-foreground">{body}</p>
    </section>
  );
}
