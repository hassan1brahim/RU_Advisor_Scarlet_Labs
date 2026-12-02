/**
 * Which campus a Rutgers offering unit belongs to, client side.
 *
 * Deliberately mirrors `server/src/common/offering-units.ts`, the same way
 * `campus.ts` mirrors `server/src/common/campus.ts` — the shared types package
 * is types-only and exports no runtime values. `offering-units.test.ts`
 * asserts the two copies agree.
 *
 * A course code is `unit:subject:number`. Subject codes are reused across
 * campuses (`198` is Computer Science in both New Brunswick and Newark), and
 * the system keys on `subject:number` with the unit discarded, so `21:198:335`
 * and `01:198:335` collapsed into one course. That let a Newark student's Data
 * Structures clear a New Brunswick prerequisite they had never taken.
 *
 * Measured on the live Fall 2026 catalog: 324 `subject:number` pairs exist
 * under more than one unit ACROSS campuses, while within one campus it is 11
 * of 4,415 (NB), 12 of 1,291 (NK) and 0 of 960 (CM) — and those few are
 * cross-listings of the same course. So campus, not raw unit, is the
 * granularity at which the distinction is real.
 */

import type { CampusCode } from "./campus"

const NB_UNITS = ["01", "03", "04", "05", "07", "08", "09", "10", "11",
  "13", "14", "15", "16", "17", "30", "31", "33", "34", "37", "38"]
const NWK_UNITS = ["20", "21", "23", "25", "27", "28", "29", "40", "41", "47",
  "48", "65", "66", "76"]
const CAM_UNITS = ["24", "50", "52", "53", "56", "57", "58"]

const UNIT_CAMPUS = new Map<string, CampusCode>([
  ...NB_UNITS.map((u) => [u, "NB"] as [string, CampusCode]),
  ...NWK_UNITS.map((u) => [u, "NWK"] as [string, CampusCode]),
  ...CAM_UNITS.map((u) => [u, "CAM"] as [string, CampusCode]),
])

/**
 * Units that legitimately teach on more than one campus, so the unit alone
 * cannot name a campus. Listed rather than merely omitted so "known to be
 * ambiguous" reads differently from "not in the data yet".
 */
export const MULTI_CAMPUS_UNITS: ReadonlySet<string> = new Set([
  "18", // Graduate School of Applied and Professional Psychology (CM, NB)
  "19", // School of Social Work (CM, NB, NK)
  "22", // Rutgers Business School - Newark/New Brunswick (Graduate) (NB, NK)
  "26", // The Graduate School - Newark (NB, NK)
  "75", // School of Public Health (NB, NK)
  "77", // School of Nursing - New Brunswick (UG) (NB, NK)
])

/**
 * The campus this offering unit belongs to, or `null` when the unit is
 * unknown, absent, or spans campuses.
 *
 * `null` means "no opinion" and must never be read as a mismatch: refusing to
 * match on an unknown unit would tell a student they have not met a
 * prerequisite they have met.
 */
export function campusForOfferingUnit(
  unit: string | null | undefined,
): CampusCode | null {
  const normalized = unit?.trim()
  if (!normalized) return null
  if (MULTI_CAMPUS_UNITS.has(normalized)) return null
  return UNIT_CAMPUS.get(normalized) ?? null
}
