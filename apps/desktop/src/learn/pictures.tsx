// The picture of something to do next: the design it is about, or the part it explains.
import { useMemo } from "react";
import type { ComponentKind, Design, PathItem, PathView } from "@/bindings";
import { PartPicture } from "@/flow/PartPicture";
import { useConcept, usePatterns, useProblemPreview, useProblems, useSamples } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { DesignPicture } from "@/solve/DesignPicture";

function Parts({ kinds, className, testId }: { kinds: readonly string[]; className?: string; testId?: string }) {
  return (
    <span aria-hidden className={cn("flex items-center justify-center gap-2 bg-canvas", className)} data-testid={testId}>
      {kinds.slice(0, 3).map((k) => (
        <PartPicture key={k} kind={k} w={112} h={92} />
      ))}
    </span>
  );
}

/** A problem: your own design of it, else its obvious first one, else the parts it is about. A
 * twist that is not open yet shows the problem it changes. */
export function ProblemPicture({ id, className, testId }: { id: string; className?: string; testId?: string }) {
  const base = id.split("~")[0]!, preview = useProblemPreview(id), first = useProblemPreview(base !== id && preview.isError ? base : null), problems = useProblems().data;
  const design = preview.data?.design ?? first.data?.design;
  if (design) return <DesignPicture design={design} className={cn("bg-canvas", className)} testId={testId} />;
  return <Parts kinds={problems?.find((p) => p.id === base)?.pieces ?? []} className={className} testId={testId} />;
}

/** A part in the small design its Guide page shows, or alone without one. */
function PartAtWork({ kind, className, testId }: { kind: ComponentKind; className?: string; testId?: string }) {
  const concept = useConcept(kind).data;
  const design = concept?.def.steps.map((s) => concept.snapshots[s.snapshot]).find((d) => d?.nodes.some((n) => n.kind === kind));
  if (design) return <DesignPicture design={design} names className={cn("bg-canvas", className)} testId={testId} />;
  return <Parts kinds={[kind]} className={className} testId={testId} />;
}

export function ItemPicture({ item, className, testId }: { item: PathItem; className?: string; testId?: string }) {
  const samples = useSamples().data, patterns = usePatterns().data;
  const [what, id] = item.kind === "quiz" ? (item.target.split(":") as [string, string]) : [item.kind, item.target];
  if (what === "problem") return <ProblemPicture id={id} className={className} testId={testId} />;
  if (what === "flaw" || what === "replay") return <ProblemPicture id={`${what === "flaw" ? "flaw" : "outage"}--${id}`} className={className} testId={testId} />;
  const design = what === "sample" ? samples?.find((s) => s.id === id)?.preview : what === "pattern" ? patterns?.find((p) => p.id === id)?.template : undefined;
  if (what === "guide" || what === "concept") return <PartAtWork kind={id as ComponentKind} className={className} testId={testId} />;
  if (design) return <DesignPicture design={design} className={cn("bg-canvas", className)} testId={testId} />;
  return <Parts kinds={["client", "app", "sql"]} className={className} testId={testId} />;
}

/** One design for each path, from what is on it: a lesson or a pattern no other path shows. */
export function usePathDesigns(paths: readonly PathView[] | undefined): Map<string, Design> {
  const samples = useSamples().data, patterns = usePatterns().data;
  return useMemo(() => {
    const out = new Map<string, Design>(), used = new Set<string>();
    for (const p of paths ?? []) {
      const found = p.items.flatMap((i): { key: string; design: Design }[] => {
        const design = i.kind === "sample" ? samples?.find((s) => s.id === i.target)?.preview : i.kind === "pattern" ? patterns?.find((x) => x.id === i.target)?.template : undefined;
        return design ? [{ key: `${i.kind}:${i.target}`, design }] : [];
      });
      const one = found.find((x) => !used.has(x.key)) ?? found[0];
      if (!one) continue;
      used.add(one.key);
      out.set(p.id, one.design);
    }
    return out;
  }, [paths, samples, patterns]);
}
