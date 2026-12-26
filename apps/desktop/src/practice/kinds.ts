import type { TaskKind } from "@/bindings";

/** The kinds of task, in the order they are offered. */
export const TASK_KINDS: readonly TaskKind[] = ["fix", "weak", "finish", "check"];
