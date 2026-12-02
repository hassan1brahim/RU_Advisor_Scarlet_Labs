/**
 * Rutgers campuses and the code systems that name them, client side.
 *
 * This deliberately mirrors `server/src/common/campus.ts`. The shared
 * `@/atlas/types-pkg` package is types-only — it exports no runtime
 * values — and making it carry code would change how the server build
 * resolves it, so the table is repeated here instead. `campus.test.ts`
 * asserts the two copies agree, the same way `offline-routes.ts` and `sw.js`
 * are kept in lockstep.
 *
 * Three spellings exist for the same three campuses:
 *   profile / picker   NB   NWK  CAM
 *   SIS + WebReg       NB   NK   CM
 *   Degree Navigator   NB   NK   CA
 */

export type CampusCode = "NB" | "NWK" | "CAM"

interface Campus {
  code: CampusCode
  label: string
  /** SIS / WebReg code — what a catalog query is keyed by. */
  sis: string
  /** Degree Navigator suffix, as it appears in `(…)` at the end of a name. */
  dn: string
  /** Only New Brunswick is split across sites students travel between. */
  multiSite: boolean
}

const CAMPUSES: readonly Campus[] = [
  { code: "NB", label: "New Brunswick", sis: "NB", dn: "NB", multiSite: true },
  { code: "NWK", label: "Newark", sis: "NK", dn: "NK", multiSite: false },
  { code: "CAM", label: "Camden", sis: "CM", dn: "CA", multiSite: false },
]
const BY_ANY_CODE = new Map<string, Campus>(
  CAMPUSES.flatMap((c) =>
    [c.code, c.sis, c.dn].map((alias) => [alias.toUpperCase(), c] as const),
  ),
)

/** Resolve any campus spelling. Unknown or missing input falls back to NB. */
function resolveCampus(raw: string | null | undefined): Campus {
  const normalized = raw?.trim().toUpperCase()
  if (!normalized) return CAMPUSES[0]
  return BY_ANY_CODE.get(normalized) ?? CAMPUSES[0]
}

/**
 * The code to use in any catalog query — `/courses`, `/courses/terms`,
 * monitors, the semester selection. Accepts a profile code, an SIS code or a
 * DN code, and returns the SIS code `courses.campus` is keyed by.
 */
export function sisCampusFor(raw: string | null | undefined): string {
  return resolveCampus(raw).sis
}
