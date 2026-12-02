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

export const TERMS: readonly Term[] = ["winter", "spring", "summer", "fall"]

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

/** Advances to the next standard Fall/Spring academic semester. */
export function nextAcademicTerm(
  year: string | number,
  term: Term,
): { year: string; term: Extract<Term, "spring" | "fall"> } {
  if (term === "winter") return { year: String(year), term: "spring" }
  if (term === "spring" || term === "summer") {
    return { year: String(year), term: "fall" }
  }
  return { year: String(Number(year) + 1), term: "spring" }
}

export function prevTerm(
  year: string | number,
  term: Term,
): { year: string; term: Term } {
  const index = TERM_CYCLE.indexOf(term)
  const previous =
    TERM_CYCLE[(index - 1 + TERM_CYCLE.length) % TERM_CYCLE.length]
  return {
    year: String(term === "winter" ? Number(year) - 1 : year),
    term: previous,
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

/** The date on the Rutgers calendar (Eastern), matching the server's copy (#845). */
export function easternCalendar(date: Date): { year: number; month: number; day: number } {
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

/** The term whose week a student is living: Fall Sep 1-Dec 14, Spring Dec 15-May 14, Summer May 15-Aug 31. */
export function inSessionTerm(date = new Date()): { year: string; term: Term } {
  const { year, month, day } = easternCalendar(date)
  if (month === 12 && day >= 15) return { year: String(year + 1), term: "spring" }
  if (month >= 9) return { year: String(year), term: "fall" }
  if (month > 5 || (month === 5 && day >= 15)) return { year: String(year), term: "summer" }
  return { year: String(year), term: "spring" }
}

/** In-session term if the student has a schedule for it, else their latest earlier term with one. */
export function defaultScheduleTerm(
  calendars: { year: string; term: Term; count: number }[],
  date = new Date(),
): { year: string; term: Term } {
  const now = inSessionTerm(date)
  const ceiling = termOrdinal(now.year, now.term)
  const past = calendars
    .filter((c) => c.count > 0 && termOrdinal(c.year, c.term) <= ceiling)
    .sort((a, b) => termOrdinal(b.year, b.term) - termOrdinal(a.year, a.term))[0]
  return past ? { year: past.year, term: past.term } : now
}

export function registrationDefault(date = new Date()): {
  year: string
  term: Extract<Term, "spring" | "fall">
} {
  const { year, month, day } = easternCalendar(date)
  const afterSpringOpens = month === 11 ? day >= 10 : month > 11
  if (afterSpringOpens) return { year: String(year + 1), term: "spring" }
  const afterFallOpens = month === 4 ? day >= 20 : month > 4
  if (afterFallOpens) return { year: String(year), term: "fall" }
  return { year: String(year), term: "spring" }
}
