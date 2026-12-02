// Degree audits, progress, core audit and declared-degree management.
//
// Split out of the 2,796-line lib/api.ts (#645). Re-exported from ./index,
// so no import path outside this directory changes.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type { SemesterSelection, GraduationDegree, GraduationProgress, DegreePolicyPreview, DeclaredAudit, AddDegreeResult, CombinationEvaluation, CoreAudit } from "../types"
import { requestJson, requestNullableJson, REFERENCE_DATA_STALE_TIME } from "./client"
import { QUERY_KEYS } from "./keys"
import { useSession } from "./auth"

// Graduation
export function useGraduationDegrees(enabled = true) {
  return useQuery<GraduationDegree[]>({
    queryKey: QUERY_KEYS.graduationDegrees,
    enabled,
    queryFn: () => requestJson<GraduationDegree[]>("/graduation/degrees"),
    staleTime: REFERENCE_DATA_STALE_TIME,
  })
}

/**
 * Courses this course made newly available for THIS student. The server does
 * the reasoning: a dependent counts only when its prerequisites are met with
 * this course and unmet without it, so an OR-alternative the student already
 * satisfied some other way is not claimed as an unlock.
 */
export function useCourseUnlocks(code: string | null, semester: SemesterSelection) {
  const params = new URLSearchParams({
    code: code ?? "",
    year: semester.year,
    term: semester.term,
    campus: semester.campus,
  })
  return useQuery<{ code: string; title: string | null }[]>({
    queryKey: ["course-unlocks", code, semester.year, semester.term, semester.campus],
    queryFn: () => requestJson<{ code: string; title: string | null }[]>(`/graph/unlocks?${params}`),
    enabled: !!code,
    staleTime: REFERENCE_DATA_STALE_TIME,
  })
}

export function useGraduationProgress(degreeId: string | null) {
  return useQuery<GraduationProgress>({
    queryKey: QUERY_KEYS.graduationProgress(degreeId ?? ""),
    queryFn: () => requestJson<GraduationProgress>(`/graduation/progress?degree_id=${degreeId}`),
    enabled: !!degreeId,
  })
}

export function useDegreePolicyPreview(degreeId: string | null) {
  return useQuery<DegreePolicyPreview>({
    queryKey: QUERY_KEYS.degreePolicyPreview(degreeId ?? ""),
    queryFn: () => requestJson<DegreePolicyPreview>(`/graduation/degree-details?degree_id=${degreeId}`),
    enabled: !!degreeId,
    staleTime: REFERENCE_DATA_STALE_TIME,
  })
}

export function useMyGraduationProgress(enabled = true) {
  return useQuery<GraduationProgress | null>({
    queryKey: QUERY_KEYS.myGraduationProgress,
    // Also a legitimate top-level null: signed out, no major, or a major that
    // resolves to no degree all return one. See useActiveCalendar above.
    queryFn: () => requestNullableJson<GraduationProgress>("/graduation/my-progress"),
    enabled,
  })
}

// Every degree the student has declared (primary major + extra majors/minors),
// each audited against their transcript. Drives the Graduation tab's stacked view.
export function useMyGraduationDegrees(enabled = true) {
  return useQuery<DeclaredAudit[]>({
    queryKey: QUERY_KEYS.myGraduationDegrees,
    queryFn: () => requestJson<DeclaredAudit[]>("/graduation/my-degrees"),
    enabled,
  })
}

// Deterministic cross-program comparison for a set of declared degrees: what
// remains in each, which courses double-count, DN overlap caps, and warnings.
// Keyed by the sorted id set so the same combination is cached once.
export function useCombinationEvaluation(degreeIds: string[], enabled = true) {
  const sorted = [...degreeIds].sort()
  return useQuery<CombinationEvaluation>({
    queryKey: ["graduation-combination", ...sorted],
    queryFn: () =>
      requestJson<CombinationEvaluation>("/graduation/evaluate-combination", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ degreeIds: sorted }),
      }),
    enabled: enabled && sorted.length >= 2,
  })
}

function useInvalidateDeclaredDegrees() {
  const queryClient = useQueryClient()
  return () => {
    // The stacked audits + the single-major audit share the graduation-progress
    // prefix; Core can shift if the primary changes elsewhere. Refetch all.
    queryClient.invalidateQueries({ queryKey: ["graduation-progress"] })
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.coreAudit })
  }
}

export function useAddUserDegree() {
  const invalidate = useInvalidateDeclaredDegrees()
  return useMutation({
    mutationFn: (body: { degreeId: string; kind: "major" | "minor" }) =>
      requestJson<AddDegreeResult>("/graduation/my-degrees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: invalidate,
  })
}

export function useRemoveUserDegree() {
  const invalidate = useInvalidateDeclaredDegrees()
  return useMutation({
    mutationFn: (degreeId: string) =>
      requestJson<{ ok: true }>(`/graduation/my-degrees/${degreeId}`, { method: "DELETE" }),
    onSuccess: invalidate,
  })
}

export function useCoreAudit() {
  const { data: session } = useSession()
  return useQuery<CoreAudit>({
    queryKey: QUERY_KEYS.coreAudit,
    queryFn: () => requestJson<CoreAudit>("/graduation/core"),
    enabled: !!session,
  })
}
