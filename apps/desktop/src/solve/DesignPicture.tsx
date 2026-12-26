// A design on a card: a small living picture that takes its turn to move (or moves while the card
// is pointed at). Decoration: the card's own words say what it is.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { Design } from "@/bindings";
import { FlowView } from "@/flow/FlowView";
import { diagramOf } from "@/solve/diagram";

const PAD = [16, 16, 14, 16] as const;

export function DesignPicture({ design, names = false, className, testId = "design-thumb" }: { design: Design; names?: boolean; className?: string; testId?: string }) {
  const { t } = useTranslation();
  const diagram = useMemo(() => ({ ...diagramOf(t, design), notes: [] }), [t, design]);
  return <FlowView diagram={diagram} small names={names} grid={false} kmax={40} pad={PAD} label="" className={className} testId={testId} />;
}
