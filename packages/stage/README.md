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

## Develop

```sh
pnpm test        # Vitest
pnpm typecheck   # tsc, strict
pnpm demo        # the proposal samples rebuilt on the package
```

The apps vendor this package with `scripts/sync-stage.mjs <commit>`; `packages/stage/VERSION`
records the commit.

## License

MIT OR Apache-2.0, at your option. The icons are original drawings, under the same licence.
