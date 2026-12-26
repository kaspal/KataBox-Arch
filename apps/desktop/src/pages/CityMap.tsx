// The city of your progress: its picture, what each colour is, and the same facts as a list.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Circle, RotateCcw } from "lucide-react";
import { css, THEMES, type Family } from "@katabox/stage/canvas";
import type { ProblemSummary } from "@/bindings";
import { Button } from "@/components/ui/button";
import { ViewSwitch } from "@/components/ViewSwitch";
import { City, type District, type Plot } from "@/flow/city";
import type { ViewName } from "@/flow/flow";
import { usePageTheme } from "@/flow/FlowView";
import { useReducedMotion } from "@/lib/motion";
import { TRACKS, useLocalized } from "@/pages/Problems";

const FAMILY: readonly Family[] = ["blue", "violet", "green", "yellow", "sand"];
const LEVEL = { easy: 0, medium: 1, hard: 2 } as const;
export type CitySet = { id: string; name: string; family: Family; problems: ProblemSummary[] };

/** The sets, one district each: the tracks, then every installed pack. */
export function citySets(all: readonly ProblemSummary[], trackName: (track: (typeof TRACKS)[number]) => string): CitySet[] {
  const packs = [...new Set(all.flatMap((p) => (p.pack === null ? [] : [p.pack])))];
  return [
    ...TRACKS.map((tr) => ({ id: tr as string, name: trackName(tr), problems: all.filter((p) => p.pack === null && (p.track || "core") === tr) })),
    ...packs.map((pack) => ({ id: `pack:${pack}`, name: pack, problems: all.filter((p) => p.pack === pack) })),
  ]
    .filter((s) => s.problems.length > 0)
    .map((s, i) => ({ ...s, family: FAMILY[Math.min(i, FAMILY.length - 1)]! }));
}
export const plotOf = (p: ProblemSummary, due: ReadonlySet<string>): Plot => ({ id: p.id, level: LEVEL[p.difficulty], state: p.status !== "solved" ? "empty" : due.has(p.id) ? "due" : "built" });

const PAD = [92, 40, 78, 40] as const, WIDE_PAD = [40, 40, 78, 330] as const;

