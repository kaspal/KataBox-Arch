// I4: the content language. The UI speaks English, Spanish or Brazilian Portuguese; content
// is written in English and Spanish, and some of it (lessons, concept cards, lesson checks,
// decision guides, the glossary) also in Portuguese. A Portuguese reader sees the Portuguese
// text where it exists and the English text elsewhere.
import { useTranslation } from "react-i18next";

export type ContentLang = "en" | "es" | "pt";

export function contentLang(uiLang: string): ContentLang {
  if (uiLang.startsWith("es")) return "es";
  if (uiLang.startsWith("pt")) return "pt";
  return "en";
}

/** The text in the content language (Portuguese falls back to English). */
export function pick<T>(lang: ContentLang, en: T, es: T, pt?: T | null): T {
  if (lang === "es") return es;
  if (lang === "pt") return pt ?? en;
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
