# The stage visual language

KataBox and KataBox Arch share one visual language, the *stage*: systems drawn as solid shapes on a floor, flat app
chrome around them, and three themes. This page is the rulebook. Decision records:
[ADR 0012](../adr/0012-stage-visual-language.md) (the language) and [ADR 0037](../adr/0037-the-living-diagram.md) (the
living diagram that draws every system in KataBox Arch).

## Themes

| Theme | Kind | Use |
| --- | --- | --- |
| **Paper** | light | the default |
| **Ink** | dark | the default dark theme (system dark → Ink) |
| **Blueprint** | dark | optional |

Every colour is a token in `apps/desktop/src/styles/tokens.css` (`:root` = Paper, `[data-theme="ink"]`,
`[data-theme="blueprint"]`); the two dark themes also set `.dark`. High contrast (`.hc`) layers on top of any theme.
Components never hard-code a colour.

## Type

- **Inter** for headings and text.
- **JetBrains Mono** for numbers, code and the brand.

Both are bundled (Latin and Latin Extended subsets); the CSP allows no network fonts.

## Shape grammar

| Shape | Means | Kinds (Arch) |
| --- | --- | --- |
| Hex prism | a service: it computes | app, microservice, worker, gateway, load balancer, model inference… |
| Cylinder | storage: it keeps data | SQL, NoSQL, search, vector, warehouse, time-series, graph |
| Rounded slab | a queue or stream: it holds messages in order | queue, stream, pub/sub, DLQ, MQTT, lakehouse table |
| Rounded cube | a cache or an ops box | cache, scheduler, connector, metrics, logs, tracing, config |
| Crowd | traffic | clients |

The mapping lives once, in the stage package's catalogue (`KIND_LOOK`); scenes read it and never decide it.

## Colour roles

| Family | Role |
| --- | --- |
| orange | edge (clients' first hops: DNS, CDN, WAF, LB, gateway) |
| blue | compute |
| violet | data |
| yellow | cache and work |
| green | messaging |
| sand | ops and neutral |
| red | status only |

Each family has a **top**, **base** and **side** shade (`--fam-<f>-top|base|side`) for fills, and a **mark** shade
(`--fam-<f>-mark`) for glyphs and other small graphics, which is at least 3:1 against the page and panels. Fills are
always outlined in ink (`--ol`, at least 3:1), so a shape never depends on its fill to be seen.

**Status colours** (ok green, warn amber, bad red) always come with an icon or a word: "✕ down", "hot", "93%",
"PASS". Never colour alone.

## What travels

| Shape | Colour | Means |
| --- | --- | --- |
| Ball | orange | a request |
| Ring | blue | its answer |
| Ball with a cross | red | a request that failed |
| Flat capsule | green | a message: nobody waits for it |
| Square | violet | a copy of data |

The shape alone tells them apart. `flow/Legend.tsx` names the ones a design has; every large picture shows it. Balls run in the
direction of the call and rings run back on the same wire; behind a failing part the share of requests that fail comes back as crosses instead of rings. With a run, each ball is a request of the simulator. Without one, a few
balls show the way and nothing else: no load, no numbers.

## States of a part

- **Copies** stand behind or on top of each other: up to four are drawn, from five on a number says it.
- **Load** is a bar with a percentage under the name; green, amber when it gets busy, red from 85%.
- **Overloaded:** red, a slow pulse and the word "overloaded".
- **Down:** grey, sunk, no light, and the word "down". Nothing leaves it.
- **Work that waits** stands in line on its queue.
- **Names** sit beside or under their part, never over another part or a wire.

## Panels, wells and buttons

- **Solid** is for the diagram only: its parts have light, depth and a shadow (ADR 0037).
- **Panels** (`panel`) are rounded boxes with a soft shadow and no line; a box inside a panel is a `well`. High contrast gives
  both a line (`--card-line`).
- **Buttons** have a quiet fill (`--control`). The one main action of an area has the accent fill.
- Pages use the full width beside a slim rail of icons with words.

## Motion budget

- Drawing takes under 8 ms in 95% of frames, on the largest shipped design, up to 3440 × 1440.
- At most one large scene moves. Small pictures take turns, or move while pointed at.
- No blur filters. Turning between Iso and 2D takes under a second.
- **Reduced motion** (the system setting or the app's): every scene shows still frames; autoplay waits for the
  reader.
- Nothing moves off screen, in a hidden window or behind a dialog.

## Do and don't

- **Do** label every status colour; **don't** rely on red/green alone.
- **Do** draw a part or a system with `flow/` everywhere (Guide, Problems, canvas, replays, exports);
  **don't** invent a drawing per screen.
- **Do** use JetBrains Mono for numbers (p95s, costs) so columns line up; **don't** use it for paragraphs.
- **Do** keep one main button per area; **don't** fill every button with the accent.
