// The web viewer (M13.3): the living diagram, in Iso or 2D, with live runs of the Sandbox presets,
// the run's panel and numbers, a read-only list of parts, EN/ES/pt-BR, light/dark, "Download
// .kbarch" and a gallery of the lessons' designs. A share link (`#v1.…`) opens its design:
// untrusted input, read with a size cap and the simulator's strict parser; labels show as text
// only (React escapes them, the diagram writes them on a canvas).
//
// F5 (ADR 0031): Edit brings the desktop's library, canvas and inspector and changes the design
// in this page only (no account, no storage), and "Copy share link" puts the edited design in a
// new link. Runs, downloads and links always use the design as edited.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Download, Link2, Moon, Pencil, Play, RotateCcw, Redo2, Square, Sun, Undo2 } from "lucide-react";
import type { Design, SandboxPreset } from "@/bindings";
import { BrandMark } from "@/app/BrandMark";
import { Button } from "@/components/ui/button";
import type { Flow } from "@/flow/flow";
import { UI_LANGS, type UiLangCode } from "@/i18n";
import { contentLang, pick } from "@/lib/lang";
import { usePrefs } from "@/lib/prefs";
import { useRegistry } from "@/lib/queries";
import { useReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { ShareLinkError, ShareTooLarge, readShareLink, shareLink } from "@/lib/share";
import { api } from "@/lib/api";
import { Canvas, ViewToggle } from "@/solve/Canvas";
import { DesignFlow } from "@/solve/DesignFlow";
import { GuideLinksContext } from "@/solve/guideLinks";
import { InspectorPanel } from "@/solve/InspectorPanel";
import { LibraryPanel } from "@/solve/LibraryPanel";
import { choiceName, flavourName, kindName, propName } from "@/solve/registry";
import { MetricsPanel } from "@/solve/run/MetricsPanel";
import { PRESETS } from "@/solve/run/RunControls";
import { RunDeck } from "@/solve/run/RunDeck";
import { isActive, onFrame, useRun } from "@/solve/run/runStore";
import { startTelemetry, useTelemetry } from "@/solve/run/telemetry";
import { redo, toDesign, undo, useEditor } from "@/solve/store";
import { rememberedView, useCanvasView } from "@/solve/view";
import { kbarch_bytes } from "@web/wasm/ka_web";
import { readDesignJson } from "@web/webApi";
import samples from "@web/samples.json";

/** Room above for the view switch. */
const PAD = [72, 40, 40, 40] as const;
const PICK = "h-9 max-w-full rounded-xl border border-card-line bg-control px-3 text-sm font-semibold outline-none hover:bg-control-hover focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

type SampleEntry = { id: string; title: string; title_es: string; title_pt: string | null; design: string };

/** The code of a link or parse failure (`too_large: …` → `too_large`). */
export function errorCode(e: unknown): string {
  if (e instanceof ShareLinkError) return e.code;
  const text = e instanceof Error ? e.message : String(e);
  const code = text.split(":")[0]!.trim();
  return ["too_large", "invalid_file", "newer_file_schema", "invalid_design", "too_many_nodes"].includes(code) ? code : "invalid_file";
}

/** The design to look at, with the traffic of its run. */
function LiveDesign({ design }: { design: Design }) {
  const { t } = useTranslation();
  const [flow, setFlow] = useState<Flow | null>(null);
  const view = useCanvasView((s) => s.view);
  const status = useRun((s) => s.status), info = useRun((s) => s.info), live = status !== "idle" && info !== null;
  const byId = useTelemetry((s) => s.byId), reduced = useReducedMotion(), rates = useTelemetry((s) => (reduced ? s.edgeRates : null));
  useEffect(() => onFrame((f) => flow?.push(f)), [flow]);
  // The people using the system are not a part that can be busy.
  const measured = useMemo(() => {
    const own = Object.entries(byId).filter(([id]) => design.nodes.some((n) => n.id === id && n.kind !== "client"));
    return live && own.length > 0 ? Object.fromEntries(own) : null;
  }, [byId, design.nodes, live]);
  return (
    <DesignFlow
      key={design.id}
      design={design}
      label={design.name || t("canvas.alt", { count: design.nodes.length })}
      view={view === "edit" ? "2d" : "iso"}
      measured={measured}
      source={live ? "live" : "calm"}
      edges={info?.edges}
      rates={live ? rates : null}
      playing={!live || status === "playing"}
      pad={PAD}
      notes
      zoom
      className="absolute inset-0"
      testId="web-canvas"
      onFlow={setFlow}
    >
      <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex">
        <ViewToggle view={view} />
      </div>
    </DesignFlow>
  );
}

/** Beside the picture: what a run measures, then every part with its settings. */
function Facts({ design }: { design: Design }) {
  const { t } = useTranslation();
  const measured = useRun((s) => s.frame !== null && s.status !== "idle");
  return (
    <aside className="panel flex min-h-0 flex-col gap-5 overflow-y-auto rounded-3xl p-5">
      {measured && <MetricsPanel />}
      <section aria-labelledby="web-cards">
        <h2 id="web-cards" className="text-[15px] font-bold">
          {t("sandbox.parts", { count: design.nodes.length })}
        </h2>
        <ul className="mt-3 space-y-2 text-sm" data-testid="web-cards">
          {design.nodes.map((n) => (
            <li key={n.id} className="well rounded-xl px-3.5 py-2.5">
              {/* Labels come from a link anyone can make: text only. */}
              <p className="font-semibold break-words">{n.label.trim() || kindName(t, n.kind)}</p>
              <p className="text-[13px] text-muted-foreground">
                {kindName(t, n.kind)} · {flavourName(t, n.flavour)}
              </p>
              {Object.keys(n.props).length > 0 && (
                <dl className="mt-1.5 space-y-0.5 text-[13px] text-muted-foreground">
                  {Object.entries(n.props).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3">
                      <dt className="min-w-0">{propName(t, k)}</dt>
                      <dd className="max-w-[60%] truncate font-mono">{typeof v === "string" ? choiceName(t, v) : String(v)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}

export function ViewerApp() {
  const { t, i18n } = useTranslation();
  const prefs = usePrefs();
  const registry = useRegistry();
  const status = useRun((s) => s.status);
  // Whether a design is loaded; the design itself is the editor's, so edits reach every view.
  const [loaded, setLoaded] = useState(false);
  const doc = useEditor((s) => s.doc);
  const editorViewport = useEditor((s) => s.viewport);
  const design = useMemo(() => (loaded ? toDesign({ doc, viewport: editorViewport }) : null), [loaded, doc, editorViewport]);
  const [share, setShare] = useState<{ state: "copied" } | { state: "manual"; link: string } | { state: "too_large" } | { state: "error"; code: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [preset, setPreset] = useState<SandboxPreset>("normal");
  // The lesson whose design is shown; "" for a shared design.
  const [sampleId, setSampleId] = useState<string>("");
  const list = samples as SampleEntry[];
  // Card load and health follow the run's frames, as on the desktop canvas.
  useEffect(() => startTelemetry(), []);
  // Iso first; after that, the view last used here.
  useEffect(() => useCanvasView.setState({ screen: "web", view: rememberedView("web") ?? "watch" }), []);
  const lang = contentLang(i18n.language);

  const show = useCallback((d: Design) => {
    useRun.getState().stop();
    useEditor.getState().load(d, null);
    setLoaded(true);
    setShare(null);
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
    const open = async (first: boolean) => {
      if (window.location.hash.startsWith("#v")) {
        try {
          const json = await readShareLink(window.location.href);
          setError(null);
          setSampleId("");
          show(readDesignJson(json));
        } catch (e) {
          setLoaded(false);
          setError(errorCode(e));
        }
      } else if (first) {
        fromSample(list[0]?.id ?? "");
      }
    };
    void open(true);
    const onHash = () => void open(false);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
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

  // F5: the edited design in a new link, in the address bar too (no reload: `replaceState` fires no
  // `hashchange`). The link points at this page, so a self-hosted viewer shares its own address.
  const copyLink = async () => {
    if (!design) return;
    try {
      const link = await shareLink(await api.sharePayload(design), window.location.href.split("#")[0]);
      history.replaceState(null, "", link.slice(link.indexOf("#")));
      setSampleId("");
      try {
        await navigator.clipboard.writeText(link);
        setShare({ state: "copied" });
      } catch {
        setShare({ state: "manual", link });
      }
    } catch (e) {
      setShare(e instanceof ShareTooLarge ? { state: "too_large" } : { state: "error", code: errorCode(e) });
    }
  };

  const running = isActive(status);
  const dark = prefs.theme === "ink" || prefs.theme === "blueprint";
  const galleryTitle = useMemo(() => (s: SampleEntry) => pick(lang, s.title, s.title_es, s.title_pt), [lang]);

  const again = status === "finished";

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground md:h-screen" data-testid="web-viewer">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-4 md:px-6">
        <p className="mr-auto flex items-center gap-2.5 font-bold">
          <BrandMark className="size-9" />
          <span>
            KataBox Arch <span className="font-normal text-muted-foreground">{t("web.viewer")}</span>
          </span>
        </p>
        <label className="flex min-w-0 items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("web.gallery")}</span>
          <select
            className={cn(PICK, "min-w-0 max-w-72")}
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
        <select aria-label={t("settings.uiLanguage")} className={PICK} value={prefs.lang} onChange={(e) => prefs.setLang(e.target.value as UiLangCode)}>
          {UI_LANGS.map((l) => (
            <option key={l} value={l}>
              {t(`language.${l}`)}
            </option>
          ))}
        </select>
        <Button variant="ghost" size="icon" aria-label={dark ? t("web.light") : t("web.dark")} onClick={() => prefs.setTheme(dark ? "paper" : "ink")}>
          {dark ? <Sun aria-hidden className="size-4" /> : <Moon aria-hidden className="size-4" />}
        </Button>
      </header>
      {error ? (
        <main className="flex flex-1 items-center justify-center p-8">
          <p role="alert" className="panel max-w-md rounded-3xl p-8 text-center" data-testid="web-error">
            {t(`web.error.${error as "invalid_file"}`)}
          </p>
        </main>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 px-4 py-4 md:px-6">
            <h1 className="mr-auto min-w-0 truncate text-xl leading-tight" data-testid="web-design-name">
              {design?.name ?? ""}
            </h1>
            {editing && (
              <div className="flex">
                <Button size="icon" variant="ghost" aria-label={t("edit.undo")} onClick={undo} disabled={running}>
                  <Undo2 aria-hidden className="size-4" />
                </Button>
                <Button size="icon" variant="ghost" aria-label={t("edit.redo")} onClick={redo} disabled={running}>
                  <Redo2 aria-hidden className="size-4" />
                </Button>
              </div>
            )}
            <Button variant={editing ? "secondary" : "ghost"} aria-pressed={editing} onClick={() => setEditing(!editing)} disabled={!design} data-testid="web-edit">
              <Pencil aria-hidden className="size-4" />
              {t("web.edit")}
            </Button>
            <Button variant="ghost" onClick={() => void copyLink()} disabled={!design} data-testid="web-share">
              {share?.state === "copied" ? <Check aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
              {share?.state === "copied" ? t("web.linkCopied") : t("export.copyShareLink")}
            </Button>
            <Button variant="ghost" onClick={download} disabled={!design} data-testid="web-download">
              <Download aria-hidden className="size-4" />
              {t("web.download")}
            </Button>
            <select
              aria-label={t("settings.defaultTraffic")}
              className={PICK}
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
              <Button size="lg" variant="secondary" onClick={() => useRun.getState().stop()}>
                <Square aria-hidden className="size-4" />
                {t("run.stop")}
              </Button>
            ) : (
              <Button size="lg" disabled={!design} onClick={() => design && void useRun.getState().start(design)} data-testid="web-run">
                {again ? <RotateCcw aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
                {/* Labelled as on the desktop (RunControls). */}
                {again ? t("run.runAgain") : t("sandbox.run")}
              </Button>
            )}
          </div>
          {share && share.state !== "copied" && (
            <div role="status" className="panel mx-4 mb-4 flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-sm md:mx-6" data-testid="web-share-notice">
              {share.state === "manual" ? (
                <>
                  <span>{t("export.shareCopyFailed")}</span>
                  <input readOnly aria-label={t("web.link")} className="min-w-0 flex-1 rounded-xl border border-card-line bg-control px-3 py-1.5 font-mono text-xs" value={share.link} onFocus={(e) => e.currentTarget.select()} />
                </>
              ) : share.state === "too_large" ? (
                <span>{t("export.shareTooLarge")}</span>
              ) : (
                <span>{t(`web.error.${share.code as "invalid_file"}`)}</span>
              )}
            </div>
          )}
          {/* The web page has no Guide, and its simulator takes no "what if" and no search for the
              breaking point: the shared panels leave them out. */}
          <GuideLinksContext.Provider value={false}>
            <div className={cn("grid min-h-0 flex-1 gap-4 px-4 pb-4 md:px-6 md:pb-6", editing ? "md:grid-cols-[16.5rem_minmax(0,1fr)_19rem]" : "md:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_24rem]")}>
              {editing && registry.data && (
                <div className="min-h-0 max-md:h-80" data-testid="web-library">
                  <LibraryPanel registry={registry.data} />
                </div>
              )}
              <section aria-label={t("canvas.label")} className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-3xl bg-canvas shadow-card max-md:h-[70vh] [.hc_&]:border [.hc_&]:border-card-line">
                <div className="relative min-h-0 flex-1">{design && registry.data && (editing ? <Canvas registry={registry.data} /> : <LiveDesign design={design} />)}</div>
                <RunDeck />
              </section>
              {design && editing && registry.data ? (
                <div className="min-h-0" data-testid="web-inspector">
                  <InspectorPanel registry={registry.data} />
                </div>
              ) : (
                design && <Facts design={design} />
              )}
            </div>
          </GuideLinksContext.Provider>
        </main>
      )}
    </div>
  );
}
