import type { PlanTimelineRow } from "@/atlas/lib/plan-timeline"
import {
  PLANNING_HORIZON_TERMS,
  nextTerm,
  termOrdinal,
} from "@/atlas/lib/terms"
import type { Term } from "@/atlas/lib/types"

type Semester = { year: string; term: Term }

function keyOf(term: Semester): string {
  return `${term.year}:${term.term}`
}

/** Winter and Summer are optional sessions; Fall and Spring are the academic year. */
export function isOptionalSession(term: string): boolean {
  return term === "winter" || term === "summer"
}

export function visibleUpcomingTerms(
  rows: PlanTimelineRow[],
  opts: { lookahead?: number; added?: Semester[]; hidden?: Semester[] } = {},
): PlanTimelineRow[] {
  if (!rows.length) return []
  const lookahead = Math.max(0, opts.lookahead ?? 2)
  const added = new Set((opts.added ?? []).map(keyOf))
  // Removed by the student. Only ever hides an EMPTY future term: the current
  // term and any term holding courses always show.
  const hidden = new Set((opts.hidden ?? []).map(keyOf))
  // An empty Winter or Summer can go even as the current row: from December 1 the
  // "current" term is Winter, which pinned an empty session nobody asked for.
  const isHidden = (row: PlanTimelineRow, index: number) =>
    row.kind === "empty" && (index !== 0 || isOptionalSession(row.term)) && hidden.has(keyOf(row))
  const kept = rows.filter(
    (row, index) =>
      !isHidden(row, index) &&
      (row.kind !== "empty" || index === 0 || added.has(keyOf(row))),
  )
  // Lookahead counts from real work (or the current term), never from a term
  // added by hand, or adding one semester would pull in two more behind it.
  const lastOrdinal = Math.max(
    ...rows
      .filter((row, index) => row.kind !== "empty" || index === 0)
      .map((row) => termOrdinal(row.year, row.term)),
  )
  const futureAcademic = rows
    .filter(
      (row) =>
        row.kind === "empty" &&
        termOrdinal(row.year, row.term) > lastOrdinal &&
        (row.term === "fall" || row.term === "spring"),
    )
    // Slice first, so removing a lookahead term doesn't pull the next one in.
    .slice(0, lookahead)
    .filter((row) => !hidden.has(keyOf(row)))
  const visible = new Map(
    [...kept, ...futureAcademic].map((row) => [keyOf(row), row]),
  )
  return [...visible.values()].sort(
    (a, b) => termOrdinal(a.year, a.term) - termOrdinal(b.year, b.term),
  )
}

export function termCredits(row: PlanTimelineRow): {
  total: number
  unknown: number
} {
  return row.courses.reduce(
    (summary, course) => {
      if (course.credits == null) summary.unknown += 1
      else summary.total += course.credits
      return summary
    },
    { total: 0, unknown: 0 },
  )
}

export function addableTerms(
  now: Semester,
  lookahead = PLANNING_HORIZON_TERMS,
): Semester[] {
  const result: Semester[] = []
  let cursor = nextTerm(now.year, now.term)
  for (let index = 0; index < Math.max(0, lookahead); index += 1) {
    result.push(cursor)
    cursor = nextTerm(cursor.year, cursor.term)
  }
  return result
}

/**
 * The `count` semesters right after `after`, skipping Winter session.
 * Example: after Fall 2028, count 3 → Spring 2029, Summer 2029, Fall 2029.
 */
export function nextSemesters(after: Semester, count: number): Semester[] {
  const result: Semester[] = []
  let cursor = nextTerm(after.year, after.term)
  while (result.length < count) {
    if (cursor.term !== "winter") result.push(cursor)
    cursor = nextTerm(cursor.year, cursor.term)
  }
  return result
}
