// A request's way through the design as rows: the parts across the top, time going down. The same
// marks as on the canvas: orange out, blue back, green for a message nobody waits for. The list
// beside it says the same in words, so the picture itself is decoration.
import { useLayoutEffect, useRef, useState } from "react";
import type { SequenceHop } from "@/bindings";
import { PartPicture } from "@/flow/PartPicture";
import { css, THEMES } from "@katabox/stage/canvas";
import { usePageTheme } from "@/flow/FlowView";
import type { SeqLayout } from "@/solve/run/sequenceLayout";

export type SeqCard = { id: string; kind: string; name: string };
const ROW = 46, TOP = 14, LANE = 128;

export function SequencePicture({ layout, cards, fmt, marked, at, onAt }: {
  layout: SeqLayout;
  cards: ReadonlyMap<string, SeqCard>;
  fmt: (ms: number) => string;
  /** The hops an Explain step points at. */
  marked?: (hop: SequenceHop) => boolean;
  /** The hop pointed at, here or in the list. */
  at: SequenceHop | null;
  onAt: (hop: SequenceHop | null) => void;
}) {
  const box = useRef<HTMLDivElement>(null), [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setRoom(el.clientWidth);
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const theme = THEMES[usePageTheme()], shade = theme.dark ? 1 : 3;
  const col = { call: css(theme.fam.orange[shade]), answer: css(theme.fam.blue[shade]), message: css(theme.fam.green[shade]) };
  const lane = Math.max(LANE, Math.floor(room / layout.lanes.length)), width = lane * layout.lanes.length, height = TOP + layout.rows * ROW + 12;
  const x = (i: number) => lane * (i + 0.5), y = (row: number) => TOP + 24 + row * ROW;
  return (
    <div ref={box} aria-hidden className="well max-h-[52vh] min-h-0 overflow-auto rounded-2xl" data-testid="sequence-stage">
      <div style={{ width }}>
        <div className="sticky top-0 z-10 flex border-b border-card-line bg-card/95">
          {layout.lanes.map((id) => (
            <div key={id} className="flex flex-col items-center px-1 pt-1 pb-2" style={{ width: lane }}>
              <PartPicture kind={cards.get(id)?.kind ?? "app"} w={72} h={56} />
              <span className="line-clamp-2 max-w-full text-center text-xs leading-tight font-semibold">{cards.get(id)?.name ?? id}</span>
            </div>
          ))}
        </div>
        <svg width={width} height={height} className="block">
          {layout.lanes.map((id, i) => (
            <line key={id} x1={x(i)} x2={x(i)} y1={0} y2={height} stroke="var(--border)" strokeWidth="1.5" strokeDasharray="3 5" />
          ))}
          {layout.messages.map((m, i) => {
            const call = m.kind === "call" ? m.hop : null, a = x(m.from), b = x(m.to), yy = y(m.row), dir = b >= a ? 1 : -1;
            const c = !call ? col.answer : call.is_async ? col.message : col.call, on = call !== null && (call === at || marked?.(call));
            return (
              <g key={i} onPointerEnter={call ? () => onAt(call) : undefined} onPointerLeave={call ? () => onAt(null) : undefined} data-marked={call && marked?.(call) ? "" : undefined}>
                <rect x={Math.min(a, b) - 18} y={yy - 25} width={Math.abs(b - a) + 36} height={ROW - 4} rx="10" fill={on ? c : "transparent"} fillOpacity={on ? 0.16 : 0} />
                <line x1={a + dir * 5} x2={b - dir * 13} y1={yy} y2={yy} stroke={c} strokeWidth="2.4" strokeDasharray={!call ? "2 5" : call.is_async ? "8 5" : undefined} strokeLinecap="round" />
                <path d={`M${b - dir * 6} ${yy} l${-dir * 10} -5.5 v11 z`} fill={c} />
                {call ? <circle cx={a + dir * 10} cy={yy} r="5" fill={c} /> : <circle cx={a + dir * 10} cy={yy} r="4" fill="var(--card)" stroke={c} strokeWidth="2.6" />}
                {call && (
                  <text x={(a + b) / 2} y={yy - 8} textAnchor="middle" className="fill-foreground font-mono text-[12px]">
                    {fmt(call.net_ms)}
                  </text>
                )}
                {call?.at_ms != null && (
                  <>
                    <rect x={b - 5} y={yy - 7} width="10" height={ROW - 14} rx="5" fill={c} />
                    <text x={b + 10} y={yy + 17} className="fill-muted-foreground font-mono text-[11px]">
                      {fmt(call.at_ms)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
