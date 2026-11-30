// U6: the problems' topic tags, grouped under eight families for the Topics picker. A grouping
// for display only (the tags themselves live in the content); a test checks that every built-in
// tag has a family. A tag no family knows (a pack's) is listed under "Other".

export const TAG_FAMILIES = ["scale", "data", "async", "reliability", "realtime", "latency", "cost", "security"] as const;
export type TagFamily = (typeof TAG_FAMILIES)[number] | "other";

const FAMILY_TAGS: Record<(typeof TAG_FAMILIES)[number], string[]> = {
  scale: [
    "capacity", "spikes", "self-hosted-llm", "partitioning", "sharding", "hot-keys", "key-skew", "salting", "skew", "autoscaling", "workers", "read-heavy",
    "write-heavy", "fan-out", "headroom", "bursts", "throughput", "workload-isolation", "noisy-neighbour", "multi-tenancy",
    "stateless", "connections", "connection-pooling", "concurrency", "gateway", "api", "cardinality", "catch-up", "gpu", "isolation",
  ],
  data: [
    "replication", "quorum", "split-brain", "schemas", "data-contracts", "object-storage", "search", "vector-search", "time-series", "nosql", "sql", "databases", "data-warehouse",
    "warehouse", "lakehouse", "cdc", "etl", "spark", "compaction", "small-files", "dedup", "freshness", "staleness",
    "read-replicas", "read-only-data", "graphs", "feature-store", "embeddings", "rag", "aggregation", "dashboards", "backfill",
    "reprocessing", "state", "ttl", "batch", "durability",
  ],
  async: [
    "queues", "async", "dlq", "scheduler", "pub-sub", "priority", "batching", "batch-api", "batch-inference", "backlog",
    "buffering", "idempotency", "idempotence", "exactly-once", "leases", "races", "checkpoints", "completion-time", "deadlines",
    "agents",
  ],
  reliability: [
    "failover", "retries", "timeouts", "redundancy", "graceful-degradation", "fallback", "circuit-breakers", "circuit-breaker", "bulkheads", "deploys",
    "availability", "dns", "observability", "regions", "multi-region", "external-providers",
  ],
  realtime: [
    "streams", "stream-processing", "streaming", "websockets", "live-video", "mqtt", "iot", "reconnect-storms", "windows",
    "late-data", "kappa", "anomaly-detection", "recommendations",
  ],
  latency: [
    "caching", "cdn", "latency", "tail-latency", "p99", "latency-budget", "in-memory", "static", "answer-cache", "semantic-cache",
    "stale-while-revalidate", "ml-inference", "llm",
  ],
  cost: ["cost", "token-cost", "spot", "self-hosting", "model-routing", "ai"],
  security: ["rate-limits", "rate-limiting", "abuse", "privacy", "data-residency"],
};

const BY_TAG = new Map<string, TagFamily>(TAG_FAMILIES.flatMap((f) => FAMILY_TAGS[f].map((tag) => [tag, f] as const)));

export function familyOf(tag: string): TagFamily {
  return BY_TAG.get(tag) ?? "other";
}

/** The tags grouped by family, families in order, tags sorted; empty families left out. */
export function groupTags(tags: Iterable<string>): { family: TagFamily; tags: string[] }[] {
  const by = new Map<TagFamily, string[]>();
  for (const tag of new Set(tags)) by.set(familyOf(tag), [...(by.get(familyOf(tag)) ?? []), tag]);
  return [...TAG_FAMILIES, "other" as const].filter((f) => by.has(f)).map((family) => ({ family, tags: by.get(family)!.sort() }));
}

/** `?tags=a,b`: known-looking slugs only, at most 20. */
export function parseTags(v: unknown): string[] {
  if (typeof v !== "string") return [];
  return [...new Set(v.split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,40}$/.test(s)))].slice(0, 20);
}
