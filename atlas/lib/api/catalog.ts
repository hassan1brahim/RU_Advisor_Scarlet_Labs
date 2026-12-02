// Course catalog: stats, terms, search, subjects, seats and by-code hydration.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery } from "@tanstack/react-query"
import type { Stats, Course, Subject, Monitor, SemesterSelection, Term, TermOption } from "../types"
import type { ApiPrereqData } from "@/atlas/lib/graph-utils"
import { COURSE_SEARCH_MIN_LENGTH } from "@/atlas/lib/course-search"
import { requestJson, REFERENCE_DATA_STALE_TIME } from "./client"
import { QUERY_KEYS } from "./keys"

// Stats
export function useStats() {
  return useQuery<Stats>({
    queryKey: QUERY_KEYS.stats,
    queryFn: () => requestJson<Stats>("/stats"),
  })
}

// Terms we actually have catalog data for (current + future). Source of truth
// for every semester picker so users can't select a term we can't serve.
export function useTerms(campus = "NB", enabled = true, { fresh = false } = {}) {
  return useQuery<TermOption[]>({
    queryKey: QUERY_KEYS.terms(campus),
    enabled,
    // `v=2` is a URL no browser or edge cache holds a pre-Spring-2027 copy of.
    queryFn: () => requestJson<TermOption[]>(`/terms?campus=${campus}&v=2`),
    staleTime: fresh ? 0 : REFERENCE_DATA_STALE_TIME,
  })
}

// Courses
export interface CoursesParams {
  search?: string
  subject?: string
  coreCode?: string
  sort_by?: "number" | "rating" | "title"
  open_only?: boolean
  hide_taken?: boolean
  prereq_filter?: boolean
  level?: "undergrad" | "all" | "grad"
  year: string
  term: Term
  campus: string
}

export interface CourseSearchResponse {
  courses: Course[]
  truncated: boolean
}

export interface SeatsStatusResponse {
  openIndexes: number[]
  known: boolean
  checkedAt: string | null
}

export function useCourseSeatsStatus(params: Pick<CoursesParams, "year" | "term" | "campus">, enabled: boolean) {
  return useQuery<SeatsStatusResponse>({
    queryKey: ["course-seats-status", params.year, params.term, params.campus],
    enabled,
    queryFn: ({ signal }) => {
      const query = new URLSearchParams(params).toString()
      return requestJson<SeatsStatusResponse>(`/courses/seats-status?${query}`, { signal })
    },
    // The server refreshes seats once a minute at the fastest (admin → Settings),
    // so polling it more often only re-downloads the same answer.
    refetchInterval: 60_000,
    refetchOnReconnect: true,
  })
}

export function useCourses(params: CoursesParams, enabled = true, pollSeatsMs?: number | false) {
  return useQuery<CourseSearchResponse>({
    queryKey: QUERY_KEYS.courses(params),
    enabled,
    placeholderData: (previousData) => previousData,
    queryFn: async ({ signal }) => {
      const searchParams = new URLSearchParams()
      if (params.search) searchParams.set("search", params.search)
      if (params.subject) searchParams.set("subject", params.subject)
      if (params.coreCode) searchParams.set("core_code", params.coreCode)
      if (params.sort_by) searchParams.set("sort_by", params.sort_by)
      if (params.open_only !== undefined) searchParams.set("open_only", String(params.open_only))
      if (params.hide_taken !== undefined) searchParams.set("hide_taken", String(params.hide_taken))
      if (params.prereq_filter !== undefined) searchParams.set("prereq_filter", String(params.prereq_filter))
      if (params.level) searchParams.set("level", params.level)
      searchParams.set("year", params.year)
      searchParams.set("term", params.term)
      searchParams.set("campus", params.campus)

      const query = searchParams.toString()
      return requestJson<CourseSearchResponse>(`/courses${query ? `?${query}` : ""}`, { signal })
    },
    // Only poll when seat availability is on screen — the catalog itself is
    // static, so callers opt into the cadence when a live seat view is visible.
    // `pollSeatsMs` lets a caller with a client-side open-only view
    // (open_only stays false in the request) opt in too.
    // React Query already pauses this when the tab is hidden
    // (refetchIntervalInBackground defaults false).
    refetchInterval: pollSeatsMs ?? (params.open_only ? 60 * 1000 : false),
    refetchOnReconnect: true,
  })
}

