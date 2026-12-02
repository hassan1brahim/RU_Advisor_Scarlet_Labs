import type { Term } from "@/atlas/lib/types"

export const TERM_LABEL: Record<Term, string> = {
  winter: "Winter",
  spring: "Spring",
  summer: "Summer",
  fall: "Fall",
}

const TERM_RANK: Record<Term, number> = {
  winter: 0,
  spring: 1,
  summer: 2,
  fall: 3,
}

const TERMS: readonly Term[] = ["winter", "spring", "summer", "fall"]

const TERM_CYCLE = TERMS

export function isTerm(value: unknown): value is Term {
  return typeof value === "string" && (TERMS as readonly string[]).includes(value)
}

export function termLabel(year: string | number, term: Term): string {
  return `${TERM_LABEL[term]} ${year}`
}

export function termOrdinal(year: string | number, term: Term): number {
  return Number(year) * 4 + TERM_RANK[term]
}

export function nextTerm(
  year: string | number,
  term: Term,
): {
  year: string
  term: Term
} {
  const index = TERM_CYCLE.indexOf(term)
  const next = TERM_CYCLE[(index + 1) % TERM_CYCLE.length]
  return {
    year: String(term === "fall" ? Number(year) + 1 : year),
    term: next,
  }
}

/**
 * How far ahead the degree planner lets a student place a course: four
 * academic years of terms (the cycle counts all four seasons, so 16 terms).
 * This is a planning WINDOW, deliberately not a prediction of when anyone
 * graduates — nothing here estimates pace.
 */
export const PLANNING_HORIZON_TERMS = 16

/** Advances `count` terms through the winter/spring/summer/fall cycle. */
export function addTerms(
  year: string | number,
  term: Term,
  count: number,
): { year: string; term: Term } {
  let cursor = { year: String(year), term }
  for (let step = 0; step < Math.max(0, count); step += 1) {
    cursor = nextTerm(cursor.year, cursor.term)
  }
  return cursor
}

const EASTERN = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "numeric",
  day: "numeric",
})

/** The date on the Rutgers calendar (Eastern), matching the server's copy. */
function easternCalendar(date: Date): { year: number; month: number; day: number } {
  const parts = Object.fromEntries(EASTERN.formatToParts(date).map((p) => [p.type, p.value]))
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) }
}

export function currentTerm(date = new Date()): { year: string; term: Term } {
  const { year, month, day } = easternCalendar(date)
  if (month === 12) return { year: String(year + 1), term: "winter" }
  if (month === 1 && day <= 15) {
    return { year: String(year), term: "winter" }
  }
  return {
    year: String(year),
    term: month >= 9 ? "fall" : month >= 5 ? "summer" : "spring",
  }
}
