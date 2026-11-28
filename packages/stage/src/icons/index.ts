// Original line icons on a 24-unit grid, drawn for the stage: one stroke weight (1.8 at
// 24 px, non-scaling), round caps and joins, no fills. Each value is SVG path data.
// Three groups: the 42 KataBox Arch component kinds, data structures, and UI.

export const KIND_ICONS = {
  // Clients & edge
  client: "M4 5h16v11H4z M2 19h20 M9 16v3 M15 16v3",
  dns: "M12 3a9 9 0 1 0 0.01 0 M3 12h18 M12 3c3.2 3 3.2 15 0 18 M12 3c-3.2 3-3.2 15 0 18",
  cdn: "M12 4a3 3 0 1 0 0.01 0 M5 17a2.5 2.5 0 1 0 0.01 0 M19 17a2.5 2.5 0 1 0 0.01 0 M10.5 9.5L6.5 15 M13.5 9.5l4 5.5 M7.5 19.5h9",
  waf: "M12 3l8 3v6c0 5-3.6 8-8 9c-4.4-1-8-4-8-9V6z M8 10h8 M8 14h8 M12 10v4",
  lb: "M12 3v6 M12 9L5 15 M12 9l7 6 M12 9v6 M3 15h4v5H3z M10 15h4v5h-4z M17 15h4v5h-4z",
  gateway: "M4 20V9l8-5l8 5v11 M9 20v-6h6v6 M2 20h20",
  ratelimit: "M5 18a8 8 0 1 1 14 0 M12 13l4-4 M12 13a1 1 0 1 0 0.01 0 M8 18h8",
  ws: "M4 8h13 M14 5l3 3l-3 3 M20 16H7 M10 13l-3 3l3 3",
  idp: "M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7 M3 20c0-3.5 2.7-6 6-6c1.5 0 2.9.5 4 1.4 M17 13v8 M17 15h3 M17 18h2 M17 13a2 2 0 1 0 0.01 0",
  external: "M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  // Compute
  app: "M4 4h16v6H4z M4 14h16v6H4z M7.5 7h.01 M7.5 17h.01 M11 7h6 M11 17h6",
  micro: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z M10 7h4 M7 10v4 M17 10v4 M10 17h4",
  worker: "M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9L7 7 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1",
  serverless: "M6 3h7l-2.5 6H16L8 21l2.5-8H6z",
  autoscale: "M4 20V12 M10 20V8 M16 20V4 M2 20h20 M16 4l-2.5 2.5 M16 4l2.5 2.5",
  infer: "M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z M19 3v4 M17 5h4",
  batch: "M3 7l9-4l9 4l-9 4z M3 12l9 4l9-4 M3 17l9 4l9-4",
  media: "M3 6h13v12H3z M16 10l5-3v10l-5-3 M8 10l3 2l-3 2z",
  // Data
  sql: "M5 6c0-2 14-2 14 0v12c0 2-14 2-14 0z M5 6c0 2 14 2 14 0 M5 12c0 2 14 2 14 0",
  nosql: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z M7.5 7.5h.01 M16.5 16.5h.01",
  cache: "M13 2L5 13h6l-1 9l8-11h-6z",
  object: "M4 8l8-4l8 4v8l-8 4l-8-4z M4 8l8 4l8-4 M12 12v8",
  search: "M11 18a7 7 0 1 0 0-14a7 7 0 0 0 0 14 M21 21l-5-5 M8 11h6",
  coord: "M12 3l9 16H3z M12 9v4 M12 16h.01",
  vector: "M4 20L10 6 M4 20l14-5 M4 20l15 1 M10 6h.01 M18 15h.01 M19 21h.01 M4 20h.01",
  warehouse: "M3 10l9-6l9 6v10H3z M7 20v-6h10v6 M7 17h10",
  lakehouse: "M3 18c2 1.5 4 1.5 6 0s4-1.5 6 0s4 1.5 6 0 M3 14c2 1.5 4 1.5 6 0s4-1.5 6 0s4 1.5 6 0 M7 10V4h10v6",
  tsdb: "M3 20h18 M3 20V4 M6 15l4-5l3 3l5-7 M18 6h.01",
  dbproxy: "M5 5c0-1.6 8-1.6 8 0v6c0 1.6-8 1.6-8 0z M5 5c0 1.6 8 1.6 8 0 M13 8h4 M17 4v8 M17 8h3 M9 13v4 M5 19h8",
  graph: "M6 6a2 2 0 1 0 0.01 0 M18 6a2 2 0 1 0 0.01 0 M12 18a2 2 0 1 0 0.01 0 M8 6h8 M7 8l4 8 M17 8l-4 8",
  // Async
  queue: "M3 6h18v4H3z M3 14h18v4H3z M7 8h.01 M7 16h.01",
  stream: "M3 7h14 M3 12h18 M3 17h11 M17 4l3 3l-3 3",
  pubsub: "M12 12a2 2 0 1 0 0.01 0 M12 12L5 5 M12 12l7-7 M12 12l-7 7 M12 12l7 7 M5 5h.01 M19 5h.01 M5 19h.01 M19 19h.01",
  dlq: "M3 6h18v4H3z M3 14h12v4H3z M17 15l4 4 M21 15l-4 4",
  scheduler: "M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18 M12 7v5l3.5 2",
  streamproc: "M3 8h6 M3 16h6 M9 8l3 4l-3 4 M12 12h3 M15 9h6v6h-6z",
  mqtt: "M5 19a1 1 0 1 0 0.01 0 M5 13a6 6 0 0 1 6 6 M5 7a12 12 0 0 1 12 12",
  connector: "M8 7V3 M16 7V3 M6 7h12v4a6 6 0 0 1-12 0z M12 17v4",
  // Ops
  metrics: "M4 20V10 M10 20V4 M16 20v-8 M22 20H2",
  logs: "M6 3h9l4 4v14H6z M15 3v4h4 M9 11h7 M9 15h7 M9 19h4",
  tracing: "M4 5h9 M7 10h11 M10 15h6 M13 20h7 M4 5v15",
  config: "M4 6h10 M18 6h2 M4 12h4 M12 12h8 M4 18h12 M20 18h0 M14 4v4 M8 10v4 M16 16v4",
} as const;

