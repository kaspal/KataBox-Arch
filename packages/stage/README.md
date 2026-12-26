# katabox-stage

The stage renderer shared by [KataBox](https://github.com/kaspal/katabox) and
[KataBox Arch](https://github.com/kaspal/KataBox-Arch): isometric and flat SVG scenes in one
visual language (hex prisms for services, cylinders for storage, slabs for queues, cubes for
caches), three themes (Paper, Ink, Blueprint), a deterministic step timeline and a pooled packet
layer.

```ts
import { Scene, SHAPES, PAPER, layersOf, mount } from "@katabox/stage";

const sc = new Scene(PAPER);
sc.floor({ x0: -4, x1: 4, y0: -3, y1: 3 });
sc.prism({ x: -2, y: 0, ring: SHAPES.hex(1), h: 1.1, fam: "blue", icon: "app", label: "API" });
sc.prism({ x: 2, y: 0, ring: SHAPES.cyl(0.9), h: 1.4, fam: "violet", icon: "sql", label: "DB" });
const path = sc.wire([-2, 0], [2, 0]); // screen points packets can ride
mount(svgElement, layersOf(sc.build()));
```

## The canvas stage

`@katabox/stage/canvas` is a second renderer, on one Canvas 2D: rounded solids with soft shadows,
one camera that swings between Iso and 2D, and moves that start from whatever is on screen. It
imports nothing from React or from the SVG core, and the SVG entries do not use it.

```ts
import { Stage } from "@katabox/stage/canvas";

const stage = new Stage(canvasElement, { theme: "paper", view: "iso" });
stage.setShot({ box: [-1, 3, -1, 1, 0, 1], flat: "top", yaw: 45, room: [0, 0, 0, 0], text: null });
stage.show({ pieces: { a: { x: 0, y: 0, t: "4" }, b: { x: 1.1, y: 0, t: "7", f: "orange" } } });
stage.setView("2d"); // the camera turns, also in the middle of a move
stage.destroy();
```

A pose names every piece with a stable id; `problemsOf` checks a finished pose for text that is
covered, cut or too small, without drawing it. Themes: Paper and Ink. The folder was copied from
`katabox-mobile` `5c1f2fb` and **this copy is the source from now on** (`src/canvas/UPSTREAM.md`).

## Develop

```sh
pnpm test        # Vitest
pnpm typecheck   # tsc, strict
pnpm size        # gzip size of the SVG entries and of the canvas entry
pnpm demo        # the proposal samples rebuilt on the package
```

The apps vendor this package with `scripts/sync-stage.mjs <commit>`; `packages/stage/VERSION`
records the commit.

## License

MIT OR Apache-2.0, at your option. The icons are original drawings, under the same licence.
