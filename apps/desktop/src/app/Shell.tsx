// The app frame: a slim rail with an icon and a word for each place, and the page in full
// width beside it, plus the global pieces: the
// Ctrl+K palette, file shortcuts, the window title, and the unsaved-changes close guard.
import { BrandMark } from "@/app/BrandMark";
import { useEffect } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useCardLoad, useEdgeLabels, usePacketDensity } from "@/lib/settings";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CommandPalette } from "@/app/CommandPalette";
import { usePalette } from "@/app/paletteStore";
import { Notice, UnsavedDialog, askUnsaved } from "@/app/dialogs";
import { ComposeSummary } from "@/solve/ComposeSummary";
import { AnimationDialog } from "@/solve/export/AnimationDialog";
import { SequenceDialog } from "@/solve/run/SequenceDialog";
import { DailyClockChip } from "@/practice/DailyClockChip";
import { FileDrop } from "@/app/FileDrop";
import { useAppLinks } from "@/app/links";
import { PrintFallbackDialog } from "@/print/PrintMenu";
import { NAV, SETTINGS_NAV, type NavItem } from "@/app/nav";
import { api } from "@/lib/api";
import { APP_TITLE, PREVIEW } from "@/lib/build";
import { cn } from "@/lib/utils";
import { useAppInfo } from "@/lib/queries";
import { displayName, useFileActions } from "@/solve/files";
import { useDirty, useEditor } from "@/solve/store";

/** Keep the window title and Rust's close guard in step with the open design. */
function useWindowSync() {
  const dirty = useDirty();
  const name = useEditor((s) => s.doc.name);
  const path = useEditor((s) => s.path);
  const files = useFileActions();

  useEffect(() => {
    void api.setDirty(dirty).catch(() => {});
  }, [dirty]);

  useEffect(() => {
    const title = path || dirty ? `${displayName(path, name)}${dirty ? " •" : ""} — ${APP_TITLE}` : APP_TITLE;
    document.title = title;
    void api.setWindowTitle(title).catch(() => {});
  }, [dirty, name, path]);

  // Rust holds a close back while the design is dirty and asks us (title-bar X, Alt+F4,
  // the taskbar's Close all arrive here).
  useEffect(() => {
    let off: (() => void) | undefined;
    let live = true;
    void api
      .onCloseRequested(async () => {
        const choice = await askUnsaved(useEditor.getState().doc.name);
        if (choice === "cancel") return;
        if (choice === "save" && !(await files.save())) return;
        await api.confirmClose().catch(() => {});
      })
      .then((f) => {
        if (live) off = f;
        else f();
      })
      .catch(() => {});
    return () => {
      live = false;
      off?.();
    };
  }, [files]);
}

/** An icon with its word. On a low window the entries get lower, never cut. */
const RAIL_ITEM = "flex max-h-[58px] min-h-11 w-[84px] flex-1 flex-col items-center justify-center gap-1 rounded-lg text-[11.5px] font-medium leading-none text-muted-foreground transition-colors hover:bg-control hover:text-foreground";

function NavLink({ item }: { item: NavItem }) {
  const { t } = useTranslation();
  const path = useRouterState({ select: (st) => st.location.pathname }), inside = item.also?.some((p) => path === p || path.startsWith(`${p}/`));
  return (
    <Link to={item.to} activeOptions={{ exact: item.to === "/" }} aria-current={inside ? "true" : undefined} className={cn(RAIL_ITEM, "aria-[current]:bg-nav-on aria-[current]:font-bold aria-[current]:text-nav-on-ink")}>
      <item.icon aria-hidden className="size-[21px]" strokeWidth={1.9} />
      {t(item.labelKey)}
    </Link>
  );
}

/** Settings → Canvas onto <html> (A4): cards, connections and packets read the attributes. */
function useCanvasPrefsOnRoot() {
  const [labels] = useEdgeLabels();
  const [cardLoad] = useCardLoad();
  const [packets] = usePacketDensity();
  useEffect(() => {
    const d = document.documentElement.dataset;
    d.edgeLabels = labels;
    d.cardLoad = cardLoad ? "on" : "off";
    d.packets = packets;
  }, [labels, cardLoad, packets]);
}

export function Shell() {
  const { t } = useTranslation();
  const paletteOpen = usePalette((s) => s.open), setPaletteOpen = usePalette((s) => s.set);
  const printing = useRouterState({ select: (st) => st.location.pathname.startsWith("/print") });
  const info = useAppInfo();
  const files = useFileActions();
  useWindowSync();
  useCanvasPrefsOnRoot();
  useAppLinks();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "k") {
        e.preventDefault();
        usePalette.setState((s) => ({ open: !s.open }));
      } else if (k === "n" && !e.shiftKey) {
        e.preventDefault();
        void files.newDesign();
      } else if (k === "o" && !e.shiftKey) {
        e.preventDefault();
        void files.open();
      } else if (k === "s") {
        e.preventDefault();
        void (e.shiftKey ? files.saveAs() : files.save());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [files]);

  const dialogs = (
    <>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <UnsavedDialog />
      <Notice />
      <ComposeSummary />
      <AnimationDialog />
      <SequenceDialog />
      <DailyClockChip />
      <FileDrop />
      <PrintFallbackDialog />
    </>
  );
  // The print layout (M7b.3) is paper: no rail, no frame.
  if (printing) {
    return (
      <>
        <main id="main" tabIndex={-1} className="h-full overflow-auto bg-white outline-none">
          <Outlet />
        </main>
        {dialogs}
      </>
    );
  }

  return (
    <div className="flex h-full bg-background">
      <a
        href="#main"
        data-testid="skip-link"
        className="sr-only z-50 rounded-xl bg-primary text-primary-foreground focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:px-3 focus:py-2 focus:text-sm focus:font-medium"
        onClick={(e) => {
          // The router uses the hash: move focus instead of navigating.
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        {t("app.skipToContent")}
      </a>
      <nav aria-label={t("nav.label")} className="flex w-[92px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-card-line bg-rail py-3.5">
        <Link to="/" className="mb-2 shrink-0 rounded-[13px]" aria-label={APP_TITLE}>
          <BrandMark />
        </Link>
        {NAV.map((item) => (
          <NavLink key={item.to} item={item} />
        ))}
        <div className="min-h-0 flex-1" />
        {PREVIEW && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge tabIndex={0} className="shrink-0 bg-dev-badge px-1.5 font-mono text-[10px] text-dev-badge-foreground" data-testid="preview-badge">
                {t("app.preview")}
              </Badge>
            </TooltipTrigger>
            <TooltipContent side="right">{t("app.previewHint")}</TooltipContent>
          </Tooltip>
        )}
        {info.data?.dev_data && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Badge tabIndex={0} className="shrink-0 bg-dev-badge px-1.5 font-mono text-[10px] text-dev-badge-foreground" data-testid="dev-data-badge">
                {t("app.devData")}
              </Badge>
            </TooltipTrigger>
            <TooltipContent side="right">{t("app.devDataHint")}</TooltipContent>
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" onClick={() => setPaletteOpen(true)} className={RAIL_ITEM}>
              <Search aria-hidden className="size-[21px]" strokeWidth={1.9} />
              {t("palette.open")}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            <kbd className="font-mono">Ctrl K</kbd>
          </TooltipContent>
        </Tooltip>
        <NavLink item={SETTINGS_NAV} />
      </nav>
      <main id="main" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-auto outline-none">
        <Outlet />
      </main>
      {dialogs}
    </div>
  );
}
