// How each KataBox Arch component kind looks on the stage (D3): its shape, its colour
// family and its icon. Categories map to families: edge orange, compute blue, data violet,
// cache yellow, messaging green, ops sand. Scenes read this (D7); they never decide it.

import type { Family } from "./theme";
import { SHAPES, type Ring } from "./outline";
import type { KindIcon } from "../icons";

export type ShapeKind = "hex" | "cyl" | "slab" | "cube" | "crowd";

export interface KindLook {
  shape: ShapeKind;
  family: Family;
  icon: KindIcon;
  /** Prism height in ground units. */
  h: number;
}

const L = (shape: ShapeKind, family: Family, icon: KindIcon, h: number): KindLook => ({ shape, family, icon, h });

export const KIND_LOOK: Record<string, KindLook> = {
  client: L("crowd", "sand", "client", 0.22),
  dns: L("hex", "orange", "dns", 0.7),
  cdn: L("hex", "orange", "cdn", 0.8),
  waf: L("hex", "orange", "waf", 0.8),
  lb: L("hex", "orange", "lb", 0.7),
  gateway: L("hex", "orange", "gateway", 0.9),
  ratelimit: L("hex", "orange", "ratelimit", 0.7),
  ws: L("hex", "orange", "ws", 0.9),
  idp: L("hex", "orange", "idp", 0.9),
  external: L("cube", "sand", "external", 0.8),
  app: L("hex", "blue", "app", 1.2),
  micro: L("hex", "blue", "micro", 1.1),
  worker: L("hex", "blue", "worker", 1.0),
  serverless: L("hex", "blue", "serverless", 0.9),
  autoscale: L("cube", "sand", "autoscale", 0.6),
  infer: L("hex", "blue", "infer", 1.2),
  batch: L("hex", "blue", "batch", 1.1),
  media: L("hex", "blue", "media", 1.1),
  sql: L("cyl", "violet", "sql", 1.4),
  nosql: L("cyl", "violet", "nosql", 1.3),
  cache: L("cube", "yellow", "cache", 0.9),
  object: L("cube", "violet", "object", 1.0),
  search: L("cyl", "violet", "search", 1.2),
  coord: L("cube", "sand", "coord", 0.8),
  vector: L("cyl", "violet", "vector", 1.2),
  warehouse: L("cyl", "violet", "warehouse", 1.5),
  lakehouse: L("slab", "violet", "lakehouse", 0.6),
  tsdb: L("cyl", "violet", "tsdb", 1.2),
  dbproxy: L("cube", "violet", "dbproxy", 0.7),
  graph: L("cyl", "violet", "graph", 1.2),
  queue: L("slab", "green", "queue", 0.7),
  stream: L("slab", "green", "stream", 0.7),
  pubsub: L("slab", "green", "pubsub", 0.7),
  dlq: L("slab", "red", "dlq", 0.6),
  scheduler: L("cube", "yellow", "scheduler", 0.8),
  streamproc: L("hex", "green", "streamproc", 1.0),
  mqtt: L("slab", "green", "mqtt", 0.7),
  connector: L("cube", "green", "connector", 0.7),
  metrics: L("cube", "sand", "metrics", 0.7),
  logs: L("cube", "sand", "logs", 0.7),
  tracing: L("cube", "sand", "tracing", 0.7),
  config: L("cube", "sand", "config", 0.7),
};

/** The outline for a look at a given size (radius / side in ground units). */
export function ringFor(look: KindLook, size = 1): Ring {
  switch (look.shape) {
    case "hex":
      return SHAPES.hex(1.1 * size);
    case "cyl":
      return SHAPES.cyl(0.9 * size);
    case "slab":
      return SHAPES.slab(2 * size, 1.3 * size);
    case "cube":
      return SHAPES.cube(1.5 * size);
    case "crowd":
      return SHAPES.slab(3.6 * size, 2.8 * size, 0.5);
  }
}

export function lookOf(kind: string): KindLook {
  return KIND_LOOK[kind] ?? L("cube", "sand", "external", 0.8);
}
