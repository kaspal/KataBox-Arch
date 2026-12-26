// A design as the living diagram sees it (ADR 0037). The drawing never knows the registry's
// types; this is where names, products, copies and protocols are turned into its words.
import type { TFunction } from "i18next";
import type { Design, Edge, Group, Node } from "@/bindings";
import type { Diagram, FlowPart, FlowTag, FlowWire, RingState, Words } from "@/flow/types";
import { flavourName, kindName, sceneName } from "@/solve/registry";
import { CARD_H, CARD_W } from "@/solve/store";
import { protocolStyle } from "@/solve/wiring";

/** How many of a part run side by side, from the property that says so for its kind. */
export function copiesOf(n: Pick<Node, "props">): number {
  for (const key of ["instances", "shards", "nodes"]) {
    const v = n.props[key];
    if (typeof v === "number") return Math.max(1, Math.round(v));
  }
  return 1;
}

export type DiagramExtras = {
  rings?: Readonly<Record<string, RingState>>;
  /** Parts in the light; everything else is faded. */
  focus?: readonly string[] | null;
  tags?: readonly FlowTag[];
  wireRings?: Readonly<Record<string, FlowWire["ring"]>>;
  rate?: number;
  /** Words on a wire of a still picture: what it measured. */
  rateTexts?: Readonly<Record<string, string>> | null;
};

export const partOf = (t: TFunction, n: Node, x: DiagramExtras = {}): FlowPart => {
  const name = sceneName(t, n), product = flavourName(t, n.flavour), named = name !== kindName(t, n.kind);
  return {
    id: n.id,
    kind: n.kind,
    x: n.position.x + CARD_W / 2,
    y: n.position.y + CARD_H / 2,
    name,
    sub: n.flavour === "generic" ? undefined : named && product === name ? kindName(t, n.kind) : product,
    copies: copiesOf(n),
    dim: !!x.focus?.length && !x.focus.includes(n.id),
    ring: x.rings?.[n.id],
  };
};
export const wireOf = (t: TFunction, e: Edge, x: DiagramExtras = {}): FlowWire => ({
  id: e.id,
  from: e.from,
  to: e.to,
  kind: e.protocol === "replicate" ? "copy" : e.protocol === "publish" || e.protocol === "consume" ? "message" : "request",
  dash: protocolStyle(e.protocol),
  label: t(`protocol.${e.protocol}`),
  dim: !!x.focus?.length && !(x.focus.includes(e.from) && x.focus.includes(e.to)),
  ring: x.wireRings?.[e.id],
  rate: x.rate,
  rateText: x.rateTexts?.[e.id],
});

export type DesignLike = Pick<Design, "nodes" | "edges"> & { groups?: readonly Group[]; notes?: Design["notes"] };
export function diagramOf(t: TFunction, d: DesignLike, x: DiagramExtras = {}): Diagram {
  return {
    parts: d.nodes.map((n) => partOf(t, n, x)),
    wires: d.edges.map((e) => wireOf(t, e, x)),
    zones: (d.groups ?? []).map((g) => ({ id: g.id, kind: g.kind, label: g.label, x: g.position.x, y: g.position.y, w: g.size.w, h: g.size.h, ring: x.rings?.[g.id] === "select" ? ("select" as const) : undefined })),
    notes: (d.notes ?? []).map((n) => ({ id: n.id, text: n.text, x: n.position.x, y: n.position.y, w: n.size.w, h: n.size.h, ring: x.rings?.[n.id] === "select" ? ("select" as const) : undefined })),
    tags: x.tags,
  };
}

/** The few words the picture writes itself. */
export const flowWords = (t: TFunction, lang: string): Words => {
  const n = new Intl.NumberFormat(lang);
  // The picture asks for a load's words on every frame, for every part.
  const loads = new Map<number, string>();
  return {
    down: t("flow.down"),
    overloaded: t("flow.overloaded"),
    waiting: (q) => t("flow.waiting", { count: q, n: n.format(q) }),
    zone: (k) => t(`canvas.zone.${k}` as "canvas.zone.region"),
    load: (p, hot) => {
      const key = hot ? -1 - p : p, had = loads.get(key);
      if (had !== undefined) return had;
      const text = t(hot ? "canvas.badgeHot" : "canvas.badge", { util: p });
      loads.set(key, text);
      return text;
    },
  };
};
