// A small living picture of a lesson, a task or a growing system, for its card. Decoration: the
// card's own words say what it is.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Cover } from "@/bindings";
import { FlowView } from "@/flow/FlowView";
import { sceneDiagrams } from "@/lessons/scene";
import { useLessonText } from "@/lessons/learning";
import { useLessonCovers } from "@/lib/queries";

const PAD = [14, 16, 12, 16] as const;

export function CoverPicture({ cover, className, kmax = 40 }: { cover: Cover | undefined; className?: string; kmax?: number }) {
  const { t } = useTranslation();
  const { lang } = useLessonText();
  // Alone on its card it takes the room the whole scene would need.
  const diagram = useMemo(() => {
    const d = cover && sceneDiagrams(`cover:${cover.id}`, { full: cover.full, states: [cover.state] }, lang, t).get(cover.state.id);
    return d ? { ...d, tags: [], notes: [] } : null;
  }, [cover, lang, t]);
  if (!diagram) return <span className={className} />;
  return <FlowView diagram={diagram} small names={false} tags={false} grid={false} kmax={kmax} pad={PAD} label="" className={className} testId="cover-picture" />;
}

/** The covers of a list by the page they belong to. */
export function useCovers(list: string): ReadonlyMap<string, Cover> {
  const covers = useLessonCovers(list).data;
  return useMemo(() => new Map((covers ?? []).map((c) => [c.id, c])), [covers]);
}
