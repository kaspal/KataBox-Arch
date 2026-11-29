// Settings (A4, screen 20): a section list with search on the left; Appearance (theme
// previews, contrast, motion, the view designs open in), Canvas, Simulation, Language,
// Problem packs and About on the right.
import { createContext, useContext, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Page } from "@/components/Page";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { UI_LANGS, type UiLangCode } from "@/i18n";
import { CONTRASTS, MOTIONS, THEMES, usePrefs, type ContrastPref, type MotionPref, type ThemePref } from "@/lib/prefs";
import { useAppInfo } from "@/lib/queries";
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
import { isActive, useRun } from "@/solve/run/runStore";

type SectionId = "appearance" | "canvas" | "simulation" | "language" | "packs" | "about" | "developer";
// Developer tools (L0's lesson recorder) exist only in development builds.
const SECTIONS: SectionId[] = ["appearance", "canvas", "simulation", "language", "packs", "about", ...(import.meta.env.DEV ? (["developer"] as const) : [])];

const QueryContext = createContext("");
const matches = (q: string, ...texts: string[]) => !q || texts.some((s) => s.toLowerCase().includes(q.toLowerCase()));

function Section({ id, title, labels, children }: { id: SectionId; title: string; labels: string[]; children: React.ReactNode }) {
  const q = useContext(QueryContext);
  if (!matches(q, title, ...labels)) return null;
  return (
    <section id={`settings-${id}`} aria-labelledby={`settings-${id}-h`} className="scroll-mt-6 space-y-5 rounded-xl border bg-card p-6" data-testid={`settings-${id}`}>
      <h2 id={`settings-${id}-h`} className="font-display text-xl font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const q = useContext(QueryContext);
  if (!matches(q, label, hint ?? "")) return null;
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
        "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border-[1.5px] border-ol transition-colors",
        checked ? "bg-green" : "bg-chip",
      )}
    >
      <span className={cn("block size-4 rounded-full border-[1.5px] border-ol bg-chip transition-transform", checked ? "translate-x-[18px]" : "translate-x-[2px]")} />
    </button>
  );
}

/** A small picture of a theme: the page, a panel and a primary button in that theme's tokens. */
function ThemePreview({ theme, selected, label, onSelect }: { theme: ThemePref; selected: boolean; label: string; onSelect: () => void }) {
  const tile = (t: Exclude<ThemePref, "system">, className?: string) => (
    <div data-theme={t} className={cn(t !== "paper" && "dark", "flex flex-col gap-2 bg-background p-3", className)} aria-hidden>
      <div className="h-1.5 w-14 rounded-full bg-foreground" />
      <div className="flex h-9 items-center rounded-lg border border-line bg-card px-2">
        <div className="h-3 w-8 rounded-full border border-ol bg-primary" />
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
      <span className={cn("block w-36 overflow-hidden rounded-xl border-[1.5px]", selected ? "border-primary ring-2 ring-primary/40" : "border-line group-hover:border-ol")}>
        {theme === "system" ? (
          <span className="grid grid-cols-2">
            {tile("paper", "rounded-none")}
            {tile("ink", "rounded-none")}
          </span>
        ) : (
          tile(theme)
        )}
      </span>
      <span className={cn("text-sm", selected ? "font-semibold" : "text-muted-foreground")}>{label}</span>
    </button>
  );
}

