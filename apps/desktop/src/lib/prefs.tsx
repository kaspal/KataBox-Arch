// UI preferences: theme, UI language, contrast and motion. user.db (get/set_setting) is the
// source of truth; localStorage only mirrors them so the first paint is in the right
// theme and language before the backend answers.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { initI18n, isUiLang, detectUiLang, type UiLangCode } from "@/i18n";
import { api } from "@/lib/api";

/** ADR 0012: Paper (light, default), Ink (dark, default dark), Blueprint (dark), or the system's
 * choice (dark → Ink). */
export const THEMES = ["system", "paper", "ink", "blueprint"] as const;
export type ThemePref = (typeof THEMES)[number];
export type ThemeName = Exclude<ThemePref, "system">;

export const SETTING_THEME = "theme";
export const SETTING_UI_LANG = "ui_lang";
const MIRROR_THEME = "katabox-arch.theme";
const MIRROR_LANG = "katabox-arch.ui_lang";

/** High contrast: stronger text, borders and focus rings (`.hc` tokens, ≥ 7:1 text). */
export const CONTRASTS = ["normal", "high"] as const;
export type ContrastPref = (typeof CONTRASTS)[number];
/** Motion (A4, screen 20): Full (follows the system's "reduce motion"), Reduced (still frames;
 * packets become counters), or Off (Reduced, and every stage scene stays still too). */
export const MOTIONS = ["system", "reduced", "off"] as const;
export type MotionPref = (typeof MOTIONS)[number];
export const SETTING_CONTRAST = "ui.contrast";
export const SETTING_MOTION = "ui.motion";
const MIRROR_CONTRAST = "katabox-arch.ui.contrast";
const MIRROR_MOTION = "katabox-arch.ui.motion";

const isContrast = (v: unknown): v is ContrastPref => typeof v === "string" && (CONTRASTS as readonly string[]).includes(v);
const isMotion = (v: unknown): v is MotionPref => typeof v === "string" && (MOTIONS as readonly string[]).includes(v);

/** `.hc` on <html> switches the high-contrast tokens on. */
export function applyContrast(pref: ContrastPref) {
  document.documentElement.classList.toggle("hc", pref === "high");
}

/** `.reduce-motion` on <html> stops CSS transitions and animations (the canvas reads
 * it as well as the system setting). */
export function applyMotion(pref: MotionPref) {
  document.documentElement.classList.toggle("reduce-motion", pref !== "system");
  document.documentElement.classList.toggle("motion-off", pref === "off");
}

function isTheme(v: unknown): v is ThemePref {
  return typeof v === "string" && (THEMES as readonly string[]).includes(v);
}

/** A stored value, including the pre-0012 `light` / `dark`, as a theme preference. */
export function readTheme(v: unknown): ThemePref | null {
  if (v === "light") return "paper";
  if (v === "dark") return "ink";
  return isTheme(v) ? v : null;
}

function readMirror(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeMirror(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable; user.db still has the value.
  }
}

const darkQuery = () =>
  typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

export function resolveTheme(pref: ThemePref): ThemeName {
  if (pref !== "system") return pref;
  return darkQuery()?.matches ? "ink" : "paper";
}

/** `data-theme` picks the palette; `.dark` (Ink, Blueprint) drives Tailwind's dark variant. */
export function applyTheme(pref: ThemePref) {
  const name = resolveTheme(pref);
  const root = document.documentElement;
  root.dataset.theme = name;
  root.classList.toggle("dark", name !== "paper");
}

type Initial = { theme: ThemePref; lang: UiLangCode; contrast?: ContrastPref; motion?: MotionPref };

/** First-paint values, before user.db answers. */
export function initialPrefs(): Required<Initial> {
  const theme = readMirror(MIRROR_THEME);
  const lang = readMirror(MIRROR_LANG);
  const contrast = readMirror(MIRROR_CONTRAST);
  const motion = readMirror(MIRROR_MOTION);
  return {
    theme: readTheme(theme) ?? "system",
    lang: isUiLang(lang) ? lang : detectUiLang(),
    contrast: isContrast(contrast) ? contrast : "normal",
    motion: isMotion(motion) ? motion : "system",
  };
}

type Prefs = {
  theme: ThemePref;
  lang: UiLangCode;
  contrast: ContrastPref;
  motion: MotionPref;
  setTheme: (t: ThemePref) => void;
  setLang: (l: UiLangCode) => void;
  setContrast: (c: ContrastPref) => void;
  setMotion: (m: MotionPref) => void;
};

const PrefsContext = createContext<Prefs | null>(null);

export function PrefsProvider({
  children,
  initial = initialPrefs(),
}: {
  children: React.ReactNode;
  initial?: Initial;
}) {
  const [theme, setThemeState] = useState<ThemePref>(initial.theme);
  const [lang, setLangState] = useState<UiLangCode>(initial.lang);
  const [contrast, setContrastState] = useState<ContrastPref>(initial.contrast ?? "normal");
  const [motion, setMotionState] = useState<MotionPref>(initial.motion ?? "system");

  useEffect(() => applyContrast(contrast), [contrast]);
  useEffect(() => applyMotion(motion), [motion]);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const q = darkQuery();
    const onChange = () => applyTheme("system");
    q?.addEventListener("change", onChange);
    return () => q?.removeEventListener("change", onChange);
  }, [theme]);

  useEffect(() => {
    initI18n(lang);
  }, [lang]);

  // user.db wins over the first-paint mirror.
  useEffect(() => {
    let live = true;
    void Promise.all([
      api.getSetting(SETTING_THEME),
      api.getSetting(SETTING_UI_LANG),
      api.getSetting(SETTING_CONTRAST),
      api.getSetting(SETTING_MOTION),
    ])
      .then(([t, l, c, m]) => {
        if (!live) return;
        if (isContrast(c)) {
          setContrastState(c);
          writeMirror(MIRROR_CONTRAST, c);
        }
        if (isMotion(m)) {
          setMotionState(m);
          writeMirror(MIRROR_MOTION, m);
        }
        const th = readTheme(t);
        if (th) {
          setThemeState(th);
          writeMirror(MIRROR_THEME, th);
        }
        if (isUiLang(l)) {
          setLangState(l);
          writeMirror(MIRROR_LANG, l);
        }
      })
      .catch(() => {
        // Keep the first-paint values; the shell shows backend errors elsewhere.
      });
    return () => {
      live = false;
    };
  }, []);

  const setTheme = useCallback((t: ThemePref) => {
    setThemeState(t);
    writeMirror(MIRROR_THEME, t);
    void api.setSetting(SETTING_THEME, t).catch(() => {});
  }, []);

  const setLang = useCallback((l: UiLangCode) => {
    setLangState(l);
    writeMirror(MIRROR_LANG, l);
    void api.setSetting(SETTING_UI_LANG, l).catch(() => {});
  }, []);

  const setContrast = useCallback((c: ContrastPref) => {
    setContrastState(c);
    writeMirror(MIRROR_CONTRAST, c);
    void api.setSetting(SETTING_CONTRAST, c).catch(() => {});
  }, []);

  const setMotion = useCallback((m: MotionPref) => {
    setMotionState(m);
    writeMirror(MIRROR_MOTION, m);
    void api.setSetting(SETTING_MOTION, m).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({ theme, lang, contrast, motion, setTheme, setLang, setContrast, setMotion }),
    [theme, lang, contrast, motion, setTheme, setLang, setContrast, setMotion],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Prefs {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs outside PrefsProvider");
  return ctx;
}
