// Course catalog: planner search and lookup by course code.
// Re-exported from ./index.

import { useQuery } from "@tanstack/react-query"
import type { Course, SemesterSelection } from "../types"
import { requestJson } from "./client"

/** A course as the planner sees it: an identity, plus when it has run before. */
export interface PlanCourseSearchResult {
  subject: string
  number: string
  code: string
  title: string | null
  credits: number | null
  level: string | null
  offeredTerms: string[]
  lastOffered: { year: string; term: string } | null
  prerequisites?: string | null
}

interface PlanCourseSearchResponse {
  courses: PlanCourseSearchResult[]
}

/** Shortest query the planner search will run. Matches the server's minimum. */
export const PLAN_SEARCH_MIN_LENGTH = 2

/**
 * Term-independent course search for the degree planner.
 *
 * Deliberately NOT useCourseSearch: that one is scoped to a published semester
 * because the Courses tab needs sections and seats, so searching a term with no
 * schedule yet — i.e. every term worth planning — returned nothing at all. This
 * reads the historical identity catalog instead, which spans every term.
 *
 * The response-shape unwrap lives in `select`, not the queryFn: these entries
 * are persisted to IndexedDB and restored without ever re-running the queryFn.
 */
export function usePlanCourseSearch(query: string, semester?: SemesterSelection) {
  const q = query.trim()
  // A published term searches only what it offers; the server falls back to history otherwise.
  const params = new URLSearchParams({
    search: q,
    ...(semester ? { year: semester.year, term: semester.term, campus: semester.campus } : {}),
  })
  return useQuery<
    PlanCourseSearchResponse | PlanCourseSearchResult[],
    Error,
    PlanCourseSearchResult[]
  >({
    queryKey: ["plan-course-search", q, semester?.year, semester?.term, semester?.campus],
    placeholderData: (previousData) => previousData,
    queryFn: ({ signal }) =>
      requestJson<PlanCourseSearchResponse>(`/courses/plan-search?${params.toString()}`, { signal }),
    select: (data) =>
      Array.isArray(data) ? data : Array.isArray(data?.courses) ? data.courses : [],
    enabled: q.length >= PLAN_SEARCH_MIN_LENGTH,
  })
}

// Hydrate a set of subject:number courses (e.g. advisor recommendations) into
// full Course rows in one request. Order is preserved by the backend.
export function useCoursesByCodes(
  codes: { subject: string; number: string }[],
  enabled = true,
  semester?: SemesterSelection,
  // Fall back to each course's newest offering when the term has no row (a
  // future term with no published schedule yet).
  opts: { latest?: boolean } = {},
) {
  const key = codes.map((c) => `${c.subject}:${c.number}`).join(",")
  const semQuery =
    (semester
      ? `&year=${semester.year}&term=${semester.term}&campus=${semester.campus}`
      : "") + (opts.latest ? "&latest=true" : "")
  return useQuery<Course[]>({
    // Term is part of the key so two calendars in different terms don't collide.
    queryKey: ["courses-by-codes", key, semester?.year ?? "", semester?.term ?? "", semester?.campus ?? "", opts.latest ? "latest" : ""],
    enabled: enabled && codes.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: () => requestJson<Course[]>(`/courses/by-codes?codes=${encodeURIComponent(key)}${semQuery}`),
  })
}

