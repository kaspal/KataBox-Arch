# ADR 0037: The living diagram

- **Status:** accepted (V1 of the 1.0 facelift, 2026-12-26)
- **Replaces:** the parts of ADR 0012 that draw designs with the SVG stage (Watch · Iso, thumbnails, player, tiles)
- **Relates to:** ADR 0004 (canvas), ADR 0038 (editing in two views)

## Context

Until 0.7.0 a design was drawn in four ways: index cards in the editor, an SVG stage in Watch · Iso, dots on a canvas for
packets, and small pictures of several kinds. The maintainer approved one look for the whole app: the same animated
picture of a system everywhere, in Iso and in 2D, showing what the simulator did.

## Decision

- **One engine, `apps/desktop/src/flow/`.** Strict TypeScript on Canvas 2D, no React, no store, no app imports. `FlowView`
  is the only bridge to React: size, theme, fonts, glyphs, and whether the picture may move.
- **Input is plain data:** parts, wires, zones, notes, tags, and a traffic source. `solve/diagram.ts` turns a design into it.
- **Themes, colours and contrast come from `@katabox/stage/canvas`,** so KataBox and Arch keep one palette. The stage is
  vendored and not changed here.
- **Two views, one camera.** Design positions are px. In Iso each axis has its own spread (designs are saved wide and flat),
  and the camera turns so that the longest direction runs from left to right. In 2D the camera is React Flow's viewport.
  Turning blends spread, angle and framing. Saved positions are only read.
- **Wires run along the floor** in straight lines with rounded corners. One router serves both views, the traffic, hit-testing
  and React Flow's hit areas. It never runs a wire through a part, and wires that leave one part share a trunk.
- **Traffic.** *Live:* each ball is a packet of a simulator frame, with its start and its travel time. Travel times are
  stretched to 0.4–1.5 s, or nothing could be seen; longer ones stay longer. The simulator traces the way out only, so the
  answer is drawn on the same wire after the request has arrived, unless it was dropped there. *Calm:* a few balls on the
  real wires in the real direction, with no numbers and no load.
- **Meaning never rests on colour.** Request: ball. Answer: ring. Failed: cross. Message: a flat capsule. Copy: square.
  Dead: grey, sunk, no light, "down". Overloaded: red, a pulse, "overloaded". In high contrast each state also has a line pattern.
- **Names** find the best free place beside their part. If none is free, the text gets a little smaller, the parts stand
  further apart, or (last) the name waits until its part is pointed at. `pnpm flow:check` lays out every shipped design.
- **Speed.** A part is drawn once per look and stamped from then on; floor, zones and wires are kept as one picture while
  nothing in them changes. At most 5 million device pixels; if drawing is slow the resolution goes down before frames do.
- **Who may move** (`flow/moving.ts`): one large scene; small pictures take turns or move while pointed at. Nothing moves off
  screen, in a hidden window or behind a dialog. The loop stops when nothing changes. Reduced motion shows stills.

## Stories (added with the lessons)

Lessons, practice and growing systems (ADR 0040) are drawn by the same engine. `lessons/scene.ts` turns each state of a scene
into a `Diagram`; `flow/story.ts` holds the traffic.

- **One scene, one camera.** All states of a scene share one frame, so a part that stays does not move when the state changes.
  Parts drop in, leave, or change into another look; it always starts from what is on screen.
- **Traffic by words.** A stream says where it goes, how fast, and whether it is answered, fails or waits in line. A trip is one
  traveller that stops at each part. They use the same marks as a run, so there is still one legend. No load is shown: a
  story has no measured numbers in its picture.
- **Moods** are the states a run has (overloaded, down) and three more: faint, new, and an empty place with a question mark.
- **One vocabulary.** What goes to or from a queue, over an open line, or to a person is a message; what goes between stores is a
  copy of data. An answer that a lesson paints red is a failure, so it is a cross. A colour that a lesson gives to a ball or a ring
  stands in the legend beside its shape. An arrow points the way things go, also when all of them come back along the wire.
- A red part without a callout says "overloaded" when requests wait in front of it, and "in trouble" when they do not.
- **Callouts**: at most three, never over a part or a name, with a short line to their part when they cannot stand next to it.
- **Another drawing on a part** (a phone, a letter, a lock) is a *variant* of its kind. These glyphs are a second list,
  `flow/glyphs.ts`; `solve/glyphs.ts` stays the source for the component kinds.
- **Wires follow the corners the scene gives.** Only designs use the router.

## Consequences

- The Content Security Policy is unchanged: pictures are canvases or `data:` images, never `blob:`.
- A canvas has no elements to read. Every picture has a text for screen readers, and where it can be used, real elements lie
  over it (ADR 0038) or a list stands beside it.
- **To move to `katabox-stage` later:** the solids and their light (`paint.ts` repeats part of the stage's `draw.ts`), the
  picture cache, glyph paths, and `moving.ts`. Kinds, routing, traffic and names are Arch's own.
- Seven shipped designs have two cards saved on the same spot. Pictures show the second one beside the first; the files are
  unchanged.
