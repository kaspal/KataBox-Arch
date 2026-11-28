// D8: a self-sizing scene measures itself only once it is visible, and measures again until it
// gets a valid size. Hidden panels (tabs, collapsed sections, off-screen thumbnails) report
// zero sizes; fitting to those was the v2 mockup's bug.

export interface Size {
  width: number;
  height: number;
}

export interface FitDeps {
  /** Observe visibility (IntersectionObserver in browsers). */
  observe(el: Element, onVisible: (visible: boolean) => void): () => void;
  /** The next frame (requestAnimationFrame). */
  frame(fn: () => void): number;
  cancelFrame(id: number): void;
}

export function browserFitDeps(): FitDeps {
  return {
    observe(el, onVisible) {
      if (typeof IntersectionObserver === "undefined") {
        onVisible(true);
        return () => {};
      }
      const io = new IntersectionObserver((entries) => {
        for (const e of entries) onVisible(e.isIntersecting);
      });
      io.observe(el);
      return () => io.disconnect();
    },
    frame: (fn) => requestAnimationFrame(fn),
    cancelFrame: (id) => cancelAnimationFrame(id),
  };
}

export const validSize = (s: Size | null | undefined): s is Size =>
  !!s && Number.isFinite(s.width) && Number.isFinite(s.height) && s.width > 0 && s.height > 0;

export interface FitOpts {
  /** Give up after this many frames without a valid size (then try again on the next
   * visibility change). */
  maxTries?: number;
}

/**
 * Call `apply(size)` once a valid size is measured while the element is visible. Measures
 * again on every visibility change (the content may have changed while hidden). Returns a
 * disposer.
 */
export function fitWhenVisible(el: Element, measure: () => Size | null, apply: (s: Size) => void, deps: FitDeps = browserFitDeps(), opts: FitOpts = {}): () => void {
  const maxTries = opts.maxTries ?? 120;
  let raf: number | null = null;
  let visible = false;
  let disposed = false;
  const attempt = (tries: number) => {
    raf = null;
    if (disposed || !visible) return;
    const s = measure();
    if (validSize(s)) {
      apply(s);
      return;
    }
    if (tries < maxTries) raf = deps.frame(() => attempt(tries + 1));
  };
  const stop = deps.observe(el, (v) => {
    visible = v;
    if (raf != null) {
      deps.cancelFrame(raf);
      raf = null;
    }
    if (v) attempt(0);
  });
  return () => {
    disposed = true;
    if (raf != null) deps.cancelFrame(raf);
    stop();
  };
}

/** A viewBox that fits a box with padding. */
export function viewBoxFor(b: { x: number; y: number; width: number; height: number }, pad = 16): string {
  return `${round(b.x - pad)} ${round(b.y - pad)} ${round(b.width + 2 * pad)} ${round(b.height + 2 * pad)}`;
}

const round = (v: number) => Math.round(v * 10) / 10;
