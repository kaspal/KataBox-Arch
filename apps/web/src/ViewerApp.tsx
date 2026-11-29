// The web viewer (M13.3): a read-only canvas (2D or Iso) with live runs of the Sandbox presets,
// play/pause/seek, the metrics strip, a read-only card list, EN/ES/pt-BR, light/dark,
// "Download .kbarch" and a gallery of the lessons' designs. A share link (`#v1.…`) opens its
// design: untrusted input, read with a size cap and the simulator's strict parser; labels show
// as text only (React escapes them).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Moon, Play, Square, Sun } from "lucide-react";
import type { Design, SandboxPreset, Viewport } from "@/bindings";
import { Button } from "@/components/ui/button";
import { UI_LANGS, type UiLangCode } from "@/i18n";
import { contentLang, pick } from "@/lib/lang";
import { usePrefs } from "@/lib/prefs";
import { useRegistry } from "@/lib/queries";
import { ShareLinkError, readShareLink } from "@/lib/share";
import { DesignView } from "@/solve/compare/DesignView";
import { IsoView } from "@/solve/IsoView";
import { flavourName, kindName } from "@/solve/registry";
import { LiveStrip } from "@/solve/run/LiveStrip";
import { PacketLayer } from "@/solve/run/PacketLayer";
import { isActive, useRun } from "@/solve/run/runStore";
import { startTelemetry } from "@/solve/run/telemetry";
import { Timeline } from "@/solve/run/Timeline";
import { useEditor } from "@/solve/store";
import { kbarch_bytes } from "@web/wasm/ka_web";
import { readDesignJson } from "@web/webApi";
import samples from "@web/samples.json";

const PRESETS: SandboxPreset[] = ["normal", "spike", "kill_node"];

type SampleEntry = { id: string; title: string; title_es: string; title_pt: string | null; design: string };

/** The code of a link or parse failure (`too_large: …` → `too_large`). */
export function errorCode(e: unknown): string {
  if (e instanceof ShareLinkError) return e.code;
  const text = e instanceof Error ? e.message : String(e);
  const code = text.split(":")[0]!.trim();
  return ["too_large", "invalid_file", "newer_file_schema", "invalid_design", "too_many_nodes"].includes(code) ? code : "invalid_file";
}

