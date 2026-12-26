import type { Words } from "@/bindings";

/** Lessons are written in these two languages; every other reader gets English, as in the Guide. */
export type LessonLang = "en" | "es";
export const lessonLang = (ui: string): LessonLang => (ui.startsWith("es") ? "es" : "en");
export const say = (w: Words | null | undefined, lang: LessonLang) => w?.[lang] ?? "";
