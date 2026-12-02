import type { DegreePlanCourse } from "@/atlas/lib/api"
import type { CompletedCourse, Term } from "@/atlas/lib/types"
import { parseSemester } from "@/atlas/lib/semester-rank"
import { currentTerm, nextTerm, termOrdinal } from "@/atlas/lib/terms"

export interface PlanTimelineCourse {
  code: string
  title: string | null
  credits: number | null
  source: "completed" | "current" | "planned"
  excluded_from_audit?: boolean
}

export interface PlanTimelineRow {
  year: string
  term: Term
  kind: "completed" | "current" | "planned" | "empty"
  courses: PlanTimelineCourse[]
}

export interface PlanTimeline {
  completed: PlanTimelineRow[]
  unknownCompleted: PlanTimelineCourse[]
  upcoming: PlanTimelineRow[]
}

function codeOf(course: { subject: string; number: string }): string {
  return `${course.subject}:${course.number}`
}

function termKey(year: string, term: Term): string {
  return `${year}:${term}`
}

/**
 * Builds the plan timeline.
 *
 * `horizon` is how far ahead the student may place a course — a planning
 * window, NOT a predicted graduation term. It used to be the degree-plan
 * roadmap's projected graduation, which meant the number of semesters you
 * could plan into was a side effect of an estimate, and a wrong estimate
 * silently changed the shape of the tab.
 */
export function buildPlanTimeline(
  completedCourses: CompletedCourse[],
  plannedCourses: DegreePlanCourse[],
  horizon: { year: number | string; term: Term } | null,
  now = new Date(),
): PlanTimeline {
  const completed = new Map<string, PlanTimelineRow>()
  const upcoming = new Map<string, PlanTimelineRow>()
  const unknownCompleted: PlanTimelineCourse[] = []
  const calendarCurrent = currentTerm(now)

  for (const course of completedCourses) {
    // Temporary assumptions affect prerequisite eligibility only. They are not
    // academic history and must not appear in the completed side of the plan.
    if (course.provenance === "assumed") continue
    // In progress is read from the grade, as the server does. A null
    // counts_toward_audit only means "no override", so an A- with no override
    // is finished work. An In Progress grade from a past term is a stale
    // import: it stays in history rather than opening a "Current" column.
    const inProgress = course.grade?.trim().toUpperCase() === "IN PROGRESS"
    const parsed = parseSemester(course.semester)
    // Registered for a term that hasn't started: the plan still owns that
    // column. Registration takes over once the term begins.
    if (
      inProgress &&
      parsed &&
      termOrdinal(parsed.year, parsed.term) >
        termOrdinal(calendarCurrent.year, calendarCurrent.term)
    ) {
      continue
    }
    const isCurrent =
      inProgress &&
      !(
        parsed &&
        termOrdinal(parsed.year, parsed.term) <
          termOrdinal(calendarCurrent.year, calendarCurrent.term)
      )
    const timelineCourse: PlanTimelineCourse = {
      code: codeOf(course),
      title: course.course_name,
      credits: course.credits ?? null,
      source: inProgress ? "current" : "completed",
      excluded_from_audit: course.counts_toward_audit === false,
    }
    if (!isCurrent && !parsed) {
      unknownCompleted.push(timelineCourse)
      continue
    }
    const term = parsed ?? calendarCurrent
    const target = isCurrent ? upcoming : completed
    const key = termKey(term.year, term.term)
    const row = target.get(key) ?? {
      ...term,
      kind: isCurrent ? "current" : "completed",
      courses: [],
    }
    row.courses.push(timelineCourse)
    target.set(key, row)
  }

  for (const course of plannedCourses) {
    const key = termKey(course.year, course.term)
    // Already on the board as in progress for this term: show it once.
    if (upcoming.get(key)?.courses.some((c) => c.code === codeOf(course))) continue
    const row = upcoming.get(key) ?? {
      year: course.year,
      term: course.term,
      kind:
        termOrdinal(course.year, course.term) ===
        termOrdinal(calendarCurrent.year, calendarCurrent.term)
          ? "current"
          : "planned",
      courses: [],
    }
    row.courses.push({
      code: codeOf(course),
      title: course.title ?? null,
      credits: course.credits ?? null,
      source: "planned",
    })
    upcoming.set(key, row)
  }

  // Always the furthest of: the current term, the requested horizon, and the
  // last term the student has actually planned into. Taking the max means a
  // horizon can never hide work someone already placed beyond it.
  const lastOrdinal = Math.max(
    termOrdinal(calendarCurrent.year, calendarCurrent.term),
    ...(horizon ? [termOrdinal(horizon.year, horizon.term)] : []),
    ...[...upcoming.values()].map((row) => termOrdinal(row.year, row.term)),
  )
  let cursor = calendarCurrent
  while (termOrdinal(cursor.year, cursor.term) <= lastOrdinal) {
    const key = termKey(cursor.year, cursor.term)
    if (!upcoming.has(key)) {
      upcoming.set(key, { ...cursor, kind: "empty", courses: [] })
    }
    cursor = nextTerm(cursor.year, cursor.term)
  }

  const sortRows = (rows: PlanTimelineRow[]) =>
    rows
      .map((row) => ({
        ...row,
        courses: [...row.courses].sort((a, b) => a.code.localeCompare(b.code)),
      }))
      .sort((a, b) => termOrdinal(a.year, a.term) - termOrdinal(b.year, b.term))

  return {
    completed: sortRows([...completed.values()]),
    unknownCompleted: unknownCompleted.sort((a, b) =>
      a.code.localeCompare(b.code),
    ),
    upcoming: sortRows([...upcoming.values()]),
  }
}
