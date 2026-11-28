// The library's quick look (A5, screen 19): a popover pinned beside the library row it was
// opened from, not a centred dialog, so the canvas stays visible. Its pointer is computed
// from the row's position and always points at that row; when the panel can't sit beside
// the row (clamped at the window's edge), it has no pointer at all.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Stage } from "@katabox/stage/react";
import { SHAPES, Scene, layersOf, lookOf, ringFor, type ThemeId } from "@katabox/stage";
import type { KindSpec } from "@/bindings";
import { GlyphTile, familyOf } from "@/solve/icons";
import { categoryName, flavourName, kindName } from "@/solve/registry";

export interface Placement {
  /** The panel's top, in viewport pixels. */
  top: number;
  /** Where the pointer sits, from the panel's top; null when it can't point at the row. */
  pointerY: number | null;
}

/** Margin kept from the window's top and bottom; the pointer stays this far from corners. */
const EDGE = 8;
const POINTER_INSET = 22;

/**
 * Place a panel of `height` beside a row: its top a little above the row (so the pointer sits
 * high on the panel), clamped inside the window. The pointer is the row's centre measured from
 * the panel's top, so it always points at the row; if that falls too close to the panel's
 * rounded corners (or off it), there is no pointer.
 */
export function placeBesideRow(row: { top: number; height: number }, height: number, viewportHeight: number): Placement {
  const centre = row.top + row.height / 2;
  const ideal = centre - Math.min(110, height / 3);
  const top = Math.max(EDGE, Math.min(ideal, viewportHeight - height - EDGE));
  const pointerY = centre - top;
  return { top, pointerY: pointerY >= POINTER_INSET && pointerY <= height - POINTER_INSET ? pointerY : null };
}

function currentTheme(): ThemeId {
  const v = document.documentElement.dataset.theme;
  return v === "ink" || v === "blueprint" ? v : "paper";
}

/** A tiny scene: traffic reaching the kind. */
function tinyScene(kind: string) {
  return ({ theme }: { theme: import("@katabox/stage").Theme }) => {
    const sc = new Scene(theme);
    sc.floor({ x0: -4, x1: 4, y0: -2.5, y1: 2.5 });
    const look = lookOf(kind);
    sc.crowd(-2.6, 0, 6);
    const path = sc.wire([-2.6, 0], [1.8, 0], { ra: 1.9, rb: 1.2 });
    sc.prism({ x: 1.8, y: 0, ring: look.shape === "crowd" ? SHAPES.cube(1.2) : ringFor(look, 0.9), h: look.h, fam: look.family, icon: look.icon });
    return { layers: layersOf(sc.build()), streams: [{ path, n: 3, col: theme.pkt.req, rate: 0.5 }], alt: "" };
  };
}

export function QuickLookPopover({
  spec,
  anchor,
  besideRef,
  onClose,
  onDragStart,
  children,
}: {
  spec: KindSpec;
  anchor: HTMLElement | null;
  besideRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onDragStart: (e: React.DragEvent) => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState<Placement & { left: number }>({ top: -9999, left: -9999, pointerY: null });
  const fam = familyOf(spec.kind, spec.category);
  const [scene] = useState(() => tinyScene(spec.kind));

  useLayoutEffect(() => {
    const update = () => {
      const p = panel.current;
      if (!p || !anchor) return;
      const row = anchor.getBoundingClientRect();
      const side = besideRef.current?.getBoundingClientRect();
      const left = (side?.right ?? row.right) + 14;
      setPlace({ ...placeBesideRow({ top: row.top, height: row.height }, p.offsetHeight, window.innerHeight), left });
    };
    update();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    if (panel.current) ro?.observe(panel.current);
    window.addEventListener("resize", update);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [anchor, besideRef, spec.kind]);

  useEffect(() => {
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !anchor?.contains(target)) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
      anchor?.focus();
    };
  }, [anchor, onClose]);

  const titleId = `quick-look-${spec.kind}`;
  return createPortal(
    <div
      ref={panel}
      role="dialog"
      aria-modal={false}
      aria-labelledby={titleId}
      data-testid="quick-look"
      data-pointer-y={place.pointerY ?? undefined}
      className="fixed z-50 w-[26rem] rounded-2xl border-[1.5px] border-ol bg-popover text-popover-foreground shadow-[0_4px_0_var(--ol)]"
      style={{ top: place.top, left: place.left }}
    >
      {place.pointerY != null && (
        <span
          aria-hidden
          data-testid="quick-look-pointer"
          className="absolute -left-[9px] size-4 rotate-45 border-b-[1.5px] border-l-[1.5px] border-ol bg-popover"
          style={{ top: place.pointerY - 8 }}
        />
      )}
      <div className="flex items-start gap-3 p-4 pb-2" draggable onDragStart={onDragStart}>
        <GlyphTile icon={spec.icon} category={spec.category} kind={spec.kind} className="size-11 [&_svg]:size-6" />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="font-display text-xl font-bold">
            {kindName(t, spec.kind)}
          </h2>
          <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="rounded-full border-[1.5px] border-ol px-2 py-px font-semibold text-foreground" style={{ background: `var(--fam-${fam}-base)` }}>
              {categoryName(t, spec.category)}
            </span>
          </p>
        </div>
        <button ref={close} type="button" onClick={onClose} aria-label={t("common.close")} className="rounded-full border border-line p-1 hover:bg-accent">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto px-4 pb-4 text-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{t("library.flavours")}</span>
          {spec.flavours.map((f) => (
            <span key={f.flavour} className="rounded-full border border-ol bg-chip px-2 py-px font-mono text-[11px]">
              {flavourName(t, f.flavour)}
            </span>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border border-line bg-canvas" aria-hidden>
          <Stage scene={scene} theme={currentTheme()} className="h-28 w-full" />
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
