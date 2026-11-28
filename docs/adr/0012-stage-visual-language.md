# ADR 0012: Stage visual language

- **Status:** accepted (maintainer, 2026-11-25; recorded 2026-11-28)
- **Relates to:** ADR 0001 (stack and KataBox alignment), ADR 0004 (canvas)

## Context

Arch's first look ("paper desk": Geist, Cormorant Garamond headings, Kalam notes, a light and a dark theme) was
built screen by screen. KataBox needs visualisations too, and both apps should read as one family. The planning chat
and the maintainer approved a shared visual language, the *stage*, with screen mockups and a Stage proposal
and decisions D1–D9 in the stage plan.

## Decision

1. **Three themes (D1):** Paper (light, default), Ink (dark, the default dark theme; system dark → Ink), Blueprint
   (dark, optional). Values from the approved mockups. The setting stores `paper`, `ink`, `blueprint` or `system`; the old
   `light` / `dark` values read as `paper` / `ink`.
2. **Type (D2):** Inter for text, JetBrains Mono for headings, numbers and code (`@fontsource-variable/*` 5.3.0, the
   versions KataBox pins). Geist, Geist Mono, Cormorant Garamond and Kalam are removed.
3. **Shape grammar and colour roles (D3):** hex prism = service, cylinder = storage, rounded slab = queue/stream,
   rounded cube = cache/ops, crowd = traffic; edge orange, compute blue, data violet, cache/work yellow, messaging
   green, ops/neutral sand; red and amber only for status, always with an icon or a word.
4. **Rendering (D4):** SVG shapes built once per step; packets in one pooled layer (the editor keeps its canvas
   `PacketLayer`); no blur filters; gradient ids suffixed per theme.
5. **Editor (D5):** React Flow stays; only node and edge components change. Edit · 2D and Watch · Iso are two views of
   one design.
6. **Shared code (D6):** `github.com/kaspal/katabox-stage`, vendored into `packages/stage` by `scripts/sync-stage.mjs`
   with the commit in `packages/stage/VERSION`.
7. **Scenes are read-only (D7):** they read frames, designs and catalogue data; they never change simulation,
   judging or content.
8. **Self-sizing (D8):** measure only when visible; measure again until the size is valid.
9. **Contrast:** text ≥ 4.5:1 on every surface in all three themes (7:1 in high contrast); outlines, focus rings,
   edges, zone frames, packet colours and each family's *mark* shade ≥ 3:1 on the page and panels. Family fills are
   decorative inside an ink outline, so they keep the reference's pastel (Paper) and deep (Blueprint) shades.

## Consequences

- One rulebook (`docs/design/stage-language.md`) for both apps; components use tokens, never literal colours.
- The contrast test covers Paper, Ink and Blueprint plus the two high-contrast blocks.
- The stage package is a second repo to review and vendor; a sync check keeps `VERSION` honest.
- Screens change in milestones A1 (tokens, type), A4 (chrome), A5 (canvas) and A6 (scenes); simulation and judging
  are untouched (G2 verdict snapshot).
