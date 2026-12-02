/**
 * The shortest query the catalog search will run, mirrored from the server's own
 * floor (`courses.service.ts` returns [] below this). Shared rather than
 * redeclared per-caller: this used to be 2 in the transcript gate, 2 in
 * `useCourseSearch`, and 3 on the server, so typing exactly 2 characters fired a
 * request that was guaranteed to come back empty and render as "No matches."
 *
 * Keep in sync with the server floor. Any UI that gates on it should build its
 * copy from the constant instead of hardcoding the number in prose.
 */
export const COURSE_SEARCH_MIN_LENGTH = 3

/** Catalog search debounce, shared by every search surface. Feeding a raw
 *  input value straight into a query fires one request per keystroke and each
 *  response rewrites the list underneath the cursor. */
export const COURSE_SEARCH_DEBOUNCE_MS = 300
