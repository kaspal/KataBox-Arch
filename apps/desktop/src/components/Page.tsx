// A page: full width, a title, its actions, and the content.
import { useTranslation } from "react-i18next";
import { Link, type LinkProps } from "@tanstack/react-router";
import { PartPicture } from "@/flow/PartPicture";
import { cn } from "@/lib/utils";

/** Where a page belongs: links back, then plain words. */
export type Crumb = { label: string } & Pick<LinkProps, "to" | "params" | "search">;

export function Crumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("guide.breadcrumb")} className="text-sm font-medium text-muted-foreground">
      {crumbs.map(({ label, ...to }, i) => (
        <span key={i}>
          {i > 0 && <span aria-hidden>, </span>}
          {to.to ? (
            <Link {...to} className="font-semibold text-primary hover:underline">
              {label}
            </Link>
          ) : (
            label
          )}
        </span>
      ))}
    </nav>
  );
}

export function Page({
  eyebrow,
  crumbs,
  lead,
  intro,
  title,
  actions,
  children,
  className,
  testId,
}: {
  eyebrow?: string;
  crumbs?: readonly Crumb[];
  /** Beside the title: the part the page is about. */
  lead?: React.ReactNode;
  /** One line under the title; an empty line starts a new paragraph. */
  intro?: React.ReactNode;
  /** Omitted when the page draws its own header (Home's hero). */
  title?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <div data-testid={testId} className={cn("flex w-full flex-col gap-5 px-7 pt-[22px] pb-8", className)}>
      {title && <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-5">
        {lead}
        <div className="min-w-0">
          {crumbs && <Crumbs crumbs={crumbs} />}
          {eyebrow && <p className="text-sm font-medium text-muted-foreground">{eyebrow}</p>}
          <h1 className="text-[28px] font-[750] leading-tight text-foreground">{title}</h1>
          {(typeof intro === "string" ? intro.trim().split(/\n\s*\n/).filter(Boolean) : intro ? [intro] : []).map((x, i) => (
            <p key={i} className={cn("max-w-[56rem] text-[15px] text-muted-foreground", i ? "mt-2" : "mt-1")}>
              {x}
            </p>
          ))}
        </div>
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
