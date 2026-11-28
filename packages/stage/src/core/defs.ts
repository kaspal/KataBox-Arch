// Shared <defs>: one top gradient per family and the contact shadow, ids suffixed per theme.

import { h, type VNode } from "./vnode";
import { FAMILIES, gradId, shadowId, type Theme } from "./theme";
import { mix } from "./color";

export function defs(t: Theme): VNode {
  const kids: VNode[] = FAMILIES.map((f) => {
    const [top, base] = t.fam[f];
    return h("linearGradient", { id: gradId(t, f), x1: 0, y1: 0, x2: 0, y2: 1 }, [
      h("stop", { offset: 0, "stop-color": top }),
      h("stop", { offset: 1, "stop-color": mix(top, base, 0.55) }),
    ]);
  });
  kids.push(
    h("radialGradient", { id: shadowId(t) }, [
      h("stop", { offset: 0, "stop-color": t.shadow }),
      h("stop", { offset: 1, "stop-color": "rgba(0,0,0,0)" }),
    ]),
  );
  return h("defs", {}, kids);
}
