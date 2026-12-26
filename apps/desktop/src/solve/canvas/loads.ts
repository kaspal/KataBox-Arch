// The loads the editor shows: a run's own numbers while there are any, else what the quiet check
// measured on normal traffic, else nothing.
import { useQuiet } from "@/solve/quiet/quietStore";
import { useTelemetry, type NodeHealth } from "@/solve/run/telemetry";

export function useLoads(): Record<string, NodeHealth> | null {
  const run = useTelemetry((s) => s.byId), quiet = useQuiet((s) => s.loads);
  for (const _ in run) return run;
  return quiet;
}
export function useLoadOf(id: string): NodeHealth | undefined {
  const run = useTelemetry((s) => s.byId[id]), any = useTelemetry((s) => Object.keys(s.byId).length > 0);
  const quiet = useQuiet((s) => s.loads?.[id]);
  return any ? run : quiet;
}
