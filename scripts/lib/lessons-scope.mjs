// What of KataBox Mobile's content has a place on the desktop (ADR 0040). The compiler of
// sync-lessons.mjs copies fields by name, so an unknown field of a lesson never comes along;
// here are the pictures and the runs that belong only to things Arch does not have.

/** The storms of a growing system ("Break it"): 4 times the traffic, or a part that stops. */
const STORM = /^(rush|dead)\d$/;

/** Whether a file of runs, or one run in it, comes over. */
export function runComesOver(file, name) {
  if (/^(break|follow)-/.test(file)) return false;
  return !(name && file.startsWith("blueprint-") && STORM.test(name));
}

/** A growing system's scene without the states that only its storms show. */
export function withoutStorms(scene, sizes) {
  const shown = new Set(sizes.map((z) => z.scene));
  const storms = new Set(sizes.flatMap((z) => (z.storm ? [z.storm.rush?.scene, z.storm.dead?.scene] : [])));
  return { ...scene, states: Object.fromEntries(Object.entries(scene.states).filter(([name]) => shown.has(name) || !storms.has(name))) };
}
