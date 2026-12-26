# The stage visual language

KataBox and KataBox Arch share one visual language, the *stage*: systems drawn as solid shapes on a floor, flat app
chrome around them, and three themes. This page is the rulebook; the approved screen mockups are the
picture. Decision record: [ADR 0012](../adr/0012-stage-visual-language.md).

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

## Panels, wells and buttons

- **Solid** is for the diagram only: its parts have light, depth and a shadow (ADR 0037).
- **Panels** (`panel`) are rounded boxes with a soft shadow and no line; a box inside a panel is a `well`. High contrast gives
  both a line (`--card-line`).
- **Buttons** have a quiet fill (`--control`). The one main action of an area has the accent fill.
- Pages use the full width beside a slim rail of icons with words.

## Motion budget

- Packets: one pooled layer per stage; at most ~2,000 on screen at 60 fps.
- A step change rebuilds only the shapes that changed (geometry cached per spec and theme), under 16 ms.
- No blur filters. Flow dashes on wires are CSS and stop in reduced motion.
- **Reduced motion** (the system setting or the app's): every scene shows still frames; autoplay waits for the
  reader.
- Off-screen scenes pause. A self-sizing scene measures itself only once visible, and again until it gets a valid
  size.

## Do and don't

- **Do** label every status colour; **don't** rely on red/green alone.
- **Do** draw a component kind with its catalogue shape everywhere (Guide, Problems glyphs, canvas, replays);
  **don't** invent a shape per screen.
- **Do** use JetBrains Mono for numbers (p95s, costs) so columns line up; **don't** use it for paragraphs.
- **Do** keep one main button per area; **don't** fill every button with the accent.
