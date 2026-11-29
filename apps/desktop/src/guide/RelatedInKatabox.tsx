// "Related in KataBox" (M6.7): the KataBox Learn topics and problems that drill the
// algorithm behind this page. I5: each one opens in KataBox through a `katabox://` link that
// Rust builds from the content's snapshot (docs/katabox-crosslinks-proposal.md, option A);
// if KataBox isn't installed, the box says so.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Code2, ExternalLink } from "lucide-react";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";

export function RelatedInKatabox({ target }: { target: string }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const links = useQuery({ queryKey: ["katabox-links", target], queryFn: () => api.kataboxLinks(target) });
  const [error, setError] = useState<string | null>(null);
  if (!links.data || links.data.length === 0) return null;
  return (
    <section aria-labelledby={`katabox-${target}`} className="space-y-2 rounded-lg border bg-card p-4" data-testid="katabox-links">
      <h2 id={`katabox-${target}`} className="text-sm font-semibold">
        {t("katabox.title")}
      </h2>
      <ul className="space-y-1 text-sm">
        {links.data.map((l) => {
          const title = es ? l.title_es : l.title;
          return (
            <li key={`${l.kind}:${l.id}`} className="flex items-center gap-2">
              {l.kind === "learn" ? <BookOpen aria-hidden className="size-4 text-muted-foreground" /> : <Code2 aria-hidden className="size-4 text-muted-foreground" />}
              <button
                type="button"
                className="inline-flex items-center gap-1 rounded-sm text-left font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t("katabox.open", { title })}
                data-testid="katabox-open"
                onClick={() => {
                  setError(null);
                  api.openInKatabox(target, l.kind, l.id).catch((e) => setError(describeError(i18n, e).summary));
                }}
              >
                {title}
                <ExternalLink aria-hidden className="size-3.5" />
              </button>
              <span className="text-xs text-muted-foreground">{t(`katabox.kind.${l.kind}`)}</span>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="text-xs text-destructive" data-testid="katabox-missing">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">{t("katabox.hint")}</p>
      )}
    </section>
  );
}
