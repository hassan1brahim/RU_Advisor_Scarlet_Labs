/**
 * The public `@/lib/api` surface.
 *
 * `lib/api.ts` was 2,796 lines and 114 exported hooks, and it grew by 500
 * lines while #645 sat closed because it is the file every feature PR touches
 * (the audit filed it as a merge-conflict magnet). It is now one module per
 * tab domain, re-exported from here so **no import path outside this directory
 * changes** — which matters more than it looks: 29 frontend suites
 * `vi.mock("@/atlas/lib/api")` wholesale, so this barrel and its full export surface
 * are load-bearing, not cosmetic.
 *
 * `api.surface.test.ts` pins the exported names. A 599-test suite would not
 * notice a whole domain silently dropped from this file, exactly as #690 found
 * for the advisor tool registry.
 */

// `client` and `keys` are INTERNAL to this directory. Only `ApiError` was
// public before the split, and re-exporting the rest would quietly widen the
// API surface: `requestJson`, `QUERY_KEYS` and the session-cache helpers were
// all file-private in the 2,796-line original and must stay that way, or the
// next feature reaches around the hooks and calls the transport directly.
export { ApiError } from "./client"

export * from "./auth"
export * from "./social"
export * from "./advisor"
export * from "./catalog"
export * from "./admin"
export * from "./transcript"
export * from "./plan"
export * from "./monitor"
export * from "./live"
export * from "./calendars"
export * from "./graduation"
