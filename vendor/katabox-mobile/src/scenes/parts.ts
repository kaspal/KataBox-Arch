// What each kind of part looks like in a system: its shape, its colour (what it does) and its
// drawing. The colour never stands alone: the drawing and the name say the same.
import type { Glyph } from "../stage/glyphs";
import type { Family } from "../stage/theme";

/** The 42 kinds of KataBox Arch's registry. */
export const KINDS = ["client", "dns", "cdn", "waf", "lb", "gateway", "ratelimit", "ws", "idp", "external", "app", "micro", "worker", "serverless", "autoscale", "infer", "batch", "media", "sql", "nosql", "cache", "object", "search", "coord", "vector", "warehouse", "lakehouse", "tsdb", "dbproxy", "graph", "queue", "stream", "pubsub", "dlq", "scheduler", "streamproc", "mqtt", "connector", "metrics", "logs", "tracing", "config"] as const;
export type Kind = (typeof KINDS)[number];
export type Shape = "people" | "box" | "low" | "discs" | "tray" | "lanes";
export type Look = { shape: Shape; f: Family; gl?: Glyph; name: { en: string; es: string } };

const look = (shape: Shape, f: Family, gl: Glyph | undefined, en: string, es: string): Look => ({ shape, f, ...(gl ? { gl } : {}), name: { en, es } });
export const LOOKS: Record<Kind, Look> = {
  client: look("people", "slab", undefined, "Users", "Usuarios"),
  dns: look("box", "slate", "signs", "DNS", "DNS"),
  cdn: look("low", "green", "globe", "CDN", "CDN"),
  waf: look("box", "slate", "shield", "Firewall", "Firewall"),
  lb: look("box", "slate", "split", "Load balancer", "Balanceador"),
  gateway: look("box", "slate", "door", "API gateway", "API gateway"),
  ratelimit: look("box", "slate", "drop", "Rate limiter", "Limitador"),
  ws: look("box", "slate", "sockets", "WebSockets", "WebSockets"),
  idp: look("box", "slate", "badge", "Sign-in", "Inicio de sesión"),
  external: look("low", "green", "plug", "Outside service", "Servicio externo"),
  app: look("box", "blue", "server", "App server", "Servidor"),
  micro: look("box", "blue", "cells", "Service", "Servicio"),
  worker: look("box", "blue", "gear", "Worker", "Worker"),
  serverless: look("box", "blue", "brackets", "Function", "Función"),
  autoscale: look("box", "blue", "grow", "Autoscaling", "Autoescalado"),
  infer: look("box", "blue", "chip", "AI model", "Modelo de IA"),
  batch: look("box", "blue", "stack", "Batch job", "Proceso por lotes"),
  media: look("box", "blue", "film", "Media server", "Servidor de vídeo"),
  sql: look("discs", "violet", "table", "Database", "Base de datos"),
  nosql: look("discs", "violet", "key", "NoSQL", "NoSQL"),
  cache: look("low", "yellow", "bolt", "Cache", "Caché"),
  object: look("low", "green", "box", "Object storage", "Almacén de objetos"),
  search: look("discs", "violet", "lens", "Search index", "Índice de búsqueda"),
  coord: look("box", "slate", "votes", "Coordinator", "Coordinador"),
  vector: look("discs", "violet", "dots", "Vector index", "Índice vectorial"),
  warehouse: look("discs", "violet", "columns", "Warehouse", "Data warehouse"),
  lakehouse: look("discs", "violet", "waves", "Data lake", "Data lake"),
  tsdb: look("discs", "violet", "pulse", "Time series", "Series temporales"),
  dbproxy: look("box", "slate", "funnel", "Connection pool", "Pool de conexiones"),
  graph: look("discs", "violet", "links", "Graph database", "Base de grafos"),
  queue: look("tray", "orange", "line", "Queue", "Cola"),
  stream: look("lanes", "orange", "lanes", "Stream", "Stream"),
  pubsub: look("low", "orange", "fan", "Topic", "Tema"),
  dlq: look("low", "orange", "cross", "Failed jobs", "Trabajos fallidos"),
  scheduler: look("box", "slate", "clock", "Scheduler", "Planificador"),
  streamproc: look("box", "blue", "windows", "Stream processor", "Procesador"),
  mqtt: look("low", "orange", "mast", "Device broker", "Broker MQTT"),
  connector: look("box", "blue", "pipe", "Connector", "Conector"),
  metrics: look("box", "slate", "gauge", "Metrics", "Métricas"),
  logs: look("box", "slate", "notes", "Logs", "Logs"),
  tracing: look("box", "slate", "spans", "Tracing", "Trazas"),
  config: look("box", "slate", "sliders", "Config", "Configuración"),
};

/** The colour of a part of a scene. */
export const colourOf = (p: { kind: Kind | "slot"; f?: Family }): Family => p.f ?? (p.kind === "slot" ? "slab" : LOOKS[p.kind].f);
