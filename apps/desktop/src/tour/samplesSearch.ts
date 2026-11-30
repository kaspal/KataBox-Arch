// U5: the Samples page's filters in the route (kept apart from the lazily loaded page).

/** The learning paths the chips name, in the paths' order. */
export const SAMPLE_PATHS = ["foundations", "async-systems", "data-at-scale", "reliability", "real-time", "incident-response", "ai-systems", "data-engineering"] as const;
export type SamplePath = (typeof SAMPLE_PATHS)[number];

export type SamplesSearch = { path?: SamplePath; q?: string; unwatched?: 1 };

export function validSamplesSearch(s: Record<string, unknown>): SamplesSearch {
  return {
    ...(SAMPLE_PATHS.includes(s.path as SamplePath) ? { path: s.path as SamplePath } : {}),
    ...(typeof s.q === "string" && s.q.trim() ? { q: s.q.slice(0, 80) } : {}),
    ...(s.unwatched === 1 || s.unwatched === "1" || s.unwatched === true ? { unwatched: 1 as const } : {}),
  };
}
