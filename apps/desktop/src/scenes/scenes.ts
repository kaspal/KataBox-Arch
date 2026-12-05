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

/** One region of a story chapter: a crowd, then tiers of kinds wired left to right. */
type Region = { crowd: number; tiers: readonly (readonly string[])[]; down?: boolean };

/**
 * Q3: each story chapter's art, an original scene of the link shortener at that stage of its
 * growth (the chapter's situation, never its answer: every scene shows only what the story's
 * brief already says). Decorative: the chapter's title and headline say the same in words.
 */
export const CHAPTER_ART: Record<string, readonly Region[]> = {
  launch: [{ crowd: 3, tiers: [["app"], ["sql"]] }],
  "first-press": [{ crowd: 9, tiers: [["app"], ["sql"]] }],
  "read-heavy": [{ crowd: 12, tiers: [["lb"], ["app", "app"], ["sql"]] }],
  "one-million": [{ crowd: 16, tiers: [["lb"], ["app", "app", "app"], ["sql"]] }],
  "two-regions": [
    { crowd: 8, tiers: [["lb"], ["app", "app"], ["sql"]] },
    { crowd: 8, tiers: [["lb"], ["app", "app"], ["sql"]], down: true },
  ],
  "eu-customers": [
    { crowd: 8, tiers: [["lb"], ["app", "app"], ["sql"]] },
    { crowd: 6, tiers: [["lb"], ["app"], ["sql"]] },
  ],
  "viral-week": [{ crowd: 24, tiers: [["lb"], ["app", "app", "app", "app"], ["sql"]] }],
  "hundred-million": [
    { crowd: 18, tiers: [["lb"], ["app", "app", "app", "app"], ["sql"]] },
    { crowd: 18, tiers: [["lb"], ["app", "app", "app", "app"], ["sql"]] },
  ],
};

export function chapterScene(id: string) {
  return ({ theme }: { theme: Theme }): SceneOut => {
    const sc = new Scene(theme);
    const regions = CHAPTER_ART[id] ?? CHAPTER_ART.launch!;
    const stepX = 3.4;
    const gapY = 2.4;
    const regionY = (r: number) => (regions.length === 1 ? 0 : (r - (regions.length - 1) / 2) * 7.5);
    const streams: Stream[] = [];
    const bodies: Parameters<Scene["prism"]>[0][] = [];
    regions.forEach((reg, r) => {
      const y0 = regionY(r);
      const lanes = Math.max(...reg.tiers.map((t) => t.length));
      const x0 = -(reg.tiers.length * stepX) / 2;
      sc.floor({ x0: x0 - 2.4, x1: x0 + reg.tiers.length * stepX + 1.6, y0: y0 - (lanes * gapY) / 2 - 1.4, y1: y0 + (lanes * gapY) / 2 + 1.4 });
      const crowd: Pt = [x0, y0];
      let prev: Pt[] = [crowd];
      reg.tiers.forEach((tier, i) => {
        const pts = tier.map((_, j) => [x0 + (i + 1) * stepX, y0 + (j - (tier.length - 1) / 2) * gapY] as Pt);
        for (const a of prev)
          for (const b of pts) {
            if (prev.length > 1 && pts.length > 1) continue; // many to many: skip the mesh, keep it readable
            const live = !reg.down;
            const path = sc.wire(a, b, { ra: a === crowd ? 1.6 : undefined, flow: live, col: live ? theme.pkt.req : null, dim: !live });
            if (live && i === 0) streams.push({ path, n: Math.min(5, 1 + Math.round(reg.crowd / 6)), col: theme.pkt.req, rate: 0.5 });
          }
        tier.forEach((k, j) => {
          const look = lookOf(k);
          const [x, y] = pts[j]!;
          bodies.push({ x, y, ring: ringFor(look, 0.8), h: look.h * 0.85, fam: look.family, icon: look.icon, iconSize: 0.5, down: reg.down, dim: reg.down });
        });
        prev = pts;
      });
      sc.crowd(crowd[0], crowd[1], reg.crowd);
    });
    if (regions.length > 1) {
      // The regions' databases copy to each other (dashed: idle when one is dark).
      const xs = regions.map((reg) => -(reg.tiers.length * stepX) / 2 + reg.tiers.length * stepX);
      sc.wire([xs[0]!, regionY(0) + 1.2], [xs[1]!, regionY(1) - 1.2], { dim: true });
    }
    for (const b of bodies) sc.prism(b);
    return { layers: layersOf(sc.build()), streams, alt: "" };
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
