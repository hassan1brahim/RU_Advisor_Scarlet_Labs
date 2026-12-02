/**
 * Advisor quota, reduced to the only question anyone is asking of it: does a
 * real student ever get near the monthly cap?
 *
 * Measured in the browser rather than the server because `GET /advisor/quota`
 * already returns `used` / `limit` / `remaining` to render the counter. The
 * server has no PostHog client today, and adding one to answer a question the
 * existing response already answers would buy a new dependency and a new
 * failure mode for nothing.
 */
export type QuotaBand = "unlimited" | "healthy" | "low" | "exhausted"

/** Messages left at which the cap starts being a real constraint on a turn. */
const LOW_REMAINING = 2

export function quotaBand(quota: {
  limit: number | null
  remaining: number | null
}): QuotaBand {
  // Allowlisted accounts report null limits — never a constraint, never a
  // referral prompt, and they would otherwise read as permanently "healthy".
  if (quota.limit === null || quota.remaining === null) return "unlimited"
  if (quota.remaining <= 0) return "exhausted"
  if (quota.remaining <= LOW_REMAINING) return "low"
  return "healthy"
}

/**
 * Bands worth an event. `healthy` and `unlimited` are the resting state of
 * essentially every account, and the quota query refetches on a 30s stale time,
 * so reporting them would bury the two bands the question is about.
 */
const REPORTABLE: ReadonlySet<QuotaBand> = new Set<QuotaBand>(["low", "exhausted"])

/**
 * Bands already reported in this page session.
 *
 * Module-level, matching the failure-window bookkeeping in `analytics.ts`: a
 * reload legitimately starts a new session, and a user who crosses into `low`
 * and then back out after a reset should be counted again.
 */
const reported = new Set<QuotaBand>()

/** Test seam — the dedupe is module state, so it has to be resettable. */
export function resetQuotaReporting(): void {
  reported.clear()
}

/**
 * True the first time this page session sees a band worth reporting.
 * Returns false for healthy/unlimited bands and for any repeat.
 */
export function shouldReportQuotaBand(band: QuotaBand): boolean {
  if (!REPORTABLE.has(band)) return false
  if (reported.has(band)) return false
  reported.add(band)
  return true
}
