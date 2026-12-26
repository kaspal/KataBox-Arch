// Who may move. One large scene at a time; small pictures take turns, or move while pointed at.
// Nothing moves off screen, in a hidden window, or behind a dialog.
type Mover = { el: HTMLElement; small: boolean; seen: boolean; hold: (on: boolean) => void };

const TURN_MS = 3600;
/** How many small pictures move at once; beside a large scene, one. */
const AT_ONCE = 3;
const all = new Set<Mover>();
let pointed: Mover | null = null;
let turn = 0;
let timer: ReturnType<typeof setInterval> | undefined;
let watching = false;

const behindDialog = (el: HTMLElement) => document.body.hasAttribute("data-scroll-locked") && !el.closest('[role="dialog"],[role="alertdialog"],[role="menu"]');

export function settle() {
  const hidden = typeof document === "undefined" || document.visibilityState === "hidden";
  const can = [...all].filter((m) => !hidden && m.seen && !behindDialog(m.el));
  const large = can.filter((m) => !m.small), small = can.filter((m) => m.small);
  // The last large scene to arrive is the one in front.
  const big = large[large.length - 1];
  const n = Math.min(big ? 1 : AT_ONCE, small.length), on = new Set(big ? [big] : []);
  if (pointed && small.includes(pointed)) on.add(pointed);
  else for (let i = 0; i < n; i++) on.add(small[(turn * n + i) % small.length]!);
  for (const m of all) m.hold(!on.has(m));
  if (small.length > n && !timer) timer = setInterval(next, TURN_MS);
  else if (small.length <= n && timer) {
    clearInterval(timer);
    timer = undefined;
  }
}
function next() {
  turn++;
  settle();
}
function watch() {
  if (watching || typeof document === "undefined") return;
  watching = true;
  document.addEventListener("visibilitychange", settle);
  new MutationObserver(settle).observe(document.body, { attributes: true, attributeFilter: ["data-scroll-locked"] });
}

/** Let a picture take part. Returns a function that takes it out again. */
export function addMover(el: HTMLElement, small: boolean, hold: (on: boolean) => void): () => void {
  watch();
  const m: Mover = { el, small, seen: true, hold };
  all.add(m);
  let io: IntersectionObserver | undefined;
  if (typeof IntersectionObserver !== "undefined") {
    m.seen = false;
    io = new IntersectionObserver((e) => {
      m.seen = e[e.length - 1]!.isIntersecting;
      settle();
    });
    io.observe(el);
  }
  // The whole card counts as "pointed at", and so does keyboard focus in it.
  const card = el.closest<HTMLElement>("[data-live]") ?? el;
  const on = () => {
    pointed = m;
    settle();
  };
  const off = () => {
    if (pointed === m) pointed = null;
    settle();
  };
  if (small) {
    card.addEventListener("pointerenter", on);
    card.addEventListener("pointerleave", off);
    card.addEventListener("focusin", on);
    card.addEventListener("focusout", off);
  }
  settle();
  return () => {
    io?.disconnect();
    all.delete(m);
    if (pointed === m) pointed = null;
    card.removeEventListener("pointerenter", on);
    card.removeEventListener("pointerleave", off);
    card.removeEventListener("focusin", on);
    card.removeEventListener("focusout", off);
    settle();
  };
}
