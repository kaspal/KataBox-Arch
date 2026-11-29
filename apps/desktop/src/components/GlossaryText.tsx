// I1: glossary terms in plain text (a lesson's captions), as Markdown marks them in prose:
// the first use of each term is underlined, with its definition on hover or keyboard focus,
// and links to the glossary.
import { contentLang, pick } from "@/lib/lang";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { GlossaryTerm } from "@/components/Markdown";
import { compileNeedles, splitText } from "@/lib/glossaryRemark";
import { useGlossary } from "@/lib/queries";

export function GlossaryText({ text }: { text: string }) {
  const { i18n } = useTranslation();
  const terms = useGlossary();
  const parts = useMemo(() => {
    const list = terms.data ?? [];
    if (list.length === 0) return null;
    const needles = compileNeedles(list.map((g) => ({ id: g.id, text: pick(contentLang(i18n.language), g.term, g.term_es, g.term_pt) })));
    const defs = new Map(list.map((g) => [g.id, pick(contentLang(i18n.language), g.definition, g.definition_es, g.definition_pt)]));
    return splitText(text, needles, new Set()).map((n, i) => {
      if (n.type === "glossaryTerm") {
        const id = String(n.data?.hProperties?.dataTerm ?? "");
        const word = n.children?.[0]?.value ?? "";
        const def = defs.get(id);
        return def ? (
          <GlossaryTerm key={i} id={id} definition={def}>
            {word}
          </GlossaryTerm>
        ) : (
          word
        );
      }
      return n.value ?? "";
    });
  }, [terms.data, i18n.language, text]);
  return <>{parts ?? text}</>;
}