export function useCourseSubjects(year: string, term: Term, campus: string, enabled = true) {
  return useQuery<Subject[]>({
    queryKey: QUERY_KEYS.courseSubjects(year, term, campus),
    enabled,
    staleTime: REFERENCE_DATA_STALE_TIME,
    queryFn: () => {
      const p = new URLSearchParams({ year, term, campus })
      return requestJson<Subject[]>(`/courses/subjects?${p}`)
    },
  })
}

/** A course running in a term, with its section counts (#1028). */
export interface OfferedCourse {
  code: string
  credits: string | null
  open: number
  closed: number
}

/** Courses with sections in this term, by code; empty until the term is published (#1028). */
export function useOfferedCourses(semester: SemesterSelection, enabled = true) {
  return useQuery<Map<string, OfferedCourse>>({
    queryKey: QUERY_KEYS.offeredCourses(semester.year, semester.term, semester.campus),
    enabled,
    staleTime: REFERENCE_DATA_STALE_TIME,
    queryFn: async () => {
      const p = new URLSearchParams({ year: semester.year, term: semester.term, campus: semester.campus })
      const { courses } = await requestJson<{ courses: OfferedCourse[] }>(`/courses/offered?${p}`)
      return new Map(courses.map((c) => [c.code, c]))
    },
  })
}

// Gated catalog search — for the Transcript tab's "search and add" box and the
// Monitor/GPA course pickers. Only fires once the user has typed
// COURSE_SEARCH_MIN_LENGTH chars, so mounting a tab never triggers a
// full-semester WebReg lazy-load.
//
// Unwraps `{ courses, truncated }` down to the bare rows every caller wants.
// This endpoint returned a plain array until it grew the wrapper; the hook kept
// asserting `Course[]` through the generic, so callers were handed an object and
// crashed on `.slice`/`for..of`. Keep the unwrap here, not in the callers.
//
// The unwrap lives in `select`, not the queryFn, because data can reach a
// caller without ever running the queryFn: restored from the persisted cache,
// or carried across keys by placeholderData. Entries written by a build with a
// different response shape must degrade to no rows, not crash the tree; the
// queryFn-side unwrap shipped exactly that crash, because restored wrapper
// objects never passed through it.
export function useCourseSearch(query: string, semester: SemesterSelection) {
  const q = query.trim()
  return useQuery<CourseSearchResponse | Course[], Error, Course[]>({
    queryKey: ["course-search", q, semester],
    placeholderData: (previousData) => previousData,
    queryFn: ({ signal }) =>
      requestJson<CourseSearchResponse>(
        `/courses?${new URLSearchParams({
          search: q,
          year: semester.year,
          term: semester.term,
          campus: semester.campus,
        }).toString()}`, { signal },
      ),
    select: (data) =>
      Array.isArray(data) ? data : Array.isArray(data?.courses) ? data.courses : [],
    enabled: q.length >= COURSE_SEARCH_MIN_LENGTH,
  })
}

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

// Prerequisites for one course on one campus, for the drilldown panel.
//
// The campus is required, not optional: this endpoint reads a live per-campus
// catalog, and without it every lookup resolved against New Brunswick.
//
// A non-ok status must reach the caller as an ERROR. "We could not look this
// course up on this campus" is not the same statement as "this course has no
// prerequisites", and a panel that renders the second when it means the first
// tells a student their path is clear when nobody checked. requestJson throws
// ApiError on any non-ok status, and the shared retry policy already declines
// to retry a 4xx, so a 404 settles as an error on the first attempt.
export function usePrereqs(subject: string, number: string, campus: string, enabled = true) {
  return useQuery<ApiPrereqData>({
    queryKey: QUERY_KEYS.coursePrereqs(subject, number, campus),
    enabled: enabled && !!subject && !!number,
    staleTime: REFERENCE_DATA_STALE_TIME,
    queryFn: () =>
      requestJson<ApiPrereqData>(
        `/prereqs/${subject}/${number}?campus=${encodeURIComponent(campus)}`,
      ),
  })
}
