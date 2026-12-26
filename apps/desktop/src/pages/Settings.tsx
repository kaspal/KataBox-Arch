// Settings (A4, screen 20; U3 like KataBox's): a section list with search on the left, and only
// the chosen section on the right: Appearance (theme previews, contrast, motion, the view
// designs open in), Canvas, Simulation, Language, Problem packs, Data (export, import,
// automatic backups) and About. The section is in the route (`?section=`); a search shows
// every section with a matching setting, and only those settings.
import { createContext, useContext, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Page } from "@/components/Page";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { UI_LANGS, type UiLangCode } from "@/i18n";
import { CONTRASTS, MOTIONS, THEMES, usePrefs, type ContrastPref, type MotionPref, type ThemePref } from "@/lib/prefs";
import {
  CANVAS_VIEWS,
  EDGE_LABELS,
  PACKET_DENSITIES,
  useCanvasViewPref,
  useCardLoad,
  useDefaultPreset,
  useEdgeLabels,
  useLessonRecorder,
  usePacketDensity,
  useRunLength,
  RUN_LENGTHS,
  type RunLength,
  useSnap,
  type CanvasViewPref,
  type EdgeLabelsPref,
  type PacketDensity,
} from "@/lib/settings";
import { cn } from "@/lib/utils";
import { PacksSettings } from "@/packs/PackImport";
import { PRESETS } from "@/solve/run/RunControls";
import { useQuietSetting } from "@/solve/quiet/quietStore";
import { isActive, useRun } from "@/solve/run/runStore";
import { AboutBody } from "@/pages/settings/AboutSection";
import { DataBody } from "@/pages/settings/DataSection";
import { AiBody, AiFakeRow } from "@/pages/settings/AiSection";

export const SETTINGS_SECTIONS = ["appearance", "canvas", "simulation", "ai", "language", "packs", "data", "about", "developer"] as const;
export type SectionId = (typeof SETTINGS_SECTIONS)[number];
// Developer tools (L0's lesson recorder) exist only in development builds.
const SECTIONS: SectionId[] = SETTINGS_SECTIONS.filter((s) => s !== "developer" || import.meta.env.DEV);

/** The route's search: `?section=<id>` (Appearance has none). */
export function validSettingsSearch(s: Record<string, unknown>): { section?: SectionId } {
  return SECTIONS.includes(s.section as SectionId) && s.section !== "appearance" ? { section: s.section as SectionId } : {};
}

/** Lower case, without accents, so "aparencia" finds "Aparência". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const QueryContext = createContext("");
const matches = (q: string, ...texts: string[]) => !q || texts.some((s) => fold(s).includes(fold(q)));

function Section({ id, title, labels, children }: { id: SectionId; title: string; labels: string[]; children: React.ReactNode }) {
  const q = useContext(QueryContext);
  if (!matches(q, title, ...labels)) return null;
  return (
    <section id={`settings-${id}`} aria-labelledby={`settings-${id}-h`} className="panel space-y-5 px-7 py-6" data-testid={`settings-${id}`}>
      <h2 id={`settings-${id}-h`} className="text-xl font-bold">
        {title}
      </h2>
      <SectionMatch.Provider value={matches(q, title)}>{children}</SectionMatch.Provider>
    </section>
  );
}

/** A section whose title matches the search shows all its rows. */
const SectionMatch = createContext(false);

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const q = useContext(QueryContext);
  const whole = useContext(SectionMatch);
  if (!whole && !matches(q, label, hint ?? "")) return null;
  return (
    <div className="grid grid-cols-[11rem_1fr] items-center gap-x-6 gap-y-1.5">
      <div className="text-[15px] text-muted-foreground">{label}</div>
      <div className="flex flex-wrap items-center gap-3">
        {children}
        {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
      </div>
    </div>
  );
}

