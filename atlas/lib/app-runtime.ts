export const APP_RUNTIME_VERSION = "3"
/** Immutable identity of the deployed frontend build (normally its Git SHA). */
export const APP_RELEASE = process.env.NEXT_PUBLIC_APP_RELEASE || "local"
/**
 * Versions the persisted React Query cache on its own, not via
 * APP_RUNTIME_VERSION: bumping that constant also resets install-prompt
 * dismissals, so tying them together makes a cache purge re-nag every user.
 *
 * Bump this whenever any persisted query's response shape changes. A persisted
 * entry outlives the build that wrote it (7-day maxAge), so a shape change
 * without a bump hands the new code data in the old shape. That is not
 * hypothetical: GET /courses grew its { courses, truncated } wrapper without a
 * bump, and entries persisted by the pre-unwrap build crashed the app for a
 * week whenever a repeat search restored one.
 */
// Bumped to rq-6 (2026-07-21): the graduation audit changed shape. Its headline
// counts now mean DN's top-level requirements rather than nested sets, each set
// carries pool provenance, and requirements carry an evaluated `tree`. A
// persisted rq-5 audit would render the old counts as if they were the new ones.
// Bumped to rq-7 (2026-08-09): #697 and #698 grew the completed-course shape
// (section, pr_flag, provenance, assumption_expires_at) across GET
// /completed-courses and the admin user detail. Not bumping is what turns those
// additions into a crash: an rq-6 entry restores rows with no `provenance`, and
// the admin dashboard reads it unguarded. Skipping admin queries at dehydrate
// time only stops NEW writes -- entries already in a device's IndexedDB keep
// restoring until the buster changes.
// Bumped to rq-8 (2026-10-19): Spring 2027 published after devices had cached
// a /terms list without it (12h stale time), so the term picker hid it.
// Bumped to rq-9 (2026-10-19): rq-8 re-persisted a stale /terms the browser served from its HTTP cache.
// Bumped to rq-10 (2026-11-10): cached course lists still carried SIRS scores after SIRS was withheld.
export const QUERY_CACHE_BUSTER = "rq-10"
export const INSTALL_PROMPT_DISMISS_KEY = `atlasru_install_prompt_dismissed_v${APP_RUNTIME_VERSION}`
export const OFFLINE_ERROR_MESSAGE = "You're offline. Reconnect and try again."
/**
 * The device has a connection but the request never reached the API. Kept
 * distinct from OFFLINE_ERROR_MESSAGE because a failed fetch throws a TypeError
 * for several reasons — server down, CORS, DNS, a route that isn't deployed yet
 * — and reporting all of them as "you're offline" sends people to check their
 * wifi over a server-side problem.
 */
export const UNREACHABLE_ERROR_MESSAGE =
  "Couldn't reach AtlasRU. The server may be down or still deploying — try again in a moment."
