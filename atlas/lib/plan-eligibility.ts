import type { DegreePlanCourse } from "@/atlas/lib/api"
import { prereqCreditSet } from "@/atlas/lib/prereqs"
import { parseSemester } from "@/atlas/lib/semester-rank"
import { termOrdinal } from "@/atlas/lib/terms"
import type { CompletedCourse, Term } from "@/atlas/lib/types"

type Semester = { year: string; term: Term }

export type PrereqCredit = {
  /** Codes (plus campus markers) usable as prerequisites by `target`. */
  credits: Set<string>
  /** Codes from the transcript: taken, or in progress in an earlier term. */
  taken: Set<string>
  /** Codes only planned, mapped to the earlier semester they're planned in. */
  plannedIn: Map<string, Semester>
}

/**
 * What counts toward prerequisites for a course taken in `target`.
 * An in-progress course counts only for a LATER term; planned courses count
 * when planned strictly before `target`. `exclude` is the course itself.
 */
export function prereqCreditBy(
  completed: CompletedCourse[],
  plan: DegreePlanCourse[],
  target: Semester,
  exclude?: string,
): PrereqCredit {
  const targetOrdinal = termOrdinal(target.year, target.term)
  const usable = completed.filter((row) => {
    if (row.grade?.trim().toUpperCase() !== "IN PROGRESS") return true
    const term = parseSemester(row.semester)
    return !term || termOrdinal(term.year, term.term) < targetOrdinal
  })
  const credits = prereqCreditSet(usable)
  const taken = new Set([...credits].filter((code) => /^\d{3}:\d{3}$/.test(code)))
  const plannedIn = new Map<string, Semester>()
  for (const course of plan) {
    const code = `${course.subject}:${course.number}`
    if (code === exclude || taken.has(code)) continue
    if (termOrdinal(course.year, course.term) < targetOrdinal) {
      credits.add(code)
      plannedIn.set(code, { year: course.year, term: course.term })
    }
  }
  return { credits, taken, plannedIn }
}
