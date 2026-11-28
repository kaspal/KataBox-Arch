// A6: the stage across the app. Scene functions are pure: they read catalogue data, designs
// and progress, and return display lists (D7). <Stage> draws them, pauses them off screen,
// shows still frames in reduced motion and measures itself only once visible (D8).
import { SHAPES, Scene, UV, layersOf, loadColour, lookOf, ringFor, type Family, type Pt, type Stream, type Theme } from "@katabox/stage";

export type SceneOut = { layers: ReturnType<typeof layersOf>; streams?: Stream[]; alt: string };

/** One kind's shape, alone (a glyph): Guide cards, Problems rows, headers. */
export function kindGlyph(kind: string, alt = "") {
  return ({ theme }: { theme: Theme }): SceneOut => {
    const sc = new Scene(theme);
    const look = lookOf(kind);
    if (look.shape === "crowd") sc.crowd(0, 0, 6);
    else sc.prism({ x: 0, y: 0, ring: ringFor(look, 1), h: look.h, fam: look.family, icon: look.icon, iconSize: 0.6 });
    return { layers: layersOf(sc.build()), alt };
  };
}

/** A row of kinds side by side (a problem's key pieces). */
export function kindsGlyph(kinds: readonly string[], alt = "") {
  return ({ theme }: { theme: Theme }): SceneOut => {
    const sc = new Scene(theme);
    kinds.forEach((k, i) => {
      const look = lookOf(k);
      const [x, y] = UV(i * 3.2, 0);
      sc.prism({ x, y, ring: look.shape === "crowd" ? SHAPES.cube(1.2) : ringFor(look, 0.75), h: look.h * 0.7, fam: look.family, icon: look.icon, iconSize: 0.45, noShadow: true });
    });
    return { layers: layersOf(sc.build()), alt };
  };
}

/** A chain of kinds wired left to right on a floor (Start here, starters, answers). */
export function chainScene(kinds: readonly string[], alt: string, opts: { flow?: boolean; size?: number } = {}) {
  return ({ theme }: { theme: Theme }): SceneOut => {
    const sc = new Scene(theme);
    const n = kinds.length;
    const step = 4.2;
    const at = (i: number) => UV(-((n - 1) * step) / 2 + i * step, 0) as Pt;
    sc.floor({ x0: at(0)[0] - 2.5, x1: at(n - 1)[0] + 2.5, y0: at(n - 1)[1] - 2.5, y1: at(0)[1] + 2.5 });
    const streams: Stream[] = [];
    for (let i = 0; i + 1 < n; i++) {
      const path = sc.wire(at(i), at(i + 1), { flow: opts.flow, col: opts.flow ? theme.pkt.req : null });
      if (opts.flow) streams.push({ path, n: 3, col: theme.pkt.req, rate: 0.45 });
    }
    kinds.forEach((k, i) => {
      const look = lookOf(k);
      const [x, y] = at(i);
      if (look.shape === "crowd") sc.crowd(x, y, 8);
      else sc.prism({ x, y, ring: ringFor(look, opts.size ?? 0.9), h: look.h, fam: look.family, icon: look.icon });
    });
    return { layers: layersOf(sc.build()), streams, alt };
  };
}

/**
 * Home's hero (screen 9), a 9 s loop in three steps: traffic flows through a load balancer to
 * two web servers and a database; one server goes down and the other runs hot; autoscaling
 * adds a third and the load settles.
 */
export function heroScene(step: number, alts: readonly [string, string, string]) {
  return ({ theme }: { theme: Theme }): SceneOut => {
    const sc = new Scene(theme);
    sc.floor({ x0: -7, x1: 8, y0: -6, y1: 6 });
    const crowd: Pt = [-5, 2.5],
      lb: Pt = [-1.5, 1],
      db: Pt = [5.5, -2];
    const webs: Pt[] = step === 2 ? [[2, -2.5], [2.5, 0.5], [3, 3.5]] : [[2, -1.5], [2.5, 2]];
    sc.crowd(crowd[0], crowd[1], 12);
    const streams: Stream[] = [];
    const p1 = sc.wire(crowd, lb, { ra: 1.9, flow: true, col: theme.pkt.req });
    streams.push({ path: p1, n: 4, col: theme.pkt.req, rate: 0.5 });
    webs.forEach((w, i) => {
      const down = step === 1 && i === 1;
      const a = sc.wire(lb, w, { flow: !down, col: down ? theme.pkt.bad : theme.pkt.req });
      const b = sc.wire(w, db, { flow: !down, col: down ? null : theme.pkt.req });
      if (!down) {
        streams.push({ path: a, n: 3, col: theme.pkt.req, rate: 0.5 });
        streams.push({ path: b, n: 2, col: theme.pkt.res, rate: 0.5, off: 0.3 });
      } else streams.push({ path: a, n: 2, col: theme.pkt.bad, rate: 0.5, die: 0.6 });
    });
    sc.prism({ x: lb[0], y: lb[1], ring: SHAPES.hex(1), h: 0.8, fam: "orange", icon: "lb" });
    webs.forEach((w, i) => {
      const down = step === 1 && i === 1;
      const load = step === 0 ? 0.62 : step === 1 ? (down ? 0 : 0.96) : 0.48;
      sc.prism({
        x: w[0],
        y: w[1],
        ring: SHAPES.hex(1.1),
        h: 1.15,
        fam: "blue",
        icon: "app",
        fill: down ? null : load,
        badge: down ? null : `${Math.round(load * 100)}%`,
        badgeCol: down ? null : loadColour(theme, load),
        down,
      });
    });
    sc.prism({ x: db[0], y: db[1], ring: SHAPES.cyl(0.9), h: 1.4, fam: "violet", icon: "sql" });
    return { layers: layersOf(sc.build()), streams, alt: alts[step] ?? alts[0] };
  };
}

/** A track's platform (screen 11): a slab with a slot per problem; solved ones are blocks in
 * their difficulty's colour (easy green, medium yellow, hard orange). */
export function platformScene(problems: readonly { solved: boolean; difficulty: "easy" | "medium" | "hard" }[], alt: string) {
  return ({ theme }: { theme: Theme }): SceneOut => {
    const sc = new Scene(theme);
    const cols = Math.ceil(Math.sqrt(problems.length * 1.6));
    const rows = Math.ceil(problems.length / cols);
    const w = cols * 0.9 + 0.8,
      d = rows * 0.9 + 0.8;
    sc.prism({ x: 0, y: 0, ring: SHAPES.slab(w, d, 0.4), h: 0.35, fam: "sand", thin: true });
    const fam: Record<string, Family> = { easy: "green", medium: "yellow", hard: "orange" };
    problems.forEach((p, i) => {
      if (!p.solved) return;
      const c = i % cols,
        r = Math.floor(i / cols);
      sc.prism({ x: -w / 2 + 0.85 + c * 0.9, y: -d / 2 + 0.85 + r * 0.9, z: 0.35, ring: SHAPES.cube(0.72), h: 0.5, fam: fam[p.difficulty] ?? "blue", noShadow: true });
    });
    return { layers: layersOf(sc.build()), alt };
  };
}
