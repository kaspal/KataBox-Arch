// The library's quick look (A5, screen 19): a popover pinned beside the library row it was
// opened from, not a centred dialog, so the canvas stays visible. Its pointer is computed
// from the row's position and always points at that row; when the panel can't sit beside
// the row (clamped at the window's edge), it has no pointer at all.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import type { KindSpec } from "@/bindings";
import { FlowView } from "@/flow/FlowView";
import type { Diagram } from "@/flow/types";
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

const PAD = [22, 20, 26, 20] as const;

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
  // A tiny scene: traffic reaching the kind.
  const scene = useMemo((): Diagram => {
    const kind = { id: "it", kind: spec.kind, x: 220, y: 0, name: kindName(t, spec.kind) };
    return spec.kind === "client" ? { parts: [kind], wires: [] } : { parts: [{ id: "user", kind: "client", x: 0, y: 0, name: kindName(t, "client") }, kind], wires: [{ id: "w", from: "user", to: "it", kind: "request", labelShown: false }] };
  }, [spec.kind, t]);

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
      className="fixed z-50 w-[26rem] rounded-3xl border border-card-line bg-popover text-popover-foreground shadow-float"
      style={{ top: place.top, left: place.left }}
    >
      {place.pointerY != null && (
        <span
          aria-hidden
          data-testid="quick-look-pointer"
          className="absolute -left-[9px] size-4 rotate-45 border-b border-l border-card-line bg-popover"
          style={{ top: place.pointerY - 8 }}
        />
      )}
      <div className="flex items-start gap-3 p-5 pb-2" draggable onDragStart={onDragStart}>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] text-muted-foreground">{categoryName(t, spec.category)}</p>
          <h2 id={titleId} className="text-xl leading-tight">
            {kindName(t, spec.kind)}
          </h2>
        </div>
        <button ref={close} type="button" onClick={onClose} aria-label={t("common.close")} className="rounded-[11px] p-2 hover:bg-control">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto px-5 pb-5 text-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">{t("library.flavours")}</span>
          {spec.flavours.map((f) => (
            <span key={f.flavour} className="rounded-[9px] bg-control px-2 py-0.5 text-xs font-semibold">
              {flavourName(t, f.flavour)}
            </span>
          ))}
        </div>
        <FlowView small diagram={scene} label="" bare grid={false} pad={PAD} className="well h-36 w-full rounded-2xl" />
        {children}
      </div>
    </div>,
    document.body,
  );
}
