// The picture of a chapter that has not opened yet: how big the system has become, drawn from a
// few parts. It is a drawing, never the reference design, and nothing in it is measured.
import type { ComponentKind, Design, Edge, Group, Node } from "@/bindings";
import { UNIT } from "@/flow/camera";
import type { PartLoad } from "@/flow/types";
import { CARD_H, CARD_W, SCHEMA_VERSION } from "@/solve/store";

/** One place it runs in: how many copies of the app, behind a load balancer or not. */
type Place = { apps: number; lb?: boolean; down?: boolean };

export const CHAPTER_ART: Record<string, readonly Place[]> = {
  launch: [{ apps: 1 }],
  "first-press": [{ apps: 1 }],
  "read-heavy": [{ apps: 2, lb: true }],
  "one-million": [{ apps: 3, lb: true }],
  "two-regions": [{ apps: 2, lb: true }, { apps: 2, lb: true, down: true }],
  "eu-customers": [{ apps: 2, lb: true }, { apps: 2, lb: true }],
  "viral-week": [{ apps: 4, lb: true }],
  "hundred-million": [{ apps: 8, lb: true }, { apps: 8, lb: true }],
};

const STEP = 4.2, GAP = 6;

export function chapterDrawing(id: string): { design: Design; loads: Record<string, PartLoad> | null } {
  const places = CHAPTER_ART[id] ?? CHAPTER_ART.launch!;
  const nodes: Node[] = [], edges: Edge[] = [], groups: Group[] = [], loads: Record<string, PartLoad> = {};
  const node = (nid: string, kind: ComponentKind, x: number, y: number, props: Node["props"] = {}, group: string | null = null) =>
    nodes.push({ id: nid, kind, flavour: "generic", label: "", position: { x: x * UNIT - CARD_W / 2, y: y * UNIT - CARD_H / 2 }, props, group_id: group });
  const edge = (from: string, to: string, protocol: Edge["protocol"]) => edges.push({ id: `${from}-${to}`, from, to, protocol });
  node("client", "client", 0, 0);
  places.forEach((p, i) => {
    const y = (i - (places.length - 1) / 2) * GAP, zone = places.length > 1 ? `region-${i}` : null, row: [string, ComponentKind][] = [...(p.lb ? [[`lb-${i}`, "lb"] as [string, ComponentKind]] : []), [`app-${i}`, "app"], [`sql-${i}`, "sql"]];
    row.forEach(([nid, kind], c) => {
      node(nid, kind, (c + 1) * STEP, y, kind === "app" ? { instances: p.apps } : {}, zone);
      if (p.down) loads[nid] = { util: 0, queue: 0, down: true, overloaded: false };
      if (c > 0) edge(row[c - 1]![0], nid, kind === "sql" ? "query" : "http");
    });
    edge("client", row[0]![0], "http");
    if (zone) groups.push({ id: zone, kind: "region", label: "", position: { x: STEP * UNIT - 2 * UNIT, y: (y - 2.3) * UNIT }, size: { w: ((row.length - 1) * STEP + 4) * UNIT, h: 4.6 * UNIT }, parent_id: null });
  });
  if (places.length > 1) edge("sql-0", "sql-1", "replicate");
  const design: Design = { schema_version: SCHEMA_VERSION, id: `drawing-${id}`, name: "", problem_id: null, nodes, edges, groups, notes: [], viewport: { x: 0, y: 0, zoom: 1 } };
  return { design, loads: Object.keys(loads).length ? loads : null };
}
