// Reduced motion: the system preference, or an app setting that forces it. In reduced motion
// scenes show still frames (no packets moving, no flow dashes) and autoplay waits.

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The app may add a class on <html> (KataBox Arch: `.reduce-motion`). */
export function reducedMotion(root: Element | null = typeof document !== "undefined" ? document.documentElement : null, cls = "reduce-motion"): boolean {
  return prefersReducedMotion() || !!root?.classList.contains(cls);
}
