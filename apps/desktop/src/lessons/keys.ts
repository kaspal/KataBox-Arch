// Apart from the stage, so that a quiz does not bring the whole of it along when the app starts.
/** The key belongs to something else: a text, a list of choices, an open card. */
export function busyWith(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return true;
  const el = e.target;
  if (!(el instanceof HTMLElement)) return false;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.closest('[role="dialog"],[role="radiogroup"],[role="menu"],[role="slider"]')) return true;
  if (e.key === " " || e.key === "Enter") return el.closest("button,a,summary") !== null;
  return e.key.startsWith("Arrow") && el.closest('[role="group"],[role="tablist"]') !== null;
}
