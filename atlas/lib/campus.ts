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

export interface Campus {
  code: CampusCode
  label: string
  /** SIS / WebReg code — what a catalog query is keyed by. */
  sis: string
  /** Degree Navigator suffix, as it appears in `(…)` at the end of a name. */
  dn: string
  /** Only New Brunswick is split across sites students travel between. */
  multiSite: boolean
}

export const CAMPUSES: readonly Campus[] = [
  { code: "NB", label: "New Brunswick", sis: "NB", dn: "NB", multiSite: true },
  { code: "NWK", label: "Newark", sis: "NK", dn: "NK", multiSite: false },
  { code: "CAM", label: "Camden", sis: "CM", dn: "CA", multiSite: false },
]

export const DEFAULT_CAMPUS_CODE: CampusCode = "NB"

/**
 * Campus choices for a picker, keyed by the SIS code a catalog query uses.
 * One list, so a picker and the label shown beside it cannot disagree.
 */
export const SIS_CAMPUS_OPTIONS: { value: string; label: string }[] =
  CAMPUSES.map(({ sis, label }) => ({ value: sis, label }))

const BY_ANY_CODE = new Map<string, Campus>(
  CAMPUSES.flatMap((c) =>
    [c.code, c.sis, c.dn].map((alias) => [alias.toUpperCase(), c] as const),
  ),
)

/** Resolve any campus spelling. Unknown or missing input falls back to NB. */
export function resolveCampus(raw: string | null | undefined): Campus {
  const normalized = raw?.trim().toUpperCase()
  if (!normalized) return CAMPUSES[0]
  return BY_ANY_CODE.get(normalized) ?? CAMPUSES[0]
}

export function isKnownCampus(raw: string | null | undefined): boolean {
  const normalized = raw?.trim().toUpperCase()
  return !!normalized && BY_ANY_CODE.has(normalized)
}

export function campusLabelFor(raw: string | null | undefined): string {
  return resolveCampus(raw).label
}

export function campusCodeFor(raw: string | null | undefined): CampusCode {
  return resolveCampus(raw).code
}

/**
 * The code to use in any catalog query — `/courses`, `/courses/terms`,
 * monitors, the semester selection. Accepts a profile code, an SIS code or a
 * DN code, and returns the SIS code `courses.campus` is keyed by.
 */
export function sisCampusFor(raw: string | null | undefined): string {
  return resolveCampus(raw).sis
}

/**
 * Strip a Degree Navigator campus suffix in any spelling.
 * `"Major in American Studies (NK)"` → `"Major in American Studies"`.
 *
 * The previous inline regex matched only `(NB|NWK|CAM)`, so every Newark and
 * Camden degree kept a trailing `(NK)` / `(CA)` everywhere a program name was
 * displayed.
 */
/**
 * Location suffixes Degree Navigator writes in the same trailing `(…)` slot as
 * a campus code, but which are not campuses and so have no place in CAMPUSES.
 * They still have to come off a displayed program name.
 */
const NON_CAMPUS_LOCATION_SUFFIXES = ["Off-Campus"]

export function stripCampusSuffix(name: string): string {
  const aliases = [
    ...new Set(CAMPUSES.flatMap((c) => [c.code, c.sis, c.dn])),
    ...NON_CAMPUS_LOCATION_SUFFIXES,
  ]
  return name.replace(new RegExp(`\\s*\\((?:${aliases.join("|")})\\)\\s*$`, "i"), "").trim()
}

/** The campus a degree name names, or null when it carries no suffix. */
export function campusFromDegreeName(name: string | null | undefined): Campus | null {
  const match = /\(([A-Z]{2})\)\s*$/i.exec((name ?? "").trim())
  if (!match) return null
  return BY_ANY_CODE.get(match[1].toUpperCase()) ?? null
}