function CardList({ design }: { design: Design }) {
  const { t } = useTranslation();
  return (
    <section aria-labelledby="web-cards" className="flex h-full min-h-0 flex-col border-l bg-card">
      <h2 id="web-cards" className="border-b px-4 py-3 text-sm font-semibold">
        {t("web.cards", { count: design.nodes.length })}
      </h2>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-sm" data-testid="web-cards">
        {design.nodes.map((n) => (
          <li key={n.id} className="rounded-lg border bg-background p-2">
            {/* Labels come from a link anyone can make: text only. */}
            <p className="font-semibold">{n.label.trim() || kindName(t, n.kind)}</p>
            <p className="text-xs text-muted-foreground">
              {kindName(t, n.kind)} · {flavourName(t, n.flavour)}
            </p>
            {Object.keys(n.props).length > 0 && (
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 font-mono text-[11px] text-muted-foreground">
                {Object.entries(n.props).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt>{k}</dt>
                    <dd className="truncate">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ViewerApp() {
  const { t, i18n } = useTranslation();
  const prefs = usePrefs();
  const registry = useRegistry();
  const status = useRun((s) => s.status);
  const [design, setDesign] = useState<Design | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"2d" | "iso">("iso");
  const [preset, setPreset] = useState<SandboxPreset>("normal");
  // The lesson whose design is shown; "" for a shared design.
  const [sampleId, setSampleId] = useState<string>("");
  const [vp, setVp] = useState<Viewport>({ x: 0, y: 0, zoom: 1 });
  const list = samples as SampleEntry[];
  // Card load and health follow the run's frames, as on the desktop canvas.
  useEffect(() => startTelemetry(), []);
  const lang = contentLang(i18n.language);

  const show = useCallback((d: Design) => {
    useRun.getState().stop();
    useEditor.getState().load(d, null);
    setVp(d.viewport);
    setDesign(d);
  }, []);

  const fromSample = useCallback(
    (id: string) => {
      const s = list.find((x) => x.id === id) ?? list[0];
      if (!s) return;
      setError(null);
      setSampleId(s.id);
      show(readDesignJson(s.design));
    },
    [list, show],
  );

  // A share link in the address (on load, and when the hash changes), else the first lesson.
  useEffect(() => {
    const open = async () => {
      if (window.location.hash.startsWith("#v")) {
        try {
          const json = await readShareLink(window.location.href);
          setError(null);
          setSampleId("");
          show(readDesignJson(json));
        } catch (e) {
          setDesign(null);
          setError(errorCode(e));
        }
      } else if (!useEditor.getState().doc.nodes.length) {
        fromSample(list[0]?.id ?? "");
      }
    };
    void open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [fromSample, list, show]);

  const download = () => {
    if (!design) return;
    const bytes = kbarch_bytes(JSON.stringify(design));
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${design.name || "design"}.kbarch`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const running = isActive(status);
  const dark = prefs.theme === "ink" || prefs.theme === "blueprint";
  const galleryTitle = useMemo(() => (s: SampleEntry) => pick(lang, s.title, s.title_es, s.title_pt), [lang]);

  return (
    <div className="flex h-screen flex-col bg-background text-foreground" data-testid="web-viewer">
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-2">
        <h1 className="font-display text-lg font-bold">
          KataBox <span className="text-primary">Arch</span> <span className="text-sm font-normal text-muted-foreground">{t("web.viewer")}</span>
        </h1>
        <span className="min-w-0 flex-1 truncate font-mono text-sm" data-testid="web-design-name">
          {design?.name ?? ""}
        </span>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("web.gallery")}</span>
          <select
            className="h-8 rounded-md border border-line bg-chip px-2 text-sm"
            value={sampleId}
            onChange={(e) => {
              history.replaceState(null, "", window.location.pathname);
              fromSample(e.target.value);
            }}
            data-testid="web-gallery"
          >
            {sampleId === "" && (
              <option value="" disabled>
                {t("web.shared")}
              </option>
            )}
            {list.map((s) => (
              <option key={s.id} value={s.id}>
                {galleryTitle(s)}
              </option>
            ))}
          </select>
        </label>
        <select
          aria-label={t("settings.uiLanguage")}
          className="h-8 rounded-md border border-line bg-chip px-2 text-sm"
          value={prefs.lang}
          onChange={(e) => prefs.setLang(e.target.value as UiLangCode)}
        >
          {UI_LANGS.map((l) => (
            <option key={l} value={l}>
              {t(`language.${l}`)}
            </option>
          ))}
        </select>
        <Button variant="outline" size="icon" aria-label={dark ? t("web.light") : t("web.dark")} onClick={() => prefs.setTheme(dark ? "paper" : "ink")}>
          {dark ? <Sun aria-hidden className="size-4" /> : <Moon aria-hidden className="size-4" />}
        </Button>
        <Button variant="outline" size="sm" className="gap-2" onClick={download} disabled={!design} data-testid="web-download">
          <Download aria-hidden className="size-4" />
          {t("web.download")}
        </Button>
      </header>

      {error ? (
        <main className="flex flex-1 items-center justify-center p-8">
          <p role="alert" className="max-w-md text-center text-sm" data-testid="web-error">
            {t(`web.error.${error as "invalid_file"}`)}
          </p>
        </main>
      ) : (
        <main className="grid min-h-0 flex-1 grid-cols-[1fr_18rem]">
          <section aria-label={t("canvas.label")} className="flex min-h-0 flex-col">
            <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
              <div className="flex rounded-md border" role="group" aria-label={t("web.view")}>
                <Button size="sm" variant={view === "2d" ? "default" : "ghost"} aria-pressed={view === "2d"} onClick={() => setView("2d")}>
                  {t("player.view2d")}
                </Button>
                <Button size="sm" variant={view === "iso" ? "default" : "ghost"} aria-pressed={view === "iso"} onClick={() => setView("iso")}>
                  {t("player.viewIso")}
                </Button>
              </div>
              <select
                aria-label={t("settings.defaultTraffic")}
                className="h-8 rounded-md border border-line bg-chip px-2 text-sm"
                value={preset}
                disabled={running}
                onChange={(e) => {
                  const p = e.target.value as SandboxPreset;
                  setPreset(p);
                  useRun.getState().setPreset(p);
                }}
              >
                {PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {t(`run.presets.${p}`)}
                  </option>
                ))}
              </select>
              {running ? (
                <Button size="sm" variant="outline" className="gap-2" onClick={() => useRun.getState().stop()}>
                  <Square aria-hidden className="size-4" />
                  {t("run.stop")}
                </Button>
              ) : (
                <Button size="sm" className="gap-2" disabled={!design} onClick={() => design && void useRun.getState().start(design)} data-testid="web-run">
                  <Play aria-hidden className="size-4" />
                  {t("sandbox.run")}
                </Button>
              )}
            </div>
            <div className="relative min-h-0 flex-1">
              {design && registry.data && (view === "iso" ? <IsoView /> : (
                <DesignView design={design} registry={registry.data} viewport={vp} onViewportChange={setVp} label={design.name} testId="web-canvas">
                  <PacketLayer />
                </DesignView>
              ))}
            </div>
            <LiveStrip />
            <Timeline />
          </section>
          {design && <CardList design={design} />}
        </main>
      )}
    </div>
  );
}
