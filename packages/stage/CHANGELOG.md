# Changelog

## [Unreleased]

### Added
- **The canvas stage**, a second entry `@katabox/stage/canvas` (`src/canvas/`), copied from
  `katabox-mobile` `5c1f2fb` (0.9.0): one Canvas 2D, one camera for Iso and 2D, interruptible
  moves, label placement and a layout check (`problemsOf`). This copy is the source from now on.
  The SVG core, runtime and React layer are unchanged. `pnpm size` reports it on its own.
- **Straight floor edges** for node-link scenes: `floorEdge` / `floorEdges` (any angle, optional
  arrowhead short of the target, a label at the middle, a family for the active edge) and
  `Scene.edge`, drawn first in the wires layer (under the bodies). Scenes without edges draw
  exactly as before.
- **`tile2`**: the `cell2` look at any width, height and radius (drop as a path, the face as the
  only rect; top or base shade, dashed, strong, faded), for Learn's cells, bars, frames and nodes.
- **React adapter** in `@katabox/stage/react`: `toReact` / `<VNodeView>` render a display list as
  React elements (React attribute names, optional paint in `style` for CSS transitions and
  `var(--token)` colours, extra children, keys), so apps can draw stage primitives inside their own
  keyed, animated SVG. Bundle 18.0 KB gzip (budget 60 KB).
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
