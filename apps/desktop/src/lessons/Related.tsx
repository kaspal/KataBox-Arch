// Where a lesson, a task or a system leads: parts, other lessons, practice, systems, guides, and
// topics of KataBox.
import { useTranslation } from "react-i18next";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import type { Links, TaskKind } from "@/bindings";
import { PartLink } from "@/components/PartLink";
import { RelatedInKatabox } from "@/guide/RelatedInKatabox";
import { contentLang, pick } from "@/lib/lang";
import { useDecideFlows, useLessonIndex } from "@/lib/queries";
import { useLessonText } from "@/lessons/learning";

export type Row = { key: string; what: string; title: string } & Pick<LinkProps, "to" | "params">;

export function Rows({ rows, testId }: { rows: readonly Row[]; testId?: string }) {
  if (!rows.length) return null;
  return (
    <ul className="grid gap-1.5" data-testid={testId}>
      {rows.map(({ key, what, title, ...to }) => (
        <li key={key}>
          <Link {...to} className="well flex min-h-12 items-center gap-3 rounded-xl px-4 py-2 hover:bg-control">
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] text-muted-foreground">{what}</span>
              <span className="block font-semibold">{title}</span>
            </span>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The pages a set of links names, ready for `Rows`. */
export function useRows(): (l: Partial<Links>) => Row[] {
  const { t, i18n } = useTranslation();
  const { say } = useLessonText(), index = useLessonIndex().data, flows = useDecideFlows().data, lang = contentLang(i18n.language);
  return (l) => {
    const task = (k: TaskKind) => t(`lesson.kind.${k}`);
    return [
      ...(l.lessons ?? []).flatMap((id): Row[] => (index?.lessons.filter((x) => x.id === id) ?? []).map((x) => ({ key: `lesson:${id}`, what: t("lesson.kind.lesson"), title: say(x.title), to: "/learn/$id", params: { id } }))),
      ...(l.practice ?? []).flatMap((id): Row[] => (index?.tasks.filter((x) => x.id === id) ?? []).map((x) => ({ key: `task:${id}`, what: task(x.kind), title: say(x.title), to: "/practice/$id", params: { id } }))),
      ...(l.blueprints ?? []).flatMap((id): Row[] => (index?.blueprints.filter((x) => x.id === id) ?? []).map((x) => ({ key: `grow:${id}`, what: t("lesson.kind.grow"), title: say(x.title), to: "/grow/$id", params: { id } }))),
      ...(l.guides ?? []).flatMap((id): Row[] => (flows?.filter((x) => x.id === id) ?? []).map((x) => ({ key: `decide:${id}`, what: t("decide.title"), title: pick(lang, x.title, x.title_es, x.title_pt), to: "/decide/$id", params: { id } }))),
    ];
  };
}

export function Related({ links, target }: { links: Links; target: string }) {
  const { t } = useTranslation();
  const rows = useRows()(links);
  return (
    <section aria-labelledby="related" className="space-y-3">
      <h2 id="related" className="font-bold">
        {t("lesson.related")}
      </h2>
      {links.parts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.parts.map((k) => (
            <PartLink key={k} kind={k} />
          ))}
        </div>
      )}
      <Rows rows={rows} />
      <RelatedInKatabox target={target} />
    </section>
  );
}