export function Settings() {
  const { t } = useTranslation();
  const prefs = usePrefs();
  const info = useAppInfo();
  const [snap, setSnap] = useSnap();
  const [view, setView] = useCanvasViewPref();
  const [labels, setLabels] = useEdgeLabels();
  const [cardLoad, setCardLoad] = useCardLoad();
  const [density, setDensity] = usePacketDensity();
  const [preset, setPreset] = useDefaultPreset(PRESETS);
  const [recorder, setRecorder] = useLessonRecorder();
  const [runLength, setRunLength] = useRunLength();
  const [query, setQuery] = useState("");
  const themeOrder: ThemePref[] = useMemo(() => [...THEMES.filter((x) => x !== "system"), "system"], []);
  const title = (s: SectionId) => (s === "packs" ? t("packs.title") : t(`settings.${s}`));

  return (
    <Page title={t("nav.settings")}>
      <QueryContext.Provider value={query.trim()}>
        <div className="grid grid-cols-[13rem_1fr] items-start gap-8">
          <nav aria-label={t("settings.sections")} className="sticky top-0 flex flex-col gap-3">
            <label className="flex items-center gap-2 rounded-[10px] border border-line bg-chip px-3 py-1.5">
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
              {SECTIONS.map((s) => (
                <li key={s}>
                  <a
                    href={`#settings-${s}`}
                    onClick={(e) => {
                      // The router uses the hash: scroll instead of navigating.
                      e.preventDefault();
                      document.getElementById(`settings-${s}`)?.scrollIntoView({ block: "start" });
                    }}
                    className="block rounded-lg px-3 py-1.5 text-[15px] text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    {title(s)}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="grid gap-6">
            <Section
              id="appearance"
              title={t("settings.appearance")}
              labels={[t("settings.theme"), t("settings.contrast"), t("settings.motion"), t("settings.view")]}
            >
              <Row label={t("settings.theme")}>
                <div className="flex flex-wrap gap-4" role="group" aria-label={t("settings.theme")}>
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
            </Section>

            <Section
              id="canvas"
              title={t("settings.canvas")}
              labels={[t("canvas.snap"), t("settings.labels"), t("settings.cardLoad"), t("settings.packets")]}
            >
              <Row label={t("canvas.snap")} hint={t("canvas.snapHint")}>
                <Switch label={t("canvas.snap")} checked={snap} onChange={setSnap} />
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
            </Section>

            <Section id="simulation" title={t("settings.simulation")} labels={[t("settings.defaultTraffic"), t("settings.prices"), t("settings.seed")]}>
              <Row label={t("settings.defaultTraffic")} hint={t("settings.defaultTrafficHint")}>
                <Select
                  value={preset}
                  onValueChange={(v) => {
                    setPreset(v as (typeof PRESETS)[number]);
                    if (!isActive(useRun.getState().status)) useRun.getState().setPreset(v as (typeof PRESETS)[number]);
                  }}
                >
                  <SelectTrigger className="w-56 bg-chip" aria-label={t("settings.defaultTraffic")}>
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
                <span className="rounded-full border border-ol px-2.5 py-0.5 font-mono text-xs">{t("settings.pricesValue")}</span>
                <span className="rounded-full border border-line px-2.5 py-0.5 font-mono text-xs">{t("settings.pricesCited")}</span>
              </Row>
              <Row label={t("settings.seed")}>
                <span className="text-sm text-muted-foreground">{t("settings.seedValue")}</span>
              </Row>
            </Section>

            <Section id="language" title={t("settings.language")} labels={[t("settings.uiLanguage")]}>
              <Row label={t("settings.uiLanguage")}>
                <Segmented label={t("settings.uiLanguage")} value={prefs.lang} values={UI_LANGS} onChange={(v: UiLangCode) => prefs.setLang(v)} text={(l) => t(`language.${l}`)} />
              </Row>
            </Section>

            {matches(query.trim(), t("packs.title")) && (
              <div id="settings-packs" className="scroll-mt-6">
                <PacksSettings />
              </div>
            )}

            <Section id="about" title={t("settings.about")} labels={[t("settings.version")]}>
              <Row label={t("settings.version")}>
                <span className="flex items-center gap-2 font-mono text-sm">
                  {info.data?.version ?? "…"}
                  {info.data?.dev_data && <Badge className="bg-dev-badge text-dev-badge-foreground">{t("app.devData")}</Badge>}
                </span>
              </Row>
              <p className="text-sm text-muted-foreground">{t("settings.privacy")}</p>
              <p className="text-sm text-muted-foreground">{t("settings.trademarks")}</p>
            </Section>

            {import.meta.env.DEV && (
              <Section id="developer" title={t("settings.developer")} labels={[t("settings.lessonRecorder")]}>
                <Row label={t("settings.lessonRecorder")} hint={t("settings.lessonRecorderHint")}>
                  <Switch label={t("settings.lessonRecorder")} checked={recorder} onChange={setRecorder} />
                </Row>
              </Section>
            )}

          </div>
        </div>
      </QueryContext.Provider>
    </Page>
  );
}
