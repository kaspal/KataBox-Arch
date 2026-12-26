// The drawings on the parts of a system, one for every kind the simulator knows. Lines on a
// 24 by 24 field, drawn by us; a dot is a line of no length.
export const GLYPHS = {
  // Where requests come from
  phone: "M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3M11 18h2",
  browser: "M3 5h18v14H3zM3 9.5h18M6 7.2h.01M8.5 7.2h.01",
  device: "M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4",
  office: "M5 21V4h9v17M14 10h5v11M3 21h18M8 8h3M8 12h3M8 16h3",
  // Traffic
  split: "M4 12h6M10 12l8-6M10 12l8 6M10 12h9",
  door: "M5 20V5l14-2v18zM15 12h.01",
  signs: "M4 12h9M13 5h7v5h-7zM13 14h7v5h-7zM4 9v6",
  globe: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18",
  drop: "M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z",
  shield: "M12 3l8 3v5c0 5-3.5 8.5-8 10c-4.5-1.5-8-5-8-10V6zM8.5 12l2.5 2.5l4.5-5",
  sockets: "M4 8h13M13 4l4 4l-4 4M20 16H7M11 12l-4 4l4 4",
  badge: "M4 6h16v13H4zM9 3v5M15 3v5M8 13a2 2 0 1 0 4 0a2 2 0 1 0-4 0M15 12h2.5M15 15h2.5",
  plug: "M8 3v6M16 3v6M5 9h14v3a7 7 0 0 1-14 0zM12 19v3",
  // Work
  server: "M4 4.5h16v6.5H4zM4 13h16v6.5H4zM8 7.8h.01M8 16.2h.01",
  cells: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
  gear: "M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 3v4M12 17v4M3 12h4M17 12h4",
  brackets: "M8 4L3 12l5 8M16 4l5 8l-5 8",
  grow: "M4 5h10v5H4zM4 13h10v5H4zM19 8v8M15.5 12h7",
  chip: "M6 6h12v12H6zM10 10h4v4h-4zM9 2.5V6M15 2.5V6M9 18v3.5M15 18v3.5M2.5 9H6M2.5 15H6M18 9h3.5M18 15h3.5",
  stack: "M12 3l9 4.5l-9 4.5l-9-4.5zM3 12l9 4.5l9-4.5M3 16.5l9 4.5l9-4.5",
  film: "M3 6h12v12H3zM15 10.5l6-3.5v10l-6-3.5",
  // Data
  table: "M4 5h16v14H4zM4 9.7h16M4 14.3h16M10 5v14",
  key: "M3 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M11 12h10M17 12v4M21 12v3",
  bolt: "M13 3L5 13.5h6L10 21l8-10.5h-6z",
  box: "M3 8l9-5l9 5v9l-9 5l-9-5zM3 8l9 5l9-5M12 13v9",
  lens: "M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M15.5 15.5L21 21",
  votes: "M12 3v5M9.5 5.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M3 17.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M16 17.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M10.5 8L7 15.5M13.5 8L17 15.5M8 17.5h8",
  dots: "M5 6h.01M11 5h.01M17 9h.01M7 13h.01M13 14h.01M19 17h.01M9 19h.01",
  columns: "M4 20V10h4v10zM10 20V4h4v16zM16 20v-7h4v7z",
  waves: "M3 8c3-3 6-3 9 0s6 3 9 0M3 13c3-3 6-3 9 0s6 3 9 0M3 18c3-3 6-3 9 0s6 3 9 0",
  pulse: "M3 13h4l2.5-7l4.5 12l2.5-5H21",
  funnel: "M3 4h18l-7 8.5V20l-4-2v-5.5z",
  links: "M4 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0M16 5a2 2 0 1 0 4 0a2 2 0 1 0-4 0M10 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 6l8-.8M7 7.8l4 8.4M17 7l-4 9.2",
  // Messages
  line: "M3 8h4v8H3zM10 8h4v8h-4zM17 8h4v8h-4z",
  lanes: "M3 5h18v6H3zM3 13h18v6H3zM8 5v6M14 5v6M10 13v6M16 13v6",
  fan: "M5 12h.01M7 12l12-7M7 12h12M7 12l12 7",
  cross: "M4 5h16v14H4zM9 9l6 6M15 9l-6 6",
  clock: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7v5l4 2",
  windows: "M3 7h18M3 17h18M6 7v10M12 7v10M18 7v10M9 12h.01M15 12h.01",
  mast: "M12 11v10M8 21h8M12 9h.01M8.5 12.5a5 5 0 0 1 0-7M15.5 12.5a5 5 0 0 0 0-7M5.7 15.3a9 9 0 0 1 0-12.6M18.3 15.3a9 9 0 0 0 0-12.6",
  pipe: "M3 9h5v6H3zM16 9h5v6h-5zM8 12h8M11 9l3 3l-3 3",
  // Watching and steering
  gauge: "M4 17a8 8 0 1 1 16 0M12 17l4-6M4 17h16",
  notes: "M5 3h14v18H5zM8.5 8h7M8.5 12h7M8.5 16h4",
  spans: "M3 6h13M7 12h9M12 18h9",
  sliders: "M4 7h9M17 7h3M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M4 17h3M11 17h9M7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0",
  // An empty place, and small ones for outside services
  ask: "M8 9a4 4 0 1 1 5.6 3.7c-1.1.5-1.6 1.2-1.6 2.3M12 18.5h.01",
  mail: "M3 6h18v12H3zM3 7l9 7l9-7",
  card: "M3 6h18v12H3zM3 10h18M6 14.5h4",
  lock: "M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3M12 15v2",
} as const;
export type Glyph = keyof typeof GLYPHS;
