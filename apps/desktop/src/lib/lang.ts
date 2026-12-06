// I4: the content language. The UI speaks English, Spanish or Brazilian Portuguese; content
// is written in English and Spanish, and most of it also in Portuguese (lessons, concept cards,
// lesson checks, decision guides, the glossary, and since ADR 0026 problem briefs, twists, game
// days and the story). A Portuguese reader sees the Portuguese text where it exists and the
// English text elsewhere (the commands send `null` for a missing one).
import { useTranslation } from "react-i18next";

export type ContentLang = "en" | "es" | "pt";

export function contentLang(uiLang: string): ContentLang {
  if (uiLang.startsWith("es")) return "es";
  if (uiLang.startsWith("pt")) return "pt";
  return "en";
}

/** The text in the content language (Portuguese falls back to English when missing or empty). */
export function pick<T>(lang: ContentLang, en: T, es: T, pt?: T | null): T {
  if (lang === "es") return es;
  if (lang === "pt") return pt === null || pt === undefined || pt === "" ? en : pt;
  return en;
}

/** A list in the content language (an empty Portuguese list falls back to English). */
export function pickList<T>(lang: ContentLang, en: T[], es: T[], pt?: T[] | null): T[] {
  if (lang === "es") return es;
  if (lang === "pt" && pt && pt.length > 0) return pt;
  return en;
}

export function useContentLang(): ContentLang {
  const { i18n } = useTranslation();
  return contentLang(i18n.language);
}
