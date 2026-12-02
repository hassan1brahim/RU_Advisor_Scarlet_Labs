import type { Term } from "@/atlas/lib/types"
import { termOrdinal } from "@/atlas/lib/terms"

const SEMESTER_RE = /^(?:(Fall|Spring|Summer|Winter)\s+)?(\d{4})$/i

/** Parses a semester string like "Fall 2025" (or a bare year "2025", as DN
 * writes AP-credit rows with no season) into a sortable ordinal -- higher is
 * more recent. Missing or unparseable semesters sort to the very back rather
 * than being mixed in chronologically, since there's no real date to place
 * them at. */
export function semesterRank(semester: string | null | undefined): number {
  const trimmed = semester?.trim()
  if (!trimmed) return -Infinity
  const m = SEMESTER_RE.exec(trimmed)
  if (!m) return -Infinity
  const season = m[1]?.toLowerCase() as Term | undefined
  const year = Number(m[2])
  return season ? termOrdinal(year, season) : year * 4
}

/** Normalize transcript display text at the timeline boundary. A bare year has
 * no honest structured term, so it belongs in the explicit unknown-term group. */
export function parseSemester(
  semester: string | null | undefined,
): { year: string; term: Term } | null {
  const trimmed = semester?.trim()
  if (!trimmed) return null
  const match = SEMESTER_RE.exec(trimmed)
  if (!match?.[1]) return null
  return {
    year: match[2],
    term: match[1].toLowerCase() as Term,
  }
}
