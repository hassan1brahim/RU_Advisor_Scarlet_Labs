import type { Term } from "@/atlas/lib/types"
const SEMESTER_RE = /^(?:(Fall|Spring|Summer|Winter)\s+)?(\d{4})$/i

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
