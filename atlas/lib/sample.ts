/**
 * Signed-out visitors browse a shared, read-only sample student. Every API
 * request names the one they picked (CS by default); the server ignores it
 * whenever there's a real session. See server auth/public-sample.registry.ts.
 */

const SAMPLE_HEADER = "X-Atlas-Sample"
export const SAMPLE_READ_ONLY = "SAMPLE_READ_ONLY"
/** Fired when the server refuses a write because the visitor is on a sample. */
const SAMPLE_BLOCKED_EVENT = "atlas:sample-blocked"

const SAMPLES = [
  { id: "cs", name: "Jordan", label: "CS junior" },
  { id: "econ", name: "Riley", label: "Economics junior" },
  { id: "bio", name: "Sam", label: "Biology junior" },
  { id: "psych", name: "Avery", label: "Psychology junior" },
] as const

type SampleId = (typeof SAMPLES)[number]["id"]

const STORAGE_KEY = "atlas.sample"
const DEFAULT_SAMPLE: SampleId = "cs"

function chosenSample(): SampleId {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (SAMPLES.some((s) => s.id === saved)) return saved as SampleId
  } catch {
    // Storage blocked: fall back to the default sample.
  }
  return DEFAULT_SAMPLE
}

/** Merge the sample header into a request's headers (browser only). */
export function withSampleHeader(headers?: HeadersInit): HeadersInit | undefined {
  if (typeof window === "undefined") return headers
  const merged = new Headers(headers)
  if (!merged.has(SAMPLE_HEADER)) merged.set(SAMPLE_HEADER, chosenSample())
  return merged
}

/** Tell the app a write was refused because this is a sample. */
export function announceSampleBlocked(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SAMPLE_BLOCKED_EVENT))
}
