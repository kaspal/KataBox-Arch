# Changelog

## [Unreleased]

### Added
- The runtime (A3): a deterministic step timeline (exact seek, `t` from the step start, still
  frames and no autoplay in reduced motion), a packet field sampled by length with one pooled
  backend API for SVG and canvas, sync channels (code line, counters, metric chips, logs, trace
  waterfall, sequence diagram), D8 fitting (measure when visible, retry until valid), SVG and PNG
  export, and the React layer (`<Stage>`, `useStage`) with text alternatives and off-screen pause.
  `pnpm size` checks the 60 KB gzip budget (15.9 KB today).
- The core (A2): display lists (`h`, `toSvgString`, `toDom`, `mount`), projections `P`, `UV`, `S2`
  (2D and Iso agree on screen position), outlines (hex, cylinder, slab, cube, convex polygons,
  corner rounding), prisms (lit sides, gradient top, inner highlight, silhouette, contact shadow,
  load bar, badge, down mark, dim), top-face icons and text, floors, grid-routed and 2D wires,
  depth order, a scene builder with a geometry cache, flat cards/cells/nodes, three themes with
  per-theme gradient ids, and the kind catalogue.
- 65 original icons: the 42 KataBox Arch component kinds, data structures and UI.
- Demo page: samples A, B and E's Watch view in Paper, Ink and Blueprint.