export const DATA_ICONS = {
  array: "M2 8h20v8H2z M7 8v8 M12 8v8 M17 8v8",
  stack: "M5 16h14v4H5z M5 11h14v4H5z M5 6h14v4H5z M12 2v2",
  tree: "M12 3a2 2 0 1 0 0.01 0 M6 13a2 2 0 1 0 0.01 0 M18 13a2 2 0 1 0 0.01 0 M3 21a1.5 1.5 0 1 0 0.01 0 M9 21a1.5 1.5 0 1 0 0.01 0 M11 5l-4 6 M13 5l4 6 M5 15l-1.5 4.5 M7 15l1.5 4.5",
  linkedlist: "M2 9h5v6H2z M10 9h5v6h-5z M18 9h4v6h-4z M7 12h3 M15 12h3",
  hashmap: "M4 4h5v4H4z M4 10h5v4H4z M4 16h5v4H4z M9 6h4l3 0 M16 4h4v4h-4z M9 18h7 M16 16h4v4h-4z",
  heap: "M12 3l-3 4h6z M6 10l-3 4h6z M18 10l-3 4h6z M12 7l-6 3 M12 7l6 3 M3 21h18",
  grid: "M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18",
  bits: "M4 6h4v12H4z M10 6h4v12h-4z M16 6h4v12h-4z M5.5 6v-2 M17.5 18v2",
} as const;

export const UI_ICONS = {
  play: "M7 4l13 8l-13 8z",
  pause: "M7 4h3v16H7z M14 4h3v16h-3z",
  prev: "M16 4l-9 8l9 8 M5 4v16",
  next: "M8 4l9 8l-9 8 M19 4v16",
  replay: "M4 12a8 8 0 1 0 2.4-5.7 M4 3v4h4",
  check: "M4 13l5 5L20 6",
  cross: "M5 5l14 14 M19 5L5 19",
  warn: "M12 3l10 18H2z M12 10v5 M12 18h.01",
  info: "M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18 M12 11v6 M12 7.5h.01",
  gear: "M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1",
  plus: "M12 5v14 M5 12h14",
  minus: "M5 12h14",
  users: "M8 11a3 3 0 1 0 0-6a3 3 0 0 0 0 6 M2 20c0-4 3-6 6-6s6 2 6 6 M16 11a3 3 0 1 0 0-6 M18 14c2 1 4 3 4 6",
  coin: "M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18 M15 9c-.5-1.2-1.7-2-3-2c-1.7 0-3 1-3 2.5S10.3 12 12 12s3 1 3 2.5S13.7 17 12 17c-1.3 0-2.5-.8-3-2 M12 5v2 M12 17v2",
  eye: "M2 12s3.6-7 10-7s10 7 10 7s-3.6 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6",
} as const;

export const ICONS: Record<string, string> = { ...KIND_ICONS, ...DATA_ICONS, ...UI_ICONS };
export type KindIcon = keyof typeof KIND_ICONS;
export type IconName = keyof typeof KIND_ICONS | keyof typeof DATA_ICONS | keyof typeof UI_ICONS;

/** The extent of a path's end points (absolute and relative commands followed; curve control
 * points ignored): every icon must stay inside the 24-unit grid. */
export function iconBounds(d: string): { min: number; max: number } {
  const tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  let x = 0,
    y = 0,
    sx = 0,
    sy = 0,
    cmd = "M",
    min = Infinity,
    max = -Infinity;
  let i = 0;
  const see = () => {
    min = Math.min(min, x, y);
    max = Math.max(max, x, y);
  };
  while (i < tokens.length) {
    const tk = tokens[i]!;
    if (/[a-z]/i.test(tk)) {
      cmd = tk;
      i++;
      if (cmd.toLowerCase() === "z") {
        x = sx;
        y = sy;
      }
      continue;
    }
    const lc = cmd.toLowerCase(),
      rel = cmd === lc,
      n = ARGS[lc] ?? 2;
    const a = tokens.slice(i, i + n).map(Number);
    i += n;
    const ex = lc === "v" ? x : rel ? x + (lc === "h" ? a[0]! : a[n - 2]!) : lc === "h" ? a[0]! : a[n - 2]!;
    const ey = lc === "h" ? y : rel ? y + (lc === "v" ? a[0]! : a[n - 1]!) : lc === "v" ? a[0]! : a[n - 1]!;
    x = ex;
    y = ey;
    if (lc === "m") {
      sx = x;
      sy = y;
      cmd = rel ? "l" : "L";
    }
    see();
  }
  return { min, max };
}