function Segmented<T extends string>({ label, value, values, onChange, text }: { label: string; value: T; values: readonly T[]; onChange: (v: T) => void; text: (v: T) => string }) {
  return (
    <ToggleGroup type="single" variant="outline" value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}>
      {values.map((v) => (
        <ToggleGroupItem key={v} value={v} className="px-3">
          {text(v)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors",
        checked ? "border-green bg-green" : "border-muted-foreground bg-control",
      )}
    >
      <span className={cn("block size-5 rounded-full transition-transform", checked ? "translate-x-[23px] bg-card" : "translate-x-[3px] bg-muted-foreground")} />
    </button>
  );
}

/** A small picture of a theme: the page, a panel and a primary button in that theme's tokens. */
function ThemePreview({ theme, selected, label, onSelect }: { theme: ThemePref; selected: boolean; label: string; onSelect: () => void }) {
  const tile = (t: Exclude<ThemePref, "system">, className?: string) => (
    <div data-theme={t} className={cn(t !== "paper" && "dark", "flex h-24 gap-2 bg-background p-2.5", className)} aria-hidden>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="h-1.5 w-10 max-w-full rounded-full bg-foreground" />
        <div className="flex flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-lg border border-card-line bg-canvas">
          <span className="size-3.5 shrink-0 rounded-[4px] bg-fam-orange" />
          <span className="size-3.5 shrink-0 rounded-[4px] bg-fam-blue" />
          <span className="size-3.5 shrink-0 rounded-[4px] bg-fam-violet" />
        </div>
        <div className="h-3 w-9 max-w-full rounded-[5px] bg-primary" />
      </div>
    </div>
  );
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="group flex flex-col items-center gap-1.5"
      data-testid={`theme-${theme}`}
    >
      <span className={cn("block w-36 overflow-hidden xl:w-40 rounded-2xl border-[1.5px]", selected ? "border-primary ring-2 ring-primary/40" : "border-line group-hover:border-muted-foreground")}>
        {theme === "system" ? (
          <span className="grid grid-cols-2">
            {tile("paper", "rounded-none")}
            {tile("ink", "rounded-none")}
          </span>
        ) : (
          tile(theme)
        )}
      </span>
      <span className={cn("text-sm font-medium", selected ? "font-bold" : "text-muted-foreground")}>{label}</span>
    </button>
  );
}