export function CityMap({ sets, due, next }: { sets: readonly CitySet[]; due: ReadonlySet<string>; next: string | null }) {
  const { t } = useTranslation();
  const loc = useLocalized(), navigate = useNavigate(), reduced = useReducedMotion(), theme = usePageTheme();
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [city, setCity] = useState<City | null>(null), [view, setView] = useState<ViewName>("iso"), [wide, setWide] = useState(true);
  const [over, setOver] = useState<{ id: string; x: number; y: number } | null>(null);
  const districts = useMemo(() => sets.map((s): District => ({ id: s.id, family: s.family, plots: s.problems.map((p) => plotOf(p, due)) })), [sets, due]);
  const all = useMemo(() => sets.flatMap((s) => s.problems), [sets]);
  const solved = all.filter((p) => p.status === "solved").length;

  useLayoutEffect(() => {
    if (!canvas.current || !canvas.current.getContext("2d")) return; // No canvas (tests).
    const c = new City(canvas.current, { pad: wide ? WIDE_PAD : PAD });
    setCity(c);
    return () => c.destroy();
  }, [wide]);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const read = () => {
      const { width, height } = el.getBoundingClientRect();
      setWide(width >= 900);
      city?.size(width, height, Math.max(1, window.devicePixelRatio || 1));
    };
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, [city]);
  useEffect(() => city?.setTheme(theme), [city, theme]);
  useEffect(() => city?.show(districts, !reduced), [city, districts, reduced]);
  const first = useRef(true);
  useEffect(() => {
    city?.setView(view, !reduced && !first.current);
    first.current = false;
  }, [city, view, reduced]);
  useEffect(() => city?.light(over?.id ?? null), [city, over?.id]);

  const stateOf = (p: ProblemSummary) => t(p.status !== "solved" ? "progress.city.empty" : due.has(p.id) ? "progress.city.due" : "progress.city.built");
  const point = (e: React.PointerEvent | React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), id = city?.at(e.clientX - r.left, e.clientY - r.top) ?? null;
    const roof = id ? city!.roof(id) : null;
    return id && roof ? { id, x: Math.min(r.width - 130, Math.max(130, roof[0])), y: Math.max(64, roof[1]) } : null;
  };
  const named = over && all.find((p) => p.id === over.id);
  return (
    <>
      <section className="panel relative h-[33rem] overflow-hidden bg-canvas min-[2200px]:h-[46rem] [@media(max-height:760px)]:h-[27rem]" aria-label={t("progress.city.title")} data-testid="progress-city">
        <div ref={box} className="absolute inset-0">
          <canvas
            ref={canvas}
            role="img"
            aria-label={t("progress.city.alt", { solved, total: all.length })}
            className="size-full"
            style={{ cursor: over ? "pointer" : undefined }}
            onPointerMove={(e) => {
              const p = point(e);
              setOver((o) => (o?.id === p?.id ? o : p));
            }}
            onPointerLeave={() => setOver(null)}
            onClick={(e) => {
              const p = point(e);
              if (p) void navigate({ to: "/problems/$id", params: { id: p.id } });
            }}
          />
        </div>
        {named && over && (
          <div className="pointer-events-none absolute z-20 max-w-64 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-xl border border-card-line bg-card px-3.5 py-2 text-center shadow-card" style={{ left: over.x, top: over.y }} data-testid="city-name">
            <p className="text-sm font-bold">{loc.title(named)}</p>
            <p className="text-xs text-muted-foreground">
              {t(`problems.difficulty.${named.difficulty}`)}, {stateOf(named)}
            </p>
          </div>
        )}
        <div className="pointer-events-none absolute top-5 left-5 z-10 rounded-2xl border border-card-line bg-card px-5 py-3.5 shadow-card min-[1100px]:max-w-72">
          <p className="font-mono text-[28px] leading-tight font-bold tabular-nums">
            {solved} <span className="text-lg text-muted-foreground">{t("progress.city.of", { total: all.length })}</span>
          </p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground max-[1099px]:hidden">{t("progress.city.body")}</p>
        </div>
        <div className="absolute top-5 right-5 z-10 flex items-center gap-2.5">
          {next && (
            <Button variant="secondary" size="lg" asChild>
              <Link to="/problems/$id" params={{ id: next }}>
                {t("progress.city.more")}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          )}
          <ViewSwitch view={view} onChange={setView} />
        </div>
        <ul className="pointer-events-none absolute inset-x-5 bottom-5 z-10 flex flex-wrap justify-center gap-2.5">
          {sets.map((s) => (
            <li key={s.id} className="flex items-center gap-2.5 rounded-xl border border-card-line bg-card px-4 py-2 text-sm shadow-card">
              <span aria-hidden className="size-3.5 rounded-[5px]" style={{ background: css(THEMES[theme].fam[s.family][1]) }} />
              <span className="font-semibold">{s.name}</span>
              <span className="font-mono font-semibold tabular-nums">
                {s.problems.filter((p) => p.status === "solved").length}/{s.problems.length}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <details className="panel group px-6 py-4" data-testid="city-list">
        <summary className="cursor-pointer text-[15px] font-bold">{t("progress.city.list")}</summary>
        <div className="mt-4 grid gap-x-8 gap-y-5 lg:grid-cols-2 min-[1700px]:grid-cols-3">
          {sets.map((s) => (
            <section key={s.id} aria-label={s.name}>
              <h3 className="mb-1.5 text-sm font-semibold text-muted-foreground">{s.name}</h3>
              <ul className="text-sm">
                {s.problems.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 border-b border-line py-1.5">
                    <Link to="/problems/$id" params={{ id: p.id }} className="min-w-0 truncate font-medium hover:underline">
                      {loc.title(p)}
                    </Link>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                      {t(`problems.difficulty.${p.difficulty}`)}, {stateOf(p)}
                      {p.status !== "solved" ? <Circle aria-hidden className="size-3.5" /> : due.has(p.id) ? <RotateCcw aria-hidden className="size-3.5 text-amber-ink" /> : <CheckCircle2 aria-hidden className="size-3.5 text-green" />}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </details>
    </>
  );
}
