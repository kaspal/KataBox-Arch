# ADR 0038: Editing in two views

- **Status:** accepted (V3 of the 1.0 facelift, 2026-12-26)
- **Amends:** ADR 0004 (the free-form canvas and edge routing), its look and its curved edges
- **Relates to:** ADR 0037 (the living diagram)

## Context

ADR 0004 gave the editor React Flow with index cards and curves. The new editor shows the living diagram, and a design can
be edited in Iso too. React Flow does a lot that must not be lost: selection, marquee, wiring, zones, notes, keyboard, minimap
and names for screen readers. It cannot draw in Iso.

## Decision

- **2D: React Flow is the hands, the diagram is the eyes.** Cards stay as see-through elements with the same 208 × 64 size,
  handles, focus order and accessible names. The diagram is one canvas under them and reads React Flow's viewport when it
  draws, so both move in the same frame. Connections keep a 14 px see-through path along the diagram's own route. Notes stay
  HTML, to write in; the diagram draws everything else.
- **Iso: our own pointer code on the diagram's floor** (`solve/canvas/IsoHands.tsx`): select, move, add by drag or click, wire two parts, delete,
  undo, zoom, pan, and the same keyboard actions. A list of real buttons, one per part, lies over the canvas in reading order for
  the keyboard and for screen readers.
- **Zone resizing, marquee and note editing stay in 2D.** The Iso view says so and offers the switch.
- **One store, one set of positions.** Both views write the same design px with the same 8 px snapping and the same undo steps.
  In Iso the spread between floor and px is fixed from the start of a drag, and stays after it until "Fit".
- **The way back,** if React Flow cannot be kept in step: draw the diagram on a canvas inside React Flow's viewport layer. It was not
  needed: the diagram reads the transform React Flow has put on the page at the start of its own frame.

## Consequences

- The curved edge (ADR 0004) is no longer drawn on screen. The vector SVG export keeps it (`solve/export/scene.ts`).
- Tests that checked a card's look check the same fact through its accessible text or the diagram's input.
