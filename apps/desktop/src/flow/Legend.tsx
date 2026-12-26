// What travels on the wires, in words: the shapes and colours of the living diagram. Shape and
// colour say the same, so it reads without colour too.
import { useTranslation } from "react-i18next";
import { css, THEMES } from "@katabox/stage/canvas";
import { cn } from "@/lib/utils";
import { usePageTheme } from "./FlowView";
import type { Diagram } from "./types";

export type Travels = "request" | "answer" | "failed" | "message" | "copy";
const ORDER: readonly Travels[] = ["request", "answer", "failed", "message", "copy"];
const FAMILY = { request: "orange", answer: "blue", failed: "red", message: "green", copy: "violet" } as const;

/** Which of them a design can show. */
export function travelsIn(d: Diagram, failed = false): Travels[] {
  const has = new Set<Travels>(failed ? ["failed"] : []);
  if (d.streams || d.trips) {
    // A lesson says itself what travels.
    const words = { both: ["request", "answer"], ask: ["request"], answer: ["answer"], fail: ["failed"], copy: ["copy"], message: ["message"] } as const;
    for (const s of d.streams ?? []) if (!s.tone) for (const k of words[s.what]) has.add(k);
    for (const t of d.trips ?? []) if (!t.tone) (t.turn < t.hops.length ? words.both : words.ask).forEach((k) => has.add(k));
    return ORDER.filter((k) => has.has(k));
  }
  for (const w of d.wires) if (w.kind === "request") has.add("request").add("answer");
    else has.add(w.kind);
  return ORDER.filter((k) => has.has(k));
}

export function TravelMark({ kind, className }: { kind: Travels; className?: string }) {
  const t = THEMES[usePageTheme()], f = t.fam[FAMILY[kind]], fill = css(t.name === "blueprint" ? f[3] : f[1]), line = css(t.hc ? t.ink : f[3]);
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn("size-3.5 shrink-0", className)}>
      {kind === "answer" ? (
        <circle cx="8" cy="8" r="5" fill="none" stroke={fill} strokeWidth="3.4" />
      ) : kind === "copy" ? (
        <rect x="2.5" y="2.5" width="11" height="11" fill={fill} stroke={line} />
      ) : kind === "message" ? (
        <rect x="1.5" y="4" width="13" height="8" rx="3" fill={fill} stroke={line} />
      ) : (
        <circle cx="8" cy="8" r="6.3" fill={fill} stroke={line} />
      )}
      {kind === "failed" ? <path d="M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2" stroke={css(t.hc || t.name === "blueprint" ? t.bg : [255, 255, 255])} strokeWidth="1.9" strokeLinecap="round" /> : null}
    </svg>
  );
}

export function Legend({ show, className }: { show: readonly Travels[]; className?: string }) {
  const { t } = useTranslation();
  if (!show.length) return null;
  return (
    <ul aria-label={t("flow.legend.title")} className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground", className)} data-testid="flow-legend">
      {show.map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <TravelMark kind={k} />
          {t(`flow.legend.${k}`)}
        </li>
      ))}
    </ul>
  );
}
