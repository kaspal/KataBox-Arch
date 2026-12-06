// A9: the app language as Rust's UI_LANGS spell it (the AI answers in it).
import { UI_LANGS, type UiLangCode } from "@/i18n";

export function uiLang(lang: string): UiLangCode {
  if ((UI_LANGS as readonly string[]).includes(lang)) return lang as UiLangCode;
  return lang.startsWith("pt") ? "pt-BR" : lang.startsWith("es") ? "es" : "en";
}
