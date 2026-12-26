// Path items shared by /paths and Home's "Recommended next": the followed path, an item's
// name, and where it opens. Kept apart from PathsPage so the page stays a lazy chunk.
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { PathItem } from "@/bindings";
import { api } from "@/lib/api";
import { kindName } from "@/solve/registry";

export const ACTIVE_PATH = "paths.active";

/** The followed path's id (a setting), and a setter. */
export function useActivePath() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["setting", ACTIVE_PATH], queryFn: () => api.getSetting(ACTIVE_PATH) });
  const id = typeof q.data === "string" ? q.data : null;
  const set = async (next: string | null) => {
    qc.setQueryData(["setting", ACTIVE_PATH], next);
    await api.setSetting(ACTIVE_PATH, next).catch(() => {});
  };
  return { id, set, loading: q.isPending };
}

/** An item's name in the reader's language. */
export function useItemLabel() {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  return (item: PathItem): string => {
    const content = (es ? item.title_es : item.title) ?? item.target;
    switch (item.kind) {
      case "guide":
        return t("paths.item.guide", { name: kindName(t, item.target as never) });
      case "concept":
        return t("paths.item.concept", { name: kindName(t, item.target as never) });
      case "sample":
        return t("paths.item.sample", { name: content });
      case "pattern":
        return t("paths.item.pattern", { name: content });
      case "problem":
        return t("paths.item.problem", { name: content });
      case "estimate":
        return t("paths.item.estimate", { name: content });
      case "flaw":
        return t("paths.item.flaw", { name: content });
      case "replay":
        return t("paths.item.replay", { name: content });
      case "quiz": {
        const [what, id] = item.target.split(":");
        const title = es ? item.title_es : item.title;
        return t("paths.item.quiz", { name: what === "guide" ? kindName(t, id as never) : (title ?? id ?? item.target) });
      }
    }
  };
}

/** Where an item opens. */
export function ItemLink({ item, children, className, testId }: { item: PathItem; children: React.ReactNode; className?: string; testId?: string }) {
  const common = { className, "data-testid": testId };
  switch (item.kind) {
    case "guide":
    case "concept":
      return (
        <Link to="/guide/$kind" params={{ kind: item.target as never }} {...common}>
          {children}
        </Link>
      );
    case "pattern":
      return (
        <Link to="/patterns/$id" params={{ id: item.target }} {...common}>
          {children}
        </Link>
      );
    case "problem":
      return (
        <Link to="/problems/$id" params={{ id: item.target }} {...common}>
          {children}
        </Link>
      );
    case "sample":
      return (
        <Link to="/samples/$id" params={{ id: item.target }} {...common}>
          {children}
        </Link>
      );
    case "estimate":
      return (
        <Link to="/estimate" search={{ problem: item.target }} {...common}>
          {children}
        </Link>
      );
    case "flaw":
      return (
        <Link to="/problems/$id" params={{ id: `flaw--${item.target}` }} {...common}>
          {children}
        </Link>
      );
    case "replay":
      return (
        <Link to="/replays/$id" params={{ id: item.target }} {...common}>
          {children}
        </Link>
      );
    case "quiz": {
      const [what, id] = item.target.split(":");
      return what === "guide" ? (
        <Link to="/guide/$kind" params={{ kind: id as never }} {...common}>
          {children}
        </Link>
      ) : (
        <Link to="/patterns/$id" params={{ id: id ?? "" }} {...common}>
          {children}
        </Link>
      );
    }
  }
}