export function Settings() {
  const { t } = useTranslation();
  const prefs = usePrefs();
  const search = useSearch({ from: "/settings" });
  const navigate = useNavigate({ from: "/settings" });
  const current: SectionId = validSettingsSearch(search).section ?? "appearance";
  const [snap, setSnap] = useSnap();
  const [view, setView] = useCanvasViewPref();
  const [quiet, setQuiet] = useQuietSetting();
  const [labels, setLabels] = useEdgeLabels();
  const [cardLoad, setCardLoad] = useCardLoad();
  const [density, setDensity] = usePacketDensity();
  const [preset, setPreset] = useDefaultPreset(PRESETS);
  const [recorder, setRecorder] = useLessonRecorder();
  const [runLength, setRunLength] = useRunLength();
  const [query, setQuery] = useState("");
  const themeOrder: ThemePref[] = useMemo(() => [...THEMES.filter((x) => x !== "system"), "system"], []);
  const title = (s: SectionId) => (s === "packs" ? t("packs.title") : s === "data" ? t("data.title") : s === "ai" ? t("settings.ai.title") : t(`settings.${s}`));
  const q = query.trim();
  // Every setting's label, per section, for the search (the visible text of each row).
  const rowLabels: Record<SectionId, string[]> = {
    appearance: [t("settings.theme"), t("settings.contrast"), t("settings.motion"), t("settings.view")],
    canvas: [t("canvas.snap"), t("quiet.on"), t("settings.labels"), t("settings.cardLoad"), t("settings.packets")],
    simulation: [t("settings.defaultTraffic"), t("settings.runLength"), t("settings.prices"), t("settings.seed")],
    ai: [t("settings.ai.provider"), t("settings.ai.model"), t("settings.ai.key"), t("settings.ai.test"), t("settings.ai.timeouts"), t("settings.ai.usage"), t("settings.ai.clear"), t("settings.ai.privacyTitle")],
    language: [t("settings.uiLanguage")],
    packs: [t("packs.title"), t("packs.recommend")],
    data: [t("data.export"), t("data.import"), t("data.backups"), t("data.folder"), t("data.backupNow")],
    about: [t("settings.version"), t("about.dataFolder"), t("about.notices"), t("about.shortcuts"), t("about.diagnostics"), t("about.docs"), t("about.changelog")],
    developer: [t("settings.lessonRecorder"), t("settings.ai.fake")],
  };
  const found = SECTIONS.filter((s) => matches(q, title(s), ...rowLabels[s]));
  // No search: only the chosen section. A search: every section with a match.
  const shown = (s: SectionId) => (q ? found.includes(s) : s === current);
  const open = (s: SectionId) => {
    setQuery("");
    void navigate({ search: s === "appearance" ? {} : { section: s }, replace: true });
  };

  return (
    <Page title={t("nav.settings")}>
      <QueryContext.Provider value={q}>
        <div className="grid grid-cols-[13rem_minmax(0,1fr)] items-start gap-6">
          <nav aria-label={t("settings.sections")} className="sticky top-0 flex flex-col gap-3">
            <label className="flex items-center gap-2 h-11 rounded-xl border border-card-line bg-control px-3.5">
              <Search aria-hidden className="size-4 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("settings.search")}
                aria-label={t("settings.search")}
                className="w-full bg-transparent text-sm outline-none"
              />
            </label>
            <ul className="flex flex-col gap-0.5">
              {(q ? found : SECTIONS).map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => open(s)}
                    aria-current={!q && s === current ? "page" : undefined}
                    data-testid={`settings-nav-${s}`}
                    className="block w-full rounded-xl px-3.5 py-2 text-left text-[15px] font-medium text-muted-foreground hover:bg-control hover:text-foreground aria-[current=page]:bg-nav-on aria-[current=page]:font-semibold aria-[current=page]:text-nav-on-ink"
                  >
                    {title(s)}
                  </button>
                </li>
              ))}
            </ul>
            {q && found.length === 0 && (
              <p className="px-3 text-sm text-muted-foreground" data-testid="settings-no-match">
                {t("settings.noMatch")}
              </p>
            )}
          </nav>

          <div className="grid min-w-0 gap-6">
            {shown("appearance") && <Section
              id="appearance"
              title={t("settings.appearance")}
              labels={[t("settings.theme"), t("settings.contrast"), t("settings.motion"), t("settings.view")]}
            >
              <Row label={t("settings.theme")}>
                <div className="flex flex-wrap gap-3 xl:gap-4" role="group" aria-label={t("settings.theme")}>
                  {themeOrder.map((th) => (
                    <ThemePreview key={th} theme={th} selected={prefs.theme === th} label={t(`theme.${th}`)} onSelect={() => prefs.setTheme(th)} />
                  ))}
                </div>
              </Row>
              <Row label={t("settings.contrast")} hint={t("settings.contrastHint")}>
                <Segmented label={t("settings.contrast")} value={prefs.contrast} values={CONTRASTS} onChange={(v: ContrastPref) => prefs.setContrast(v)} text={(c) => t(`settings.contrastValue.${c}`)} />
              </Row>
              <Row label={t("settings.motion")} hint={t("settings.motionHint")}>
                <Segmented label={t("settings.motion")} value={prefs.motion} values={MOTIONS} onChange={(v: MotionPref) => prefs.setMotion(v)} text={(m) => t(`settings.motionValue.${m}`)} />
              </Row>
              <Row label={t("settings.view")} hint={t("settings.viewHint")}>
                <Segmented label={t("settings.view")} value={view} values={CANVAS_VIEWS} onChange={(v: CanvasViewPref) => setView(v)} text={(v) => t(`settings.viewValue.${v}`)} />
              </Row>
            </Section>}

            {shown("canvas") && <Section
              id="canvas"
              title={t("settings.canvas")}
              labels={rowLabels.canvas}
            >
              <Row label={t("canvas.snap")} hint={t("canvas.snapHint")}>
                <Switch label={t("canvas.snap")} checked={snap} onChange={setSnap} />
              </Row>
              <Row label={t("quiet.on")} hint={t("quiet.onHint")}>
                <Switch label={t("quiet.on")} checked={quiet} onChange={setQuiet} />
              </Row>
              <Row label={t("settings.labels")}>
                <Segmented label={t("settings.labels")} value={labels} values={EDGE_LABELS} onChange={(v: EdgeLabelsPref) => setLabels(v)} text={(v) => t(`settings.labelsValue.${v}`)} />
              </Row>
              <Row label={t("settings.cardLoad")} hint={t("settings.cardLoadHint")}>
                <Switch label={t("settings.cardLoad")} checked={cardLoad} onChange={setCardLoad} />
              </Row>
              <Row label={t("settings.packets")}>
                <Segmented label={t("settings.packets")} value={density} values={PACKET_DENSITIES} onChange={(v: PacketDensity) => setDensity(v)} text={(v) => t(`settings.packetsValue.${v}`)} />
              </Row>
            </Section>}

            {shown("simulation") && <Section id="simulation" title={t("settings.simulation")} labels={rowLabels.simulation}>
              <Row label={t("settings.defaultTraffic")} hint={t("settings.defaultTrafficHint")}>
                <Select
                  value={preset}
                  onValueChange={(v) => {
                    setPreset(v as (typeof PRESETS)[number]);
                    if (!isActive(useRun.getState().status)) useRun.getState().setPreset(v as (typeof PRESETS)[number]);
                  }}
                >
                  <SelectTrigger className="w-56" aria-label={t("settings.defaultTraffic")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRESETS.map((p) => (
                      <SelectItem key={p} value={p}>
                        {t(`run.presets.${p}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Row>
              <Row label={t("settings.runLength")} hint={t("settings.runLengthHint")}>
                <Segmented
                  label={t("settings.runLength")}
                  value={runLength}
                  values={RUN_LENGTHS}
                  onChange={(v: RunLength) => {
                    setRunLength(v);
                    useRun.getState().setDurationS(Number(v));
                  }}
                  text={(v) => t("settings.runLengthValue", { s: v })}
                />
              </Row>
              <Row label={t("settings.prices")}>
                <span className="rounded-lg bg-control px-2.5 py-1 font-mono text-xs">{t("settings.pricesValue")}</span>
                <span className="rounded-lg bg-control px-2.5 py-1 font-mono text-xs">{t("settings.pricesCited")}</span>
              </Row>
              <Row label={t("settings.seed")}>
                <span className="text-sm text-muted-foreground">{t("settings.seedValue")}</span>
              </Row>
            </Section>}

            {shown("ai") && (
              <Section id="ai" title={t("settings.ai.title")} labels={rowLabels.ai}>
                <AiBody />
              </Section>
            )}

            {shown("language") && <Section id="language" title={t("settings.language")} labels={[t("settings.uiLanguage")]}>
              <Row label={t("settings.uiLanguage")}>
                <Segmented label={t("settings.uiLanguage")} value={prefs.lang} values={UI_LANGS} onChange={(v: UiLangCode) => prefs.setLang(v)} text={(l) => t(`language.${l}`)} />
              </Row>
            </Section>}

            {shown("packs") && (
              <div id="settings-section-packs">
                <PacksSettings />
              </div>
            )}

            {shown("data") && (
              <Section id="data" title={t("data.title")} labels={rowLabels.data}>
                <DataBody />
              </Section>
            )}

            {shown("about") && (
              <Section id="about" title={t("settings.about")} labels={rowLabels.about}>
                <AboutBody />
              </Section>
            )}

            {import.meta.env.DEV && shown("developer") && (
              <Section id="developer" title={t("settings.developer")} labels={rowLabels.developer}>
                <Row label={t("settings.lessonRecorder")} hint={t("settings.lessonRecorderHint")}>
                  <Switch label={t("settings.lessonRecorder")} checked={recorder} onChange={setRecorder} />
                </Row>
                <AiFakeRow />
              </Section>
            )}

          </div>
        </div>
      </QueryContext.Provider>
    </Page>
  );
}
