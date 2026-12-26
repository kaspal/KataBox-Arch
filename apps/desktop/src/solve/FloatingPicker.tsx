// A small keyboard-first list that opens at a point on the canvas: the flavour picker on
// drop, and the protocol picker when a wire is made. Arrow keys move, Enter or a click
// picks, Escape or a click outside cancels.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type PickerOption<T extends string> = { value: T; label: string; hint?: string };

export function FloatingPicker<T extends string>({
  title,
  options,
  initial,
  at,
  onPick,
  onCancel,
}: {
  title: string;
  options: PickerOption<T>[];
  initial?: T;
  /** Position inside the canvas wrapper, in pixels. */
  at: { x: number; y: number };
  onPick: (value: T) => void;
  onCancel: () => void;
}) {
  const [active, setActive] = useState(Math.max(0, options.findIndex((o) => o.value === initial)));
  const list = useRef<HTMLDivElement>(null);
  const id = useRef(`picker-${Math.random().toString(36).slice(2)}`).current;

  useEffect(() => {
    list.current?.focus();
  }, []);
  // Near the canvas's edge the list moves in, so every choice stays in view.
  const box = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const el = box.current, room = el?.offsetParent;
    if (!el || !room) return;
    setShift({ x: Math.min(0, room.clientWidth - 12 - at.x - el.offsetWidth), y: Math.min(0, room.clientHeight - 12 - at.y - el.offsetHeight) });
  }, [at.x, at.y, options.length]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (list.current && !list.current.contains(e.target as globalThis.Node)) onCancel();
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [onCancel]);

  return (
    <div
      ref={box}
      className="absolute z-20 max-h-[70%] min-w-52 overflow-y-auto rounded-2xl border border-card-line bg-popover p-1.5 text-popover-foreground shadow-float"
      style={{ left: at.x + shift.x, top: at.y + shift.y }}
      data-testid="floating-picker"
    >
      <div id={`${id}-title`} className="px-3 py-1.5 text-[13px] text-muted-foreground">
        {title}
      </div>
      <div
        ref={list}
        role="listbox"
        tabIndex={0}
        aria-labelledby={`${id}-title`}
        aria-activedescendant={`${id}-${active}`}
        className="outline-none"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % options.length);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i - 1 + options.length) % options.length);
          } else if (e.key === "Enter") {
            e.preventDefault();
            onPick(options[active].value);
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          }
        }}
      >
        {options.map((o, i) => (
          <div
            key={o.value}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            className={cn(
              "flex cursor-default items-center justify-between gap-4 rounded-[11px] px-3 py-2 text-sm font-semibold",
              // A ring as well as the fill: accent is close to the popover in dark mode.
              i === active && "bg-accent ring-1 ring-primary ring-inset",
            )}
            onPointerEnter={() => setActive(i)}
            onClick={() => onPick(o.value)}
          >
            <span>{o.label}</span>
            {o.hint && <span className="text-xs text-muted-foreground">{o.hint}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
